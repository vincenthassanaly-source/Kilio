// Répétition espacée des cartes Pharmacie : SM-2 simplifié, 4 notes.
// Module neutre (ni "use server" ni "use client") : appelé par la Server
// Action `noterCarte` et par l'écran de révision (état optimistes).

export const NOTES_REVISION = ["a-revoir", "difficile", "bien", "facile"] as const;
export type NoteRevision = (typeof NOTES_REVISION)[number];

export function estNoteRevision(valeur: unknown): valeur is NoteRevision {
  return typeof valeur === "string" && (NOTES_REVISION as readonly string[]).includes(valeur);
}

export type EtatCarte = {
  echeance: string;
  intervalle_jours: number;
  facilite: number;
  repetitions: number;
  dernier_passage: string | null;
};

const FACILITE_MIN = 1.3;
const FACILITE_MAX = 3;
// Une carte « À revoir » revient dans la même séance, pas le lendemain.
const DELAI_A_REVOIR_MS = 10 * 60 * 1000;
const JOUR_MS = 24 * 60 * 60 * 1000;
// Au-delà de cet intervalle (jours), une carte compte comme acquise dans la
// barre de maîtrise d'une matière.
const SEUIL_ACQUISE_JOURS = 7;
// Une carte repasse au moins une fois par an : sans plafond, quelques « Facile »
// la repoussaient de plusieurs dizaines d'années.
const INTERVALLE_MAX_JOURS = 365;

function arrondiFacilite(valeur: number): number {
  return Math.round(Math.min(FACILITE_MAX, Math.max(FACILITE_MIN, valeur)) * 100) / 100;
}

export function estAcquise(carte: Pick<EtatCarte, "intervalle_jours">): boolean {
  return carte.intervalle_jours >= SEUIL_ACQUISE_JOURS;
}

export function prochainEtatCarte(
  etat: Pick<EtatCarte, "intervalle_jours" | "facilite" | "repetitions">,
  note: NoteRevision,
  maintenant: Date
): EtatCarte {
  const dernier_passage = maintenant.toISOString();

  if (note === "a-revoir") {
    return {
      echeance: new Date(maintenant.getTime() + DELAI_A_REVOIR_MS).toISOString(),
      intervalle_jours: 0,
      facilite: arrondiFacilite(etat.facilite - 0.2),
      repetitions: 0,
      dernier_passage,
    };
  }

  // Les trois délais restent ordonnés (Difficile ≤ Bien < Facile), et « Bien »
  // allonge toujours l'intervalle : avec les seuls coefficients, l'arrondi donnait
  // « Difficile 4 j, Bien 3 j », ou laissait une carte peu facile à 1 jour sans fin.
  const actuel = etat.intervalle_jours;
  let bien = 1;
  let difficile = 1;
  let facile = 3;
  if (etat.repetitions > 0) {
    bien = Math.max(actuel + 1, etat.repetitions === 1 ? 3 : Math.round(actuel * etat.facilite));
    difficile = Math.max(1, Math.min(bien - 1, Math.round(actuel * 1.2)));
    facile = Math.max(bien + 1, etat.repetitions === 1 ? 6 : Math.round(actuel * etat.facilite * 1.3));
  }

  const ajustement = note === "difficile" ? -0.15 : note === "facile" ? 0.15 : 0;
  const facilite = etat.facilite + ajustement;
  const intervalle = Math.min(INTERVALLE_MAX_JOURS, note === "difficile" ? difficile : note === "bien" ? bien : facile);

  return {
    echeance: new Date(maintenant.getTime() + intervalle * JOUR_MS).toISOString(),
    intervalle_jours: intervalle,
    facilite: arrondiFacilite(facilite),
    repetitions: etat.repetitions + 1,
    dernier_passage,
  };
}
