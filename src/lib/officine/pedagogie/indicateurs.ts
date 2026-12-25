// Explications structurées des indicateurs clés d'une semaine de jeu : pour
// chaque chiffre, sa valeur, la formule en mots, les règles appliquées avec leur
// source et leur confiance, et une comparaison au secteur (référentiel CGP 2024,
// scenarios/cgp.ts). Plus un débrief hebdomadaire court, écrit par modèles de
// texte (sans IA), qui explique le plus gros mouvement de la semaine.
// Fonctions pures et déterministes. Module neutre (ni "use server" ni "use client").

import { estJourOuvre, finsDeMoisDansLaSemaine, joursDeLaSemaine, type DateISO } from "../calendrier";
import type { ComptabiliteDto, PointHistorique } from "../dto";
import { dateCourte, euros, eurosEntiers, pourcentage } from "../format";
import type { EtatOfficine } from "../moteur/etat";
import { engagementTenu } from "../moteur/fournisseurs";
import type { RapportSemaine } from "../moteur/semaine";
import {
  BAREME_MARGE_OFFICINE,
  COTISATIONS_TITULAIRE,
  HONORAIRES_HT,
  PLAFONDS_REMISES,
  POINT_CONVENTIONNEL,
} from "../regles/donnees";
import { resoudre } from "../regles/resoudre";
import type { Confiance, Source } from "../regles/types";
import { CONFIANCE_CGP, REFERENCE_CGP, SOURCE_CGP } from "../scenarios/cgp";
import {
  HYPOTHESES_MOTEUR,
  REMISES_NEGOCIEES,
  SOURCE_MODELE_MOTEUR,
  SOURCE_REMISES_NEGOCIEES,
  taux,
  type CleIndicateur,
} from "./glossaire";

// ── Types ────────────────────────────────────────────────────────────────────

export type Verdict = "au_dessus" | "proche" | "en_dessous";

export type Comparaison = {
  verdict: Verdict;
  /** Valeur comparée (même unité que la référence), pour la situer sur une jauge. */
  valeur: number;
  /** Valeur de référence (même unité que la valeur de l'indicateur). */
  reference: number;
  /** Bornes de la zone « proche » (même unité). */
  bas: number;
  haut: number;
  referenceTexte: string;
  valeurTexte: string;
  /** « Au-dessus de », « Proche de », « En dessous de » (ou « Dans » pour une fourchette). */
  positionTexte: string;
  /** « la moyenne CGP 2024 ». */
  nom: string;
  /** « sur les 12 dernières semaines », ou vide. */
  portee: string;
  /** Phrase neutre, par exemple « Au-dessus de la moyenne CGP 2024 (28,3 %) : 29,1 %. » */
  texte: string;
  source: Source;
  confiance: Confiance;
};

export type RegleCitee = { libelle: string; source: Source; confiance: Confiance };

export type Explication = {
  cle: CleIndicateur;
  libelle: string;
  /** Valeur brute : centimes, jours, ou part (0 à 1) selon l'indicateur. */
  valeur: number;
  valeurTexte: string;
  /** Précision affichée sous la valeur (part du CA, portée de la mesure…). */
  complement?: string;
  formule: string;
  regles: RegleCitee[];
  /** La moins sûre des sources des règles : A, B, C ou N. */
  confiance: Confiance;
  comparaison: Comparaison | null;
  /** Mise en garde ou repère quand aucun verdict n'est possible. */
  contexte?: string;
  /** Notion du glossaire qui explique cet indicateur. */
  termeId: string;
};

export type EntreePedagogie = {
  rapport: RapportSemaine;
  etat: EtatOfficine;
  /** Les 52 dernières semaines jouées, de la plus ancienne à la plus récente. */
  historique?: readonly PointHistorique[];
  /** États comptables de la partie (pour l'EBE), s'ils sont chargés. */
  compta?: Pick<ComptabiliteDto, "compteDeResultat" | "ratios"> | null;
};

export type Mouvement = {
  cle: "chiffreAffaires" | "margeBruteGlobale" | "tresorerie";
  sens: "hausse" | "baisse";
  /** Variation relative (valeur absolue) qui a fait choisir ce mouvement. */
  amplitude: number;
};

export type Debrief = {
  titre: string;
  /** 3 à 5 phrases ; la dernière est le conseil. */
  phrases: string[];
  mouvement: Mouvement | null;
};

// ── Constantes ───────────────────────────────────────────────────────────────

/**
 * Largeur de la zone « proche de la moyenne », en écart relatif. Seuils pédagogiques (confiance N) :
 * 5 % comme la tolérance du calibrage du moteur sur les ratios CGP ; plus large pour les jours de
 * stock et surtout pour la trésorerie, qui fluctue davantage.
 */
export const TOLERANCES = { ratio: 0.05, jours: 0.1, tresorerie: 0.25 } as const;

/** Seuils d'alerte de stock du moteur (moteur/semaine.ts : « Stock bas » sous 30 jours, « Stock élevé » au-dessus de 70). */
export const SEUILS_STOCK = { bas: 30, eleve: 70 } as const;

/** Écart de taux de marge (en points de CA) à partir duquel on parle d'un changement de mix. */
const SEUIL_CHANGEMENT_TAUX_MARGE = 0.003;

/** Nombre minimal de jours d'exercice écoulés avant de comparer l'EBE cumulé au secteur. */
export const JOURS_MIN_EBE = 56;

const FENETRE_MARGE = 52;

const LIBELLES_INDICATEURS: Record<CleIndicateur, string> = {
  chiffreAffaires: "Chiffre d'affaires",
  margeBruteGlobale: "Marge brute globale",
  ebe: "EBE",
  tresorerie: "Trésorerie",
  joursDeStock: "Jours de stock",
  tauxDeService: "Taux de service",
  remiseGeneriques: "Remise sur les génériques",
};

const ORDRE_CONFIANCE: Record<Confiance, number> = { A: 0, B: 1, C: 2, N: 3 };

export function confianceMinimale(confiances: readonly Confiance[]): Confiance {
  return confiances.reduce<Confiance>((pire, c) => (ORDRE_CONFIANCE[c] > ORDRE_CONFIANCE[pire] ? c : pire), "A");
}

// ── Utilitaires ──────────────────────────────────────────────────────────────

const regle = (libelle: string, source: Source, confiance: Confiance): RegleCitee => ({ libelle, source, confiance });

const nombre = (valeur: number, decimales = 0): string => valeur.toFixed(decimales).replace(".", ",");

const partDe = (montant: number, base: number): number => (base > 0 ? montant / base : 0);

/** Jour de l'année (1 = 1er janvier) d'une date ISO. */
function jourDeLAnnee(date: DateISO): number {
  const [annee, mois, jour] = date.split("-").map(Number);
  return Math.round((Date.UTC(annee, mois - 1, jour) - Date.UTC(annee, 0, 1)) / 86_400_000) + 1;
}

export function verdictPour(valeur: number, bas: number, haut: number): Verdict {
  if (valeur > haut) return "au_dessus";
  if (valeur < bas) return "en_dessous";
  return "proche";
}

type EntreeComparaison = {
  valeur: number;
  reference: number;
  bas: number;
  haut: number;
  formater: (v: number) => string;
  /** « la moyenne CGP 2024 » : se lit après « Au-dessus de », « Proche de » ou « En dessous de ». */
  nom: string;
  /** Verbe de la zone proche : « Proche de » (moyenne) ou « Dans » (fourchette). */
  proche?: string;
  referenceTexte?: string;
  portee?: string;
  source: Source;
  confiance: Confiance;
};

/** Comparaison neutre à une référence : la valeur est au-dessus, proche ou en dessous de la zone `bas`–`haut`. */
export function comparer(e: EntreeComparaison): Comparaison {
  const verdict = verdictPour(e.valeur, e.bas, e.haut);
  const debut = verdict === "au_dessus" ? "Au-dessus de" : verdict === "en_dessous" ? "En dessous de" : (e.proche ?? "Proche de");
  const referenceTexte = e.referenceTexte ?? e.formater(e.reference);
  const valeurTexte = e.formater(e.valeur);
  return {
    verdict,
    valeur: e.valeur,
    reference: e.reference,
    bas: e.bas,
    haut: e.haut,
    referenceTexte,
    valeurTexte,
    positionTexte: debut,
    nom: e.nom,
    portee: e.portee ?? "",
    texte: `${debut} ${e.nom} (${referenceTexte}) : ${valeurTexte}${e.portee ? ` ${e.portee}` : ""}.`,
    source: e.source,
    confiance: e.confiance,
  };
}

const autour = (reference: number, tolerance: number) => ({ bas: reference * (1 - tolerance), haut: reference * (1 + tolerance) });

/** Marge brute globale en part du CA : sur l'historique si on en a un, sinon sur la semaine. */
function partMargeBruteGlobale(rapport: RapportSemaine, historique: readonly PointHistorique[] | undefined) {
  const fenetre = historique && historique.length >= 2 ? historique.slice(-FENETRE_MARGE) : null;
  if (!fenetre) return { part: partDe(rapport.margeBruteGlobale, rapport.chiffreAffaires), semaines: 1 };
  const ca = fenetre.reduce((s, p) => s + p.chiffreAffaires, 0);
  const mbg = fenetre.reduce((s, p) => s + p.margeBruteGlobale, 0);
  return { part: partDe(mbg, ca), semaines: fenetre.length };
}

const portee = (semaines: number) => (semaines <= 1 ? "cette semaine" : `sur les ${semaines} dernières semaines`);

// ── Explications des indicateurs clés ────────────────────────────────────────

function expliquerChiffreAffaires({ rapport, etat }: EntreePedagogie): Explication {
  const date = rapport.fin;
  const mdl = resoudre(BAREME_MARGE_OFFICINE, date);
  const hb = resoudre(HONORAIRES_HT.HB, date);
  const regles = [
    regle(
      "Le prix de vente HT d'une boîte remboursable est le prix fabricant, plus la marge du grossiste, plus la marge de l'officine fixée par le barème de la marge dégressive lissée.",
      mdl.source,
      mdl.confiance,
    ),
    regle(`Chaque boîte remboursable dispensée ajoute un honoraire de ${euros(hb.valeur)} HT, auquel s'ajoute l'honoraire à l'ordonnance.`, hb.source, hb.confiance),
    regle(
      "Le volume vendu suit une saisonnalité stylisée (pic hivernal, creux estival) et un aléa de la semaine ; les jours fériés réduisent les jours d'ouverture.",
      SOURCE_MODELE_MOTEUR,
      "N",
    ),
  ];
  return {
    cle: "chiffreAffaires",
    libelle: LIBELLES_INDICATEURS.chiffreAffaires,
    valeur: rapport.chiffreAffaires,
    valeurTexte: eurosEntiers(rapport.chiffreAffaires),
    complement: `${rapport.joursOuvres} jours d'ouverture`,
    formule:
      "Ventes HT des médicaments remboursables, de la vente libre et de la parapharmacie, plus les honoraires de dispensation et les prestations, sur la semaine.",
    regles,
    confiance: confianceMinimale(regles.map((r) => r.confiance)),
    comparaison: null,
    contexte: `Le chiffre d'affaires dépend de la taille de l'officine : aucun verdict n'est donné. Chiffre d'affaires annuel de référence de ton officine : ${eurosEntiers(etat.chiffreAffaires)} ; moyenne CGP 2024 : ${eurosEntiers(REFERENCE_CGP.chiffreAffaires)}.`,
    termeId: "honoraires-dispensation",
  };
}

function expliquerMarge({ rapport, etat, historique }: EntreePedagogie): Explication {
  const date = rapport.fin;
  const mdl = resoudre(BAREME_MARGE_OFFICINE, date);
  const plafond = resoudre(PLAFONDS_REMISES.generique, date);
  const remise = Math.min(Math.max(etat.decisions.remiseGeneriques, 0), plafond.valeur);
  const { part, semaines } = partMargeBruteGlobale(rapport, historique);
  const partSemaine = partDe(rapport.margeBruteGlobale, rapport.chiffreAffaires);
  const regles = [
    regle("La marge de l'officine sur chaque boîte remboursable suit le barème de la marge dégressive lissée, tranche par tranche.", mdl.source, mdl.confiance),
    regle(
      `Ta remise de ${taux(remise)} sur les génériques s'ajoute à la marge, dans la limite du plafond légal de ${taux(plafond.valeur)} du prix fabricant HT.`,
      plafond.source,
      plafond.confiance,
    ),
    regle(
      "La marge brute globale additionne la marge commerciale, les honoraires de dispensation et les autres prestations (définition CGP).",
      SOURCE_CGP,
      CONFIANCE_CGP,
    ),
  ];
  return {
    cle: "margeBruteGlobale",
    libelle: LIBELLES_INDICATEURS.margeBruteGlobale,
    valeur: rapport.margeBruteGlobale,
    valeurTexte: eurosEntiers(rapport.margeBruteGlobale),
    complement: `${pourcentage(partSemaine)} du chiffre d'affaires cette semaine`,
    formule:
      "Marge commerciale (ventes de marchandises moins leur coût d'achat net des remises) plus honoraires de dispensation plus prestations.",
    regles,
    confiance: confianceMinimale(regles.map((r) => r.confiance)),
    comparaison: comparer({
      valeur: part,
      reference: REFERENCE_CGP.margeBruteGlobale,
      ...autour(REFERENCE_CGP.margeBruteGlobale, TOLERANCES.ratio),
      formater: pourcentage,
      nom: "la moyenne CGP 2024",
      portee: portee(semaines),
      source: SOURCE_CGP,
      confiance: CONFIANCE_CGP,
    }),
    termeId: "mbg",
  };
}

/** L'EBE vient de la comptabilité : il n'apparaît que si elle est chargée et que l'exercice est assez avancé. */
function expliquerEbe({ rapport, compta }: EntreePedagogie): Explication | null {
  if (!compta || compta.compteDeResultat.chiffreAffaires <= 0) return null;
  const jours = jourDeLAnnee(rapport.fin);
  if (jours < JOURS_MIN_EBE) return null;
  const date = rapport.fin;
  const cotisations = resoudre(COTISATIONS_TITULAIRE, date);
  const point = resoudre(POINT_CONVENTIONNEL, date);
  const { ebe } = compta.compteDeResultat;
  const part = compta.ratios.ebe;
  const regles = [
    regle(
      "L'EBE est calculé avant la rémunération du titulaire, comme les statistiques CGP : marge brute globale moins charges externes, impôts et taxes, personnel et cotisations du titulaire.",
      SOURCE_CGP,
      CONFIANCE_CGP,
    ),
    regle("Les cotisations sociales du titulaire suivent le barème 2026 (CAVP et Urssaf).", cotisations.source, cotisations.confiance),
    regle(`Les salaires suivent la grille conventionnelle (valeur du point : ${nombre(point.valeur, 3)} €).`, point.source, point.confiance),
  ];
  return {
    cle: "ebe",
    libelle: LIBELLES_INDICATEURS.ebe,
    valeur: ebe,
    valeurTexte: eurosEntiers(ebe),
    // Même précision que la comparaison au secteur (deux décimales) : « 10,0 % » puis « 9,99 % » semblaient se contredire.
    complement: `${pourcentage(part, 2)} du chiffre d'affaires, cumul de l'exercice en cours`,
    formule:
      "Marge brute globale moins charges externes (loyer compris), impôts et taxes, frais de personnel et cotisations du titulaire.",
    regles,
    confiance: confianceMinimale(regles.map((r) => r.confiance)),
    comparaison: comparer({
      valeur: part,
      reference: REFERENCE_CGP.ebe,
      ...autour(REFERENCE_CGP.ebe, TOLERANCES.ratio),
      formater: (v) => pourcentage(v, 2),
      nom: "la moyenne CGP 2024",
      portee: "depuis le début de l'exercice",
      source: SOURCE_CGP,
      confiance: CONFIANCE_CGP,
    }),
    contexte: "Cumul depuis le 1er janvier : l'écart avec la moyenne annuelle se réduit au fil de l'exercice.",
    termeId: "ebe",
  };
}

function expliquerTresorerie({ rapport, etat }: EntreePedagogie): Explication {
  const regles = [
    regle(
      `Le tiers payant est encaissé la semaine suivante (crédit clients moyen du CGP : ${REFERENCE_CGP.delaiClientsJours} jours), sauf rejet d'une complémentaire.`,
      SOURCE_CGP,
      CONFIANCE_CGP,
    ),
    regle(
      `Les fournisseurs sont réglés à cinq ou six semaines (crédit fournisseurs moyen du CGP : ${REFERENCE_CGP.delaiFournisseursJours} jours).`,
      SOURCE_CGP,
      CONFIANCE_CGP,
    ),
    regle(
      `Loyer, paie, cotisations, TVA et mensualité du prêt de reprise (${eurosEntiers(etat.pret.mensualite)}) sortent en fin de mois ou quelques semaines après.`,
      SOURCE_MODELE_MOTEUR,
      "N",
    ),
  ];
  const referencePart = partDe(REFERENCE_CGP.tresorerie, REFERENCE_CGP.chiffreAffaires);
  const part = partDe(rapport.tresorerie, etat.chiffreAffaires);
  return {
    cle: "tresorerie",
    libelle: LIBELLES_INDICATEURS.tresorerie,
    valeur: rapport.tresorerie,
    valeurTexte: eurosEntiers(rapport.tresorerie),
    complement: `${pourcentage(part)} du chiffre d'affaires annuel de référence`,
    formule: "Solde du compte bancaire : encaissements (comptoir, tiers payant) moins paiements (fournisseurs, charges, impôts, échéances du prêt).",
    regles,
    confiance: confianceMinimale(regles.map((r) => r.confiance)),
    comparaison: comparer({
      valeur: part,
      reference: referencePart,
      ...autour(referencePart, TOLERANCES.tresorerie),
      formater: pourcentage,
      nom: "la moyenne CGP 2024",
      referenceTexte: `${pourcentage(referencePart)} du chiffre d'affaires`,
      source: SOURCE_CGP,
      confiance: CONFIANCE_CGP,
    }),
    contexte: "La trésorerie varie beaucoup d'une semaine à l'autre : elle chute en fin de mois et remonte avec les encaissements.",
    termeId: "bfr",
  };
}

function expliquerJoursDeStock({ rapport, etat }: EntreePedagogie): Explication {
  const regles = [
    regle(
      `Une officine moyenne garde ${REFERENCE_CGP.joursDeStock} jours de stock, soit ${nombre(REFERENCE_CGP.rotationStock, 2)} rotations par an (CGP 2024).`,
      SOURCE_CGP,
      CONFIANCE_CGP,
    ),
    regle(
      `Chaque semaine, tu rachètes ce qui a été vendu et le stock se rapproche d'un quart de l'écart avec ta cible de ${etat.decisions.joursStockCible} jours.`,
      SOURCE_MODELE_MOTEUR,
      "N",
    ),
    regle(`Une démarque de ${taux(HYPOTHESES_MOTEUR.demarqueMensuelle)} du stock est constatée chaque fin de mois.`, SOURCE_MODELE_MOTEUR, "N"),
  ];
  return {
    cle: "joursDeStock",
    libelle: LIBELLES_INDICATEURS.joursDeStock,
    valeur: rapport.joursDeStock,
    valeurTexte: `${Math.round(rapport.joursDeStock)} jours`,
    complement: `Cible : ${etat.decisions.joursStockCible} jours`,
    formule: "Stock à son coût d'achat, divisé par le coût d'achat moyen des marchandises vendues par jour (huit dernières semaines).",
    regles,
    confiance: confianceMinimale(regles.map((r) => r.confiance)),
    comparaison: comparer({
      valeur: rapport.joursDeStock,
      reference: REFERENCE_CGP.joursDeStock,
      ...autour(REFERENCE_CGP.joursDeStock, TOLERANCES.jours),
      formater: (v) => `${Math.round(v)} jours`,
      nom: "la moyenne CGP 2024",
      source: SOURCE_CGP,
      confiance: CONFIANCE_CGP,
    }),
    termeId: "rotation-jours-de-stock",
  };
}

/** Taux de service du moteur pour un stock donné (moteur/semaine.ts), pour l'expliquer au joueur. */
export function tauxDeServiceModele(joursDeStock: number): number {
  const { base, pente, seuilJours, min, max } = HYPOTHESES_MOTEUR.tauxDeService;
  return Math.min(Math.max(1 - base - pente * Math.max(0, seuilJours - joursDeStock), min), max);
}

function expliquerTauxDeService({ rapport }: EntreePedagogie): Explication {
  const { base, pente, seuilJours, min, max } = HYPOTHESES_MOTEUR.tauxDeService;
  const manque = Math.max(0, seuilJours - rapport.joursDeStock);
  const regles = [
    regle(
      `Le taux de service vaut 100 % moins ${taux(base)}, moins ${taux(pente)} par jour de stock manquant sous ${seuilJours} jours, borné entre ${taux(min)} et ${taux(max)}.`,
      SOURCE_MODELE_MOTEUR,
      "N",
    ),
  ];
  return {
    cle: "tauxDeService",
    libelle: LIBELLES_INDICATEURS.tauxDeService,
    valeur: rapport.tauxDeService,
    valeurTexte: pourcentage(rapport.tauxDeService),
    complement: manque > 0 ? `${nombre(manque, 0)} jours de stock sous le seuil de ${seuilJours} jours` : `Stock au-dessus du seuil de ${seuilJours} jours`,
    formule: "Part de la demande servie immédiatement ; ce qui n'est pas servi est une vente perdue.",
    regles,
    confiance: confianceMinimale(regles.map((r) => r.confiance)),
    comparaison: null,
    contexte: "Le dossier de recherche ne donne pas de taux de service sectoriel : aucun verdict n'est possible, c'est une hypothèse de modélisation.",
    termeId: "taux-de-service",
  };
}

function expliquerRemise({ rapport, etat }: EntreePedagogie): Explication {
  const plafond = resoudre(PLAFONDS_REMISES.generique, rapport.fin);
  const reglee = etat.decisions.remiseGeneriques;
  const remise = Math.min(Math.max(reglee, 0), plafond.valeur);
  const milieu = (REMISES_NEGOCIEES.bas + REMISES_NEGOCIEES.haut) / 2;
  const regles = [
    regle(`La remise est plafonnée à ${taux(plafond.valeur)} du prix fabricant HT pour les génériques (LFSS 2026, art. 37).`, plafond.source, plafond.confiance),
    regle(`En pratique, les remises négociées vont de ${taux(REMISES_NEGOCIEES.bas)} à ${taux(REMISES_NEGOCIEES.haut)} (chiffre non recoupé).`, SOURCE_REMISES_NEGOCIEES, "C"),
  ];
  return {
    cle: "remiseGeneriques",
    libelle: LIBELLES_INDICATEURS.remiseGeneriques,
    valeur: remise,
    valeurTexte: pourcentage(remise),
    complement: `Plafond légal : ${taux(plafond.valeur)}`,
    formule: "Moyenne des remises obtenues auprès des laboratoires, en part du prix fabricant HT des génériques, ramenée au plafond légal.",
    regles,
    confiance: confianceMinimale(regles.map((r) => r.confiance)),
    comparaison: comparer({
      valeur: remise,
      reference: milieu,
      bas: REMISES_NEGOCIEES.bas,
      haut: REMISES_NEGOCIEES.haut,
      formater: pourcentage,
      nom: "la fourchette observée",
      proche: "Dans",
      referenceTexte: `${taux(REMISES_NEGOCIEES.bas)} à ${taux(REMISES_NEGOCIEES.haut)}`,
      source: SOURCE_REMISES_NEGOCIEES,
      confiance: "C",
    }),
    contexte: reglee > plafond.valeur ? `Ton réglage (${pourcentage(reglee)}) dépasse le plafond : le moteur applique ${pourcentage(remise)}.` : undefined,
    termeId: "remise-generiques",
  };
}

/** Explications structurées des indicateurs clés de la dernière semaine jouée. */
export function expliquerIndicateurs(entree: EntreePedagogie): Explication[] {
  const ebe = expliquerEbe(entree);
  return [
    expliquerChiffreAffaires(entree),
    expliquerMarge(entree),
    ...(ebe ? [ebe] : []),
    expliquerTresorerie(entree),
    expliquerJoursDeStock(entree),
    expliquerTauxDeService(entree),
    expliquerRemise(entree),
  ];
}

// ── Débrief hebdomadaire ─────────────────────────────────────────────────────

const variation = (actuel: number, precedent: number) => (precedent !== 0 ? (actuel - precedent) / Math.abs(precedent) : 0);

/** Semaine jouée juste avant celle du rapport, d'après l'historique. */
function pointPrecedent(rapport: RapportSemaine, historique: readonly PointHistorique[] | undefined): PointHistorique | null {
  const avant = (historique ?? []).filter((p) => p.debut < rapport.debut);
  return avant.length > 0 ? avant[avant.length - 1] : null;
}

/** Le plus gros mouvement de la semaine : chiffre d'affaires, marge brute globale ou trésorerie, en variation relative. */
export function plusGrosMouvement(rapport: RapportSemaine, precedent: PointHistorique): Mouvement {
  const candidats: Mouvement[] = [
    { cle: "chiffreAffaires", ...sensEtAmplitude(variation(rapport.chiffreAffaires, precedent.chiffreAffaires)) },
    { cle: "margeBruteGlobale", ...sensEtAmplitude(variation(rapport.margeBruteGlobale, precedent.margeBruteGlobale)) },
    // La trésorerie peut passer par zéro : on la rapporte au chiffre d'affaires de la semaine précédente.
    { cle: "tresorerie", ...sensEtAmplitude(partDe(rapport.tresorerie - precedent.tresorerie, precedent.chiffreAffaires)) },
  ];
  return candidats.reduce((meilleur, c) => (c.amplitude > meilleur.amplitude ? c : meilleur));
}

function sensEtAmplitude(v: number): Pick<Mouvement, "sens" | "amplitude"> {
  return { sens: v >= 0 ? "hausse" : "baisse", amplitude: Math.abs(v) };
}

function phraseMouvement(rapport: RapportSemaine, precedent: PointHistorique, mouvement: Mouvement): string {
  const monte = mouvement.sens === "hausse";
  if (mouvement.cle === "chiffreAffaires") {
    const ouvresAvant = joursDeLaSemaine(precedent.debut).filter(estJourOuvre).length;
    const cause =
      ouvresAvant !== rapport.joursOuvres
        ? `La semaine compte ${rapport.joursOuvres} jours d'ouverture contre ${ouvresAvant} la semaine précédente.`
        : "Les jours d'ouverture sont les mêmes : la variation vient de la saisonnalité et de l'aléa de la demande.";
    return `Le plus gros mouvement est le chiffre d'affaires, en ${mouvement.sens} de ${pourcentage(mouvement.amplitude)} (${eurosEntiers(precedent.chiffreAffaires)} puis ${eurosEntiers(rapport.chiffreAffaires)}). ${cause}`;
  }
  if (mouvement.cle === "margeBruteGlobale") {
    const avant = partDe(precedent.margeBruteGlobale, precedent.chiffreAffaires);
    const maintenant = partDe(rapport.margeBruteGlobale, rapport.chiffreAffaires);
    const cause =
      Math.abs(maintenant - avant) < SEUIL_CHANGEMENT_TAUX_MARGE
        ? `Elle suit le chiffre d'affaires : le taux de marge reste proche de ${pourcentage(maintenant)}.`
        : `Le taux de marge passe de ${pourcentage(avant)} à ${pourcentage(maintenant)} : le mélange des ventes a changé (médicaments chers à faible marge, vente libre, honoraires).`;
    return `Le plus gros mouvement est la marge brute globale, en ${mouvement.sens} de ${pourcentage(mouvement.amplitude)} (${eurosEntiers(precedent.margeBruteGlobale)} puis ${eurosEntiers(rapport.margeBruteGlobale)}). ${cause}`;
  }
  const ecart = Math.abs(rapport.tresorerie - precedent.tresorerie);
  const finDeMois = finsDeMoisDansLaSemaine(rapport.debut).length > 0;
  const cause = finDeMois
    ? "La semaine contient une fin de mois : loyer, paie, cotisations et mensualité du prêt sont payés."
    : monte
      ? "Les encaissements (tiers payant, comptoir) ont dépassé les paiements de la semaine."
      : "Les paiements (fournisseurs, charges) ont dépassé les encaissements de la semaine.";
  return `Le plus gros mouvement est la trésorerie, qui ${monte ? "monte" : "baisse"} de ${eurosEntiers(ecart)} (${eurosEntiers(precedent.tresorerie)} puis ${eurosEntiers(rapport.tresorerie)}). ${cause}`;
}

/** Ce qui demande le plus d'attention, du plus grave au plus bénin. */
export type Diagnostic = "decouvert" | "stockBas" | "stockEleve" | "rejet" | "promesse" | "remiseBasse" | "rien";

const remiseAppliquee = ({ rapport, etat }: Pick<EntreePedagogie, "rapport" | "etat">) =>
  Math.min(etat.decisions.remiseGeneriques, resoudre(PLAFONDS_REMISES.generique, rapport.fin).valeur);

/** Diagnostic unique de la semaine, cohérent avec les alertes du moteur : le conseil du débrief et la priorité affichée en viennent. */
export function diagnostiquer({ rapport, etat }: Pick<EntreePedagogie, "rapport" | "etat">): Diagnostic {
  if (rapport.tresorerie < 0) return "decouvert";
  if (rapport.joursDeStock < SEUILS_STOCK.bas) return "stockBas";
  if (rapport.joursDeStock > SEUILS_STOCK.eleve) return "stockEleve";
  if (rapport.alertes.some((a) => a.startsWith("Rejet de factures"))) return "rejet";
  const part = etat.decisions.partDirectGeneriques;
  if (Object.values(etat.fournisseurs).some((f) => f.engagement > 0 && !engagementTenu(part, f.engagement))) return "promesse";
  if (remiseAppliquee({ rapport, etat }) < REMISES_NEGOCIEES.bas) return "remiseBasse";
  return "rien";
}

/** Un conseil unique, tiré du diagnostic de la semaine. */
export function conseil({ rapport, etat }: Pick<EntreePedagogie, "rapport" | "etat">): string {
  switch (diagnostiquer({ rapport, etat })) {
    case "decouvert":
      return "Conseil : la trésorerie est négative. Baisse le stock visé dans l'onglet Décider et garde de la marge avant les prochaines échéances.";
    case "stockBas":
      return `Conseil : le stock est bas (${Math.round(rapport.joursDeStock)} jours) et le taux de service tombe à ${pourcentage(rapport.tauxDeService)}. Remonte le stock visé dans l'onglet Décider, en surveillant la trésorerie.`;
    case "stockEleve":
      return `Conseil : ton stock couvre ${Math.round(rapport.joursDeStock)} jours, bien au-dessus de la moyenne CGP de ${REFERENCE_CGP.joursDeStock} jours. Baisse le stock visé dans l'onglet Décider pour libérer de la trésorerie.`;
    case "rejet":
      return "Conseil : des factures rejetées retardent de cinq semaines le paiement des complémentaires. Garde de la trésorerie d'avance pour les prochaines échéances.";
    case "promesse":
      return "Conseil : ta part d'achat direct ne tient plus une promesse faite à un laboratoire. Relève-la dans l'onglet Décider avant le bilan annuel, sinon sa remise baissera.";
    case "remiseBasse":
      return `Conseil : ta remise sur les génériques (${pourcentage(remiseAppliquee({ rapport, etat }))}) est sous la fourchette observée de ${taux(REMISES_NEGOCIEES.bas)} à ${taux(REMISES_NEGOCIEES.haut)}. Ouvre l'onglet Décider pour renégocier avec un laboratoire.`;
    case "rien":
      return "Conseil : rien d'urgent cette semaine. Poursuis en surveillant la trésorerie et les jours de stock.";
  }
}

/** Débrief court (3 à 5 phrases) de la dernière semaine, écrit par modèles de texte. */
export function debriefHebdomadaire(entree: EntreePedagogie): Debrief {
  const { rapport, historique } = entree;
  const precedent = pointPrecedent(rapport, historique);
  const mouvement = precedent ? plusGrosMouvement(rapport, precedent) : null;
  const marge = expliquerMarge(entree);

  const phrases = [
    `Du ${dateCourte(rapport.debut)} au ${dateCourte(rapport.fin)}, le chiffre d'affaires est de ${eurosEntiers(rapport.chiffreAffaires)} sur ${rapport.joursOuvres} jours d'ouverture, avec une marge brute globale de ${eurosEntiers(rapport.margeBruteGlobale)} (${pourcentage(partDe(rapport.margeBruteGlobale, rapport.chiffreAffaires))} du chiffre d'affaires).`,
    precedent && mouvement
      ? phraseMouvement(rapport, precedent, mouvement)
      : "C'est la première semaine jouée : il n'y a pas encore de semaine précédente pour mesurer un mouvement.",
  ];
  if (rapport.reformes.length > 0) {
    phrases.push(`Une réforme entre en vigueur : ${rapport.reformes.map((r) => r.titre).join(" ; ")}.`);
  }
  const c = marge.comparaison;
  if (c) {
    phrases.push(
      `La marge brute globale est ${c.positionTexte.toLowerCase()} ${c.nom} (${c.referenceTexte}), à ${c.valeurTexte} ${c.portee}.`,
    );
  }
  phrases.push(conseil(entree));

  return { titre: `Débrief du ${dateCourte(rapport.debut)} au ${dateCourte(rapport.fin)}`, phrases, mouvement };
}
