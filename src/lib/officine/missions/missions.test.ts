import { describe, expect, it } from "vitest";
import { eurosEnCentimes as euros } from "../argent";
import { creerEtatInitial, LIMITES_DECISIONS, type Decisions, type EtatOfficine } from "../moteur/etat";
import { simulerSemaines } from "../moteur/semaine";
import { GLOSSAIRE } from "../pedagogie/glossaire";
import { genererOfficine, pieceOuvertureReprise } from "../scenarios/reprise";
import { MISSIONS, missionJouable, nomDeMission, trouverMission } from "./definitions";
import { bilanMission, evaluerMission, pointDuRapport, projeterMission } from "./evaluation";
import { lireMarque, prochaineMission, progression, type PartieDeMission } from "./progression";
import { preparerMission } from "./scenario";
import { direBut, direEchec } from "./textes";

type Strategie = { choix: Partial<Decisions>; /** Semaines jouées avant de décider. */ apres?: number };

/** Joue une mission comme le serveur : semaine après semaine, jusqu'au verdict. */
function jouer(id: string, { choix, apres = 0 }: Strategie) {
  const mission = trouverMission(id)!;
  const points = [];
  let etat: EtatOfficine = preparerMission(mission).etat;
  for (;;) {
    if (points.length === apres) etat = { ...etat, decisions: { ...etat.decisions, ...choix } };
    const suite = simulerSemaines(etat, 1);
    etat = suite.etat;
    points.push(pointDuRapport(suite.rapports[0]));
    const avancement = evaluerMission(mission, points);
    if (avancement.statut !== "enCours") return { mission, avancement, points, etat, alertes: suite.rapports[0].alertes };
  }
}

const jouables = MISSIONS.filter(missionJouable);

describe("définitions des missions", () => {
  it("six missions numérotées dans l'ordre, les trois premières jouables", () => {
    expect(MISSIONS.map((m) => m.numero)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(new Set(MISSIONS.map((m) => m.id)).size).toBe(6);
    expect(jouables.map((m) => m.id)).toEqual(["marge", "stock", "tresorerie"]);
    expect(trouverMission("tiers-payant")).toBeNull();
    expect(trouverMission(undefined)).toBeNull();
  });

  it.each(jouables)("mission $numero : textes, notion et jauge cohérents", (mission) => {
    const { definition: d } = mission;
    expect(nomDeMission(mission).length).toBeLessThanOrEqual(60);
    expect(GLOSSAIRE.some((t) => t.id === d.termeId)).toBe(true);
    expect(d.leviers.length).toBeGreaterThan(0);
    // Le trait du seuil reste dans la moitié droite de la jauge : son libellé tient à sa gauche.
    const part = (d.objectif.seuil - d.jauge.min) / (d.jauge.max - d.jauge.min);
    expect(part).toBeGreaterThan(0.5);
    expect(part).toBeLessThan(1);
    expect(direBut(d)).toMatch(new RegExp(`semaine|${d.duree} semaines`));
  });

  it.each(jouables)("mission $numero : départ équilibré, marqué, reproductible, et sans tirage qui brouille la leçon", (mission) => {
    const { officine, etat } = preparerMission(mission);
    expect(Object.values(officine.soldesOuverture).reduce((s, v) => s + v, 0)).toBe(0);
    expect(officine.acquisition.apport).toBeGreaterThan(0);
    const piece = pieceOuvertureReprise(officine);
    expect(piece.lignes.reduce((s, l) => s + l.debit - l.credit, 0)).toBe(0);
    // Le stock et la banque de l'état sont ceux du bilan d'ouverture.
    expect(etat.stockCout).toBe(officine.soldesOuverture["37"]);
    expect(etat.soldes["512"]).toBe(officine.soldesOuverture["512"]);
    expect(etat.mission).toEqual({ id: mission.id });
    expect(preparerMission(mission)).toEqual({ officine, etat });
    // Aucun rejet de factures (au hasard) pendant la mission jouée telle quelle : l'écart ne vient que des choix.
    const { rapports, etat: fin } = simulerSemaines(etat, mission.definition.duree);
    expect(rapports.flatMap((r) => r.alertes).filter((a) => a.startsWith("Rejet"))).toEqual([]);
    // Le moteur garde la marque d'une semaine à l'autre.
    expect(fin.mission).toEqual({ id: mission.id });
  });

  it("la marque ne change rien aux résultats d'une partie", () => {
    const libre = creerEtatInitial(genererOfficine({ typologie: "urbain", graine: 9, dateOuverture: "2027-02-01" }));
    expect(simulerSemaines({ ...libre, mission: { id: "marge" } }, 6).rapports).toEqual(simulerSemaines(libre, 6).rapports);
  });
});

describe("mission 1 : la marge", () => {
  it.each<[string, Strategie]>([
    ["remonter au prix de référence", { choix: { coefficientPrixNonRemboursable: 1 } }],
    ["remonter à −5 %", { choix: { coefficientPrixNonRemboursable: 0.95 } }],
    ["remonter après deux semaines d'observation", { choix: { coefficientPrixNonRemboursable: 1 }, apres: 2 }],
  ])("se gagne : %s", (_, strategie) => {
    expect(jouer("marge", strategie).avancement).toMatchObject({ statut: "reussie", semaine: 8 });
  });

  it.each<[string, Strategie]>([
    ["ne rien faire", { choix: {} }],
    ["casser encore les prix", { choix: { coefficientPrixNonRemboursable: 0.85 } }],
    ["n'agir que sur l'achat direct", { choix: { partDirectGeneriques: 1 } }],
    ["une hausse trop timide", { choix: { coefficientPrixNonRemboursable: 0.91 } }],
    ["agir trop tard", { choix: { coefficientPrixNonRemboursable: 1 }, apres: 6 }],
  ])("se perd : %s", (_, strategie) => {
    expect(jouer("marge", strategie).avancement).toMatchObject({ statut: "ratee", causes: ["objectif"] });
  });

  it("la leçon est vraie : les ventes baissent et la marge monte", () => {
    const { mission, points, etat } = jouer("marge", { choix: { coefficientPrixNonRemboursable: 1 } });
    const { ecarts } = bilanMission(mission, points, etat);
    expect(ecarts.marge).toBeGreaterThan(euros(8_000));
    expect(ecarts.ventes).toBeLessThan(0);
  });

  it("l'arithmétique de la règle tient : 30 € de marge sur 100 €, moins 12 €, il faut 67 % de boîtes en plus", () => {
    expect(preparerMission(trouverMission("marge")!).etat.marche.tauxMargeNonRemboursable).toBeCloseTo(0.3, 2);
    expect(Math.round((30 / (30 - 12) - 1) * 100)).toBe(67);
    expect(Math.round((1 - 1.1 ** -1.5) * 100)).toBe(13);
  });
});

describe("mission 2 : le stock", () => {
  it.each<[string, Strategie]>([
    ["viser 40 jours", { choix: { joursStockCible: 40 } }],
    ["viser la moyenne du secteur", { choix: { joursStockCible: 44 } }],
    ["viser 50 jours", { choix: { joursStockCible: 50 } }],
    ["la moyenne, trois semaines plus tard", { choix: { joursStockCible: 44 }, apres: 3 }],
  ])("se gagne : %s", (_, strategie) => {
    expect(jouer("stock", strategie).avancement).toMatchObject({ statut: "reussie", semaine: 10 });
  });

  it.each<[string, Strategie]>([
    ["ne rien faire", { choix: {} }],
    ["réduire encore", { choix: { joursStockCible: LIMITES_DECISIONS.joursStockCible.min } }],
    ["remonter trop peu", { choix: { joursStockCible: 30 } }],
    ["agir trop tard", { choix: { joursStockCible: 44 }, apres: 6 }],
  ])("se perd faute de stock : %s", (_, strategie) => {
    expect(jouer("stock", strategie).avancement).toMatchObject({ statut: "ratee", semaine: 10, causes: ["objectif"] });
  });

  it.each([60, 75, 90])("se perd par découvert en visant %i jours, et s'arrête à la semaine où il arrive", (jours) => {
    const { avancement, points, mission } = jouer("stock", { choix: { joursStockCible: jours } });
    expect(avancement).toMatchObject({ statut: "ratee", causes: ["condition"], condition: { tenue: false } });
    expect(points.at(-1)!.tresorerie).toBeLessThan(0);
    expect(points.slice(0, -1).every((p) => p.tresorerie >= 0)).toBe(true);
    expect(direEchec(mission.definition, avancement)).toEqual([`Ton compte est passé à découvert en semaine ${avancement.semaine}.`]);
  });
});

describe("mission 3 : la trésorerie", () => {
  it.each<[string, Strategie]>([
    ["viser 35 jours", { choix: { joursStockCible: 35 } }],
    ["viser la moyenne du secteur", { choix: { joursStockCible: 44 } }],
    ["la moyenne, une semaine plus tard", { choix: { joursStockCible: 44 }, apres: 1 }],
  ])("se gagne : %s", (_, strategie) => {
    expect(jouer("tresorerie", strategie).avancement).toMatchObject({ statut: "reussie", semaine: 10 });
  });

  it.each<[string, Strategie]>([
    ["ne rien faire (le compte finit à découvert)", { choix: {} }],
    ["casser les prix pour faire rentrer de l'argent", { choix: { coefficientPrixNonRemboursable: 0.85 } }],
    ["monter les prix sans toucher au stock", { choix: { coefficientPrixNonRemboursable: 1.25 } }],
    ["baisser trop peu", { choix: { joursStockCible: 60 } }],
    ["agir quand les factures sont déjà là", { choix: { joursStockCible: 44 }, apres: 3 }],
  ])("se perd : %s", (_, strategie) => {
    expect(jouer("tresorerie", strategie).avancement).toMatchObject({ statut: "ratee", causes: ["objectif"] });
  });

  it("se perd aussi en vidant les rayons : l'argent est là, les clients non", () => {
    const { avancement } = jouer("tresorerie", { choix: { joursStockCible: 20 } });
    expect(avancement).toMatchObject({ statut: "ratee", causes: ["condition"] });
    expect(avancement.valeur).toBeGreaterThan(euros(100_000));
  });

  it("la leçon est vraie : l'effet n'atteint la banque qu'après cinq semaines, en vidant le stock", () => {
    const { mission, points, etat } = jouer("tresorerie", { choix: { joursStockCible: 44 } });
    const { toi, sansRienChanger, ecarts } = bilanMission(mission, points, etat);
    toi.slice(0, 5).forEach((v, i) => expect(Math.abs(v - sansRienChanger[i])).toBeLessThan(euros(1_000)));
    expect(sansRienChanger.at(-1)).toBeLessThan(0);
    expect(ecarts.tresorerie).toBeGreaterThan(euros(100_000));
    expect(ecarts.stock).toBeLessThan(0);
  });
});

describe("avancement et bilan", () => {
  it("avant la première semaine : rien d'atteint, rien de rompu", () => {
    for (const mission of jouables) expect(evaluerMission(mission, [])).toMatchObject({ semaine: 0, statut: "enCours", causes: [] });
  });

  it("la projection de marge est exacte à réglages constants, et absente des autres missions", () => {
    const mission = trouverMission("marge")!;
    const { etat } = preparerMission(mission);
    const fin = jouer("marge", { choix: {} }).avancement.valeur;
    const debut = simulerSemaines(etat, 3);
    expect(projeterMission(mission, [], etat)).toBe(fin);
    expect(projeterMission(mission, debut.rapports.map(pointDuRapport), debut.etat)).toBe(fin);
    expect(projeterMission(mission, simulerSemaines(etat, 8).rapports.map(pointDuRapport), etat)).toBeNull();
    const stock = trouverMission("stock")!;
    expect(projeterMission(stock, [], preparerMission(stock).etat)).toBeNull();
  });

  it("un taux atteint son seuil tel qu'il s'affiche : 97,96 % s'écrit 98,0 % et vaut 98 %", () => {
    const mission = trouverMission("stock")!;
    const points = (taux: number) => Array.from({ length: 10 }, () => ({ chiffreAffaires: 1, margeBruteGlobale: 1, tresorerie: 1, tauxDeService: taux }));
    expect(evaluerMission(mission, points(0.9796)).statut).toBe("reussie");
    expect(evaluerMission(mission, points(0.9794)).statut).toBe("ratee");
  });

  it("sans choix, le bilan ne trouve aucun écart", () => {
    const { mission, points, etat } = jouer("tresorerie", { choix: {} });
    const bilan = bilanMission(mission, points, etat);
    expect(bilan.toi).toEqual(bilan.sansRienChanger);
    expect(bilan.ecarts).toEqual({ marge: 0, ventes: 0, stock: 0, tresorerie: 0 });
  });
});

describe("progression", () => {
  const partie = (id: string, mission: string, issue?: "reussie" | "ratee", majLe = "2027-01-01"): PartieDeMission => ({ id, semaine: 3, majLe, mission: { id: mission, issue } });
  const etats = (parties: PartieDeMission[]) => progression(parties).map((m) => m.etat);

  it("débloque dans l'ordre, seulement après une réussite", () => {
    expect(etats([])).toEqual(["a_faire", "verrouillee", "verrouillee", "bientot", "bientot", "bientot"]);
    expect(etats([partie("a", "marge", "ratee")])[1]).toBe("verrouillee");
    expect(etats([partie("a", "marge", "reussie")]).slice(0, 3)).toEqual(["reussie", "a_faire", "verrouillee"]);
    expect(prochaineMission(progression([partie("a", "marge", "reussie")]))?.id).toBe("stock");
  });

  it("rejouer une mission réussie ne reverrouille rien, même ratée ensuite", () => {
    const liste = progression([partie("a", "marge", "reussie", "2027-01-01"), partie("b", "marge", undefined, "2027-01-02"), partie("c", "marge", "ratee", "2027-01-03")]);
    expect(liste[0]).toMatchObject({ etat: "reussie", reussie: "a", enCours: { id: "b", semaine: 3 }, ratee: true });
    expect(liste[1].etat).toBe("a_faire");
  });

  it("toutes réussies : plus de prochaine mission", () => {
    expect(prochaineMission(progression(["marge", "stock", "tresorerie"].map((m) => partie(m, m, "reussie"))))).toBeNull();
  });

  it("lit une marque et refuse le reste", () => {
    expect(lireMarque({ id: "marge", issue: "reussie" })).toEqual({ id: "marge", issue: "reussie" });
    expect(lireMarque({ id: "marge", issue: "autre" })).toEqual({ id: "marge" });
    for (const brut of [null, undefined, "marge", {}, { id: 3 }]) expect(lireMarque(brut)).toBeNull();
  });
});
