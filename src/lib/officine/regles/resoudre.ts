// Choix de la règle applicable à une date. Les règles d'une même clé ne doivent
// ni se chevaucher ni laisser de trou sur la période simulée : `verifierRegles`
// le contrôle (appelé par les tests sur tout le catalogue de règles).

import type { DateISO } from "../calendrier";
import type { RegleDatee } from "./types";

const FORMAT_ISO = /^\d{4}-\d{2}-\d{2}$/;

/** La règle en vigueur à `date` ; lève si aucune ou plusieurs s'appliquent. */
export function resoudre<T>(regles: readonly RegleDatee<T>[], date: DateISO): RegleDatee<T> {
  const applicables = regles.filter((r) => r.valableDu <= date && (r.valableAu === null || date <= r.valableAu));
  if (applicables.length === 0) throw new RangeError(`Aucune règle applicable au ${date}`);
  if (applicables.length > 1) throw new RangeError(`Plusieurs règles applicables au ${date}`);
  return applicables[0];
}

export function valeurA<T>(regles: readonly RegleDatee<T>[], date: DateISO): T {
  return resoudre(regles, date).valeur;
}

/** Liste les anomalies d'un jeu de règles (vide = cohérent). */
export function verifierRegles(regles: readonly RegleDatee<unknown>[]): string[] {
  const problemes: string[] = [];
  for (const r of regles) {
    const periode = `${r.valableDu} → ${r.valableAu ?? "…"}`;
    if (!FORMAT_ISO.test(r.valableDu) || (r.valableAu !== null && !FORMAT_ISO.test(r.valableAu))) {
      problemes.push(`Date mal formée (${periode})`);
    }
    if (r.valableAu !== null && r.valableAu < r.valableDu) problemes.push(`Période inversée (${periode})`);
    if (r.source.libelle.trim() === "") problemes.push(`Source manquante (${periode})`);
  }
  const triees = [...regles].sort((a, b) => a.valableDu.localeCompare(b.valableDu));
  for (let i = 1; i < triees.length; i++) {
    const precedente = triees[i - 1];
    if (precedente.valableAu === null || precedente.valableAu >= triees[i].valableDu) {
      problemes.push(`Chevauchement entre la règle du ${precedente.valableDu} et celle du ${triees[i].valableDu}`);
    }
  }
  return problemes;
}
