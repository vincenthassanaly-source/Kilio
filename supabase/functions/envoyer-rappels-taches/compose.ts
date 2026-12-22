// Rappels des tâches et des événements : logique pure (aucune API Deno ni
// réseau), testée côté app (src/lib/notifications/rappels.test.ts). Sans import
// pour être compilable par tsc comme par Deno : les conversions d'heure de Paris
// (../_shared/paris.ts) sont passées en paramètre.

export type HeureParis = {
  /** Instant (ms) d'une date et d'une heure murales de Paris. */
  instantParis: (date: string, heure: string) => number;
  /** Date AAAA-MM-JJ décalée de n jours. */
  decalerJour: (date: string, jours: number) => string;
};

/**
 * Retard accepté sur l'heure du rappel. Le cron passe chaque minute, mais une
 * minute manquée (pg_cron en saute 4 sur 1440 en moyenne, mesuré le 4 novembre 2026)
 * faisait perdre le rappel pour toujours avec une fenêtre d'une minute pile.
 */
export const TOLERANCE_MS = 15 * 60_000;

/** Un rappel dont personne n'a reçu la notification est renvoyé pendant une heure. */
export const DUREE_RENVOI_MS = 60 * 60_000;

/** Délai avant de renvoyer un rappel de tâche que le service push a refusé. */
export const DELAI_RENVOI_MS = 60_000;

/** Heure d'envoi, la veille, du rappel d'une tâche ou d'un événement « toute la journée ». */
const HEURE_RAPPEL_JOURNEE = "18:00:00";
const VEILLE = 1440;

type Moment = { jour: string; heure: string | null; touteLaJournee: boolean; rappelMinutes: number };

/**
 * Instant du rappel. « La veille » se compte en jours de calendrier, pas en
 * 24 heures : la veille d'un changement d'heure, 24 h plus tôt tombait une heure
 * à côté.
 */
export function momentRappel(m: Moment, { instantParis, decalerJour }: HeureParis): number {
  const heure = m.touteLaJournee || !m.heure ? HEURE_RAPPEL_JOURNEE : m.heure;
  if (m.rappelMinutes === VEILLE) return instantParis(decalerJour(m.jour, -1), heure);
  return instantParis(m.jour, heure) - m.rappelMinutes * 60_000;
}

/**
 * Le rappel est-il à envoyer maintenant ? `modifieLe` : dernière modification de
 * la ligne. Un rappel dont l'heure était déjà passée à ce moment-là n'est pas un
 * rappel manqué (tâche créée à 9 h 50 pour 10 h avec un rappel un quart d'heure
 * avant, coche annulée juste après la notification) : on ne l'envoie pas.
 */
export function rappelDu(momentMs: number, nowMs: number, modifieLe: string | null): boolean {
  if (momentMs > nowMs || momentMs <= nowMs - TOLERANCE_MS) return false;
  const modifieMs = modifieLe ? Date.parse(modifieLe) : NaN;
  return Number.isNaN(modifieMs) || momentMs > modifieMs - 60_000;
}

/** Texte de la notification. En retard de deux minutes ou plus, « dans 5 min » serait faux : on donne l'heure. */
export function corpsRappel(m: Moment, momentMs: number, nowMs: number): string {
  const heure = m.touteLaJournee || !m.heure ? null : m.heure.slice(0, 5);
  if (m.rappelMinutes === VEILLE || heure === null) return heure ? `demain à ${heure}` : "demain";
  if (nowMs - momentMs >= 2 * 60_000) return `à ${heure}`;
  if (m.rappelMinutes === 0) return `maintenant (${heure})`;
  return m.rappelMinutes === 60 ? `dans 1h (${heure})` : `dans ${m.rappelMinutes} min (${heure})`;
}

/** Texte d'un rappel reporté depuis la notification, ou renvoyé après un échec d'envoi. */
export function corpsReporte(t: { echeance: string | null; heure: string | null }, today: string, renvoi: boolean): string {
  if (!renvoi) return "Rappel reporté";
  const heure = t.heure ? ` à ${t.heure.slice(0, 5)}` : "";
  if (!t.echeance) return "Rappel";
  if (t.echeance === today) return heure ? heure.trim() : "aujourd'hui";
  return t.echeance > today ? `demain${heure}` : "Rappel";
}

/**
 * Un report écrit par la fonction elle-même après un échec d'envoi, et non
 * choisi par l'utilisateur (une heure au minimum après la notification).
 */
export function estRenvoi(reporteJusqua: string, envoyeLe: string | null): boolean {
  if (!envoyeLe) return false;
  return Date.parse(reporteJusqua) - Date.parse(envoyeLe) < 10 * 60_000;
}

export type EvenementRappel = {
  date: string;
  heure: string;
  toute_la_journee: boolean;
  rappel_minutes: number;
  rappel_occurrence_envoyee: string | null;
  recurrence_frequence: "quotidien" | "hebdomadaire" | "mensuel" | "annuel" | null;
  recurrence_fin: string | null;
  updated_at: string | null;
};

function dernierJourDuMois(annee: number, mois: number): number {
  return new Date(Date.UTC(annee, mois, 0)).getUTCDate();
}

/** L'événement a-t-il lieu ce jour-là (récurrence comprise) ? */
export function evenementALieuLe(
  e: Pick<EvenementRappel, "date" | "recurrence_frequence" | "recurrence_fin">,
  jour: string
): boolean {
  if (jour < e.date) return false;
  if (!e.recurrence_frequence) return jour === e.date;
  if (e.recurrence_fin && jour > e.recurrence_fin) return false;
  const [a0, m0, j0] = e.date.split("-").map(Number);
  const [a, m, j] = jour.split("-").map(Number);
  switch (e.recurrence_frequence) {
    case "quotidien":
      return true;
    case "hebdomadaire":
      return ((Date.UTC(a, m - 1, j) - Date.UTC(a0, m0 - 1, j0)) / 86_400_000) % 7 === 0;
    case "mensuel":
      return j === Math.min(j0, dernierJourDuMois(a, m));
    case "annuel":
      return m === m0 && j === Math.min(j0, dernierJourDuMois(a, m));
  }
}

/**
 * Occurrence de l'événement à rappeler maintenant, ou `null`. Hier compte aussi :
 * un rappel de 23 h 58 envoyé en retard à 0 h 03 concerne l'occurrence de la veille.
 */
export function occurrenceARappeler(
  e: EvenementRappel,
  today: string,
  nowMs: number,
  paris: HeureParis
): { jour: string; momentMs: number } | null {
  for (const jour of [paris.decalerJour(today, -1), today, paris.decalerJour(today, 1)]) {
    if (e.rappel_occurrence_envoyee === jour || !evenementALieuLe(e, jour)) continue;
    const momentMs = momentRappel(
      { jour, heure: e.heure, touteLaJournee: e.toute_la_journee, rappelMinutes: e.rappel_minutes },
      paris
    );
    if (rappelDu(momentMs, nowMs, e.updated_at)) return { jour, momentMs };
  }
  return null;
}
