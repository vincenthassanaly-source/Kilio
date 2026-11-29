// Contrôles d'intégrité de la comptabilité : une pièce équilibrée, un journal
// équilibré, un bilan équilibré, un compte de résultat qui n'oublie aucun
// compte. Chaque fonction renvoie la liste des anomalies (vide = cohérent) au
// lieu de lever, pour pouvoir toutes les afficher d'un coup dans un test.

import type { DateISO } from "../calendrier";
import { balance, bilan, compteDeResultat } from "./etats";
import type { Piece } from "./ecritures";
import { PLAN_COMPTABLE, compteParNumero } from "./plan";

const FORMAT_DATE: RegExp = /^\d{4}-\d{2}-\d{2}$/;

function dateValide(date: DateISO): boolean {
  return FORMAT_DATE.test(date) && !Number.isNaN(new Date(`${date}T00:00:00Z`).getTime());
}

/** Anomalies d'une pièce : identifiant, date, lignes, comptes connus, une seule colonne par ligne, débit = crédit. */
export function verifierPiece(piece: Piece): string[] {
  const problemes: string[] = [];
  if (piece.id.trim() === "") problemes.push("identifiant vide");
  if (!dateValide(piece.date)) problemes.push(`date invalide (${piece.date})`);
  if (piece.lignes.length < 2) problemes.push("moins de deux lignes");

  let debit = 0;
  let credit = 0;
  for (const ligne of piece.lignes) {
    if (!compteParNumero(ligne.compte)) problemes.push(`compte inconnu (${ligne.compte})`);
    if (!Number.isSafeInteger(ligne.debit) || !Number.isSafeInteger(ligne.credit) || ligne.debit < 0 || ligne.credit < 0) {
      problemes.push(`montant invalide sur le compte ${ligne.compte}`);
      continue;
    }
    if ((ligne.debit > 0) === (ligne.credit > 0)) problemes.push(`le compte ${ligne.compte} doit avoir un seul sens (débit ou crédit)`);
    debit += ligne.debit;
    credit += ligne.credit;
  }
  if (debit !== credit) problemes.push(`pièce déséquilibrée : débit ${debit}, crédit ${credit}`);
  return problemes;
}

/** Anomalies d'un journal : chaque pièce, identifiants uniques, total des débits = total des crédits. */
export function verifierPieces(pieces: readonly Piece[]): string[] {
  const problemes: string[] = [];
  const vus = new Set<string>();
  let debit = 0;
  let credit = 0;
  for (const piece of pieces) {
    for (const p of verifierPiece(piece)) problemes.push(`${piece.id} : ${p}`);
    if (vus.has(piece.id)) problemes.push(`${piece.id} : identifiant en double`);
    vus.add(piece.id);
    for (const ligne of piece.lignes) {
      debit += ligne.debit;
      credit += ligne.credit;
    }
  }
  if (debit !== credit) problemes.push(`journal déséquilibré : débit ${debit}, crédit ${credit}`);
  return problemes;
}

/** Le bilan (résultat de l'exercice en cours compris) doit équilibrer l'actif et le passif. */
export function verifierBilan(pieces: readonly Piece[]): string[] {
  const { totalActif, totalPassif } = bilan(pieces);
  return totalActif === totalPassif ? [] : [`bilan déséquilibré : actif ${totalActif}, passif ${totalPassif}`];
}

/** Le résultat net du compte de résultat doit égaler produits − charges sur tous les comptes de classes 6 et 7. */
export function verifierResultat(pieces: readonly Piece[]): string[] {
  let attendu = 0;
  for (const ligne of balance(pieces)) {
    if (ligne.compte.startsWith("7")) attendu += ligne.soldeCrediteur - ligne.soldeDebiteur;
    else if (ligne.compte.startsWith("6")) attendu -= ligne.soldeDebiteur - ligne.soldeCrediteur;
  }
  const obtenu = compteDeResultat(pieces).resultatNet;
  return obtenu === attendu ? [] : [`compte de résultat incomplet : résultat net ${obtenu}, attendu ${attendu}`];
}

/** Cohérence du plan : numéros uniques, poste de bilan sur l'actif et le passif seulement. */
export function verifierPlan(): string[] {
  const problemes: string[] = [];
  const vus = new Set<string>();
  for (const compte of PLAN_COMPTABLE) {
    if (vus.has(compte.numero)) problemes.push(`numéro en double (${compte.numero})`);
    vus.add(compte.numero);
    const bilanCompte = compte.nature === "actif" || compte.nature === "passif";
    if (bilanCompte !== (compte.poste !== undefined)) problemes.push(`poste de bilan incohérent (${compte.numero})`);
  }
  return problemes;
}
