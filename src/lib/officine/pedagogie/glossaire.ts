// Glossaire pédagogique du module Officine : les notions du métier et de la
// comptabilité d'officine, en français clair, avec « pourquoi c'est important »,
// la source de la définition et son niveau de confiance (A/B/C/N, comme le reste
// du module). Aucun chiffre n'est écrit ici à la main : ils viennent des règles
// datées (regles/donnees.ts), du référentiel CGP (scenarios/cgp.ts) et des
// conditions par défaut du moteur, ou sont cités avec leur source dans le texte.
// La confiance affichée est celle de la source principale de l'entrée.
// Module neutre (ni "use server" ni "use client").

import { eurosEntiers, euros } from "../format";
import { DELAI_ENTRE_NEGOCIATIONS, PENALITE_SANCTION, RELATION_SANCTION, REMISE_PLANCHER, TOLERANCE_ENGAGEMENT } from "../moteur/fournisseurs";
import { CONDITIONS_DEFAUT } from "../moteur/prix";
import {
  BAREME_MARGE_OFFICINE,
  HONORAIRES_HT,
  IMPOT_SOCIETES,
  MARGE_GROSSISTE,
  PLAFONDS_REMISES,
} from "../regles/donnees";
import { REFORMES } from "../regles/reformes";
import type { Confiance, Source } from "../regles/types";
import {
  COMPOSITION_CA,
  CONFIANCE_CGP,
  MULTIPLES_EBE,
  REFERENCE_CGP,
  SOURCE_CGP,
  TRANCHES_MBG,
} from "../scenarios/cgp";

/** Indicateurs clés du jeu auxquels une notion peut renvoyer. */
export type CleIndicateur =
  | "chiffreAffaires"
  | "margeBruteGlobale"
  | "ebe"
  | "tresorerie"
  | "joursDeStock"
  | "tauxDeService"
  | "remiseGeneriques";

export type TermeGlossaire = {
  id: string;
  terme: string;
  sigle?: string;
  /** Définition courte, en français clair. */
  definition: string;
  /** Pourquoi c'est important pour l'officine, avec les chiffres du jeu. */
  pourquoi: string;
  /** Chiffre du jeu auquel la notion se rattache. */
  indicateur?: CleIndicateur;
  source: Source;
  confiance: Confiance;
  /** Précision de modélisation ou limite de la source. */
  note?: string;
};

/**
 * Hypothèses du moteur (moteur/semaine.ts) reprises pour les expliquer au joueur. Un test compare
 * ces valeurs au code du moteur, pour qu'elles ne dérivent pas.
 */
export const HYPOTHESES_MOTEUR = {
  tauxDeService: { base: 0.005, pente: 0.004, seuilJours: 40, min: 0.8, max: 0.995 },
  demarqueMensuelle: 0.003,
} as const;

/** Ce que signifie chaque niveau de confiance, en une phrase (légende de la recherche et de regles/types.ts). */
export const LIBELLES_CONFIANCE: Record<Confiance, string> = {
  A: "Source officielle lue directement (ameli, Légifrance, BDPM).",
  B: "Source sectorielle fiable, ou source officielle seulement citée par un tiers.",
  C: "Blog ou chiffre isolé, à recouper.",
  N: "Non sourcé : connaissance générale ou hypothèse de modélisation.",
};

/**
 * Niveau de confiance dit en mots clairs (pastille des règles, des sources et des notions) : la lettre A/B/C/N seule
 * obligeait à aller lire une légende éloignée. La phrase complète reste dans `LIBELLES_CONFIANCE`.
 */
export const NIVEAUX_CONFIANCE: Record<Confiance, string> = {
  A: "Source officielle",
  B: "Source fiable",
  C: "À recouper",
  N: "Hypothèse du jeu",
};

/** Rémunération sur objectifs de santé publique : plafond par indicateur de stabilité du générique (recherche §1.3). */
const ROSP_PLAFOND_PAR_INDICATEUR = 40000;
/** Remises génériques réellement négociées : fourchette observée (recherche §1.5, confiance C, non recoupée). */
export const REMISES_NEGOCIEES = { bas: 0.25, haut: 0.3 } as const;

const SOURCE_GENERALE: Source = {
  libelle: "Connaissance générale du métier et de la comptabilité, non sourcée dans le dossier de recherche (hypothèse de modélisation)",
};
export const SOURCE_MODELE_MOTEUR: Source = {
  libelle: "Modèle de la simulation du jeu, hypothèse non sourcée",
};
export const SOURCE_REMISES_NEGOCIEES: Source = {
  libelle: "Dossier de recherche Officine §1.5 : remises génériques négociées de 25 à 30 % en moyenne (non recoupé)",
};

// ── Mises en forme locales ───────────────────────────────────────────────────

/** 0,055 → « 5,5 % » ; 0,4 → « 40 % » (sans décimale inutile). */
export function taux(part: number): string {
  return `${Number((part * 100).toFixed(2)).toString().replace(".", ",")} %`;
}

const nombre = (valeur: number): string => valeur.toString().replace(".", ",");

const regleCourante = <T>(regles: readonly { valeur: T; source: Source; confiance: Confiance }[]) => regles[regles.length - 1];

// ── Valeurs dérivées des règles ──────────────────────────────────────────────

const MDL = regleCourante(BAREME_MARGE_OFFICINE);
const [t1, t2, t3, t4] = MDL.valeur;
const texteMdl =
  `${taux(t1.taux)} jusqu'à ${euros(t1.jusqua ?? 0)}, ${taux(t2.taux)} de ${euros(t2.de)} à ${euros(t2.jusqua ?? 0)}, ` +
  `${taux(t3.taux)} de ${euros(t3.de)} à ${euros(t3.jusqua ?? 0)}, ${taux(t4.taux)} de ${euros(t4.de)} à ${euros(t4.jusqua ?? 0)}, puis 0 % au-delà`;

const HB = regleCourante(HONORAIRES_HT.HB);
const HDR = regleCourante(HONORAIRES_HT.HDR);
const HDA = regleCourante(HONORAIRES_HT.HDA);

const plafondGenerique = regleCourante(PLAFONDS_REMISES.generique);
const plafondBiosimilaire = regleCourante(PLAFONDS_REMISES.biosimilaire);
const plafondAutres = regleCourante(PLAFONDS_REMISES.autre_remboursable);

const grossisteAvant = MARGE_GROSSISTE[0].valeur;
const grossisteApres = regleCourante(MARGE_GROSSISTE);

const IS = regleCourante(IMPOT_SOCIETES);
const REFORME_GROSSISTE = REFORMES.find((r) => r.id === "marge-grossiste-2027");

const mbgTaux = TRANCHES_MBG.map((t) => t.taux);
const multiplesEbe = MULTIPLES_EBE.map((m) => m.multiple);

const { tauxDeService: service, demarqueMensuelle } = HYPOTHESES_MOTEUR;

export const GLOSSAIRE: readonly TermeGlossaire[] = [
  {
    id: "tfr",
    terme: "Tarif forfaitaire de responsabilité",
    sigle: "TFR",
    definition:
      "Prix de référence fixé pour un groupe de médicaments équivalents (un princeps et ses génériques). L'Assurance maladie rembourse sur cette base : si le médicament délivré coûte plus cher, le surplus reste à la charge du patient.",
    pourquoi: `Les spécialités sous TFR comptent parmi les produits dont la remise obtenue par l'officine peut atteindre ${taux(plafondGenerique.valeur)} du prix fabricant HT : elles pèsent donc directement sur la marge.`,
    indicateur: "remiseGeneriques",
    source: plafondGenerique.source,
    confiance: plafondGenerique.confiance,
    note: "La loi range les spécialités sous TFR avec les génériques pour le plafond de remise ; la définition du TFR est de connaissance générale.",
  },
  {
    id: "mdl",
    terme: "Marge dégressive lissée",
    sigle: "MDL",
    definition: `Barème qui fixe la marge de l'officine sur chaque boîte remboursable. Il s'applique par tranche du prix fabricant HT : ${texteMdl}.`,
    pourquoi: `C'est la base de la rémunération réglementée du remboursable. Les médicaments chers (prix fabricant au-dessus de ${euros(t3.jusqua ?? 0)}) ne rapportent que ${taux(t4.taux)} : quand ils progressent dans les ventes, le taux de marge brute globale baisse.`,
    indicateur: "margeBruteGlobale",
    source: MDL.source,
    confiance: MDL.confiance,
  },
  {
    id: "honoraires-dispensation",
    terme: "Honoraires de dispensation",
    definition: `Rémunération fixe de l'acte de dispensation, indépendante du prix du médicament : ${euros(HB.valeur)} HT par boîte, plus des honoraires à l'ordonnance (${euros(HDR.valeur)} HT pour une ordonnance simple, ${euros(HDA.valeur)} HT pour un enfant de moins de 3 ans ou un patient de plus de 70 ans).`,
    pourquoi: `Ils ne baissent pas quand le prix d'une boîte baisse : ils stabilisent la marge. Selon le CGP 2024, les honoraires de dispensation représentent ${taux(COMPOSITION_CA.honorairesDispensation)} du chiffre d'affaires d'une officine moyenne.`,
    indicateur: "chiffreAffaires",
    source: HONORAIRES_HT.HDR[0].source,
    confiance: HONORAIRES_HT.HDR[0].confiance,
    note: `Le montant par boîte (${euros(HB.valeur)} HT) est vérifié sur la base publique des médicaments (BDPM).`,
  },
  {
    id: "rosp",
    terme: "Rémunération sur objectifs de santé publique",
    sigle: "ROSP",
    definition:
      "Prime annuelle versée par l'Assurance maladie quand l'officine atteint des objectifs fixés par la convention, par exemple la stabilité de la délivrance d'un même générique pour un patient.",
    pourquoi: `Jusqu'à ${eurosEntiers(ROSP_PLAFOND_PAR_INDICATEUR)} par indicateur de stabilité du générique, avec une pénalité de 20 % en cas de recours excessif au motif « urgence ». Cette prime n'est pas simulée dans cette version du jeu : elle n'entre pas dans tes chiffres.`,
    source: {
      libelle: "Convention pharmaceutique de 2022 (Légifrance), citée dans le dossier de recherche Officine §1.3",
      url: "https://www.legifrance.gouv.fr/",
    },
    confiance: "B",
  },
  {
    id: "bfr",
    terme: "Besoin en fonds de roulement",
    sigle: "BFR",
    definition:
      "Argent immobilisé par le cycle d'exploitation : le stock plus les créances (tiers payant) moins les dettes fournisseurs. S'il est positif, il faut le financer ; s'il est négatif, l'activité s'autofinance.",
    pourquoi: `Une officine moyenne a ${REFERENCE_CGP.joursDeStock} jours de stock, encaisse le tiers payant en ${REFERENCE_CGP.delaiClientsJours} jours et règle ses fournisseurs à ${REFERENCE_CGP.delaiFournisseursJours} jours (CGP 2024). Un stock trop gros ou un paiement qui traîne creuse le BFR et consomme la trésorerie.`,
    indicateur: "tresorerie",
    source: SOURCE_CGP,
    confiance: CONFIANCE_CGP,
    note: "La définition du BFR est de connaissance générale ; les délais viennent du CGP.",
  },
  {
    id: "ebe",
    terme: "Excédent brut d'exploitation",
    sigle: "EBE",
    definition:
      "Ce qui reste de la marge brute globale après les charges externes (loyer compris), les impôts et taxes, le personnel et les cotisations du titulaire, avant la rémunération du titulaire, les amortissements et les intérêts d'emprunt.",
    pourquoi: `Il mesure la rentabilité de l'exploitation, indépendamment du financement : ${taux(REFERENCE_CGP.ebe)} du chiffre d'affaires en moyenne (CGP 2024). C'est aussi la base du prix de vente d'une officine, de ${nombre(Math.min(...multiplesEbe))} à ${nombre(Math.max(...multiplesEbe))} fois l'EBE selon la taille.`,
    indicateur: "ebe",
    source: SOURCE_CGP,
    confiance: CONFIANCE_CGP,
  },
  {
    id: "mbg",
    terme: "Marge brute globale",
    sigle: "MBG",
    definition:
      "Marge commerciale (ventes de marchandises moins leur coût d'achat) plus les honoraires de dispensation et les autres prestations. C'est la richesse créée par l'officine avant ses charges.",
    pourquoi: `Moyenne CGP 2024 : ${taux(REFERENCE_CGP.margeBruteGlobale)} du chiffre d'affaires, de ${taux(Math.min(...mbgTaux))} à ${taux(Math.max(...mbgTaux))} selon la tranche de chiffre d'affaires. Elle baisse quand les médicaments chers, à faible marge, gagnent du poids.`,
    indicateur: "margeBruteGlobale",
    source: SOURCE_CGP,
    confiance: CONFIANCE_CGP,
  },
  {
    id: "tiers-payant",
    terme: "Tiers payant",
    definition:
      "Le patient n'avance pas l'argent : l'officine facture l'Assurance maladie (régime obligatoire) et la complémentaire, qui la remboursent avec un délai.",
    pourquoi: `Crédit clients moyen de ${REFERENCE_CGP.delaiClientsJours} jours (CGP 2024). Dans le jeu, ces créances sont encaissées la semaine suivante, mais un rejet de facture par une complémentaire repousse son paiement de cinq semaines. Elles apparaissent dans « À encaisser » et pèsent sur la trésorerie.`,
    indicateur: "tresorerie",
    source: SOURCE_CGP,
    confiance: CONFIANCE_CGP,
    note: "Les rejets et retards de paiement sont signalés par le dossier de recherche §8 (confiance B).",
  },
  {
    id: "remise-generiques",
    terme: "Remise sur les génériques",
    definition:
      "Réduction accordée par le laboratoire sur le prix fabricant HT des génériques. Elle se négocie et vient en déduction du coût d'achat (compte « remises obtenues »).",
    pourquoi: `Par défaut, ${taux(CONDITIONS_DEFAUT.remiseGeneriques)} dans le jeu ; ${taux(REMISES_NEGOCIEES.bas)} à ${taux(REMISES_NEGOCIEES.haut)} observés en pratique. Le plafond légal est de ${taux(plafondGenerique.valeur)}. Chaque point de remise gagné sur le prix fabricant est de la marge directe.`,
    indicateur: "remiseGeneriques",
    source: SOURCE_REMISES_NEGOCIEES,
    confiance: "C",
    note: "Le chiffre de 25 à 30 % n'est pas recoupé ; le plafond légal, lui, est de confiance B.",
  },
  {
    id: "achat-direct",
    terme: "Achat direct",
    definition:
      "Commande passée directement au laboratoire plutôt qu'au grossiste-répartiteur. L'officine obtient de meilleures remises et garde la marge que le grossiste aurait prise, mais elle gère davantage de commandes.",
    pourquoi: `Au départ, ${taux(CONDITIONS_DEFAUT.partDirectGeneriques)} des génériques sont achetés en direct. Pour ces boîtes, l'officine garde la marge du grossiste (${taux(grossisteApres.valeur.taux)} du prix fabricant) : une baisse de cette marge, comme la réforme du 20 janvier 2027, est supportée par l'officine.`,
    indicateur: "remiseGeneriques",
    source: REFORME_GROSSISTE?.source ?? grossisteApres.source,
    confiance: REFORME_GROSSISTE?.confiance ?? grossisteApres.confiance,
  },
  {
    id: "grossiste-repartiteur",
    terme: "Grossiste-répartiteur",
    definition:
      "Intermédiaire qui stocke les médicaments de tous les laboratoires et livre l'officine plusieurs fois par jour. Sa marge est réglementée.",
    pourquoi: `Marge de ${taux(grossisteApres.valeur.taux)} du prix fabricant HT, avec un minimum par boîte (${euros(grossisteAvant.margeMin)} avant le 20 janvier 2027, ${euros(grossisteApres.valeur.margeMin)} ensuite) et un plafond de ${euros(grossisteApres.valeur.margeMax)}. Sur les médicaments à bas prix, ce minimum fait toute la différence.`,
    indicateur: "margeBruteGlobale",
    source: grossisteApres.source,
    confiance: grossisteApres.confiance,
    note: "Avant le 20 janvier 2027, le taux et le plafond sont de confiance C (déduits des prix de la BDPM).",
  },
  {
    id: "plafond-remise",
    terme: "Plafond de remise",
    definition:
      "Limite légale de la remise qu'un laboratoire ou un grossiste peut accorder, exprimée en part du prix fabricant HT, par année civile, par ligne de produits et par officine.",
    pourquoi: `${taux(plafondGenerique.valeur)} pour les génériques, ${taux(plafondBiosimilaire.valeur)} pour les biosimilaires, ${taux(plafondAutres.valeur)} pour les autres remboursables. Le jeu ramène toute remise négociée à ce plafond.`,
    indicateur: "remiseGeneriques",
    source: plafondGenerique.source,
    confiance: plafondGenerique.confiance,
  },
  {
    id: "engagement-volume",
    terme: "Engagement de volume",
    definition:
      "Promesse faite à un laboratoire de lui acheter en direct une part donnée de tes génériques, en échange d'une meilleure remise. Le laboratoire la vérifie une fois par an.",
    pourquoi: `Dans le jeu, l'engagement est tenu si ta part d'achat direct n'est pas plus de ${Math.round(TOLERANCE_ENGAGEMENT * 100)} points sous ta promesse. Sinon, au bilan annuel, la remise retombe à celle que le laboratoire accorde pour ta part réelle, moins ${Math.round(PENALITE_SANCTION * 100)} points (jamais sous ${taux(REMISE_PLANCHER)}), la relation perd ${RELATION_SANCTION} points et le laboratoire refuse de renégocier pendant ${DELAI_ENTRE_NEGOCIATIONS} semaines. Dans tous les cas, la remise perçue en trop les semaines où tu étais à plus de ${Math.round(TOLERANCE_ENGAGEMENT * 100)} points sous ta promesse t'est refacturée au bilan, même si tu la tiens de nouveau. Promettre plus que ce que tu tiens ne rapporte donc rien.`,
    indicateur: "remiseGeneriques",
    source: SOURCE_MODELE_MOTEUR,
    confiance: "N",
    note: "Règle de jeu (moteur/fournisseurs.ts) : les contrats réels varient d'un laboratoire à l'autre.",
  },
  {
    id: "taux-de-service",
    terme: "Taux de service",
    definition:
      "Part de la demande que l'officine peut servir tout de suite avec son stock. Quand un produit manque, la vente est perdue.",
    pourquoi: `Dans le jeu, le taux de service vaut 100 % moins ${taux(service.base)}, moins ${taux(service.pente)} par jour de stock manquant sous ${service.seuilJours} jours, borné entre ${taux(service.min)} et ${taux(service.max)}. Un stock trop bas fait perdre du chiffre d'affaires ; un stock trop haut immobilise de la trésorerie.`,
    indicateur: "tauxDeService",
    source: SOURCE_MODELE_MOTEUR,
    confiance: "N",
  },
  {
    id: "rotation-jours-de-stock",
    terme: "Rotation et jours de stock",
    definition:
      "Les jours de stock indiquent combien de jours de ventes, au prix d'achat, le stock représente. La rotation est le nombre de fois par an que le stock se renouvelle (365 divisé par les jours de stock).",
    pourquoi: `CGP 2024 : ${nombre(REFERENCE_CGP.rotationStock)} rotations par an, soit ${REFERENCE_CGP.joursDeStock} jours, et un stock de ${taux(REFERENCE_CGP.stockPartCa)} du chiffre d'affaires (en hausse à cause des ruptures).`,
    indicateur: "joursDeStock",
    source: SOURCE_CGP,
    confiance: CONFIANCE_CGP,
  },
  {
    id: "demarque",
    terme: "Démarque",
    definition:
      "Perte de valeur du stock sans vente : péremption, casse, vol, erreurs de gestion. Elle se constate à l'inventaire et réduit la marge.",
    pourquoi: `Dans le jeu, une démarque de ${taux(demarqueMensuelle)} de la valeur du stock est constatée chaque fin de mois. Un stock élevé coûte donc aussi en démarque.`,
    indicateur: "joursDeStock",
    source: SOURCE_MODELE_MOTEUR,
    confiance: "N",
    note: "Hypothèse de modélisation : le dossier de recherche ne donne pas de taux de démarque.",
  },
  {
    id: "fonds-de-roulement",
    terme: "Fonds de roulement",
    definition:
      "Ressources stables (capitaux propres, emprunts) moins les emplois stables (fonds de commerce, agencement, matériel) : ce qui reste pour financer le cycle d'exploitation.",
    pourquoi: `S'il couvre le besoin en fonds de roulement, la trésorerie est positive ; sinon l'officine dépend du découvert. CGP 2024 : ${eurosEntiers(REFERENCE_CGP.fondsDeRoulement)} en moyenne et ${eurosEntiers(REFERENCE_CGP.tresorerie)} de trésorerie pour une officine de ${eurosEntiers(REFERENCE_CGP.chiffreAffaires)} de chiffre d'affaires.`,
    indicateur: "tresorerie",
    source: SOURCE_CGP,
    confiance: CONFIANCE_CGP,
  },
  {
    id: "caf",
    terme: "Capacité d'autofinancement",
    sigle: "CAF",
    definition:
      "Argent que l'activité dégage réellement : le résultat net plus les amortissements, qui sont une charge comptable sans sortie d'argent. Elle sert à rembourser les emprunts, investir et rémunérer.",
    pourquoi:
      "Le prêt de reprise se rembourse avec la CAF, pas avec le bénéfice affiché. Une officine peut être rentable sur le papier et manquer de trésorerie si sa CAF ne couvre pas les échéances.",
    indicateur: "ebe",
    source: SOURCE_GENERALE,
    confiance: "N",
  },
  {
    id: "is",
    terme: "Impôt sur les sociétés",
    sigle: "IS",
    definition: `Impôt sur le bénéfice d'une officine exploitée en société. Taux réduit de ${taux(IS.valeur.tauxReduit)} jusqu'à ${euros(IS.valeur.seuilTauxReduit)} de bénéfice, puis ${taux(IS.valeur.tauxNormal)} au-delà (régime des PME).`,
    pourquoi:
      "Il est calculé à la clôture de l'exercice, le 31 décembre, et réglé douze semaines plus tard dans le jeu. Il ne concerne que les officines exploitées en société, majoritaires dans l'échantillon du CGP.",
    source: IS.source,
    confiance: IS.confiance,
    note: "Régime PME : chiffre d'affaires inférieur à 10 M€ et capital détenu par des personnes physiques.",
  },
];

// ── Consultation ─────────────────────────────────────────────────────────────

/** Minuscules sans accents, pour comparer sans se soucier de la saisie. */
export function normaliser(texte: string): string {
  return texte
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase()
    .trim();
}

export function trouverTerme(id: string): TermeGlossaire | undefined {
  return GLOSSAIRE.find((t) => t.id === id);
}

/** Glossaire par ordre alphabétique du terme. */
export function glossaireTrie(): TermeGlossaire[] {
  return [...GLOSSAIRE].sort((a, b) => a.terme.localeCompare(b.terme, "fr"));
}

/** Petits mots ignorés par la recherche (« fond de roulement » cherche « fond » et « roulement »). */
const MOTS_VIDES = new Set(["de", "du", "des", "d", "la", "le", "les", "l", "en", "et", "a", "au", "aux", "un", "une", "sur"]);

/** Forme de base d'un mot pour la recherche : pluriel en « s » ou « x » retiré (« fonds » et « fond » se rejoignent). */
const racine = (mot: string) => (mot.length > 3 && /[sx]$/.test(mot) ? mot.slice(0, -1) : mot);

/** Mots d'un texte, normalisés et ramenés à leur racine. */
const mots = (texte: string) => normaliser(texte).split(/[^a-z0-9]+/).filter(Boolean).map(racine);

/** Chaque mot de la requête commence un mot du texte (saisie en cours comprise : « marg » trouve « marge »). */
const couvre = (requete: readonly string[], texte: readonly string[]) => requete.every((q) => texte.some((m) => m.startsWith(q)));

/**
 * Termes dont le nom, le sigle ou la définition contiennent chaque mot de la requête (accents, casse, petits mots et
 * pluriels ignorés). Requête vide : tout, par ordre alphabétique. Sinon, par pertinence : sigle exact, nom qui commence
 * par la requête, nom qui la contient, puis définition seule ; ordre alphabétique à égalité.
 * Quand aucun terme ne répond ainsi (« trésorerie » est un chiffre central du jeu mais pas un terme du glossaire),
 * on cherche dans le « pourquoi » et la note : les notions qui en parlent s'affichent au lieu d'un vide.
 */
export function rechercherTermes(requete: string): TermeGlossaire[] {
  return rechercherNotions(requete).termes;
}

/** Comme `rechercherTermes`, en disant si les termes viennent du repli (notions qui parlent de la requête sans la nommer). */
export function rechercherNotions(requete: string): { termes: TermeGlossaire[]; parContexte: boolean } {
  const tous = glossaireTrie();
  const brute = mots(requete);
  if (brute.length === 0) return { termes: tous, parContexte: false };
  const significatifs = brute.filter((m) => !MOTS_VIDES.has(m));
  const q = significatifs.length > 0 ? significatifs : brute;
  const rang = (t: TermeGlossaire): number | null => {
    const nom = mots(t.terme);
    if (t.sigle && mots(t.sigle).join(" ") === brute.join(" ")) return 0;
    if (couvre(q, [...nom, ...mots(t.sigle ?? "")])) return nom[0]?.startsWith(q[0]) ? 1 : 2;
    if (couvre(q, mots(`${t.terme} ${t.sigle ?? ""} ${t.definition}`))) return 3;
    return null;
  };
  const directs = tous.flatMap((t) => {
    const r = rang(t);
    return r === null ? [] : [{ t, r }];
  });
  // Tri stable : à rang égal, l'ordre alphabétique de `tous` est gardé.
  if (directs.length > 0) return { termes: directs.sort((a, b) => a.r - b.r).map(({ t }) => t), parContexte: false };
  return { termes: tous.filter((t) => couvre(q, mots(`${t.pourquoi} ${t.note ?? ""}`))), parContexte: true };
}
