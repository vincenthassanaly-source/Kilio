// Module Mémo : les fiches « dont je ne me souviens jamais » (posologies selon le
// poids, notes libres, questions de révision).

type BaseDose = "jour" | "prise";

/** Une ligne du tableau d'une fiche : une forme ou une indication, pour une tranche de poids. */
export type LigneDose = {
  id: string;
  /** Forme ou indication : « Suppositoire », « Angine ». */
  libelle: string;
  poids_min: number | null;
  poids_max: number | null;
  /** `fixe` : une dose écrite telle quelle ; `par_kg` : calculée depuis le poids. */
  type: "fixe" | "par_kg";
  /** Dose écrite (type `fixe`) : « 1 suppositoire de 150 mg ». */
  dose: string;
  /** Dose en mg d'une prise (type `fixe`), pour la convertir en mL. */
  dose_mg: number | null;
  mg_par_kg: number | null;
  /** Haut de la fourchette (« 80 à 90 mg/kg/j »). */
  mg_par_kg_max: number | null;
  /** Les mg/kg s'entendent par jour ou par prise. */
  base: BaseDose;
  prises_par_jour: number | null;
  max_mg_prise: number | null;
  max_mg_jour: number | null;
  note: string;
};

/** Présentation buvable : `mg` de principe actif dans `ml` de produit. */
/** `pour` : libellé des lignes qui l'utilisent (« Sirop ») ; absent, toutes les lignes de la fiche. */
export type Concentration = { nom: string; mg: number; ml: number; pour?: string };

export type QuestionLibre = { id: string; question: string; reponse: string };

export type FicheSaisie = {
  titre: string;
  /** Nom de marque ou formes, sous le titre à l'accueil : « Augmentin ». */
  marque: string;
  categorie: string;
  contenu: string;
  lignes: LigneDose[];
  concentrations: Concentration[];
  questions: QuestionLibre[];
  source_libelle: string;
  source_url: string;
  /** Vrai tant que Vincent n'a pas relu une fiche pré-remplie. */
  a_verifier: boolean;
};

export type Fiche = FicheSaisie & { id: string; created_at: string; updated_at: string };

export type Revision = {
  fiche_id: string;
  cle: string;
  /** Réponse au moment de la note : si la fiche change, la carte repart de zéro. */
  reponse: string;
  echeance: string;
  intervalle_jours: number;
  facilite: number;
  repetitions: number;
  dernier_passage: string | null;
};

export type MemoSnapshot = {
  fiches: Fiche[];
  revisions: Revision[];
  genereLe: string;
  copieLocale?: boolean;
};
