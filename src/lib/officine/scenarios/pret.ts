// Prêt d'acquisition : mensualités constantes, échéancier mois par mois. Chaque
// échéance tombe le dernier jour du mois, pour coïncider avec les clôtures
// mensuelles du moteur. Montants en centimes entiers.

import { arrondir, type Centimes } from "../argent";
import { dernierJourDuMois, type DateISO } from "../calendrier";

export type Pret = {
  capital: Centimes;
  /** Taux annuel nominal (0,04 pour 4 %). */
  tauxAnnuel: number;
  dureeMois: number;
  /** Mensualité constante, arrondie au centime (la dernière échéance s'ajuste). */
  mensualite: Centimes;
  /** Date de déblocage des fonds. */
  dateDebut: DateISO;
};

export type EcheancePret = {
  rang: number;
  date: DateISO;
  capital: Centimes;
  interets: Centimes;
  total: Centimes;
  /** Capital restant dû après l'échéance. */
  restant: Centimes;
};

export function creerPret(entree: { capital: Centimes; tauxAnnuel: number; dureeMois: number; dateDebut: DateISO }): Pret {
  const { capital, tauxAnnuel, dureeMois, dateDebut } = entree;
  if (!Number.isSafeInteger(capital) || capital <= 0) throw new RangeError("Capital emprunté invalide");
  if (!Number.isFinite(tauxAnnuel) || tauxAnnuel < 0) throw new RangeError("Taux invalide");
  if (!Number.isInteger(dureeMois) || dureeMois <= 0) throw new RangeError("Durée invalide");
  const r = tauxAnnuel / 12;
  const mensualite = r === 0 ? arrondir(capital / dureeMois) : arrondir((capital * r) / (1 - Math.pow(1 + r, -dureeMois)));
  return { capital, tauxAnnuel, dureeMois, mensualite, dateDebut };
}

function finDeMois(depart: DateISO, decalageMois: number): DateISO {
  const annee = Number(depart.slice(0, 4));
  const mois0 = Number(depart.slice(5, 7)) - 1 + decalageMois;
  const a = annee + Math.floor(mois0 / 12);
  const m = (mois0 % 12) + 1;
  return `${a}-${String(m).padStart(2, "0")}-${String(dernierJourDuMois(a, m)).padStart(2, "0")}`;
}

/** Échéancier complet : une ligne par mois, la première un mois après le déblocage. */
export function echeancier(pret: Pret): EcheancePret[] {
  const r = pret.tauxAnnuel / 12;
  const lignes: EcheancePret[] = [];
  let restant = pret.capital;
  for (let rang = 1; rang <= pret.dureeMois; rang++) {
    const interets = arrondir(restant * r);
    const capital = rang === pret.dureeMois ? restant : pret.mensualite - interets;
    restant -= capital;
    lignes.push({ rang, date: finDeMois(pret.dateDebut, rang), capital, interets, total: capital + interets, restant });
  }
  return lignes;
}
