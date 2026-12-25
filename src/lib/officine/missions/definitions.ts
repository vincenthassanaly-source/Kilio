// Missions guidées : une officine préparée avec un problème déjà en place, un but chiffré, une décision à trouver.
// Ajouter une mission = compléter une entrée de MISSIONS (scénario, objectif, textes) et ses stratégies dans
// `missions.test.ts`, qui fait tourner le moteur pour prouver qu'elle se gagne et se perd. Le seuil d'un objectif se
// choisit sur ces sorties, jamais à vue. Aucune logique ici. Module neutre (ni "use server" ni "use client").

import type { Centimes } from "../argent";
import type { DateISO } from "../calendrier";
import type { Decisions } from "../moteur/etat";
import type { CleIndicateur } from "../pedagogie/glossaire";
import type { Typologie } from "../scenarios/typologies";

/** Officine de départ : une reprise ordinaire (`genererOfficine`), modifiée pour poser le problème. */
type ScenarioMission = {
  typologie: Typologie;
  graine: number;
  dateOuverture: DateISO;
  chiffreAffaires: Centimes;
  /** Stock en rayon, en jours d'achats (par défaut celui de la reprise). */
  joursDeStock?: number;
  tresorerie?: Centimes;
  /** Factures fournisseurs en attente, en jours d'achats (par défaut le délai du secteur). */
  joursDeDettes?: number;
  decisions?: Partial<Decisions>;
};

/** Ce qu'une mission mesure : la marge depuis le début, ou la situation de la dernière semaine. */
export type MesureMission = "margeCumulee" | "tauxDeService" | "tresorerie";

/** Réglages qu'une mission peut ouvrir (`labos` : les négociations). */
export type LevierMission = Exclude<keyof Decisions, "remiseGeneriques"> | "labos";

/** Ce que les choix du joueur ont changé, en euros. */
export type EcartMission = "marge" | "ventes" | "stock" | "tresorerie";

export type DefinitionMission = {
  duree: number;
  /** Le problème trouvé en arrivant, en deux phrases au plus. */
  probleme: string;
  /** Suite de la phrase du but, après le seuil de l'objectif (« 95 000 € » « de marge en 8 semaines »). */
  but: string;
  objectif: { mesure: MesureMission; seuil: number };
  /** Condition à respecter : `toujours` (rompue une seule semaine, la mission s'arrête) ou `fin` (dernière semaine). */
  condition?: { mesure: Exclude<MesureMission, "margeCumulee">; seuil: number; quand: "toujours" | "fin" };
  leviers: readonly LevierMission[];
  /** Chiffres de la semaine utiles à cette mission, dans l'ordre d'affichage. */
  chiffres: readonly CleIndicateur[];
  /** Écarts montrés au bilan, du plus parlant au moins parlant. */
  ecarts: readonly EcartMission[];
  /** Bornes de la jauge de l'objectif. */
  jauge: { min: number; max: number };
  scenario: ScenarioMission;
  /** Règle à retenir, lue au bilan quelle que soit l'issue. */
  regle: string;
  /** Notion du glossaire (définition, chiffres et source) à ouvrir depuis le bilan. */
  termeId: string;
  /** Piste donnée quand la mission est ratée. */
  piste: string;
  /** Ce que le jeu simplifie dans cette leçon : hypothèses du moteur, dites au joueur. */
  simplification: string;
};

export type Mission = {
  /** Identifiant enregistré dans les parties : ne jamais le changer. */
  id: string;
  numero: number;
  titre: string;
  notion: string;
  /** Absente : mission annoncée, pas encore jouable. */
  definition?: DefinitionMission;
};

export type MissionJouable = Mission & { definition: DefinitionMission };

const euros = (montant: number): Centimes => montant * 100;

export const MISSIONS: readonly Mission[] = [
  {
    id: "marge",
    numero: 1,
    titre: "Vendre plus, gagner moins",
    notion: "La marge",
    definition: {
      duree: 8,
      probleme: "L'ancien titulaire cassait les prix de la vente libre : 12 % sous le prix de référence. Les clients viennent, mais la marge fond.",
      but: "de marge en 8 semaines",
      objectif: { mesure: "margeCumulee", seuil: euros(95_000) },
      leviers: ["coefficientPrixNonRemboursable", "partDirectGeneriques"],
      chiffres: ["chiffreAffaires", "margeBruteGlobale"],
      ecarts: ["marge", "ventes"],
      jauge: { min: 0, max: euros(110_000) },
      scenario: {
        typologie: "urbain",
        graine: 9,
        dateOuverture: "2027-02-01",
        chiffreAffaires: euros(2_200_000),
        decisions: { coefficientPrixNonRemboursable: 0.88, partDirectGeneriques: 0 },
      },
      regle:
        "Une baisse de prix se paie d'abord sur ta marge. Quand tu gagnes 30 € sur 100 €, une baisse de 12 % t'enlève 12 € sur ces 30 € : il faudrait vendre 67 % de boîtes en plus pour gagner autant.",
      termeId: "mbg",
      piste: "Dans « Décider », regarde les euros de « Marge » sous chaque réglage : l'un pèse bien plus que l'autre.",
      simplification:
        "Le jeu suppose que 10 % de hausse font perdre environ 13 % des boîtes, dans tous les quartiers. C'est une hypothèse, sans source : dans le jeu, monter encore les prix rapporte toujours plus ; en vrai, des clients finissent par partir ailleurs.",
    },
  },
  {
    id: "stock",
    numero: 2,
    titre: "Des clients repartent les mains vides",
    notion: "Le stock",
    definition: {
      duree: 10,
      probleme: "Il ne reste que 18 jours de stock : près d'une demande sur dix n'est pas servie. Mais remplir les rayons coûte cher, et la facture tombe cinq à six semaines plus tard.",
      but: "de demandes servies à la semaine 10, sans jamais être à découvert",
      objectif: { mesure: "tauxDeService", seuil: 0.98 },
      condition: { mesure: "tresorerie", seuil: 0, quand: "toujours" },
      leviers: ["joursStockCible"],
      chiffres: ["joursDeStock", "tresorerie", "chiffreAffaires"],
      ecarts: ["ventes", "marge", "stock", "tresorerie"],
      jauge: { min: 0.88, max: 1 },
      scenario: {
        typologie: "rural",
        graine: 21,
        dateOuverture: "2027-02-01",
        chiffreAffaires: euros(2_300_000),
        joursDeStock: 18,
        tresorerie: euros(50_000),
      },
      regle:
        "Le bon stock est entre deux pertes. Trop bas, des ventes s'envolent. Trop haut, ton argent dort dans les rayons. En moyenne, une officine garde 44 jours d'achats d'avance.",
      termeId: "rotation-jours-de-stock",
      piste: "Vise un stock proche de la moyenne du secteur, dès la première semaine : il met plusieurs semaines à remonter.",
      simplification:
        "Dans le jeu, chaque jour de stock sous 40 fait perdre 0,4 point de demandes servies : c'est une hypothèse. Une vraie officine est livrée plusieurs fois par jour par son grossiste et rattrape une partie de ces ventes.",
    },
  },
  {
    id: "tresorerie",
    numero: 3,
    titre: "Des rayons pleins, un compte vide",
    notion: "La trésorerie",
    definition: {
      duree: 10,
      probleme: "Tu as 80 jours de stock en rayon, et ses factures arrivent. L'officine gagne de l'argent, mais si rien ne change, ton compte passe à découvert.",
      but: "en banque à la semaine 10, en servant encore 98 % des demandes",
      objectif: { mesure: "tresorerie", seuil: euros(100_000) },
      condition: { mesure: "tauxDeService", seuil: 0.98, quand: "fin" },
      leviers: ["joursStockCible", "coefficientPrixNonRemboursable"],
      chiffres: ["joursDeStock", "tauxDeService", "margeBruteGlobale"],
      ecarts: ["tresorerie", "stock", "marge"],
      jauge: { min: 0, max: euros(140_000) },
      scenario: {
        typologie: "petite_ville",
        graine: 31,
        dateOuverture: "2027-02-01",
        chiffreAffaires: euros(2_600_000),
        joursDeStock: 80,
        joursDeDettes: 60,
        tresorerie: euros(25_000),
      },
      regle:
        "Gagner de l'argent n'est pas l'avoir en banque : un stock trop haut, c'est de l'argent déjà dépensé. Acheter moins soulage ton compte cinq à six semaines plus tard, quand les factures tombent. Agis avant le découvert.",
      termeId: "bfr",
      piste: "Baisse le stock visé tôt, vers la moyenne du secteur. Trop bas, tu perds des ventes ; trop tard, les factures sont déjà là.",
      simplification:
        "Le jeu paie les fournisseurs en cinq à six semaines (39 jours en moyenne dans le secteur) et ne propose ni découvert négocié ni délai de paiement. En vrai, tu appellerais aussi ta banque et ton grossiste.",
    },
  },
  { id: "tiers-payant", numero: 4, titre: "Le tiers payant", notion: "Les paiements qui tardent" },
  { id: "prix-libre", numero: 5, titre: "Le prix de la vente libre", notion: "Jusqu'où monter" },
  { id: "labos", numero: 6, titre: "Les remises des labos", notion: "Négocier contre un volume" },
];

export const missionJouable = (m: Mission): m is MissionJouable => m.definition !== undefined;

/** Mission jouable portant cet identifiant, ou null (inconnue ou pas encore disponible). */
export function trouverMission(id: string | undefined): MissionJouable | null {
  const mission = MISSIONS.find((m) => m.id === id);
  return mission && missionJouable(mission) ? mission : null;
}

/** Nom de la partie enregistrée (titre du document). */
export const nomDeMission = (m: Mission): string => `Mission ${m.numero} : ${m.titre}`;
