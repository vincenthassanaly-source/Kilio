import { connection } from "next/server";
import { aujourdhuiParis } from "@/lib/date/paris";

export type JourJournal = { date: string; depuisBilan: boolean; aujourdhui: string };
export type JournalSearchParams = Promise<{ date?: string; from?: string }>;

/**
 * Jour affiché par le Journal, lu dans l'URL (`?date`). Appelé uniquement
 * sous `<Suspense>` : la coquille de la page (sous-navigation, titre, cadre
 * de navigation par jour) ne dépend ni de l'URL ni de la date.
 *
 * Sans `?date`, le jour affiché est aujourd'hui : une donnée de requête,
 * d'où `connection()` avant `new Date()` (rien ne fige « aujourd'hui » au
 * build ni dans un cache). Avec `?date` (liens ‹ ›, swipe), rien ne dépend
 * de la requête.
 *
 * Le type du jour (repos / entraînement) ne vient pas de l'URL : il est
 * marqué par date depuis le Journal (voir `jourTypePourDate`).
 */
// Bornes raisonnables du Journal : au-delà, l'URL est fantaisiste (ou forgée).
const ANNEE_MIN = 2000;
const ANNEE_MAX = 2100;

/** Vrai pour une vraie date du calendrier (pas « 2026-13-45 » ni « 2026-02-30 »), dans les bornes. */
export function estDateJournalValide(valeur: string): boolean {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(valeur);
  if (!m) return false;
  const [annee, mois, jour] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (annee < ANNEE_MIN || annee > ANNEE_MAX) return false;
  const d = new Date(Date.UTC(annee, mois - 1, jour));
  return d.getUTCFullYear() === annee && d.getUTCMonth() === mois - 1 && d.getUTCDate() === jour;
}

export async function lireJourJournal(searchParams: JournalSearchParams): Promise<JourJournal> {
  const { date: dateParam, from } = await searchParams;
  if (!dateParam) await connection();
  const aujourdhui = aujourdhuiParis();
  const date = dateParam && estDateJournalValide(dateParam) ? dateParam : aujourdhui;
  return { date, depuisBilan: from === "bilan", aujourdhui };
}
