import { endOfWeek, format, isSameMonth, isSameYear, startOfWeek } from "date-fns";
import { fr } from "date-fns/locale";

export type ViewKey = "jour" | "semaine" | "mois" | "liste";

// parseISODate/toISODate ont déménagé dans src/lib/date/iso.ts (partagées
// avec habitudes/nutrition-journal, qui en avaient chacun leur
// copie). Ne restent ici que les utilitaires propres aux échéances
// (heure, pas date).

/** Titre de la période affichée : en-tête de chaque vue et annonce aux lecteurs d'écran.
 * La Liste n'a pas de période à parcourir. */
export function titrePeriode(vue: ViewKey, date: Date): string {
  if (vue === "jour") {
    return majusculePremiere(
      format(date, isSameYear(date, new Date()) ? "EEEE d MMMM" : "EEEE d MMMM yyyy", { locale: fr })
    );
  }
  if (vue === "semaine") {
    const debut = startOfWeek(date, { weekStartsOn: 1 });
    const fin = endOfWeek(date, { weekStartsOn: 1 });
    return `${format(debut, isSameMonth(debut, fin) ? "d" : "d MMM", { locale: fr })} – ${format(fin, "d MMM yyyy", { locale: fr })}`;
  }
  return vue === "mois" ? majusculePremiere(format(date, "MMMM yyyy", { locale: fr })) : "";
}

export function majusculePremiere(texte: string): string {
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

export function sortByHeure(a: { heure: string | null }, b: { heure: string | null }): number {
  return (a.heure ?? "99:99").localeCompare(b.heure ?? "99:99");
}

// Convertit "HH:MM" ou "HH:MM:SS" (format `time` de Postgres) en minutes
// depuis minuit. Retourne null si la valeur est absente ou invalide.
export function heureToMinutes(heure: string | null): number | null {
  if (!heure) return null;
  const [h, m] = heure.split(":").map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return null;
  return h * 60 + m;
}
