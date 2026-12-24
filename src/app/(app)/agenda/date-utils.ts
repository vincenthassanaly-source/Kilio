import { endOfWeek, isSameMonth, isSameYear, startOfWeek } from "date-fns";
import { formatFr } from "@/lib/date/format-fr";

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
      formatFr(date, isSameYear(date, new Date()) ? "EEEE d MMMM" : "EEEE d MMMM yyyy")
    );
  }
  if (vue === "semaine") {
    const debut = startOfWeek(date, { weekStartsOn: 1 });
    const fin = endOfWeek(date, { weekStartsOn: 1 });
    return `${formatFr(debut, isSameMonth(debut, fin) ? "d" : "d MMM")} – ${formatFr(fin, "d MMM yyyy")}`;
  }
  return vue === "mois" ? majusculePremiere(formatFr(date, "MMMM yyyy")) : "";
}

export function majusculePremiere(texte: string): string {
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

export function sortByHeure(a: { heure: string | null }, b: { heure: string | null }): number {
  return (a.heure ?? "99:99").localeCompare(b.heure ?? "99:99");
}
