// Dates affichées en français, sans date-fns : son `format` embarque un
// analyseur de motifs complet et deux locales (≈ 120 Ko de source) dans le JS
// des pages, alors que l'app n'utilise que les motifs ci-dessous. Même rendu
// que `format(date, motif, { locale: fr })`, vérifié jour par jour dans
// format-fr.test.ts.
const JOURS = ["dimanche", "lundi", "mardi", "mercredi", "jeudi", "vendredi", "samedi"];
const JOURS_COURTS = ["dim.", "lun.", "mar.", "mer.", "jeu.", "ven.", "sam."];
const MOIS = [
  "janvier", "février", "mars", "avril", "mai", "juin",
  "juillet", "août", "septembre", "octobre", "novembre", "décembre",
];
const MOIS_COURTS = ["janv.", "févr.", "mars", "avr.", "mai", "juin", "juil.", "août", "sept.", "oct.", "nov.", "déc."];

// Fermé exprès : un motif de plus s'ajoute ici et dans le test d'équivalence.
export type MotifDate =
  | "d"
  | "d MMM"
  | "d MMM yyyy"
  | "d MMMM yyyy"
  | "d MMMM yyyy 'à' HH'h'mm"
  | "EEE"
  | "EEE d MMM"
  | "EEEE d MMM"
  | "EEEE d MMMM"
  | "EEEE d MMMM yyyy"
  | "MMMM yyyy";

const deuxChiffres = (n: number) => String(n).padStart(2, "0");

const JETONS: Record<string, (date: Date) => string> = {
  EEEE: (d) => JOURS[d.getDay()],
  EEE: (d) => JOURS_COURTS[d.getDay()],
  MMMM: (d) => MOIS[d.getMonth()],
  MMM: (d) => MOIS_COURTS[d.getMonth()],
  yyyy: (d) => String(d.getFullYear()).padStart(4, "0"),
  HH: (d) => deuxChiffres(d.getHours()),
  mm: (d) => deuxChiffres(d.getMinutes()),
  d: (d) => String(d.getDate()),
};

/** Heure locale, RangeError sur une date invalide, comme `format` de date-fns. */
export function formatFr(date: Date, motif: MotifDate): string {
  if (Number.isNaN(date.getTime())) throw new RangeError("Invalid time value");
  return motif.replace(/'([^']*)'|EEEE|EEE|MMMM|MMM|yyyy|HH|mm|d/g, (jeton, texte?: string) =>
    texte !== undefined ? texte : JETONS[jeton](date)
  );
}
