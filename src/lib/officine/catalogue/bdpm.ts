// Lecture des fichiers de la base de données publique des médicaments (BDPM).
// Format observé sur les fichiers réels (novembre 2026) : texte séparé par des
// tabulations, sans en-tête ; `CIS_CIP_bdpm` en UTF-8, `CIS_bdpm`,
// `CIS_GENER_bdpm` et `CIS_CIP_Dispo_Spec` en ISO-8859-1 (ces deux derniers
// avec des fins de ligne CRLF) ; dates JJ/MM/AAAA ; décimales à la virgule.
// Fonctions pures : le téléchargement et le décodage des octets sont à l'appelant.

import { arrondir, type Centimes } from "../argent";
import type { StatutRupture, TypeGenerique } from "./types";

/** Décode un fichier BDPM : UTF-8 si valide, sinon ISO-8859-1 (windows-1252). */
export function decoderTexte(octets: Uint8Array): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(octets).replace(/^﻿/, "");
  } catch {
    return new TextDecoder("windows-1252").decode(octets);
  }
}

/** Lignes non vides découpées en colonnes (fins de ligne LF ou CRLF). */
export function lignesTabulees(texte: string): string[][] {
  return texte
    .split("\n")
    .map((ligne) => ligne.replace(/\r$/, ""))
    .filter((ligne) => ligne.trim() !== "")
    .map((ligne) => ligne.split("\t").map((colonne) => colonne.trim()));
}

/** « 24,34 » → 2434 centimes ; vide ou invalide → `null`. */
export function parserDecimalFr(valeur: string): Centimes | null {
  const net = valeur.replace(/\s/g, "").replace(",", ".");
  if (!/^\d+(\.\d+)?$/.test(net)) return null;
  return arrondir(Number(net) * 100);
}

/** « 65% », « 65 % », « 30%;65% » → [65] / [65] / [30, 65]. */
export function parserTaux(valeur: string): number[] {
  return [...valeur.matchAll(/(\d+)\s*%/g)].map((m) => Number(m[1]));
}

/** « 16/03/2011 » → « 2011-03-16 ». */
export function dateFrVersIso(valeur: string): string | null {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(valeur);
  return m ? `${m[3]}-${m[2]}-${m[1]}` : null;
}

export type PresentationBdpm = {
  cis: string;
  cip7: string;
  libelle: string;
  statutAdmin: string;
  etatCommercialisation: string;
  dateCommercialisation: string | null;
  cip13: string;
  agrementCollectivites: boolean | null;
  tauxRemboursement: number[];
  prixMedicament: Centimes | null;
  prixPublic: Centimes | null;
  honoraire: Centimes | null;
};

/** `CIS_CIP_bdpm` : 13 colonnes, une ligne par boîte. */
export function parserPresentations(texte: string): PresentationBdpm[] {
  const presentations: PresentationBdpm[] = [];
  for (const c of lignesTabulees(texte)) {
    if (c.length < 12 || !/^\d{13}$/.test(c[6])) continue;
    presentations.push({
      cis: c[0],
      cip7: c[1],
      libelle: c[2],
      statutAdmin: c[3],
      etatCommercialisation: c[4],
      dateCommercialisation: dateFrVersIso(c[5]),
      cip13: c[6],
      agrementCollectivites: c[7] === "oui" ? true : c[7] === "non" ? false : null,
      tauxRemboursement: parserTaux(c[8]),
      prixMedicament: parserDecimalFr(c[9]),
      prixPublic: parserDecimalFr(c[10]),
      honoraire: parserDecimalFr(c[11]),
    });
  }
  return presentations;
}

export type SpecialiteBdpm = {
  cis: string;
  denomination: string;
  forme: string;
  statutAmm: string;
  etatCommercialisation: string;
  titulaire: string | null;
};

/** `CIS_bdpm` : une ligne par spécialité. */
export function parserSpecialites(texte: string): Map<string, SpecialiteBdpm> {
  const specialites = new Map<string, SpecialiteBdpm>();
  for (const c of lignesTabulees(texte)) {
    if (c.length < 7 || !/^\d+$/.test(c[0])) continue;
    specialites.set(c[0], {
      cis: c[0],
      denomination: c[1],
      forme: c[2],
      statutAmm: c[4],
      etatCommercialisation: c[6],
      titulaire: c[10] ? c[10] : null,
    });
  }
  return specialites;
}

export type GeneriqueBdpm = { groupe: string; libelleGroupe: string; type: TypeGenerique };

const TYPES_GENERIQUES: Record<string, TypeGenerique> = {
  "0": "princeps",
  "1": "generique",
  "2": "complement_posologique",
  "4": "generique_substituable",
};

/** `CIS_GENER_bdpm` : groupe, libellé, CIS, type, numéro de tri. Un CIS garde son premier groupe. */
export function parserGeneriques(texte: string): Map<string, GeneriqueBdpm> {
  const generiques = new Map<string, GeneriqueBdpm>();
  for (const c of lignesTabulees(texte)) {
    if (c.length < 4) continue;
    const type = TYPES_GENERIQUES[c[3]];
    if (!type || generiques.has(c[2])) continue;
    generiques.set(c[2], { groupe: c[0], libelleGroupe: c[1], type });
  }
  return generiques;
}

export type DisponibiliteBdpm = {
  cis: string;
  /** `null` : toutes les présentations de la spécialité sont concernées. */
  cip13: string | null;
  /** 1 rupture, 2 tension, 3 arrêt de commercialisation, 4 remise à disposition. */
  code: number;
  dateDebut: string | null;
  dateRemiseADisposition: string | null;
};

/** `CIS_CIP_Dispo_Spec` : fiches de disponibilité publiées par l'ANSM. */
export function parserDisponibilites(texte: string): DisponibiliteBdpm[] {
  const fiches: DisponibiliteBdpm[] = [];
  for (const c of lignesTabulees(texte)) {
    if (c.length < 5 || !/^\d+$/.test(c[0]) || !/^[1-4]$/.test(c[2])) continue;
    fiches.push({
      cis: c[0],
      cip13: /^\d{13}$/.test(c[1]) ? c[1] : null,
      code: Number(c[2]),
      dateDebut: dateFrVersIso(c[4]),
      dateRemiseADisposition: dateFrVersIso(c[6] ?? ""),
    });
  }
  return fiches;
}

/** Ruptures et tensions en cours (fiches sans remise à disposition), par CIS et par CIP13 ; la rupture l'emporte sur la tension. */
export function rupturesEnCours(fiches: readonly DisponibiliteBdpm[]): {
  parCis: Map<string, StatutRupture>;
  parCip: Map<string, StatutRupture>;
} {
  const parCis = new Map<string, StatutRupture>();
  const parCip = new Map<string, StatutRupture>();
  for (const f of fiches) {
    if ((f.code !== 1 && f.code !== 2) || f.dateRemiseADisposition !== null) continue;
    const statut: StatutRupture = f.code === 1 ? "rupture" : "tension";
    const cible = f.cip13 === null ? parCis : parCip;
    const cle = f.cip13 ?? f.cis;
    if (cible.get(cle) !== "rupture") cible.set(cle, statut);
  }
  return { parCis, parCip };
}
