// Module sans dépendance, séparé de agenda/date-utils.ts : celui-ci importe
// `format` et la locale française de date-fns, que l'accueil embarquait pour
// cette seule fonction.

// Convertit "HH:MM" ou "HH:MM:SS" (format `time` de Postgres) en minutes
// depuis minuit. Retourne null si la valeur est absente ou invalide.
export function heureToMinutes(heure: string | null): number | null {
  if (!heure) return null;
  const [h, m] = heure.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}
