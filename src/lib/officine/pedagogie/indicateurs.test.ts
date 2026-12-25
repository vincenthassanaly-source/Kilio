import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { ComptabiliteDto, PointHistorique } from "../dto";
import { compteDeResultat, ratiosSurCa } from "../compta/etats";
import { creerEtatInitial, type EtatOfficine } from "../moteur/etat";
import { simulerSemaines, type RapportSemaine } from "../moteur/semaine";
import { genererOfficine } from "../scenarios/reprise";
import { REFERENCE_CGP } from "../scenarios/cgp";
import { trouverTerme } from "./glossaire";
import {
  JOURS_MIN_EBE,
  SEUILS_STOCK,
  TOLERANCES,
  comparer,
  conseil,
  confianceMinimale,
  debriefHebdomadaire,
  expliquerIndicateurs,
  plusGrosMouvement,
  tauxDeServiceModele,
  verdictPour,
  type EntreePedagogie,
  type Explication,
} from "./indicateurs";

const etat0 = creerEtatInitial(genererOfficine({ typologie: "urbain", graine: 4, dateOuverture: "2027-01-04" }));
const jouees = simulerSemaines(etat0, 6);
const rapport = jouees.rapports[5];
const etat = jouees.etat;
const historique: PointHistorique[] = jouees.rapports.map((r) => ({
  semaine: r.semaine + 1,
  debut: r.debut,
  chiffreAffaires: r.chiffreAffaires,
  margeBruteGlobale: r.margeBruteGlobale,
  tresorerie: r.tresorerie,
}));
const entree: EntreePedagogie = { rapport, etat, historique };

const parCle = (explications: Explication[], cle: string) => {
  const e = explications.find((x) => x.cle === cle);
  if (!e) throw new Error(`Indicateur absent : ${cle}`);
  return e;
};

describe("expliquerIndicateurs : valeurs exactes sur une partie de 6 semaines (urbain, graine 4)", () => {
  const explications = expliquerIndicateurs(entree);

  it("reprend les chiffres du rapport de la semaine du 8 au 14 février 2027", () => {
    expect(rapport.debut).toBe("2027-02-08");
    expect(parCle(explications, "chiffreAffaires").valeur).toBe(4259684);
    expect(parCle(explications, "margeBruteGlobale").valeur).toBe(1208422);
    expect(parCle(explications, "tresorerie").valeur).toBe(12974881);
    expect(parCle(explications, "joursDeStock").valeur).toBeCloseTo(47.52886890999223, 9);
    expect(parCle(explications, "tauxDeService").valeur).toBe(0.995);
    expect(parCle(explications, "remiseGeneriques").valeur).toBe(0.28);
  });

  it("présente les indicateurs dans l'ordre, sans EBE tant que la comptabilité n'est pas fournie", () => {
    expect(explications.map((e) => e.cle)).toEqual([
      "chiffreAffaires",
      "margeBruteGlobale",
      "tresorerie",
      "joursDeStock",
      "tauxDeService",
      "remiseGeneriques",
    ]);
  });

  it("formate les valeurs pour l'écran", () => {
    expect(parCle(explications, "joursDeStock").valeurTexte).toBe("48 jours");
    expect(parCle(explications, "tauxDeService").valeurTexte).toBe("99,5 %");
    expect(parCle(explications, "remiseGeneriques").valeurTexte).toBe("28,0 %");
    expect(parCle(explications, "chiffreAffaires").complement).toBe("6 jours d'ouverture");
    expect(parCle(explications, "margeBruteGlobale").complement).toBe("28,4 % du chiffre d'affaires cette semaine");
  });

  it("donne à chaque indicateur une formule, des règles sourcées, une confiance et une notion du glossaire", () => {
    for (const e of explications) {
      expect(e.formule.length, e.cle).toBeGreaterThan(20);
      expect(e.regles.length, e.cle).toBeGreaterThan(0);
      for (const r of e.regles) {
        expect(r.libelle.trim(), e.cle).not.toBe("");
        expect(r.source.libelle.trim(), e.cle).not.toBe("");
      }
      expect(e.confiance, e.cle).toBe(confianceMinimale(e.regles.map((r) => r.confiance)));
      expect(trouverTerme(e.termeId), e.cle).toBeDefined();
    }
  });

  it("affiche la confiance la moins sûre : A pour la marge réglementée, N pour les hypothèses du moteur", () => {
    expect(parCle(explications, "margeBruteGlobale").confiance).toBe("B");
    expect(parCle(explications, "chiffreAffaires").confiance).toBe("N");
    expect(parCle(explications, "tauxDeService").confiance).toBe("N");
    expect(parCle(explications, "remiseGeneriques").confiance).toBe("C");
    expect(parCle(explications, "chiffreAffaires").regles[0].confiance).toBe("A");
  });

  it("calcule la marge sur les six semaines jouées et la compare à la moyenne CGP (proche)", () => {
    const ca = historique.reduce((s, p) => s + p.chiffreAffaires, 0);
    const mbg = historique.reduce((s, p) => s + p.margeBruteGlobale, 0);
    const c = parCle(explications, "margeBruteGlobale").comparaison;
    expect(c?.verdict).toBe("proche");
    expect(c?.referenceTexte).toBe("28,3 %");
    expect(c?.texte).toBe("Proche de la moyenne CGP 2024 (28,3 %) : 28,8 % sur les 6 dernières semaines.");
    expect(mbg / ca).toBeCloseTo(0.2876, 3);
    expect(c?.confiance).toBe("B");
  });

  it("compare sur la semaine seule quand l'historique manque", () => {
    const seul = parCle(expliquerIndicateurs({ rapport, etat }), "margeBruteGlobale");
    expect(seul.comparaison?.texte).toBe("Proche de la moyenne CGP 2024 (28,3 %) : 28,4 % cette semaine.");
  });

  it("compare les jours de stock aux 44 jours du CGP, la trésorerie au CA et la remise à la fourchette observée", () => {
    expect(parCle(explications, "joursDeStock").comparaison?.texte).toBe("Proche de la moyenne CGP 2024 (44 jours) : 48 jours.");
    expect(parCle(explications, "tresorerie").comparaison?.verdict).toBe("en_dessous");
    expect(parCle(explications, "remiseGeneriques").comparaison?.texte).toBe("Dans la fourchette observée (25 % à 30 %) : 28,0 %.");
  });

  it("ne donne pas de verdict là où le dossier n'a pas de référence (chiffre d'affaires, taux de service)", () => {
    expect(parCle(explications, "chiffreAffaires").comparaison).toBeNull();
    expect(parCle(explications, "chiffreAffaires").contexte).toMatch(/2\s511\s100/);
    expect(parCle(explications, "tauxDeService").comparaison).toBeNull();
    expect(parCle(explications, "tauxDeService").contexte).toContain("hypothèse de modélisation");
  });

  it("signale un réglage de remise au-dessus du plafond légal", () => {
    const trop = { ...etat, decisions: { ...etat.decisions, remiseGeneriques: 0.45 } };
    const e = parCle(expliquerIndicateurs({ rapport, etat: trop, historique }), "remiseGeneriques");
    expect(e.valeur).toBe(0.4);
    expect(e.comparaison?.verdict).toBe("au_dessus");
    expect(e.contexte).toContain("dépasse le plafond");
  });
});

describe("expliquerIndicateurs : l'EBE vient de la comptabilité", () => {
  const compteDeResultatTest = (ca: number, ebe: number): Pick<ComptabiliteDto, "compteDeResultat" | "ratios"> => {
    const base = compteDeResultat([]);
    const cr = { ...base, chiffreAffaires: ca, ebe };
    return { compteDeResultat: cr, ratios: ratiosSurCa(cr) };
  };

  it("apparaît une fois 8 semaines d'exercice écoulées, avec sa comparaison à 10,13 %", () => {
    const apres = jouees.etat;
    const tard: RapportSemaine = { ...rapport, fin: "2027-03-14" };
    const e = parCle(expliquerIndicateurs({ rapport: tard, etat: apres, historique, compta: compteDeResultatTest(10_000_000, 1_013_000) }), "ebe");
    expect(e.valeur).toBe(1_013_000);
    expect(e.complement).toBe("10,13 % du chiffre d'affaires, cumul de l'exercice en cours");
    expect(e.comparaison?.verdict).toBe("proche");
    expect(e.confiance).toBe("C");
    expect(e.regles).toHaveLength(3);
  });

  it("donne les trois verdicts selon l'EBE", () => {
    const tard: RapportSemaine = { ...rapport, fin: "2027-03-14" };
    const verdict = (ebe: number) =>
      parCle(expliquerIndicateurs({ rapport: tard, etat, historique, compta: compteDeResultatTest(10_000_000, ebe) }), "ebe").comparaison?.verdict;
    expect(verdict(1_200_000)).toBe("au_dessus");
    expect(verdict(1_013_000)).toBe("proche");
    expect(verdict(800_000)).toBe("en_dessous");
  });

  it("est absent si l'exercice commence à peine ou si la comptabilité est vide", () => {
    const debut: RapportSemaine = { ...rapport, fin: "2027-01-31" };
    expect(JOURS_MIN_EBE).toBe(56);
    expect(expliquerIndicateurs({ rapport: debut, etat, historique, compta: compteDeResultatTest(10_000_000, 1_000_000) }).some((e) => e.cle === "ebe")).toBe(false);
    expect(expliquerIndicateurs({ rapport: { ...rapport, fin: "2027-03-14" }, etat, historique, compta: compteDeResultatTest(0, 0) }).some((e) => e.cle === "ebe")).toBe(false);
  });
});

describe("comparaison au secteur", () => {
  it("classe une valeur au-dessus, proche ou en dessous de la zone", () => {
    expect(verdictPour(0.31, 0.269, 0.297)).toBe("au_dessus");
    expect(verdictPour(0.283, 0.269, 0.297)).toBe("proche");
    expect(verdictPour(0.25, 0.269, 0.297)).toBe("en_dessous");
    expect(verdictPour(0.297, 0.269, 0.297)).toBe("proche");
  });

  it("rédige un verdict neutre dans les trois cas pour la marge brute globale", () => {
    const part = (p: number) => {
      const r: RapportSemaine = { ...rapport, chiffreAffaires: 10_000_000, margeBruteGlobale: Math.round(10_000_000 * p) };
      const c = parCle(expliquerIndicateurs({ rapport: r, etat }), "margeBruteGlobale").comparaison;
      return c;
    };
    expect(part(0.31)?.texte).toBe("Au-dessus de la moyenne CGP 2024 (28,3 %) : 31,0 % cette semaine.");
    expect(part(0.283)?.texte).toBe("Proche de la moyenne CGP 2024 (28,3 %) : 28,3 % cette semaine.");
    expect(part(0.25)?.texte).toBe("En dessous de la moyenne CGP 2024 (28,3 %) : 25,0 % cette semaine.");
  });

  it("utilise les tolérances de 5 %, 10 % et 25 % autour du référentiel", () => {
    const c = comparer({
      valeur: 44,
      reference: REFERENCE_CGP.joursDeStock,
      bas: REFERENCE_CGP.joursDeStock * (1 - TOLERANCES.jours),
      haut: REFERENCE_CGP.joursDeStock * (1 + TOLERANCES.jours),
      formater: (v) => `${v} j`,
      nom: "la moyenne",
      source: { libelle: "test" },
      confiance: "N",
    });
    expect(c.bas).toBeCloseTo(39.6, 9);
    expect(c.haut).toBeCloseTo(48.4, 9);
    expect(c.verdict).toBe("proche");
    expect(TOLERANCES).toEqual({ ratio: 0.05, jours: 0.1, tresorerie: 0.25 });
  });

  it("classe les jours de stock en trois cas", () => {
    const verdict = (jours: number) => parCle(expliquerIndicateurs({ rapport: { ...rapport, joursDeStock: jours }, etat }), "joursDeStock").comparaison?.verdict;
    expect(verdict(60)).toBe("au_dessus");
    expect(verdict(44)).toBe("proche");
    expect(verdict(30)).toBe("en_dessous");
  });
});

describe("modèle du taux de service", () => {
  it("retrouve le taux de service du moteur sur chaque semaine jouée", () => {
    const longue = simulerSemaines(etat0, 30).rapports;
    for (const r of longue) expect(tauxDeServiceModele(r.joursDeStock)).toBeCloseTo(r.tauxDeService, 12);
  });

  it("suit la formule aux bornes", () => {
    expect(tauxDeServiceModele(100)).toBeCloseTo(0.995, 12);
    expect(tauxDeServiceModele(40)).toBeCloseTo(0.995, 12);
    expect(tauxDeServiceModele(30)).toBeCloseTo(0.955, 12);
    expect(tauxDeServiceModele(0)).toBeCloseTo(0.835, 12);
    expect(tauxDeServiceModele(-1000)).toBeCloseTo(0.8, 12);
  });
});

describe("seuils de conseil alignés sur les alertes du moteur", () => {
  it("reprend les seuils de stock bas et élevé de moteur/semaine.ts", () => {
    const source = readFileSync(join(process.cwd(), "src/lib/officine/moteur/semaine.ts"), "utf8");
    expect(source).toContain(`if (joursDeStock < ${SEUILS_STOCK.bas})`);
    expect(source).toContain(`if (joursDeStock > ${SEUILS_STOCK.eleve})`);
  });
});

describe("debriefHebdomadaire", () => {
  it("est déterministe", () => {
    expect(debriefHebdomadaire(entree)).toEqual(debriefHebdomadaire(entree));
    expect(debriefHebdomadaire(entree)).toEqual(debriefHebdomadaire({ ...entree, rapport: structuredClone(rapport), etat: structuredClone(etat) }));
  });

  it("explique le plus gros mouvement de la semaine, puis compare la marge et donne un conseil", () => {
    const d = debriefHebdomadaire(entree);
    expect(d.titre).toBe("Débrief du 8 févr. au 14 févr.");
    expect(d.mouvement?.cle).toBe("tresorerie");
    expect(d.mouvement?.sens).toBe("hausse");
    expect(d.mouvement?.amplitude).toBeCloseTo(0.14875056543253876, 12);
    expect(d.phrases).toHaveLength(4);
    expect(d.phrases[0]).toContain("6 jours d'ouverture");
    expect(d.phrases[1]).toContain("Le plus gros mouvement est la trésorerie");
    expect(d.phrases[1]).toContain("Les encaissements (tiers payant, comptoir) ont dépassé les paiements de la semaine.");
    expect(d.phrases[2]).toBe("La marge brute globale est proche de la moyenne CGP 2024 (28,3 %), à 28,8 % sur les 6 dernières semaines.");
    expect(d.phrases[3]).toBe("Conseil : rien d'urgent cette semaine. Poursuis en surveillant la trésorerie et les jours de stock.");
  });

  it("choisit le plus fort mouvement relatif parmi chiffre d'affaires, marge et trésorerie", () => {
    const precedent: PointHistorique = { semaine: 1, debut: "2027-02-01", chiffreAffaires: 4_000_000, margeBruteGlobale: 1_100_000, tresorerie: 12_900_000 };
    const r = (surcharge: Partial<RapportSemaine>): RapportSemaine => ({ ...rapport, chiffreAffaires: 4_000_000, margeBruteGlobale: 1_100_000, tresorerie: 12_900_000, ...surcharge });
    expect(plusGrosMouvement(r({ chiffreAffaires: 3_000_000 }), precedent)).toMatchObject({ cle: "chiffreAffaires", sens: "baisse", amplitude: 0.25 });
    expect(plusGrosMouvement(r({ margeBruteGlobale: 1_400_000 }), precedent).cle).toBe("margeBruteGlobale");
    expect(plusGrosMouvement(r({ tresorerie: 8_900_000 }), precedent)).toMatchObject({ cle: "tresorerie", sens: "baisse", amplitude: 1 });
  });

  it("explique une baisse du chiffre d'affaires par les jours d'ouverture", () => {
    const precedent: PointHistorique = { semaine: 1, debut: "2027-02-01", chiffreAffaires: 4_300_000, margeBruteGlobale: 1_200_000, tresorerie: 12_900_000 };
    const r: RapportSemaine = { ...rapport, joursOuvres: 4, chiffreAffaires: 2_900_000, margeBruteGlobale: 820_000, tresorerie: 12_900_000 };
    const d = debriefHebdomadaire({ rapport: r, etat, historique: [precedent] });
    expect(d.mouvement?.cle).toBe("chiffreAffaires");
    expect(d.phrases[1]).toContain("en baisse de 32,6 %");
    expect(d.phrases[1]).toContain("La semaine compte 4 jours d'ouverture contre 6 la semaine précédente.");
  });

  it("explique la marge par un changement de mélange quand son taux bouge", () => {
    const precedent: PointHistorique = { semaine: 1, debut: "2027-02-01", chiffreAffaires: 4_000_000, margeBruteGlobale: 1_000_000, tresorerie: 12_900_000 };
    const r: RapportSemaine = { ...rapport, chiffreAffaires: 4_000_000, margeBruteGlobale: 1_200_000, tresorerie: 12_900_000 };
    const d = debriefHebdomadaire({ rapport: r, etat, historique: [precedent] });
    expect(d.mouvement?.cle).toBe("margeBruteGlobale");
    expect(d.phrases[1]).toContain("Le taux de marge passe de 25,0 % à 30,0 %");
  });

  it("explique la trésorerie par la fin de mois quand la semaine en contient une", () => {
    const precedent: PointHistorique = { semaine: 1, debut: "2027-01-18", chiffreAffaires: 4_000_000, margeBruteGlobale: 1_100_000, tresorerie: 12_900_000 };
    const r: RapportSemaine = { ...rapport, debut: "2027-01-25", fin: "2027-01-31", chiffreAffaires: 4_000_000, margeBruteGlobale: 1_100_000, tresorerie: 9_000_000 };
    const d = debriefHebdomadaire({ rapport: r, etat, historique: [precedent] });
    expect(d.mouvement?.cle).toBe("tresorerie");
    expect(d.phrases[1]).toMatch(/qui\sbaisse de 39\s000\s€/);
    expect(d.phrases[1]).toContain("La semaine contient une fin de mois : loyer, paie, cotisations et mensualité du prêt sont payés.");
  });

  it("annonce la première semaine sans mouvement, et reste entre 3 et 5 phrases", () => {
    const premiere = jouees.rapports[0];
    const d = debriefHebdomadaire({ rapport: premiere, etat, historique: [historique[0]] });
    expect(d.mouvement).toBeNull();
    expect(d.phrases[1]).toContain("première semaine jouée");
    for (const n of [1, 3, 6]) {
      const j = simulerSemaines(etat0, n);
      const r = j.rapports[n - 1];
      const phrases = debriefHebdomadaire({ rapport: r, etat: j.etat, historique: j.rapports.map((x) => ({ semaine: x.semaine + 1, debut: x.debut, chiffreAffaires: x.chiffreAffaires, margeBruteGlobale: x.margeBruteGlobale, tresorerie: x.tresorerie })) }).phrases;
      expect(phrases.length).toBeGreaterThanOrEqual(3);
      expect(phrases.length).toBeLessThanOrEqual(5);
    }
  });

  it("annonce la réforme de la semaine du 18 au 24 janvier 2027", () => {
    const j = simulerSemaines(etat0, 3);
    const d = debriefHebdomadaire({ rapport: j.rapports[2], etat: j.etat, historique: j.rapports.map((x) => ({ semaine: x.semaine + 1, debut: x.debut, chiffreAffaires: x.chiffreAffaires, margeBruteGlobale: x.margeBruteGlobale, tresorerie: x.tresorerie })) });
    expect(d.phrases.some((p) => p.startsWith("Une réforme entre en vigueur : Baisse du plancher de marge des grossistes-répartiteurs"))).toBe(true);
    expect(d.phrases.length).toBeLessThanOrEqual(5);
  });
});

describe("conseil cohérent avec les alertes", () => {
  const avec = (surcharge: Partial<RapportSemaine>, e: EtatOfficine = etat) => conseil({ rapport: { ...rapport, ...surcharge }, etat: e });

  it("traite d'abord le découvert", () => {
    expect(avec({ tresorerie: -100, joursDeStock: 20 })).toContain("la trésorerie est négative");
  });

  it("conseille de remonter un stock bas et de baisser un stock élevé", () => {
    expect(avec({ joursDeStock: 25, tauxDeService: 0.9 })).toContain("le stock est bas (25 jours)");
    expect(avec({ joursDeStock: 25, tauxDeService: 0.9 })).toContain("90,0 %");
    expect(avec({ joursDeStock: 80 })).toContain("ton stock couvre 80 jours");
  });

  it("n'agit pas sur les seuils eux-mêmes (30 et 70 jours)", () => {
    expect(avec({ joursDeStock: 30 })).toContain("rien d'urgent");
    expect(avec({ joursDeStock: 70 })).toContain("rien d'urgent");
  });

  it("évoque un rejet de factures puis une remise trop basse", () => {
    expect(avec({ alertes: ["Rejet de factures par les complémentaires santé : leur paiement est différé de cinq semaines."] })).toContain("factures rejetées");
    const basse = { ...etat, decisions: { ...etat.decisions, remiseGeneriques: 0.1 } };
    expect(avec({}, basse)).toContain("onglet Décider pour renégocier avec un laboratoire");
  });
});
