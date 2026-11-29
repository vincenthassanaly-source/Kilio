// Formats d'affichage du module Officine (euros, pourcentages, dates en français).
// Module neutre (ni "use server" ni "use client").

import type { Centimes } from "./argent";

const EUROS = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const EUROS_ENTIERS = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

/** « 1 234,56 € » */
export const euros = (centimes: Centimes): string => EUROS.format(centimes / 100);

/** « 1 235 € » : pour les grands montants, sans centimes. */
export const eurosEntiers = (centimes: Centimes): string => EUROS_ENTIERS.format(centimes / 100);

/** 0,2834 → « 28,3 % » */
export function pourcentage(part: number, decimales = 1): string {
  return `${(part * 100).toFixed(decimales).replace(".", ",")} %`;
}

const dateUtc = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** « 4 janv. » */
export function dateCourte(iso: string): string {
  return dateUtc(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" });
}

/** « lundi 4 janvier 2027 » */
export function dateLongue(iso: string): string {
  return dateUtc(iso).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}

/** Position dans la partie : « Année 1 · semaine 12 » (semaine 0 = rien joué). */
export function periodeDeJeu(semainesJouees: number): string {
  return `Année ${Math.floor(semainesJouees / 52) + 1} · semaine ${semainesJouees % 52}`;
}
