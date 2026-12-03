// Fournisseurs et négociation (jalon 6). Trois laboratoires génériqueurs fictifs
// livrent en direct ; la remise de chacun dépend de sa fermeté, de la relation
// construite avec lui et de l'engagement de volume que le joueur propose.
// Tout est déterministe : même graine, même semaine, même proposition = même
// résultat. Le texte vient de modèles (pas d'IA en v1) et ne change jamais un chiffre.
// Module neutre (ni "use server" ni "use client").

import { flux } from "../alea";
import type { DateISO } from "../calendrier";
import { PLAFONDS_REMISES } from "../regles/donnees";
import { valeurA } from "../regles/resoudre";
import type { EtatOfficine } from "./etat";

export type Laboratoire = {
  id: string;
  nom: string;
  /** Résumé de la personnalité, affiché au joueur. */
  profil: string;
  /** Part des achats directs de génériques passant par ce laboratoire (la somme fait 1). */
  part: number;
  /** 0 à 1 : plus c'est haut, moins il cède. */
  fermete: number;
  /** 0 à 1 : sensibilité à l'engagement de volume. */
  appetenceVolume: number;
};

export const LABORATOIRES: readonly Laboratoire[] = [
  { id: "generika", nom: "Générika Santé", profil: "Grand génériqueur, très ferme sur les prix mais attaché aux gros volumes.", part: 0.45, fermete: 0.6, appetenceVolume: 0.9 },
  { id: "pharmedis", nom: "Pharmédis Labs", profil: "Acteur moyen, équilibré : récompense la fidélité et le sérieux.", part: 0.33, fermete: 0.5, appetenceVolume: 0.8 },
  { id: "biopharm", nom: "Biopharm Génériques", profil: "Petit laboratoire en croissance, prêt à céder pour gagner des parts de marché.", part: 0.22, fermete: 0.42, appetenceVolume: 0.7 },
];

export type EtatFournisseur = {
  /** 0 à 100. */
  relation: number;
  /** Remise actuelle sur le prix fabricant hors taxes. */
  remise: number;
  /** Part d'achat direct promise lors de la dernière négociation acceptée. */
  engagement: number;
  /** Semaine de la dernière négociation acceptée, ou null. */
  derniereNegociation: number | null;
};

export const DELAI_ENTRE_NEGOCIATIONS = 13;
/** Plancher de la remise : ni une proposition ni la sanction ne descendent en dessous. */
export const REMISE_PLANCHER = 0.2;
const RELATION_DEPART = 50;

export function fournisseursInitiaux(remise: number): Record<string, EtatFournisseur> {
  return Object.fromEntries(
    LABORATOIRES.map((l) => [l.id, { relation: RELATION_DEPART, remise, engagement: 0, derniereNegociation: null } satisfies EtatFournisseur]),
  );
}

/** Remise moyenne sur les génériques, pondérée par la part de chaque laboratoire. */
export function remiseMoyenne(fournisseurs: Record<string, EtatFournisseur>): number {
  return LABORATOIRES.reduce((s, l) => s + l.part * (fournisseurs[l.id]?.remise ?? 0), 0);
}

export type ResultatNegociation = {
  laboId: string;
  engagement: number;
  /** Remise que le laboratoire accepte d'accorder. */
  remiseProposee: number;
  remiseActuelle: number;
  /** Vrai si le plafond légal a limité la remise. */
  plafonne: boolean;
  plafondLegal: number;
  texte: string;
};

const borner = (v: number, min: number, max: number) => Math.min(Math.max(v, min), max);
const pct = (v: number) => `${(v * 100).toFixed(1).replace(".", ",")} %`;

/**
 * Calcule ce que le laboratoire propose pour un engagement donné (part des
 * achats de génériques que le joueur promet de passer en direct, 0 à 1).
 * Levier du joueur = engagement pondéré par l'appétence du laboratoire + relation ;
 * on le compare à la fermeté, puis on ajoute un peu de hasard à graine.
 */
export function proposer(etat: EtatOfficine, laboId: string, engagement: number, date: DateISO): ResultatNegociation {
  const labo = LABORATOIRES.find((l) => l.id === laboId);
  const courant = etat.fournisseurs[laboId];
  if (!labo || !courant) throw new RangeError("Laboratoire inconnu");
  if (!Number.isFinite(engagement) || engagement < 0 || engagement > 1) throw new RangeError("Engagement hors limites (0 à 1)");

  const levier = 0.55 * engagement * labo.appetenceVolume + 0.45 * (courant.relation / 100);
  const score = levier / labo.fermete;
  const bruit = borner(flux(etat.graine, "negoce", laboId, etat.semaine, Math.round(engagement * 100)).normale(0, 0.008), -0.016, 0.016);
  const brute = REMISE_PLANCHER + 0.12 * score + bruit;
  const plafondLegal = valeurA(PLAFONDS_REMISES.generique, date);
  const remiseProposee = Math.round(borner(brute, REMISE_PLANCHER, plafondLegal) * 1000) / 1000;
  const plafonne = brute > plafondLegal;

  let texte: string;
  if (plafonne) {
    texte = `${labo.nom} irait plus loin, mais la loi plafonne la remise sur les génériques à ${pct(plafondLegal)}.`;
  } else if (remiseProposee > courant.remise + 0.0005) {
    texte = `${labo.nom} propose ${pct(remiseProposee)} contre ${pct(courant.remise)} aujourd'hui, en échange de votre engagement.`;
  } else if (remiseProposee < courant.remise - 0.0005) {
    texte = `${labo.nom} ne ferait que ${pct(remiseProposee)}, moins que vos conditions actuelles (${pct(courant.remise)}). Mieux vaut ne pas accepter.`;
  } else {
    texte = `${labo.nom} maintient ${pct(courant.remise)} : cet engagement ne change rien pour lui.`;
  }
  return { laboId, engagement, remiseProposee, remiseActuelle: courant.remise, plafonne, plafondLegal, texte };
}

/** Prochaine semaine de jeu où ce laboratoire accepte de renégocier (null si c'est possible maintenant). */
export function prochaineNegociation(etat: EtatOfficine, laboId: string): number | null {
  const derniere = etat.fournisseurs[laboId]?.derniereNegociation ?? null;
  if (derniere === null) return null;
  const prochaine = derniere + DELAI_ENTRE_NEGOCIATIONS;
  return etat.semaine >= prochaine ? null : prochaine;
}

/** Accepte la proposition : remise et engagement mis à jour, relation améliorée. Retourne un nouvel état. */
export function accepter(etat: EtatOfficine, proposition: ResultatNegociation): EtatOfficine {
  if (prochaineNegociation(etat, proposition.laboId) !== null) throw new RangeError("Ce laboratoire n'accepte pas de renégocier si tôt");
  const courant = etat.fournisseurs[proposition.laboId];
  const fournisseurs = {
    ...etat.fournisseurs,
    [proposition.laboId]: {
      ...courant,
      remise: proposition.remiseProposee,
      engagement: proposition.engagement,
      relation: borner(courant.relation + 3, 0, 100),
      derniereNegociation: etat.semaine,
    },
  };
  return { ...etat, fournisseurs, decisions: { ...etat.decisions, remiseGeneriques: remiseMoyenne(fournisseurs) } };
}

/** Remise après la perte du palier au bilan annuel (−3 points, jamais sous le plancher). Partagée avec l'interface pour l'annoncer avant d'accepter. */
export function remiseApresSanction(remise: number): number {
  return Math.max(REMISE_PLANCHER, Math.round((remise - 0.03) * 1000) / 1000);
}

/** Écart toléré entre la part d'achat direct promise et la part réelle au bilan annuel (dix points). */
export const TOLERANCE_ENGAGEMENT = 0.1;

/**
 * Vrai si la part d'achat direct réelle tient la promesse au sens du bilan annuel (écart d'au plus dix points).
 * Seule source du test : l'interface l'utilise pour annoncer exactement ce que le bilan sanctionnera (arrondis flottants compris).
 */
export function engagementTenu(partDirect: number, engagement: number): boolean {
  return !(partDirect < engagement - TOLERANCE_ENGAGEMENT);
}

/** Début du libellé de l'alerte de palier perdu : l'onglet Labos le reconnaît dans l'historique des alertes (pas d'indicateur structuré stocké). */
export const alertePalierPerdu = (nomLabo: string) => `Palier perdu chez ${nomLabo}`;

/** Position de jeu (semaines jouées) juste après le prochain bilan annuel : même date que le Bord affiche pour ce bilan. */
export function positionDuProchainBilan(semaine: number): number {
  return Math.floor(semaine / 52) * 52 + 52;
}

/**
 * Bilan de fin d'année : un engagement non tenu (part d'achat direct réelle inférieure de plus
 * de dix points à la promesse) fait perdre le palier : relation et remise baissent. Un engagement
 * tenu renforce la relation. Modifie l'état fourni et retourne les alertes.
 */
export function bilanAnnuel(etat: EtatOfficine): string[] {
  const alertes: string[] = [];
  for (const labo of LABORATOIRES) {
    const f = etat.fournisseurs[labo.id];
    if (!f || f.engagement <= 0) continue;
    if (!engagementTenu(etat.decisions.partDirectGeneriques, f.engagement)) {
      f.relation = borner(f.relation - 15, 0, 100);
      f.remise = remiseApresSanction(f.remise);
      alertes.push(
        `${alertePalierPerdu(labo.nom)} : vous aviez promis ${Math.round(f.engagement * 100)} % en direct, vous êtes à ${Math.round(etat.decisions.partDirectGeneriques * 100)} %. Sa remise baisse.`,
      );
    } else {
      f.relation = borner(f.relation + 5, 0, 100);
    }
  }
  etat.decisions.remiseGeneriques = remiseMoyenne(etat.fournisseurs);
  return alertes;
}
