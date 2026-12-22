// « Aujourd'hui » au sens de Vincent, pas du serveur (constat T3 de l'audit
// du 2026-09-25) : les fonctions Vercel tournent en UTC, donc
// `new Date().toISOString().slice(0, 10)` renvoyait la veille entre 0 h et
// 1 h (hiver) ou 2 h (été), heure de Paris. Un seul helper, utilisable côté
// serveur comme côté client (Intl, sans dépendance).

const FUSEAU_KILIO = "Europe/Paris";

// `en-CA` formate en AAAA-MM-JJ, exactement le format ISO attendu partout.
const formatDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: FUSEAU_KILIO,
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
});

const formatHeure = new Intl.DateTimeFormat("fr-FR", {
  timeZone: FUSEAU_KILIO,
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hourCycle: "h23",
});

/** Date du jour à Paris, au format ISO `AAAA-MM-JJ`. */
export function aujourdhuiParis(maintenant: Date = new Date()): string {
  return formatDate.format(maintenant);
}

/** Heure courante à Paris, au format `HH:MM` (24 h). */
export function heureParis(maintenant: Date = new Date()): string {
  return formatHeure.format(maintenant).slice(0, 5);
}

/**
 * Millisecondes restant avant le prochain minuit, heure de Paris. Le jour d'un
 * changement d'heure dure 23 ou 25 heures : on lit l'heure qu'il sera vraiment à
 * l'instant estimé et on corrige l'écart.
 */
export function msAvantMinuitParis(maintenant: Date = new Date()): number {
  const depuisMinuit = (instant: Date) => {
    const [h, m, s] = formatHeure.format(instant).split(":").map(Number);
    return ((h * 60 + m) * 60 + s) * 1000 + instant.getMilliseconds();
  };
  const JOUR_MS = 24 * 60 * 60 * 1000;
  const estimation = JOUR_MS - depuisMinuit(maintenant);
  const ecart = depuisMinuit(new Date(maintenant.getTime() + estimation));
  return estimation - (ecart > JOUR_MS / 2 ? ecart - JOUR_MS : ecart);
}

/**
 * Instant d'une heure murale de Paris (`AAAA-MM-JJ`, `HH:MM[:SS]`). Deux passes :
 * le décalage lu à l'instant estimé peut être celui de l'autre côté du
 * changement d'heure.
 */
export function instantParis(dateISO: string, heure: string): Date {
  const [a, m, j] = dateISO.split("-").map(Number);
  const [h, min] = heure.split(":").map(Number);
  const mural = Date.UTC(a, m - 1, j, h, min);
  const decalage = (ms: number) => {
    const instant = new Date(ms);
    return Date.parse(`${formatDate.format(instant)}T${formatHeure.format(instant)}Z`) - Math.floor(ms / 1000) * 1000;
  };
  return new Date(mural - decalage(mural - decalage(mural)));
}
