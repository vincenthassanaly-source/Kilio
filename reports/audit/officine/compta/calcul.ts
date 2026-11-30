// Recalcule hors navigateur les états comptables des fixtures (A, B, B+13) avec le vrai code.
// Usage : npx tsx reports/audit/officine/compta/calcul.ts
import fs from "node:fs";
import { piecesDepuisLignes, lignesPourBase, type LigneEcritureBase } from "../../../../src/lib/officine/persistance";
import { compteDeResultat, bilan, balance, tresorerie, ratiosSurCa } from "../../../../src/lib/officine/compta/etats";
import { avancerSemaine } from "../../../../src/lib/officine/moteur/semaine";
import type { EtatOfficine } from "../../../../src/lib/officine/moteur/etat";

type Ligne = LigneEcritureBase & { partie_id: string; semaine: number };
type LigneEtat = { partie_id: string; semaine: number; etat: EtatOfficine };
type LigneRapport = { partie_id: string; semaine: number; rapport: Record<string, unknown> };

const f: { officine_ecritures: Ligne[]; officine_etats: LigneEtat[]; officine_rapports: LigneRapport[] } = JSON.parse(
  fs.readFileSync("e2e/officine-fixtures.json", "utf8"),
);
const ids = { A: "00000000-0000-4000-8000-0000000f0001", B: "00000000-0000-4000-8000-0000000f0002" };
const resume = (nom: string, lignes: LigneEcritureBase[]) => {
  const p = piecesDepuisLignes(lignes);
  const r = compteDeResultat(p); const b = bilan(p);
  const bal = balance(p);
  console.log(`\n== ${nom} : ${lignes.length} lignes, ${p.length} pièces`);
  console.log("CR", JSON.stringify({ ca: r.chiffreAffaires / 100, mc: r.margeCommerciale / 100, mbg: r.margeBruteGlobale / 100, ce: r.chargesExternes / 100, fp: r.fraisPersonnel / 100, impots: r.impotsTaxes / 100, cotis: r.cotisationsExploitant / 100, va: r.valeurAjoutee / 100, ebe: r.ebe / 100, rem: r.remunerationExploitant / 100, amort: r.dotationsAmortissements / 100, rex: r.resultatExploitation / 100, rf: r.resultatFinancier / 100, is: r.impotSurLesSocietes / 100, net: r.resultatNet / 100 }));
  console.log("ratios", JSON.stringify(ratiosSurCa(r)));
  console.log("bilan actif", b.actif.map((l) => `${l.libelle}=${l.montant / 100}`).join(" | "), "TOTAL", b.totalActif / 100);
  console.log("bilan passif", b.passif.map((l) => `${l.libelle}=${l.montant / 100}`).join(" | "), "TOTAL", b.totalPassif / 100, "equilibre", b.equilibre);
  console.log("balance", bal.length, "comptes;", bal.map((l) => `${l.compte}:${l.soldeDebiteur ? "D" : l.soldeCrediteur ? "C" : "0"}${(l.soldeDebiteur || l.soldeCrediteur) / 100}`).join(" "));
  const sd = bal.reduce((s, l) => s + l.soldeDebiteur, 0), sc = bal.reduce((s, l) => s + l.soldeCrediteur, 0);
  console.log("balance total D", sd / 100, "C", sc / 100, "trésorerie", tresorerie(p) / 100);
  const pieces = new Set(lignes.slice(-80).map((l) => l.piece)); console.log("journal 80 dernières lignes : pièces", pieces.size, "1re date", lignes.slice(-80)[0]?.date, "dernière", lignes.at(-1)?.date);
};
for (const [k, id] of Object.entries(ids)) resume(k, f.officine_ecritures.filter((l) => l.partie_id === id));
// B + 13 semaines (moteur réel, réglages inchangés)
const etats = f.officine_etats.filter((e) => e.partie_id === ids.B).sort((a, b) => a.semaine - b.semaine);
let etat = etats[etats.length - 1].etat;
const lignes: LigneEcritureBase[] = f.officine_ecritures.filter((l) => l.partie_id === ids.B);
for (let i = 0; i < 13; i++) { const r = avancerSemaine(etat); etat = r.etat; lignes.push(...lignesPourBase(r.pieces)); }
resume("B+13 (semaine 53)", lignes);
const clo = lignes.filter((l) => l.libelle.startsWith("Clôture de l'exercice")); console.log("lignes de clôture", clo.length, clo[0]?.date);
// rapport hebdo du Bord : CA et trésorerie de la dernière semaine B
const rap = f.officine_rapports.filter((r) => r.partie_id === ids.B).sort((a, b) => a.semaine - b.semaine).at(-1)!;
console.log("\nrapport B s40 clés", Object.keys(rap.rapport).join(","));
console.log(JSON.stringify(rap.rapport).slice(0, 1500));
