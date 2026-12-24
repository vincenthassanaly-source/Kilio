import { shiftDate } from "@/lib/date/iso";

// Bornes de saisie (formulaire + Server Actions).
export const LONGUEUR_MAX_NOM_HABITUDE = 80;
export const LONGUEUR_MAX_UNITE_HABITUDE = 20;
// Borne haute d'une valeur du jour (quantifiée) : large (pas, minutes, ml…)
// mais rejette une faute de frappe à 9 chiffres.
export const VALEUR_MAX_ENTREE_HABITUDE = 100_000;

/** Type des habitudes masquées (archivage annulable) dans le store `elementsMasques`. */
export const TYPE_MASQUE_HABITUDE = "habitude";

/** Clé des enregistrements du jour, partagée par la carte d'Habitudes et la tuile de
 * l'accueil : chacune sait ainsi qu'une autre coche est encore en vol. */
export const CLE_ENTREE = "habitude-entree";

// L'icône vit dans un anneau de 34 px : un seul caractère visible (un emoji
// composé, drapeau ou famille, compte pour un), ou rien.
export function iconeValide(icone: string): boolean {
  return [...new Intl.Segmenter("fr", { granularity: "grapheme" }).segment(icone)].length <= 1;
}

// Nombre tel qu'on l'écrit en français : 2.5 devient « 2,5 ».
export function formaterValeur(valeur: number): string {
  return valeur.toLocaleString("fr-FR", { maximumFractionDigits: 2 });
}

// Message d'erreur d'une valeur du jour, ou `null` si elle est acceptable.
export function erreurValeurEntree(valeur: number): string | null {
  if (!Number.isFinite(valeur)) return "La valeur doit être un nombre.";
  if (valeur < 0) return "La valeur ne peut pas être négative.";
  if (valeur > VALEUR_MAX_ENTREE_HABITUDE) {
    return `La valeur ne peut pas dépasser ${VALEUR_MAX_ENTREE_HABITUDE.toLocaleString("fr-FR")}.`;
  }
  return null;
}

// Le streak se calcule côté serveur (JS, pas SQL récursif) : on remonte
// jour par jour depuis `date` tant que la valeur de l'entrée est > 0, et on
// s'arrête au premier jour manquant ou nul. Choix documenté dans le rapport.
// Le jour `date` (aujourd'hui) est « en attente » jusqu'à minuit : s'il n'est
// pas encore coché (pas d'entrée, ou valeur 0 après un décochage), on part de
// la veille au lieu de casser la série.
export function calculerStreak(entriesParDate: Map<string, number>, date: string): number {
  let streak = 0;
  const valeurDuJour = entriesParDate.get(date);
  let jour = valeurDuJour && valeurDuJour > 0 ? date : shiftDate(date, -1);

  while (true) {
    const valeur = entriesParDate.get(jour);
    if (!valeur || valeur <= 0) break;
    streak += 1;
    jour = shiftDate(jour, -1);
  }

  return streak;
}

// --- Fréquence hebdomadaire ---

// Lundi de la semaine contenant `date` (semaines ISO, lundi-dimanche).
export function lundiDe(date: string): string {
  const jourSemaine = new Date(`${date}T00:00:00Z`).getUTCDay(); // 0 = dimanche
  return shiftDate(date, -((jourSemaine + 6) % 7));
}

export type HabitudeCalcul = {
  type: "boolean" | "streak" | "quantifiee";
  valeur_cible: number | null;
  frequence_hebdo: number | null;
};

// Une quantifiée avec cible n'est "faite" que si la cible est atteinte ;
// sinon toute valeur > 0 compte.
export function estFait(habitude: HabitudeCalcul, valeur: number | undefined): boolean {
  if (!valeur || valeur <= 0) return false;
  if (habitude.type === "quantifiee" && habitude.valeur_cible) {
    return valeur >= habitude.valeur_cible;
  }
  return true;
}

/**
 * Habitude après une nouvelle valeur du jour, avant la réponse du serveur : le
 * compteur « X / Y cette semaine » suit la coche (hors ligne, il restait faux
 * jusqu'à la synchronisation). La série, elle, reste calculée par le serveur.
 */
export function appliquerValeurDuJour<
  T extends HabitudeCalcul & { faitsCetteSemaine: number; entreeDuJour: { valeur: number } | null },
>(habitude: T, valeur: number): T {
  if (habitude.frequence_hebdo == null) return habitude;
  const ecart = Number(estFait(habitude, valeur)) - Number(estFait(habitude, habitude.entreeDuJour?.valeur));
  return { ...habitude, faitsCetteSemaine: Math.max(0, habitude.faitsCetteSemaine + ecart) };
}

function joursFaitsParSemaine(
  habitude: HabitudeCalcul,
  entriesParDate: Map<string, number>,
  debut: string,
  fin: string
): Map<string, number> {
  const parSemaine = new Map<string, number>();
  for (const [jour, valeur] of entriesParDate) {
    if (jour < debut || jour > fin || !estFait(habitude, valeur)) continue;
    const lundi = lundiDe(jour);
    parSemaine.set(lundi, (parSemaine.get(lundi) ?? 0) + 1);
  }
  return parSemaine;
}

// Streak d'une habitude "X fois par semaine" : nombre de semaines
// consécutives où l'objectif hebdo est atteint. La semaine en cours compte
// si elle est déjà atteinte, mais ne casse pas la série tant qu'elle est
// encore en cours (on repart alors de la semaine précédente).
export function calculerStreakHebdo(
  habitude: HabitudeCalcul,
  entriesParDate: Map<string, number>,
  date: string
): number {
  const frequence = habitude.frequence_hebdo;
  if (!frequence) return 0;

  const parSemaine = joursFaitsParSemaine(habitude, entriesParDate, "0000-01-01", date);
  let lundi = lundiDe(date);
  let streak = 0;

  if ((parSemaine.get(lundi) ?? 0) >= frequence) streak += 1;
  lundi = shiftDate(lundi, -7);

  while ((parSemaine.get(lundi) ?? 0) >= frequence) {
    streak += 1;
    lundi = shiftDate(lundi, -7);
  }

  return streak;
}

export type ResultatTaux = { faits: number; attendus: number };

function nombreDeJours(debut: string, fin: string): number {
  const ms = new Date(`${fin}T00:00:00Z`).getTime() - new Date(`${debut}T00:00:00Z`).getTime();
  return Math.max(0, Math.round(ms / 86_400_000) + 1);
}

// Check réalisés vs attendus sur [debut, fin] (bornes incluses).
// Quotidienne : 1 attendu par jour. Hebdo : frequence * jours / 7, et les
// jours faits sont plafonnés à `frequence` par semaine (un jour de plus que
// prévu ne rattrape pas une autre semaine).
export function calculerTauxReussite(
  habitude: HabitudeCalcul,
  entriesParDate: Map<string, number>,
  debut: string,
  fin: string
): ResultatTaux {
  const jours = nombreDeJours(debut, fin);
  if (jours === 0) return { faits: 0, attendus: 0 };

  const frequence = habitude.frequence_hebdo;
  const parSemaine = joursFaitsParSemaine(habitude, entriesParDate, debut, fin);

  if (!frequence) {
    let faits = 0;
    for (const n of parSemaine.values()) faits += n;
    return { faits, attendus: jours };
  }

  let faits = 0;
  for (const n of parSemaine.values()) faits += Math.min(n, frequence);
  return { faits, attendus: (frequence * jours) / 7 };
}
