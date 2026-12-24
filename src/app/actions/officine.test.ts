// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fauxSupabase, type Appel, type Repondre } from "@/test/fake-supabase";
import { genererOfficine, pieceOuvertureReprise } from "@/lib/officine/scenarios/reprise";
import { creerEtatInitial } from "@/lib/officine/moteur/etat";
import { simulerSemaines } from "@/lib/officine/moteur/semaine";
import { lignesPourBase } from "@/lib/officine/persistance";
import { GRAINE_MAX, MESSAGE_GRAINE } from "@/lib/officine/format";

const etat = vi.hoisted(() => ({ client: null as unknown, revalidatePath: vi.fn() }));

vi.mock("next/cache", () => ({ revalidatePath: etat.revalidatePath }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => etat.client }));

import {
  avancerPartie,
  chargerPartie,
  changerDecisions,
  creerPartie,
  forkerPartie,
  listerParties,
  lireComptabilite,
  negocier,
  renommerPartie,
  revenirSemaine,
  supprimerPartie,
} from "./officine";

const ID = "11111111-1111-4111-8111-111111111111";
const ID2 = "22222222-2222-4222-8222-222222222222";

const officine = genererOfficine({ typologie: "urbain", graine: 7, dateOuverture: "2027-01-04" });
const etatInitial = JSON.parse(JSON.stringify(creerEtatInitial(officine)));
const ligne = (semaine = 0) => ({
  id: ID,
  nom: "Ma partie",
  typologie: "urbain",
  semaine,
  date_debut: "2027-01-04",
  parent_id: null,
  updated_at: "2027-01-05T10:00:00Z",
});

function brancher(repondre: Repondre) {
  const fake = fauxSupabase(repondre);
  etat.client = fake.client;
  return fake;
}

/** Réponses d'une partie à la semaine 0 avec son état initial ; `surcharge` prend la main en premier. */
function partieAZero(surcharge: Repondre = () => undefined): Repondre {
  return (a) =>
    surcharge(a) ??
    (a.table === "officine_parties" && a.action === "select" ? { data: ligne(0) } : undefined) ??
    (a.table === "officine_etats" && a.action === "select" ? { data: { etat: etatInitial } } : undefined);
}

const rpcs = (appels: Appel[], nom: string) => appels.filter((a) => a.table === `rpc:${nom}`);

beforeEach(() => {
  vi.clearAllMocks();
});

describe("creerPartie", () => {
  it("refuse un nom vide ou trop long, et un type inconnu, sans rien écrire", async () => {
    const fake = brancher(() => undefined);
    expect(await creerPartie({ nom: "  ", typologie: "urbain" })).toEqual({ ok: false, error: expect.stringContaining("nom") });
    expect(await creerPartie({ nom: "x".repeat(61), typologie: "urbain" })).toMatchObject({ ok: false });
    expect(await creerPartie({ nom: "A", typologie: "lunaire" })).toEqual({ ok: false, error: "Choisis un type d'officine." });
    expect(await creerPartie({ nom: "A", typologie: "urbain", graine: -1 })).toMatchObject({ ok: false });
    expect(await creerPartie({ nom: "A", typologie: "urbain", graine: 1.5 })).toMatchObject({ ok: false });
    expect(fake.appels).toHaveLength(0);
  });

  it("refuse une graine hors bornes ou décimale avec un message qui nomme la borne (pas « entier positif »)", async () => {
    const fake = brancher(() => undefined);
    for (const graine of [GRAINE_MAX + 1, 99999999999, 1.5, -1]) {
      expect(await creerPartie({ nom: "A", typologie: "urbain", graine })).toEqual({ ok: false, error: MESSAGE_GRAINE });
    }
    expect(fake.appels).toHaveLength(0);
  });

  it("crée la partie avec son état initial et un bilan d'ouverture équilibré", async () => {
    const fake = brancher((a) => (a.table === "rpc:officine_creer_partie" ? { data: ID } : undefined));
    const resultat = await creerPartie({ nom: " Ma partie ", typologie: "urbain", graine: 7 });
    expect(resultat).toEqual({ ok: true, data: { id: ID } });

    const [appel] = rpcs(fake.appels, "officine_creer_partie");
    const args = appel.payload as Record<string, unknown>;
    expect(args).toMatchObject({ p_nom: "Ma partie", p_typologie: "urbain", p_graine: 7, p_date_debut: "2027-01-04" });
    expect((args.p_etat as { semaine: number }).semaine).toBe(0);
    expect(args.p_ecritures).toEqual(lignesPourBase([pieceOuvertureReprise(officine)]));
    const lignes = args.p_ecritures as { debit_cts: number; credit_cts: number }[];
    expect(lignes.reduce((s, l) => s + l.debit_cts - l.credit_cts, 0)).toBe(0);
    expect(etat.revalidatePath).toHaveBeenCalledWith("/officine");
  });

  it("tire une graine entière côté serveur quand elle n'est pas fournie", async () => {
    const fake = brancher((a) => (a.table === "rpc:officine_creer_partie" ? { data: ID } : undefined));
    await creerPartie({ nom: "Sans graine", typologie: "rural" });
    const graine = (rpcs(fake.appels, "officine_creer_partie")[0].payload as { p_graine: number }).p_graine;
    expect(Number.isInteger(graine)).toBe(true);
    expect(graine).toBeGreaterThanOrEqual(0);
    expect(graine).toBeLessThan(2 ** 31);
  });

  it("renvoie un échec lisible si la base refuse", async () => {
    brancher((a) => (a.table === "rpc:officine_creer_partie" ? { error: { message: "boom" } } : undefined));
    expect(await creerPartie({ nom: "A", typologie: "urbain", graine: 1 })).toEqual({ ok: false, error: "Impossible de créer la partie. Réessaie." });
  });
});

describe("listerParties", () => {
  it("renvoie les parties avec la date de leur prochaine semaine", async () => {
    brancher((a) => (a.table === "officine_parties" ? { data: [ligne(0), { ...ligne(3), id: ID2, parent_id: ID }] } : undefined));
    const resultat = await listerParties();
    expect(resultat.ok && resultat.data).toEqual([
      expect.objectContaining({ id: ID, semaine: 0, dateJeu: "2027-01-04", parentId: null, typologie: "urbain" }),
      expect.objectContaining({ id: ID2, semaine: 3, dateJeu: "2027-01-25", parentId: ID }),
    ]);
  });

  it("échoue proprement sur une erreur de base", async () => {
    brancher(() => ({ error: { message: "x" } }));
    expect(await listerParties()).toEqual({ ok: false, error: "Impossible de charger les parties. Réessaie." });
  });
});

describe("chargerPartie", () => {
  it("refuse un identifiant invalide et une partie absente", async () => {
    brancher(() => undefined);
    expect(await chargerPartie("pas-un-uuid")).toEqual({ ok: false, error: "Partie introuvable." });
    expect(await chargerPartie(ID)).toEqual({ ok: false, error: "Partie introuvable." });
  });

  it("charge l'état, le dernier rapport et l'historique du plus ancien au plus récent", async () => {
    const jouees = simulerSemaines(creerEtatInitial(officine), 2);
    const rapport = (i: number) => jouees.rapports[i];
    brancher((a) => {
      if (a.table === "officine_parties") return { data: ligne(2) };
      if (a.table === "officine_etats") return { data: { etat: JSON.parse(JSON.stringify(jouees.etat)) } };
      if (a.table === "officine_rapports" && a.terminal === "maybeSingle") return { data: { rapport: rapport(1) } };
      if (a.table === "officine_rapports") return { data: [{ semaine: 2, rapport: rapport(1) }, { semaine: 1, rapport: rapport(0) }] };
      return undefined;
    });
    const resultat = await chargerPartie(ID);
    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    expect(resultat.data.partie.semaine).toBe(2);
    expect(resultat.data.etat.semaine).toBe(2);
    expect(resultat.data.dernierRapport?.semaine).toBe(1);
    expect(resultat.data.historique.map((p) => p.semaine)).toEqual([1, 2]);
    expect(resultat.data.historique[0].chiffreAffaires).toBe(rapport(0).chiffreAffaires);
  });

  it("explique l'écart de trésorerie de la dernière semaine à partir de ses écritures, et garde les jours d'ouverture", async () => {
    const debut = simulerSemaines(creerEtatInitial(officine), 7);
    const huitieme = simulerSemaines(debut.etat, 1);
    const fake = brancher((a) => {
      if (a.table === "officine_parties") return { data: ligne(8) };
      if (a.table === "officine_etats") return { data: { etat: JSON.parse(JSON.stringify(huitieme.etat)) } };
      if (a.table === "officine_rapports" && a.terminal === "maybeSingle") return { data: { rapport: huitieme.rapports[0] } };
      if (a.table === "officine_rapports") return { data: [{ semaine: 8, rapport: huitieme.rapports[0] }] };
      if (a.table === "officine_ecritures") return { data: lignesPourBase(huitieme.pieces) };
      return undefined;
    });
    const resultat = await chargerPartie(ID);
    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    const flux = resultat.data.fluxTresorerie!;
    const ecart = huitieme.rapports[0].tresorerie - (debut.etat.soldes["512"] ?? 0);
    expect(flux.encaissements - flux.fournisseurs - flux.emprunt - flux.charges).toBe(ecart);
    expect(flux.emprunt).toBeGreaterThan(0); // fin février : échéance du prêt
    expect(resultat.data.historique[0].joursOuvres).toBe(6);
    // Seules les écritures de la dernière semaine sont lues.
    expect(fake.appels.find((a) => a.table === "officine_ecritures")?.filtres).toContainEqual(["eq", "semaine", 8]);
  });

  it("lit la trésorerie d'ouverture (pièce de la semaine 0) : le résumé d'une série depuis la reprise a son point de départ", async () => {
    const jouees = simulerSemaines(creerEtatInitial(officine), 2);
    const ouverture = lignesPourBase([pieceOuvertureReprise(officine)]);
    const fake = brancher((a) => {
      if (a.table === "officine_parties") return { data: ligne(2) };
      if (a.table === "officine_etats") return { data: { etat: JSON.parse(JSON.stringify(jouees.etat)) } };
      if (a.table === "officine_rapports" && a.terminal === "maybeSingle") return { data: { rapport: jouees.rapports[1] } };
      if (a.table === "officine_rapports") return { data: [] };
      if (a.table === "officine_ecritures" && a.filtres.some((f) => f[1] === "semaine" && f[2] === 0)) return { data: ouverture.filter((l) => l.compte === "512") };
      if (a.table === "officine_ecritures") return { data: lignesPourBase(jouees.pieces) };
      return undefined;
    });
    const resultat = await chargerPartie(ID);
    expect(resultat.ok && resultat.data.tresorerieOuverture).toBe(creerEtatInitial(officine).soldes["512"]);
    expect(fake.appels.find((a) => a.table === "officine_ecritures" && a.filtres.some((f) => f[2] === 0))?.filtres).toContainEqual(["eq", "compte", "512"]);
  });

  it("une écriture illisible n'est pas tue : erreur journalisée et détail signalé indisponible", async () => {
    const jouees = simulerSemaines(creerEtatInitial(officine), 2);
    const journal = vi.spyOn(console, "error").mockImplementation(() => {});
    brancher((a) => {
      if (a.table === "officine_parties") return { data: ligne(2) };
      if (a.table === "officine_etats") return { data: { etat: JSON.parse(JSON.stringify(jouees.etat)) } };
      if (a.table === "officine_rapports" && a.terminal === "maybeSingle") return { data: { rapport: jouees.rapports[1] } };
      if (a.table === "officine_rapports") return { data: [] };
      if (a.table === "officine_ecritures") return { data: null, error: { message: "boum" } };
      return undefined;
    });
    const resultat = await chargerPartie(ID);
    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    expect(resultat.data.fluxTresorerie).toBeNull();
    expect(resultat.data.fluxTresorerieIndisponible).toBe(true);
    expect(journal).toHaveBeenCalled();
    journal.mockRestore();
  });

  it("borne l'historique à la semaine de la partie lue : une série en cours d'écriture ne fait pas dépasser les courbes", async () => {
    const jouees = simulerSemaines(creerEtatInitial(officine), 2);
    const fake = brancher((a) => {
      if (a.table === "officine_parties") return { data: ligne(2) };
      if (a.table === "officine_etats") return { data: { etat: JSON.parse(JSON.stringify(jouees.etat)) } };
      if (a.table === "officine_rapports" && a.terminal === "maybeSingle") return { data: { rapport: jouees.rapports[1] } };
      if (a.table === "officine_rapports") return { data: [] };
      return undefined;
    });
    await chargerPartie(ID);
    const historique = fake.appels.find((a) => a.table === "officine_rapports" && a.terminal !== "maybeSingle");
    expect(historique?.filtres).toContainEqual(["lte", "semaine", 2]);
  });

  it("signale un état incohérent avec la semaine de la partie", async () => {
    brancher((a) => (a.table === "officine_parties" ? { data: ligne(5) } : a.table === "officine_etats" ? { data: { etat: etatInitial } } : undefined));
    expect(await chargerPartie(ID)).toEqual({ ok: false, error: "L'état de la partie est incohérent." });
  });
});

describe("avancerPartie", () => {
  it("joue plusieurs semaines, chacune enregistrée avec la semaine attendue", async () => {
    const fake = brancher(partieAZero());
    expect(await avancerPartie(ID, 3)).toEqual({ ok: true, data: { semaine: 3 } });
    const appels = rpcs(fake.appels, "officine_avancer_semaine");
    expect(appels.map((a) => (a.payload as { p_semaine_attendue: number }).p_semaine_attendue)).toEqual([0, 1, 2]);
    const premier = appels[0].payload as { p_etat: { semaine: number }; p_rapport: { semaine: number }; p_ecritures: unknown[] };
    expect(premier.p_etat.semaine).toBe(1);
    expect(premier.p_rapport.semaine).toBe(0);
    expect(premier.p_ecritures.length).toBeGreaterThan(5);
    expect(etat.revalidatePath).toHaveBeenCalledWith(`/officine/${ID}`);
  });

  it("refuse un nombre de semaines ou un identifiant invalide", async () => {
    const fake = brancher(partieAZero());
    expect(await avancerPartie(ID, 0)).toMatchObject({ ok: false });
    expect(await avancerPartie(ID, 14)).toMatchObject({ ok: false });
    expect(await avancerPartie(ID, 1.5)).toMatchObject({ ok: false });
    expect(await avancerPartie("x", 1)).toEqual({ ok: false, error: "Partie introuvable." });
    expect(fake.appels).toHaveLength(0);
  });

  it("explique un conflit de concurrence et s'arrête", async () => {
    const fake = brancher(partieAZero((a) => (a.table === "rpc:officine_avancer_semaine" ? { error: { message: "Conflit : la partie est déjà à la semaine 1" } } : undefined)));
    expect(await avancerPartie(ID, 3)).toEqual({ ok: false, error: "La partie a avancé entre-temps. Recharge la page." });
    expect(rpcs(fake.appels, "officine_avancer_semaine")).toHaveLength(1);
  });

  it("renvoie un échec générique sur une autre erreur de base", async () => {
    brancher(partieAZero((a) => (a.table === "rpc:officine_avancer_semaine" ? { error: { message: "autre" } } : undefined)));
    expect(await avancerPartie(ID)).toEqual({ ok: false, error: "Impossible de jouer la semaine. Réessaie." });
  });

  it("n'écrit rien si l'état stocké est illisible", async () => {
    const fake = brancher((a) =>
      a.table === "officine_parties" ? { data: ligne(0) } : a.table === "officine_etats" ? { data: { etat: { version: 9 } } } : undefined,
    );
    expect(await avancerPartie(ID)).toMatchObject({ ok: false });
    expect(rpcs(fake.appels, "officine_avancer_semaine")).toHaveLength(0);
  });
});

describe("avancerPartie depuis un écran en retard", () => {
  it("refuse de rejouer une série dont la réponse s'était perdue, sans rien écrire", async () => {
    const fake = brancher(partieAZero());
    expect(await avancerPartie(ID, 13, 4)).toEqual({
      ok: false,
      error: "La partie a avancé depuis ton dernier écran : vérifie la semaine affichée, puis rejoue.",
    });
    expect(fake.appels.filter((a) => a.table.startsWith("rpc:"))).toHaveLength(0);
  });

  it("joue quand l'écran est à jour", async () => {
    brancher(partieAZero());
    expect(await avancerPartie(ID, 1, 0)).toEqual({ ok: true, data: { semaine: 1 } });
  });
});

describe("changerDecisions", () => {
  it("enregistre des réglages valides sur l'état courant", async () => {
    const fake = brancher(partieAZero());
    const resultat = await changerDecisions(ID, { joursStockCible: 60, coefficientPrixNonRemboursable: 1.05 });
    expect(resultat.ok && resultat.data).toMatchObject({ joursStockCible: 60, coefficientPrixNonRemboursable: 1.05 });
    const maj = fake.appels.find((a) => a.table === "officine_etats" && a.action === "update")!;
    expect((maj.payload as { etat: { decisions: { joursStockCible: number } } }).etat.decisions.joursStockCible).toBe(60);
    expect(maj.filtres).toEqual([["eq", "partie_id", ID], ["eq", "semaine", 0]]);
  });

  it("refuse un réglage hors limites sans rien écrire, et ignore les clés inconnues", async () => {
    const fake = brancher(partieAZero());
    expect(await changerDecisions(ID, { partDirectGeneriques: 1.5 })).toEqual({ ok: false, error: expect.stringContaining("hors limites") });
    expect(await changerDecisions(ID, { joursStockCible: 5 })).toMatchObject({ ok: false });
    expect(fake.appels.some((a) => a.action === "update")).toBe(false);

    const autre = brancher(partieAZero());
    await changerDecisions(ID, { pirate: 1 } as never);
    const maj = autre.appels.find((a) => a.action === "update")!;
    expect((maj.payload as { etat: { decisions: Record<string, number> } }).etat.decisions).not.toHaveProperty("pirate");
  });

  it("refuse un stock visé non entier, avec un message qui nomme le réglage et non le champ interne", async () => {
    const fake = brancher(partieAZero());
    const nonEntier = await changerDecisions(ID, { joursStockCible: 50.5 });
    expect(nonEntier).toEqual({ ok: false, error: expect.stringContaining("Stock visé") });
    expect(fake.appels.some((a) => a.action === "update")).toBe(false);

    const horsLimites = await changerDecisions(ID, { joursStockCible: 5 });
    expect(horsLimites).toEqual({ ok: false, error: expect.stringContaining("Stock visé") });
    expect(JSON.stringify(horsLimites)).not.toContain("joursStockCible");
  });
});

describe("changerDecisions et remise négociée", () => {
  it("ignore une remise réglée à la main : elle ne vient que des négociations", async () => {
    const fake = brancher(partieAZero());
    await changerDecisions(ID, { remiseGeneriques: 0.4, joursStockCible: 50 });
    const maj = fake.appels.find((a) => a.action === "update")!;
    const decisions = (maj.payload as { etat: { decisions: Record<string, number> } }).etat.decisions;
    expect(decisions.remiseGeneriques).toBe(etatInitial.decisions.remiseGeneriques);
    expect(decisions.joursStockCible).toBe(50);
  });
});

describe("negocier", () => {
  it("calcule une proposition sans rien écrire", async () => {
    const fake = brancher(partieAZero());
    const resultat = await negocier(ID, "biopharm", 0.8);
    expect(resultat.ok && resultat.data.appliquee).toBe(false);
    expect(resultat.ok && resultat.data.proposition.remiseProposee).toBeGreaterThan(0.2);
    expect(fake.appels.some((a) => a.action === "update")).toBe(false);
  });

  it("enregistre la remise, l'engagement et le délai quand on accepte", async () => {
    const fake = brancher(partieAZero());
    const resultat = await negocier(ID, "biopharm", 0.8, true);
    expect(resultat.ok && resultat.data.appliquee).toBe(true);
    const maj = fake.appels.find((a) => a.table === "officine_etats" && a.action === "update")!;
    const etatMaj = (maj.payload as { etat: { fournisseurs: Record<string, { remise: number; engagement: number; derniereNegociation: number }>; decisions: { remiseGeneriques: number } } }).etat;
    expect(etatMaj.fournisseurs.biopharm).toMatchObject({ engagement: 0.8, derniereNegociation: 0 });
    expect(etatMaj.decisions.remiseGeneriques).not.toBe(etatInitial.decisions.remiseGeneriques);
    expect(maj.filtres).toEqual([["eq", "partie_id", ID], ["eq", "semaine", 0]]);
  });

  it("refuse de renégocier trop tôt, un laboratoire inconnu et un engagement invalide", async () => {
    const recent = { ...etatInitial, fournisseurs: { ...etatInitial.fournisseurs, pharmedis: { ...etatInitial.fournisseurs.pharmedis, derniereNegociation: 0 } } };
    const fake = brancher((a) =>
      a.table === "officine_parties" && a.action === "select" ? { data: ligne(0) } : a.table === "officine_etats" && a.action === "select" ? { data: { etat: recent } } : undefined,
    );
    expect(await negocier(ID, "pharmedis", 0.5, true)).toEqual({ ok: false, error: expect.stringContaining("Année 1 · semaine 13") });
    expect(await negocier(ID, "inconnu", 0.5)).toEqual({ ok: false, error: "Laboratoire inconnu." });
    expect(await negocier(ID, "biopharm", 2)).toMatchObject({ ok: false });
    expect(await negocier("pas-un-uuid", "biopharm", 0.5)).toEqual({ ok: false, error: "Partie introuvable." });
    expect(fake.appels.some((a) => a.action === "update")).toBe(false);
  });
});

describe("lireComptabilite", () => {
  it("calcule compte de résultat, bilan, balance et trésorerie à partir du journal", async () => {
    const jouees = simulerSemaines(creerEtatInitial(officine), 6);
    const lignes = lignesPourBase([pieceOuvertureReprise(officine), ...jouees.pieces]);
    brancher((a) => (a.table === "officine_ecritures" ? { data: lignes } : undefined));
    const resultat = await lireComptabilite(ID);
    expect(resultat.ok).toBe(true);
    if (!resultat.ok) return;
    expect(resultat.data.bilan.equilibre).toBe(true);
    expect(resultat.data.compteDeResultat.chiffreAffaires).toBeGreaterThan(0);
    expect(resultat.data.tresorerie).toBe(jouees.etat.soldes["512"]);
    expect(resultat.data.balance.length).toBeGreaterThan(10);
    // Journal par pièces entières, la plus récente d'abord, avec le nombre total pour dire qu'il est tronqué.
    const nbPieces = new Set(lignes.map((l) => l.piece)).size;
    expect(resultat.data.journalPiecesTotal).toBe(nbPieces);
    expect(resultat.data.journal).toHaveLength(20);
    expect(resultat.data.journal[0].piece).toBe(lignes[lignes.length - 1].piece);
    for (const p of resultat.data.journal) {
      expect(p.lignes).toHaveLength(lignes.filter((l) => l.piece === p.piece).length);
      expect(p.lignes.reduce((s, l) => s + l.debit - l.credit, 0)).toBe(0);
    }
    const plus = await lireComptabilite(ID, undefined, 40);
    expect(plus.ok && plus.data.journal).toHaveLength(40);
  });

  it("borne le nombre de pièces demandé : 0 et négatif donnent 1, NaN la valeur par défaut, 1e9 le plafond", async () => {
    const jouees = simulerSemaines(creerEtatInitial(officine), 2);
    const lignes = lignesPourBase([pieceOuvertureReprise(officine), ...jouees.pieces]);
    brancher((a) => (a.table === "officine_ecritures" ? { data: lignes } : undefined));
    const nb = async (n: number) => {
      const r = await lireComptabilite(ID, undefined, n);
      if (!r.ok) throw new Error(r.error);
      return r.data.journal.length;
    };
    const total = new Set(lignes.map((l) => l.piece)).size;
    expect(await nb(0)).toBe(1);
    expect(await nb(-1)).toBe(1);
    expect(await nb(Number.NaN)).toBe(Math.min(20, total));
    expect(await nb(2.5)).toBe(Math.min(20, total));
    expect(await nb(1e9)).toBe(total);
  });

  it("donne la même trésorerie que le Bord (compte 512), au centime, et une balance équilibrée", async () => {
    const jouees = simulerSemaines(creerEtatInitial(officine), 9);
    const lignes = lignesPourBase([pieceOuvertureReprise(officine), ...jouees.pieces]);
    brancher((a) => (a.table === "officine_ecritures" ? { data: lignes } : undefined));
    const resultat = await lireComptabilite(ID);
    if (!resultat.ok) throw new Error(resultat.error);
    expect(resultat.data.tresorerie).toBe(jouees.rapports[jouees.rapports.length - 1].tresorerie);
    const banque = resultat.data.balance.find((l) => l.compte === "512")!;
    expect(banque.soldeDebiteur - banque.soldeCrediteur).toBe(resultat.data.tresorerie);
    const d = resultat.data.balance.reduce((s, l) => s + l.soldeDebiteur, 0);
    const c = resultat.data.balance.reduce((s, l) => s + l.soldeCrediteur, 0);
    expect(d).toBe(c);
    expect(resultat.data.bilan.totalActif).toBe(resultat.data.bilan.totalPassif);
  });
});

describe("revenirSemaine, forkerPartie, renommerPartie, supprimerPartie", () => {
  it("remonte à une semaine déjà jouée et explique un refus", async () => {
    const fake = brancher(() => undefined);
    expect(await revenirSemaine(ID, 2)).toEqual({ ok: true, data: { semaine: 2 } });
    expect(rpcs(fake.appels, "officine_revenir_semaine")[0].payload).toEqual({ p_partie: ID, p_semaine: 2 });
    expect(await revenirSemaine(ID, -1)).toEqual({ ok: false, error: "Semaine invalide." });

    brancher((a) => (a.table.startsWith("rpc:") ? { error: { message: "Semaine 9 hors de la partie (0 à 3)" } } : undefined));
    expect(await revenirSemaine(ID, 9)).toEqual({ ok: false, error: "Cette semaine n'a pas encore été jouée." });
  });

  it("copie la partie avec un nom par défaut, à la semaine courante ou à une semaine choisie", async () => {
    const fake = brancher((a) =>
      a.table === "officine_parties" ? { data: { nom: "Ma partie", semaine: 4 } } : a.table === "rpc:officine_forker_partie" ? { data: ID2 } : undefined,
    );
    expect(await forkerPartie(ID)).toEqual({ ok: true, data: { id: ID2 } });
    expect(rpcs(fake.appels, "officine_forker_partie")[0].payload).toEqual({ p_source: ID, p_semaine: 4, p_nom: "Ma partie (copie)" });
    await forkerPartie(ID, { nom: "Stratégie B", semaine: 2 });
    expect(rpcs(fake.appels, "officine_forker_partie")[1].payload).toEqual({ p_source: ID, p_semaine: 2, p_nom: "Stratégie B" });
    expect(await forkerPartie(ID, { semaine: -3 })).toEqual({ ok: false, error: "Semaine invalide." });
  });

  it("renomme et supprime, en validant les entrées", async () => {
    const fake = brancher(() => undefined);
    expect(await renommerPartie(ID, " Nouveau ")).toEqual({ ok: true, data: undefined });
    expect(fake.appels.find((a) => a.action === "update")!.payload).toEqual({ nom: "Nouveau" });
    expect(await renommerPartie(ID, "")).toMatchObject({ ok: false });
    expect(await renommerPartie("x", "A")).toEqual({ ok: false, error: "Partie introuvable." });

    expect(await supprimerPartie(ID)).toEqual({ ok: true, data: undefined });
    expect(fake.appels.find((a) => a.action === "delete")!.filtres).toEqual([["eq", "id", ID]]);
    expect(await supprimerPartie("x")).toEqual({ ok: false, error: "Partie introuvable." });
  });
});
