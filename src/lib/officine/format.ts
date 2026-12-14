// Formats d'affichage du module Officine (euros, pourcentages, dates en français).
// Module neutre (ni "use server" ni "use client").

import type { Centimes } from "./argent";
import type { ParametresTypologie } from "./scenarios/typologies";

const EUROS = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR" });
const EUROS_ENTIERS = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 });

/** « 1 234,56 € » */
export const euros = (centimes: Centimes): string => EUROS.format(centimes / 100);

/** « 1 235 € » : pour les grands montants, sans centimes. */
export const eurosEntiers = (centimes: Centimes): string => EUROS_ENTIERS.format(centimes / 100);

const MILLIERS = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 1 });

/** « 8,2 k€ » : étiquette courte d'un graphique (espace insécable : « k€ » ne passe jamais seul à la ligne). */
export const milliersEuros = (centimes: Centimes): string => `${MILLIERS.format(centimes / 100000)}\u00a0k€`;

/** 0,2834 → « 28,3 % » */
export function pourcentage(part: number, decimales = 1): string {
  return `${(part * 100).toFixed(decimales).replace(".", ",")} %`;
}

/**
 * Typographie française d'un texte affiché : espace insécable avant « % », « € », « : », « ; » et « » », après « « », dans les milliers et entre le jour et le mois d'une date courte (« 27,6 % », « 43 894 € »), pour qu'un signe ne parte jamais seul en début de ligne. À n'appliquer qu'au texte
 * VISIBLE : les noms accessibles et les valeurs comparées restent en espaces ordinaires.
 */
export function insecables(texte: string): string {
  return texte
    .replace(/ (?=[%€:;»])/g, "\u00a0")
    .replace(/« /g, "«\u00a0")
    .replace(/(\d) (?=\d{3}\b)/g, "$1\u00a0")
    // Jour et mois d'une date courte : « 4 oct. » ne se coupe pas entre le 4 et « oct. ».
    .replace(/(\d(?:er)?) (?=(?:janv|févr|mars|avr|mai|juin|juil|août|sept|oct|nov|déc)\b)/g, "$1\u00a0");
}

const dateUtc = (iso: string) => new Date(`${iso}T00:00:00Z`);

/** « 1 janv. » s'écrit « 1er janv. » : la mise en forme du navigateur ne le fait pas. */
const premierDuMois = (date: string) => date.replace(/(^|\s)1(?=\s)/, "$11er");

/** « 4 janv. » */
export function dateCourte(iso: string): string {
  return premierDuMois(dateUtc(iso).toLocaleDateString("fr-FR", { day: "numeric", month: "short", timeZone: "UTC" }));
}

/** « lundi 4 janvier 2027 » */
export function dateLongue(iso: string): string {
  return premierDuMois(dateUtc(iso).toLocaleDateString("fr-FR", { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }));
}

/**
 * Ligne d'aide au choix du type d'officine (feuille « Nouvelle partie ») : CA moyen CGP de la zone et loyer relatif
 * (hypothèse de modélisation), au lieu du libellé de zone CGP qui répétait ou contredisait le type.
 */
export function resumeTypologie(t: ParametresTypologie): string {
  const millions = (t.caMoyen / 100 / 1_000_000).toFixed(1).replace(".", ",");
  // Le loyer par zone n'est pas publié par CGP : multiplicateur de modélisation (confiance N), dit comme une estimation.
  const ecart = Math.round((t.multiplicateurLoyer - 1) * 100);
  const loyer = ecart === 0 ? "loyer moyen" : `loyer ${ecart > 0 ? "+" : "−"}${Math.abs(ecart)} %`;
  return `CA moyen ${millions} M€ par an · ${loyer} (estimation)`;
}

/** Plus grande graine acceptée (entier signé 32 bits). */
export const GRAINE_MAX = 2 ** 31 - 1;
export const MESSAGE_GRAINE = "La graine est un nombre entier de 0 à 2 147 483 647.";

/** Graine saisie sans ses espaces (« 12 345 » → 12345) ; undefined si vide (tirée au hasard) ; NaN si ce n'est pas un nombre. */
export function valeurGraine(texte: string): number | undefined {
  const brut = texte.replace(/\s/g, "");
  if (brut === "") return undefined;
  return /^\d+$/.test(brut) ? Number(brut) : NaN;
}

/** Erreur d'une graine saisie (chiffres et espaces seuls ; vide = tirée au hasard), ou null si elle est valable. */
export function erreurGraine(texte: string): string | null {
  const n = valeurGraine(texte);
  if (n === undefined) return null;
  return Number.isInteger(n) && n >= 0 && n <= GRAINE_MAX ? null : MESSAGE_GRAINE;
}

/** Position dans la partie : « Année 1 · semaine 12 » (semaine 0 = rien joué). */
export function periodeDeJeu(semainesJouees: number): string {
  return `Année ${Math.floor(semainesJouees / 52) + 1} · semaine ${semainesJouees % 52}`;
}

/** Cible d'un retour en arrière, après « Revenir » ou « ramenée » : la reprise ne se dit pas « semaine 0 ». `cite` met la semaine entre guillemets. */
export function retourVers(semainesJouees: number, cite = false): string {
  if (semainesJouees === 0) return "au début de la partie";
  return cite ? `à « ${periodeDeJeu(semainesJouees)} »` : `à ${periodeDeJeu(semainesJouees)}`;
}

/** Où en est une partie, pour sa carte et son en-tête : « Pas encore commencée » plutôt que « semaine 0 » (terme du moteur). */
export function avancementPartie(semainesJouees: number): string {
  return semainesJouees === 0 ? "Pas encore commencée" : periodeDeJeu(semainesJouees);
}
