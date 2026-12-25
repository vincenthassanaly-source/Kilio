import { describe, expect, it } from "vitest";
import { eurosEnCentimes as euros } from "../argent";
import { creerEtatInitial, LIMITES_DECISIONS, type Decisions, type EtatOfficine } from "../moteur/etat";
import { lundiDeSemaineDeJeu } from "../calendrier";
import { accepter, LABORATOIRES, proposer } from "../moteur/fournisseurs";
import { simulerSemaines, volumeVenteLibre } from "../moteur/semaine";
import { GLOSSAIRE } from "../pedagogie/glossaire";
import { genererOfficine, pieceOuvertureReprise } from "../scenarios/reprise";
import { MISSIONS, nomDeMission, trouverMission } from "./definitions";
import { bilanMission, evaluerMission, pointDuRapport, projeterMission } from "./evaluation";
import { lireMarque, prochaineMission, progression, type PartieDeMission } from "./progression";
import { preparerMission } from "./scenario";
import { direBut, direEchec } from "./textes";

type Strategie = { choix: Partial<Decisions>; /** Promesses faites aux laboratoires, après les réglages. */ promesses?: Record<string, number>; /** Semaines jouées avant de décider. */ apres?: number };

/** Joue une mission comme le serveur : semaine après semaine, jusqu'au verdict. */
function jouer(id: string, { choix, promesses = {}, apres = 0 }: Strategie) {
  const mission = trouverMission(id)!;
  const points = [];
  let etat: EtatOfficine = preparerMission(mission).etat;
  for (;;) {
    if (points.length === apres) {
      etat = { ...etat, decisions: { ...etat.decisions, ...choix } };
      for (const [labo, part] of Object.entries(promesses)) etat = accepter(etat, proposer(etat, labo, part, lundiDeSemaineDeJeu(etat.dateDebut, etat.semaine)));
    }
    const suite = simulerSemaines(etat, 1);
    etat = suite.etat;
    points.push(pointDuRapport(suite.rapports[0]));
    const avancement = evaluerMission(mission, points, etat);
    if (avancement.statut !== "enCours") return { mission, avancement, points, etat, alertes: suite.rapports[0].alertes };
  }
}

describe("définitions des missions", () => {
  it("six missions numérotées dans l'ordre, toutes jouables", () => {
    expect(MISSIONS.map((m) => m.numero)).toEqual([1, 2, 3, 4, 5, 6]);
    expect(new Set(MISSIONS.map((m) => m.id)).size).toBe(6);
    expect(MISSIONS.map((m) => m.id)).toEqual(["marge", "stock", "tresorerie", "tiers-payant", "prix-libre", "labos"]);
    expect(trouverMission("inconnue")).toBeNull();
    expect(trouverMission(undefined)).toBeNull();
  });

  it.each(MISSIONS)("mission $numero : textes, notion et jauge cohérents", (mission) => {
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

  it.each(MISSIONS)("mission $numero : départ équilibré, marqué, reproductible, et sans tirage qui brouille la leçon", (mission) => {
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
    // Aucun rejet de factures (au hasard), sauf dans la mission qui l'enseigne : ailleurs, il brouillerait l'effet des choix.
    const { rapports, etat: fin } = simulerSemaines(etat, mission.definition.duree);
    const rejets = rapports.flatMap((r) => (r.alertes.some((a) => a.startsWith("Rejet")) ? [r.semaine + 1] : []));
    expect(rejets).toEqual(mission.id === "tiers-payant" ? [6, 7] : []);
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

describe("mission 4 : le tiers payant", () => {
  it.each<[string, Strategie]>([
    ["viser la moyenne du secteur", { choix: { joursStockCible: 44 } }],
    ["viser 40 jours", { choix: { joursStockCible: 40 } }],
    ["viser 36 jours", { choix: { joursStockCible: 36 } }],
    ["40 jours, deux semaines plus tard", { choix: { joursStockCible: 40 }, apres: 2 }],
  ])("se gagne : %s", (_, strategie) => {
    expect(jouer("tiers-payant", strategie).avancement).toMatchObject({ statut: "reussie", semaine: 10 });
  });

  it.each<[string, Strategie]>([
    ["ne rien faire", { choix: {} }],
    ["baisser trop peu", { choix: { joursStockCible: 48 } }],
    ["remplir les rayons", { choix: { joursStockCible: 60 } }],
    ["attendre l'annonce du rejet pour réagir", { choix: { joursStockCible: 40 }, apres: 6 }],
  ])("se perd : %s", (_, strategie) => {
    expect(jouer("tiers-payant", strategie).avancement).toMatchObject({ statut: "ratee", causes: ["objectif"] });
  });

  it("se perd aussi en vidant les rayons", () => {
    expect(jouer("tiers-payant", { choix: { joursStockCible: 30 } }).avancement).toMatchObject({ statut: "ratee", causes: ["condition"] });
  });

  it("la leçon est vraie : sans les rejets, ne rien changer suffisait ; ils ne coûtent aucune marge", () => {
    const mission = trouverMission("tiers-payant")!;
    const { duree, objectif } = mission.definition;
    const reel = simulerSemaines(preparerMission(mission).etat, duree).rapports;
    let etat = preparerMission(mission).etat;
    const sansRejet = Array.from({ length: duree }, () => {
      const suite = simulerSemaines(etat, 1);
      etat = { ...suite.etat, encaissements: suite.etat.encaissements.map((e) => ({ ...e, semaine: suite.etat.semaine })) };
      return suite.rapports[0];
    });
    expect(sansRejet.at(-1)!.tresorerie).toBeGreaterThan(objectif.seuil);
    expect(sansRejet.every((r) => r.tresorerie > 0)).toBe(true);
    expect(reel.at(-1)!.tresorerie).toBeLessThan(objectif.seuil);
    expect(reel.some((r) => r.tresorerie < 0)).toBe(true);
    expect(jouer("tiers-payant", { choix: {} }).avancement.bloque).toBeCloseTo(sansRejet.at(-1)!.tresorerie - reel.at(-1)!.tresorerie, -4);
    expect(reel.map((r) => r.margeBruteGlobale)).toEqual(sansRejet.map((r) => r.margeBruteGlobale));
  });
});

describe("mission 5 : le prix de la vente libre", () => {
  const prix = (coefficientPrixNonRemboursable: number, apres = 0): Strategie => ({ choix: { coefficientPrixNonRemboursable }, apres });

  it.each<[string, Strategie]>([
    ["s'arrêter à +5 %", prix(1.05)],
    ["s'arrêter à +10 %", prix(1.1)],
    ["s'arrêter à +15 %", prix(1.15)],
    ["+10 % après deux semaines d'observation", prix(1.1, 2)],
  ])("se gagne : %s", (_, strategie) => {
    expect(jouer("prix-libre", strategie).avancement).toMatchObject({ statut: "reussie", semaine: 8 });
  });

  it.each<[string, Strategie]>([
    ["garder le prix très haut", prix(1.25)],
    ["baisser trop peu", prix(1.2)],
    ["redescendre jusqu'à la référence", prix(1)],
    ["casser les prix", prix(0.85)],
    ["agir trop tard", prix(1.1, 4)],
  ])("se perd : %s", (_, strategie) => {
    expect(jouer("prix-libre", strategie).avancement).toMatchObject({ statut: "ratee", causes: ["objectif"] });
  });

  it("les chiffres dits au joueur sont ceux du moteur : −18 % de boîtes à +10 %, moitié moins à +25 %", () => {
    expect(Math.round((1 - volumeVenteLibre(1.1)) * 100)).toBe(18);
    expect(volumeVenteLibre(1.25)).toBeCloseTo(0.5, 1);
  });
});

describe("mission 6 : les remises des labos", () => {
  const tous = (part: number) => Object.fromEntries(LABORATOIRES.map((l) => [l.id, part]));

  it.each<[string, Strategie]>([
    ["tout acheter en direct et le promettre aux trois", { choix: { partDirectGeneriques: 1 }, promesses: tous(1) }],
    ["une promesse de 70 % tenue", { choix: { partDirectGeneriques: 0.7 }, promesses: tous(0.7) }],
    ["deux semaines plus tard", { choix: { partDirectGeneriques: 1 }, promesses: tous(1), apres: 2 }],
  ])("se gagne : %s", (_, strategie) => {
    expect(jouer("labos", strategie).avancement).toMatchObject({ statut: "reussie", semaine: 10, aRendre: 0 });
  });

  it.each<[string, Strategie]>([
    ["ne rien faire", { choix: {} }],
    ["acheter en direct sans négocier", { choix: { partDirectGeneriques: 1 } }],
    ["négocier avec un seul laboratoire", { choix: { partDirectGeneriques: 1 }, promesses: { generika: 1 } }],
    ["promettre le peu qu'on achète déjà", { choix: {}, promesses: tous(0.2) }],
    ["agir trop tard", { choix: { partDirectGeneriques: 1 }, promesses: tous(1), apres: 5 }],
  ])("se perd : %s", (_, strategie) => {
    expect(jouer("labos", strategie).avancement).toMatchObject({ statut: "ratee", causes: ["objectif"], aRendre: 0 });
  });

  it("promettre sans tenir : la remise est là chaque semaine, mais elle se rend, et la mission est perdue", () => {
    const { mission, avancement, points, etat } = jouer("labos", { choix: {}, promesses: tous(1) });
    expect(avancement).toMatchObject({ statut: "ratee", causes: ["objectif"] });
    expect(avancement.aRendre).toBeGreaterThan(euros(3_000));
    const touchee = points.reduce((s, p) => s + p.margeBruteGlobale, 0);
    expect(touchee).toBeGreaterThan(mission.definition.objectif.seuil);
    expect(avancement.valeur).toBe(touchee - avancement.aRendre);
    expect(direEchec(mission.definition, avancement)[0]).toContain("de remise à rendre");
    // Le bilan et la courbe comptent la même marge que l'objectif.
    const bilan = bilanMission(mission, points, etat);
    expect(bilan.toi.at(-1)).toBe(avancement.valeur);
    expect(bilan.ecarts.marge).toBe(avancement.valeur! - bilan.sansRienChanger.at(-1)!);
  });

  it("la projection retire aussi la remise à rendre", () => {
    const mission = trouverMission("labos")!;
    let { etat } = preparerMission(mission);
    for (const [labo, part] of Object.entries(tous(1))) etat = accepter(etat, proposer(etat, labo, part, etat.dateDebut));
    expect(projeterMission(mission, [], etat)).toBe(jouer("labos", { choix: {}, promesses: tous(1) }).avancement.valeur);
  });
});

describe("avancement et bilan", () => {
  it("avant la première semaine : rien d'atteint, rien de rompu", () => {
    for (const mission of MISSIONS) expect(evaluerMission(mission, [], preparerMission(mission).etat)).toMatchObject({ semaine: 0, statut: "enCours", causes: [] });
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
    const { etat } = preparerMission(mission);
    const points = (taux: number) => Array.from({ length: 10 }, () => ({ chiffreAffaires: 1, margeBruteGlobale: 1, tresorerie: 1, tauxDeService: taux }));
    expect(evaluerMission(mission, points(0.9796), etat).statut).toBe("reussie");
    expect(evaluerMission(mission, points(0.9794), etat).statut).toBe("ratee");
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
    expect(etats([])).toEqual(["a_faire", ...Array(5).fill("verrouillee")]);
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
    expect(prochaineMission(progression(MISSIONS.map((m) => partie(m.id, m.id, "reussie"))))).toBeNull();
  });

  it("lit une marque et refuse le reste", () => {
    expect(lireMarque({ id: "marge", issue: "reussie" })).toEqual({ id: "marge", issue: "reussie" });
    expect(lireMarque({ id: "marge", issue: "autre" })).toEqual({ id: "marge" });
    for (const brut of [null, undefined, "marge", {}, { id: 3 }]) expect(lireMarque(brut)).toBeNull();
  });
});
