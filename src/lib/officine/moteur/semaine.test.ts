import { describe, expect, it } from "vitest";
import type { Piece } from "../compta/ecritures";
import { balance, bilan, compteDeResultat, ratiosSurCa, soldesParCompte, tresorerie } from "../compta/etats";
import { estPieceDeCloture, piecesDeLExercice, piecesJusquaLaFin } from "../compta/exercices";
import { verifierBilan, verifierPieces, verifierResultat } from "../compta/invariants";
import { echeancier } from "../scenarios/pret";
import { genererOfficine, pieceOuvertureReprise } from "../scenarios/reprise";
import { profilEconomique } from "../scenarios/profil";
import { TYPOLOGIES, TYPOLOGIES_ORDRE } from "../scenarios/typologies";
import { creerEtatInitial, validerDecisions, type EtatOfficine } from "./etat";
import { avancerSemaine, simulerSemaines, volumeVenteLibre } from "./semaine";

const DATE = "2027-01-04";

function partie(type: (typeof TYPOLOGIES_ORDRE)[number] = "urbain", graine = 5, chiffreAffaires: number = TYPOLOGIES[type].caMoyen) {
  const officine = genererOfficine({ typologie: type, graine, dateOuverture: DATE, chiffreAffaires });
  return { officine, etat: creerEtatInitial(officine), ouverture: pieceOuvertureReprise(officine) };
}

const relatif = (obtenu: number, cible: number) => Math.abs(obtenu - cible) / cible;

describe.each(TYPOLOGIES_ORDRE)("une année d'exploitation : %s", (type) => {
  const { officine, etat, ouverture } = partie(type);
  const annee = simulerSemaines(etat, 52);
  const tout = [ouverture, ...annee.pieces];
  const sansCloture = tout.filter((p) => !p.libelle.startsWith("Clôture"));
  const cible = profilEconomique(type, officine.chiffreAffaires);
  const cr = compteDeResultat(sansCloture);
  const ratios = ratiosSurCa(cr);
  const partCible = (montant: number) => montant / cible.chiffreAffaires;

  it("retrouve le chiffre d'affaires, la marge et les charges de l'officine de référence (CGP)", () => {
    expect(relatif(cr.chiffreAffaires, cible.chiffreAffaires)).toBeLessThan(0.02);
    expect(relatif(ratios.margeBruteGlobale, partCible(cible.margeBruteGlobale))).toBeLessThan(0.03);
    expect(relatif(ratios.fraisPersonnel, partCible(cible.fraisPersonnel))).toBeLessThan(0.03);
    expect(relatif(ratios.loyer, partCible(cible.loyer))).toBeLessThan(0.03);
    expect(relatif(ratios.ebe, partCible(cible.ebe))).toBeLessThan(0.06);
  });

  it("calcule des cotisations de l'exploitant (barème 2026) proches des 1,70 % du CA de CGP", () => {
    const part = cr.cotisationsExploitant / cr.chiffreAffaires;
    expect(part).toBeGreaterThan(0.014);
    expect(part).toBeLessThan(0.019);
  });

  it("garde un journal cohérent, un bilan équilibré et un compte de résultat complet", () => {
    expect(verifierPieces(tout)).toEqual([]);
    expect(verifierBilan(tout)).toEqual([]);
    expect(verifierResultat(tout)).toEqual([]);
  });

  it("clôture l'exercice : comptes de gestion soldés, résultat viré au compte 120, impôt calculé", () => {
    for (const [compte, solde] of Object.entries(annee.etat.soldes)) {
      if (/^[67]/.test(compte)) expect(solde, compte).toBe(0);
    }
    expect(-annee.etat.soldes["120"]).toBe(cr.resultatNet);
    expect(cr.impotSurLesSocietes).toBeGreaterThan(0);
    expect(annee.etat.decaissements.some((d) => d.compte === "444")).toBe(true);
  });

  it("rembourse l'emprunt selon l'échéancier, une échéance par mois à partir de février", () => {
    const echeances = echeancier(officine.pret).slice(0, 11);
    const rembourse = echeances.reduce((s, e) => s + e.capital, 0);
    expect(annee.etat.soldes["164"]).toBe(-(officine.pret.capital - rembourse));
  });

  it("garde une trésorerie positive et un stock proche de sa cible", () => {
    expect(tresorerie(tout)).toBeGreaterThan(0);
    const dernier = annee.rapports[51];
    expect(Math.abs(dernier.joursDeStock - annee.etat.decisions.joursStockCible)).toBeLessThan(6);
  });
});

describe("avancerSemaine", () => {
  const { etat } = partie();

  it("est déterministe et ne modifie pas l'état reçu", () => {
    const avant = JSON.stringify(etat);
    const a = avancerSemaine(etat);
    const b = avancerSemaine(etat);
    expect(JSON.stringify(etat)).toBe(avant);
    expect(JSON.stringify(a)).toBe(JSON.stringify(b));
    expect(a.etat.semaine).toBe(1);
  });

  it("rejoue la même année avec la même graine, et une année différente avec une autre", () => {
    const x = simulerSemaines(etat, 20).rapports.map((r) => r.chiffreAffaires);
    expect(simulerSemaines(etat, 20).rapports.map((r) => r.chiffreAffaires)).toEqual(x);
    const autre = simulerSemaines(partie("urbain", 6, TYPOLOGIES.urbain.caMoyen).etat, 20).rapports.map((r) => r.chiffreAffaires);
    expect(autre).not.toEqual(x);
  });

  it("garde un état compact (stockable tel quel en base)", () => {
    expect(JSON.stringify(simulerSemaines(etat, 30).etat).length).toBeLessThan(20000);
  });

  it("répartit le chiffre d'affaires sur les jours d'ouverture, dimanche fermé", () => {
    const { rapport } = avancerSemaine(etat);
    expect(rapport.parJour).toHaveLength(7);
    expect(rapport.parJour.reduce((s, j) => s + j.chiffreAffaires, 0)).toBe(rapport.chiffreAffaires);
    expect(rapport.parJour[6].chiffreAffaires).toBe(0);
    expect(rapport.joursOuvres).toBe(6);
    expect(rapport.debut).toBe("2027-01-04");
    expect(rapport.fin).toBe("2027-01-10");
  });

  it("déduit les honoraires des boîtes dispensées et la marge brute globale du détail des ventes", () => {
    const { rapport } = avancerSemaine(etat);
    expect(rapport.boites).toBeGreaterThan(1000);
    expect(rapport.ordonnances).toBeCloseTo(rapport.boites / 2.4, 6);
    expect(rapport.margeBruteGlobale).toBe(rapport.margeCommerciale + rapport.ventes.honoraires + rapport.ventes.prestations);
    const { honoraires, prestations, ...marchandises } = rapport.ventes;
    expect(Object.values(marchandises).reduce((s, v) => s + v, 0) + honoraires + prestations).toBe(rapport.chiffreAffaires);
  });

  it("encaisse le tiers payant de la semaine suivante et solde la dette d'ouverture en six semaines", () => {
    const r = simulerSemaines(etat, 7);
    expect(r.etat.encaissements.every((e) => e.semaine >= 7)).toBe(true);
    expect(r.rapports[0].creancesTiersPayant).toBeGreaterThan(0);
  });
});

describe("événements et saisonnalité", () => {
  const { etat } = partie();
  const rapports = simulerSemaines(etat, 52).rapports;

  it("annonce la baisse du plancher de marge des grossistes la troisième semaine (20 janvier 2027)", () => {
    expect(rapports[2].reformes.map((r) => r.id)).toEqual(["marge-grossiste-2027"]);
    expect(rapports[2].alertes.some((a) => a.includes("Réforme en vigueur"))).toBe(true);
    expect(rapports[1].reformes).toEqual([]);
    expect(rapports[3].reformes).toEqual([]);
  });

  it("vend plus de médication familiale en hiver et plus de parapharmacie en été", () => {
    const somme = (cle: "otc" | "para", de: number, a: number) => rapports.slice(de, a).reduce((s, r) => s + r.ventes[cle], 0);
    expect(somme("otc", 0, 6)).toBeGreaterThan(somme("otc", 24, 30) * 1.15);
    expect(somme("para", 24, 30)).toBeGreaterThan(somme("para", 0, 6) * 1.1);
  });

  it("ferme l'officine les jours fériés : le lundi de Pâques (29 mars 2027) retire un jour d'ouverture", () => {
    const semainePaques = rapports.find((r) => r.debut === "2027-03-29")!;
    expect(semainePaques.joursOuvres).toBe(5);
  });
});

describe("décisions du joueur", () => {
  it("un stock cible très bas fait perdre des ventes et libère de la trésorerie", () => {
    const { etat } = partie();
    const base = simulerSemaines(etat, 26);
    const maigre = simulerSemaines({ ...etat, decisions: validerDecisions(etat.decisions, { joursStockCible: 15 }) }, 26);
    const ca = (r: typeof base) => r.rapports.reduce((s, x) => s + x.chiffreAffaires, 0);
    expect(ca(maigre)).toBeLessThan(ca(base) * 0.99);
    expect(maigre.etat.stockCout).toBeLessThan(base.etat.stockCout);
    expect(maigre.etat.soldes["512"]).toBeGreaterThan(base.etat.soldes["512"]);
  });

  it("relever les prix de la vente libre augmente le taux de marge mais réduit les volumes", () => {
    const { etat } = partie();
    const base = simulerSemaines(etat, 12);
    const cher = simulerSemaines({ ...etat, decisions: validerDecisions(etat.decisions, { coefficientPrixNonRemboursable: 1.1 }) }, 12);
    const libre = (r: typeof base) => r.rapports.reduce((s, x) => s + x.ventes.otc + x.ventes.para, 0);
    const taux = (r: typeof base) => r.rapports.reduce((s, x) => s + x.margeCommerciale, 0) / r.rapports.reduce((s, x) => s + x.chiffreAffaires, 0);
    expect(libre(cher)).toBeLessThan(libre(base));
    expect(taux(cher)).toBeGreaterThan(taux(base));
  });

  it.each(TYPOLOGIES_ORDRE)("le prix de la vente libre a un sommet au-dessus de la référence, puis la marge baisse (%s)", (typologie) => {
    const etat = creerEtatInitial(genererOfficine({ typologie, graine: 9, dateOuverture: "2027-01-04" }));
    const marge = (coefficientPrixNonRemboursable: number) =>
      simulerSemaines({ ...etat, decisions: validerDecisions(etat.decisions, { coefficientPrixNonRemboursable }) }, 13).rapports.reduce((s, r) => s + r.margeBruteGlobale, 0);
    const prix = Array.from({ length: 41 }, (_, i) => Math.round((0.85 + i / 100) * 100) / 100);
    const marges = prix.map(marge);
    const sommet = prix[marges.indexOf(Math.max(...marges))];
    expect(sommet).toBeGreaterThanOrEqual(1.05);
    expect(sommet).toBeLessThanOrEqual(1.15);
    // Un seul sommet : la marge monte jusqu'à lui, puis descend, et le prix le plus haut rapporte moins que la référence.
    prix.slice(1).forEach((p, i) => expect(Math.sign(marges[i + 1] - marges[i]), `${p}`).toBe(p <= sommet ? 1 : -1));
    expect(marge(1.25)).toBeLessThan(marge(1));
  });

  it("les départs de clients : inchangés jusqu'au prix de référence, sans saut au passage, toujours plus nombreux ensuite", () => {
    for (const c of [0.85, 0.88, 0.95, 1]) expect(volumeVenteLibre(c)).toBeCloseTo(c ** -1.5, 12);
    expect(volumeVenteLibre(1.0001)).toBeCloseTo(1, 3);
    for (let c = 0.86; c <= 1.25; c += 0.01) expect(volumeVenteLibre(c)).toBeLessThan(volumeVenteLibre(c - 0.01));
  });

  it("acheter plus de génériques en direct augmente la marge, sans changer le chiffre d'affaires", () => {
    const { etat } = partie();
    const gros = simulerSemaines({ ...etat, decisions: validerDecisions(etat.decisions, { partDirectGeneriques: 0 }) }, 8);
    const direct = simulerSemaines({ ...etat, decisions: validerDecisions(etat.decisions, { partDirectGeneriques: 1 }) }, 8);
    const marge = (r: typeof gros) => r.rapports.reduce((s, x) => s + x.margeCommerciale, 0);
    expect(marge(direct)).toBeGreaterThan(marge(gros));
  });

  it("la remise négociée sur les génériques est plafonnée à 40 % par la loi", () => {
    const { etat } = partie();
    expect(() => validerDecisions(etat.decisions, { remiseGeneriques: 0.5 })).toThrow(RangeError);
  });
});

describe("validerDecisions", () => {
  const { etat } = partie();

  it("fusionne les modifications valides", () => {
    expect(validerDecisions(etat.decisions, { coefficientPrixNonRemboursable: 1.05 }).coefficientPrixNonRemboursable).toBe(1.05);
  });

  it("refuse les valeurs hors limites ou non numériques", () => {
    expect(() => validerDecisions(etat.decisions, { joursStockCible: 5 })).toThrow(RangeError);
    expect(() => validerDecisions(etat.decisions, { joursStockCible: 200 })).toThrow(RangeError);
    expect(() => validerDecisions(etat.decisions, { coefficientPrixNonRemboursable: 2 })).toThrow(RangeError);
    expect(() => validerDecisions(etat.decisions, { partDirectGeneriques: Number.NaN })).toThrow(RangeError);
  });
});

describe("état initial", () => {
  it("encaisse les créances et règle la dette fournisseurs d'ouverture", () => {
    const { etat, officine } = partie();
    const creances = etat.encaissements.reduce((s, e) => s + e.montant, 0);
    expect(creances).toBe(officine.acquisition.creancesTiersPayant);
    expect(etat.decaissements.reduce((s, e) => s + e.montant, 0)).toBe(officine.acquisition.fournisseurs);
    expect(etat.semaine).toBe(0);
    expect(etat.stockCout).toBe(officine.acquisition.stock);
  });

  it("vise par défaut le stock de départ", () => {
    const { etat, officine } = partie();
    const jours = officine.acquisition.stock / (officine.profil.achatsMarchandises / 365);
    expect(etat.decisions.joursStockCible).toBe(Math.round(jours));
  });
});

describe("robustesse", () => {
  it("joue une année pour de nombreuses graines sans anomalie comptable", () => {
    for (const type of TYPOLOGIES_ORDRE) {
      for (let graine = 1; graine <= 8; graine++) {
        const { etat, ouverture } = partie(type, graine, undefined);
        const annee = simulerSemaines(etat as EtatOfficine, 52);
        const tout = [ouverture, ...annee.pieces];
        expect(verifierPieces(tout), `${type} ${graine}`).toEqual([]);
        expect(verifierBilan(tout), `${type} ${graine}`).toEqual([]);
      }
    }
  });

  it("enchaîne plusieurs exercices : les années suivantes restent équilibrées", () => {
    const { etat, ouverture } = partie("rural", 9);
    const trois = simulerSemaines(etat, 52 * 3);
    const tout = [ouverture, ...trois.pieces];
    expect(verifierPieces(tout)).toEqual([]);
    expect(verifierBilan(tout)).toEqual([]);
    expect(trois.etat.semaine).toBe(156);
  });
});

describe("semaine à cheval sur le 31 décembre", () => {
  // Lundi 31 décembre 2029 : un jour ouvré dans l'exercice 2029, quatre en 2030 (le 1er janvier est férié).
  const officine = genererOfficine({ typologie: "urbain", graine: 3, dateOuverture: "2029-11-05" });
  const ouverture = pieceOuvertureReprise(officine);
  const jeu = simulerSemaines(creerEtatInitial(officine), 10);
  const tout = [ouverture, ...jeu.pieces];
  const aCheval = jeu.rapports.find((r) => r.debut === "2029-12-31")!;
  const pieces = jeu.pieces.filter((p) => p.id.startsWith(`S${aCheval.semaine}-`));
  const htVentes = (p: Piece) => p.lignes.filter((l) => /^70/.test(l.compte)).reduce((s, l) => s + l.credit, 0);

  it("date chaque opération dans son exercice : rien de 2030 n'est passé avant la clôture de 2029", () => {
    const iCloture = pieces.findIndex(estPieceDeCloture);
    expect(iCloture).toBeGreaterThan(-1);
    for (const p of pieces.slice(0, iCloture)) expect(p.date, p.id).toBe("2029-12-31");
    for (const p of pieces.slice(iCloture + 1)) expect(p.date > "2029-12-31", p.id).toBe(true);
  });

  it("répartit les ventes de la semaine entre les deux exercices, au prorata des jours ouvrés", () => {
    const ventes = pieces.filter((p) => p.journal === "VE");
    expect(ventes.map((p) => p.date)).toEqual(["2029-12-31", "2030-01-05"]);
    expect(htVentes(ventes[0]) + htVentes(ventes[1])).toBe(aCheval.chiffreAffaires);
    // Le lundi 31 pèse 1,12 sur 1,12 + 1 + 0,98 + 1,08 + 0,9 (mardi 1er janvier férié).
    expect(htVentes(ventes[0]) / aCheval.chiffreAffaires).toBeCloseTo(1.12 / 5.08, 3);
  });

  it("balance au 31/12 : comptes de gestion soldés, résultat viré = compte de résultat de l'exercice", () => {
    const fin2029 = piecesJusquaLaFin(tout, 2029);
    for (const l of balance(fin2029)) {
      if (/^[67]/.test(l.compte)) expect(l.soldeDebiteur - l.soldeCrediteur, l.compte).toBe(0);
    }
    const virement = pieces.find(estPieceDeCloture)!.lignes.find((l) => l.compte === "120")!;
    expect(virement.credit - virement.debit).toBe(compteDeResultat(piecesDeLExercice(tout, 2029)).resultatNet);
  });

  it("bilan de fin d'exercice équilibré, sans résultat en cours après la clôture ; état et journal concordent", () => {
    const b = bilan(piecesJusquaLaFin(tout, 2029));
    expect(b.equilibre).toBe(true);
    expect(b.passif.find((l) => l.poste === "resultat_en_cours")).toBeUndefined();
    expect(verifierPieces(tout)).toEqual([]);
    expect(verifierBilan(tout)).toEqual([]);
    for (const [compte, solde] of soldesParCompte(tout)) expect(jeu.etat.soldes[compte] ?? 0, compte).toBe(solde);
  });

  it("une semaine sans 31 décembre reste datée de son dernier jour ouvré, en une seule pièce de ventes", () => {
    const avant = jeu.rapports.find((r) => r.debut === "2029-12-24")!;
    const ventes = jeu.pieces.filter((p) => p.id.startsWith(`S${avant.semaine}-`) && p.journal === "VE");
    expect(ventes.map((p) => p.date)).toEqual(["2029-12-29"]);
  });
});
