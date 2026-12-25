// Fournisseurs et négociation (jalon 6). Trois laboratoires génériqueurs fictifs
// livrent en direct ; la remise de chacun dépend de sa fermeté, de la relation
// construite avec lui et de l'engagement de volume que le joueur propose.
// Tout est déterministe : même graine, même semaine, même proposition = même
// résultat. Le texte vient de modèles (pas d'IA en v1) et ne change jamais un chiffre.
// Module neutre (ni "use server" ni "use client").

import { flux } from "../alea";
import type { Centimes } from "../argent";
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
  /**
   * Remise perçue en trop depuis le dernier bilan (centimes fractionnaires) : semaines où l'engagement n'était pas tenu,
   * écart entre la remise accordée et celle de la part tenue. Refacturée au bilan. Absent des états d'avant le lot 13 :
   * seules les semaines jouées depuis comptent.
   */
  tropPercu?: number;
  /** Dernière sanction au bilan annuel (règle du lot 13), pour que l'interface dise ce qui a changé. */
  sanction?: SanctionFournisseur;
};

type SanctionFournisseur = {
  /** Semaine de jeu du bilan qui a sanctionné. */
  semaine: number;
  remiseAvant: number;
  remiseApres: number;
  /** Remise perçue en trop, refacturée au même bilan (centimes HT). */
  regularisation: Centimes;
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
const arrondirRemise = (v: number) => Math.round(v * 1000) / 1000;

/**
 * Remise que le laboratoire accorde pour un engagement, avant le hasard de la négociation et sans borne :
 * levier du joueur (engagement pondéré par l'appétence du laboratoire + relation) rapporté à sa fermeté.
 */
function remiseSansAlea(labo: Laboratoire, relation: number, engagement: number): number {
  const levier = 0.55 * engagement * labo.appetenceVolume + 0.45 * (relation / 100);
  return REMISE_PLANCHER + 0.12 * (levier / labo.fermete);
}

/** Remise que le laboratoire accorderait, sans hasard, pour une part d'achat direct donnée (bornée au plancher et au plafond légal). */
function remisePourLaPart(laboId: string, relation: number, part: number, date: DateISO): number {
  const labo = LABORATOIRES.find((l) => l.id === laboId);
  if (!labo) throw new RangeError("Laboratoire inconnu");
  return arrondirRemise(borner(remiseSansAlea(labo, relation, part), REMISE_PLANCHER, valeurA(PLAFONDS_REMISES.generique, date)));
}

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

  const bruit = borner(flux(etat.graine, "negoce", laboId, etat.semaine, Math.round(engagement * 100)).normale(0, 0.008), -0.016, 0.016);
  const brute = remiseSansAlea(labo, courant.relation, engagement) + bruit;
  const plafondLegal = valeurA(PLAFONDS_REMISES.generique, date);
  const remiseProposee = arrondirRemise(borner(brute, REMISE_PLANCHER, plafondLegal));
  const plafonne = brute > plafondLegal;

  let texte: string;
  if (plafonne) {
    texte = `${labo.nom} irait plus loin, mais la loi plafonne la remise sur les génériques à ${pct(plafondLegal)}.`;
  } else if (remiseProposee > courant.remise + 0.0005) {
    texte = `${labo.nom} propose ${pct(remiseProposee)} contre ${pct(courant.remise)} aujourd'hui, en échange de ton engagement.`;
  } else if (remiseProposee < courant.remise - 0.0005) {
    texte = `${labo.nom} ne ferait que ${pct(remiseProposee)}, moins que tes conditions actuelles (${pct(courant.remise)}). Mieux vaut ne pas accepter.`;
  } else {
    texte = `${labo.nom} maintient ${pct(courant.remise)} : cet engagement ne change rien pour lui.`;
  }
  return { laboId, engagement, remiseProposee, remiseActuelle: courant.remise, plafonne, plafondLegal, texte };
}

/** Prochaine semaine de jeu où ce laboratoire accepte de renégocier (null si c'est possible maintenant). */
export function prochaineNegociation(etat: EtatOfficine, laboId: string): number | null {
  const f = etat.fournisseurs[laboId];
  const derniere = f?.derniereNegociation ?? null;
  // Après une sanction, même délai qu'après un accord, compté depuis le bilan : sans lui, une renégociation immédiate
  // effacerait les 3 points de pénalité.
  const depuisSanction = f?.sanction ? f.sanction.semaine + 1 + DELAI_ENTRE_NEGOCIATIONS : null;
  const depuisAccord = derniere === null ? null : derniere + DELAI_ENTRE_NEGOCIATIONS;
  const prochaine = Math.max(depuisAccord ?? -Infinity, depuisSanction ?? -Infinity);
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

/** Points de remise retirés en plus après un engagement non tenu. */
export const PENALITE_SANCTION = 0.03;
/** Baisse de la relation après un engagement non tenu. */
export const RELATION_SANCTION = 15;

/**
 * Remise après un engagement non tenu (règle du lot 13) : celle que le laboratoire accorderait pour la part
 * réellement tenue (sans hasard, à la relation d'avant la sanction), moins 3 points, jamais au-dessus de la remise
 * actuelle ni sous le plancher. Partagée avec l'interface pour l'annoncer avant d'accepter.
 */
export function remiseApresSanction(laboId: string, relation: number, remise: number, partTenue: number, date: DateISO): number {
  const due = Math.min(remise, remisePourLaPart(laboId, relation, partTenue, date));
  return Math.max(REMISE_PLANCHER, arrondirRemise(due - PENALITE_SANCTION));
}

/** Écart toléré entre la part d'achat direct promise et la part réelle (dix points, bornes comprises). */
export const TOLERANCE_ENGAGEMENT = 0.1;

/** En millionièmes : 0,4 − 0,3 donne 0,10000000000000003 en flottants ; l'écart est comparé une fois arrondi. */
const MILLIONIEMES = 1_000_000;

/**
 * Vrai si la part d'achat direct réelle tient la promesse : écart d'au plus dix points, bornes comprises
 * (40/30, 55/45, 60/50 et 80/70 sont tous tenus ; 40/29,99 ne l'est pas). Seule source du test : le moteur
 * et l'interface l'utilisent tous deux, sans marge flottante ailleurs.
 */
export function engagementTenu(partDirect: number, engagement: number): boolean {
  return Math.round((engagement - partDirect) * MILLIONIEMES) <= Math.round(TOLERANCE_ENGAGEMENT * MILLIONIEMES);
}

/** Début du libellé de l'alerte de palier perdu : l'onglet Labos le reconnaît dans l'historique des alertes (parties antérieures au lot 13). */
export const alertePalierPerdu = (nomLabo: string) => `Palier perdu chez ${nomLabo}`;
/** Début du libellé de l'alerte de régularisation de fin d'année. */
const alerteRegularisation = (nomLabo: string) => `Régularisation chez ${nomLabo}`;

/** Position de jeu (semaines jouées) juste après le prochain bilan annuel : même date que le Bord affiche pour ce bilan. */
export function positionDuProchainBilan(semaine: number): number {
  return Math.floor(semaine / 52) * 52 + 52;
}

/**
 * Cumule, pour une semaine jouée, la remise perçue en trop chez chaque laboratoire dont l'engagement n'est pas
 * tenu cette semaine : (remise accordée − remise de la part tenue) × assiette de ce laboratoire. `assiette` est le
 * prix fabricant HT des génériques de la semaine (centimes) ; chaque laboratoire en porte sa part. Modifie l'état.
 */
export function cumulerTropPercu(etat: EtatOfficine, assiette: number, date: DateISO): void {
  const part = etat.decisions.partDirectGeneriques;
  for (const labo of LABORATOIRES) {
    const f = etat.fournisseurs[labo.id];
    if (!f || f.engagement <= 0 || engagementTenu(part, f.engagement)) continue;
    const ecart = f.remise - remisePourLaPart(labo.id, f.relation, part, date);
    if (ecart > 0) f.tropPercu = (f.tropPercu ?? 0) + labo.part * assiette * ecart;
  }
}

/** Remise perçue en trop depuis le dernier bilan, tous laboratoires confondus : elle sera refacturée au prochain. */
export function remiseARendre(fournisseurs: Record<string, EtatFournisseur>): Centimes {
  return Math.round(Object.values(fournisseurs).reduce((s, f) => s + (f.tropPercu ?? 0), 0));
}

export type Regularisation = { laboId: string; nom: string; montant: Centimes };

/**
 * Bilan de fin d'année (règle du lot 13), à la date de la semaine qui le porte :
 * - engagement non tenu (part d'achat direct inférieure de plus de dix points à la promesse) : la remise est ramenée
 *   à celle de la part réellement tenue moins 3 points (plancher 20 %), la relation baisse de 15, le nouvel accord
 *   porte sur la part tenue et le laboratoire refuse de renégocier pendant 13 semaines (`prochaineNegociation`) ;
 * - engagement tenu : la relation monte de 5 ;
 * - dans les deux cas, la remise perçue en trop pendant l'année (semaines où l'engagement n'était pas tenu) est
 *   refacturée par le laboratoire : le moteur en passe l'écriture.
 * Modifie l'état fourni ; retourne les alertes et les régularisations à comptabiliser.
 */
export function bilanAnnuel(etat: EtatOfficine, date: DateISO): { alertes: string[]; regularisations: Regularisation[] } {
  const alertes: string[] = [];
  const regularisations: Regularisation[] = [];
  const part = etat.decisions.partDirectGeneriques;
  for (const labo of LABORATOIRES) {
    const f = etat.fournisseurs[labo.id];
    if (!f) continue;
    const montant = Math.round(f.tropPercu ?? 0);
    if (f.tropPercu !== undefined) f.tropPercu = 0;
    if (f.engagement > 0) {
      if (!engagementTenu(part, f.engagement)) {
        const remiseAvant = f.remise;
        const remiseApres = remiseApresSanction(labo.id, f.relation, f.remise, part, date);
        const remisePart = remisePourLaPart(labo.id, f.relation, part, date);
        // La raison dite est celle qui a fixé le chiffre : plancher, remise actuelle (plus basse que celle de la part) ou part tenue.
        const raison =
          remiseApres <= REMISE_PLANCHER + 0.0005
            ? `le plancher de ${pct(REMISE_PLANCHER)}`
            : remisePart >= remiseAvant
              ? "ta remise actuelle, moins 3 points"
              : `la remise de ta part tenue (${pct(remisePart)}), moins 3 points`;
        alertes.push(
          `${alertePalierPerdu(labo.nom)} : tu avais promis ${Math.round(f.engagement * 100)} % en direct, tu es à ${Math.round(part * 100)} %. ` +
            `Sa remise passe de ${pct(remiseAvant)} à ${pct(remiseApres)} : ${raison}. Pas de renégociation avec lui pendant ${DELAI_ENTRE_NEGOCIATIONS} semaines.`,
        );
        f.relation = borner(f.relation - RELATION_SANCTION, 0, 100);
        f.remise = remiseApres;
        f.engagement = part;
        f.sanction = { semaine: etat.semaine, remiseAvant, remiseApres, regularisation: montant };
      } else {
        f.relation = borner(f.relation + 5, 0, 100);
      }
    }
    if (montant > 0) {
      regularisations.push({ laboId: labo.id, nom: labo.nom, montant });
      alertes.push(
        `${alerteRegularisation(labo.nom)} : il te refacture ${(montant / 100).toLocaleString("fr-FR", { maximumFractionDigits: 0 })} € HT de remise perçue en trop, les semaines où ta part d'achat direct était à plus de ${Math.round(TOLERANCE_ENGAGEMENT * 100)} points sous ta promesse.`,
      );
    }
  }
  etat.decisions.remiseGeneriques = remiseMoyenne(etat.fournisseurs);
  return { alertes, regularisations };
}
