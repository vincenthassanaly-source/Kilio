// Calendrier du moteur Officine : dates ISO « AAAA-MM-JJ » et arithmétique en
// UTC uniquement, donc identique sur Vercel (UTC), en dev local (Paris) et en
// test. Le moteur ne lit jamais l'horloge ni la table `jours_feries` : les
// jours fériés sont calculés (dates fixes + Pâques), pour rester déterministes.
// Module neutre (ni "use server" ni "use client").

import { shiftDate } from "@/lib/date/iso";

export type DateISO = string;

const FORMAT_ISO = /^\d{4}-\d{2}-\d{2}$/;
const MS_PAR_JOUR = 24 * 60 * 60 * 1000;

function parserDate(date: DateISO): Date {
  if (!FORMAT_ISO.test(date)) throw new RangeError(`Date invalide : ${date}`);
  const d = new Date(`${date}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== date) throw new RangeError(`Date invalide : ${date}`);
  return d;
}

function deuxChiffres(n: number): string {
  return String(n).padStart(2, "0");
}

/** 0 = lundi … 6 = dimanche. */
export function jourDeLaSemaine(date: DateISO): number {
  return (parserDate(date).getUTCDay() + 6) % 7;
}

export function lundiDeLaSemaine(date: DateISO): DateISO {
  return shiftDate(date, -jourDeLaSemaine(date));
}

/** Les 7 dates (lundi → dimanche) de la semaine commençant ce lundi. */
export function joursDeLaSemaine(lundi: DateISO): DateISO[] {
  if (jourDeLaSemaine(lundi) !== 0) throw new RangeError(`${lundi} n'est pas un lundi`);
  return Array.from({ length: 7 }, (_, i) => shiftDate(lundi, i));
}

/** Lundi de la semaine de jeu n° `semaine` (0 = semaine du `debut`). */
export function lundiDeSemaineDeJeu(debut: DateISO, semaine: number): DateISO {
  if (!Number.isInteger(semaine) || semaine < 0) throw new RangeError("Numéro de semaine invalide");
  return shiftDate(lundiDeLaSemaine(debut), 7 * semaine);
}

/** Numéro de la semaine de jeu contenant `date` (négatif avant le début). */
export function semaineDeJeu(debut: DateISO, date: DateISO): number {
  const ecart = (parserDate(date).getTime() - parserDate(lundiDeLaSemaine(debut)).getTime()) / MS_PAR_JOUR;
  return Math.floor(ecart / 7);
}

/** Dimanche de Pâques (algorithme de Meeus/Jones/Butcher, calendrier grégorien). */
export function paques(annee: number): DateISO {
  if (!Number.isInteger(annee) || annee < 1583) throw new RangeError("Année invalide");
  const a = annee % 19;
  const b = Math.floor(annee / 100);
  const c = annee % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const mois = Math.floor((h + l - 7 * m + 114) / 31);
  const jour = ((h + l - 7 * m + 114) % 31) + 1;
  return `${annee}-${deuxChiffres(mois)}-${deuxChiffres(jour)}`;
}

const cacheFeries = new Map<number, ReadonlyMap<DateISO, string>>();

/** Jours fériés légaux de métropole d'une année : date → libellé. */
export function joursFeries(annee: number): ReadonlyMap<DateISO, string> {
  const connu = cacheFeries.get(annee);
  if (connu) return connu;
  const paq = paques(annee);
  const fixe = (mois: number, jour: number) => `${annee}-${deuxChiffres(mois)}-${deuxChiffres(jour)}`;
  const feries = new Map<DateISO, string>([
    [fixe(1, 1), "Jour de l'an"],
    [shiftDate(paq, 1), "Lundi de Pâques"],
    [fixe(5, 1), "Fête du Travail"],
    [fixe(5, 8), "Victoire 1945"],
    [shiftDate(paq, 39), "Ascension"],
    [shiftDate(paq, 50), "Lundi de Pentecôte"],
    [fixe(7, 14), "Fête nationale"],
    [fixe(8, 15), "Assomption"],
    [fixe(11, 1), "Toussaint"],
    [fixe(11, 11), "Armistice 1918"],
    [fixe(12, 25), "Noël"],
  ]);
  cacheFeries.set(annee, feries);
  return feries;
}

export function estFerie(date: DateISO): boolean {
  parserDate(date);
  return joursFeries(Number(date.slice(0, 4))).has(date);
}

/**
 * Jour d'ouverture ordinaire de l'officine : du lundi au samedi, hors jours
 * fériés. Hypothèse de modélisation (gardes et horaires particuliers non
 * modélisés en v1).
 */
export function estJourOuvre(date: DateISO): boolean {
  return jourDeLaSemaine(date) < 6 && !estFerie(date);
}

export function moisDe(date: DateISO): string {
  parserDate(date);
  return date.slice(0, 7);
}

export function dernierJourDuMois(annee: number, mois: number): number {
  if (!Number.isInteger(mois) || mois < 1 || mois > 12) throw new RangeError("Mois invalide");
  return new Date(Date.UTC(annee, mois, 0)).getUTCDate();
}

export function estFinDeMois(date: DateISO): boolean {
  const d = parserDate(date);
  return d.getUTCDate() === dernierJourDuMois(d.getUTCFullYear(), d.getUTCMonth() + 1);
}

/** Exercice comptable = année civile (hypothèse de modélisation). */
export function estFinDExercice(date: DateISO): boolean {
  parserDate(date);
  return date.endsWith("-12-31");
}

export function finsDeMoisDansLaSemaine(lundi: DateISO): DateISO[] {
  return joursDeLaSemaine(lundi).filter(estFinDeMois);
}
