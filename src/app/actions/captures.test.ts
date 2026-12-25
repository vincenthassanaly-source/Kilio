import { beforeEach, describe, expect, it, vi } from "vitest";
import { fauxSupabase, type Repondre } from "@/test/fake-supabase";
import { tableCaptures } from "@/test/table-captures";
import { elementManuel, type ElementSaisie } from "@/lib/saisie/compute";
import type { Json } from "@/lib/supabase/types";

const etat = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => etat.client }));

vi.mock("@/lib/films/tmdb", () => ({ ficheEnCache: vi.fn(async () => null), ErreurTmdb: class extends Error {}, MESSAGES_TMDB: {} }));

import { annulerClassement, classerCapture, creerCapture, getCaptures, supprimerCapture } from "./captures";

const C = "00000000-0000-4000-8000-000000000001";
const P1 = "00000000-0000-4000-8000-000000000002";
const P2 = "00000000-0000-4000-8000-000000000003";
const L = "00000000-0000-4000-8000-00000000000a";

const element = (patch: Partial<ElementSaisie> = {}): ElementSaisie => ({ ...elementManuel("x"), type: "tache", titre: "Dentiste", notes: "", listeId: L, ...patch });
const proposition = (id: string, e: ElementSaisie) => ({ id, element: e, classement: null });

let table: ReturnType<typeof tableCaptures>;
let fake: ReturnType<typeof fauxSupabase>;

/** `surcharge` passe avant la table en mémoire (pannes, réponses des modules). */
function installer(surcharge: Repondre = () => undefined) {
  fake = fauxSupabase((a) => {
    const force = surcharge(a);
    if (force) return force;
    if (a.table === "listes_taches") return { data: [{ id: L, nom: "Général" }] };
    if (["taches", "evenements", "notes"].includes(a.table) && a.action === "insert") return { data: { id: (a.payload as { id: string }).id } };
    return table.repondre(a);
  });
  etat.client = fake.client;
}

const inserts = (nom: string) => fake.appels.filter((a) => a.table === nom && a.action === "insert");
const suppressions = (nom: string) => fake.appels.filter((a) => a.table === nom && a.action === "delete");
const poser = (...propositions: ReturnType<typeof proposition>[]) =>
  table.poser({ id: C, texte: "dentiste et pain", etat_analyse: "analysee", propositions: propositions as unknown as Json });

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  table = tableCaptures();
  installer();
});

describe("getCaptures", () => {
  it.each(["42P01", "PGRST205"])("table absente (%s) : liste vide, l'accueil s'affiche", async (code) => {
    installer((a) => (a.table === "captures" ? { error: { code, message: "absente" } } : undefined));
    expect(await getCaptures()).toEqual([]);
  });

  it("autre panne : lève", async () => {
    installer((a) => (a.table === "captures" ? { error: { code: "XX", message: "panne" } } : undefined));
    await expect(getCaptures()).rejects.toThrow("panne");
  });
});

describe("creerCapture", () => {
  const nouvelle = { id: C, texte: "  dentiste jeudi ", creeLe: "2026-12-20T08:00:00.000Z" };

  it("rejouée : une seule ligne, jamais réécrite", async () => {
    await creerCapture(nouvelle);
    await creerCapture({ ...nouvelle, texte: "autre" });
    expect(table.lignes()).toHaveLength(1);
    expect(table.lignes()[0]).toMatchObject({ texte: "dentiste jeudi", created_at: "2026-12-20T08:00:00.000Z" });
  });

  it("horloge du téléphone en avance : heure du serveur", async () => {
    const c = await creerCapture({ ...nouvelle, creeLe: "2999-01-01T00:00:00Z" });
    expect(Date.parse(c.creeLe)).toBeLessThanOrEqual(Date.now());
  });

  it.each([
    ["id", { ...nouvelle, id: "x" }],
    ["texte vide", { ...nouvelle, texte: "  " }],
    ["texte trop long", { ...nouvelle, texte: "a".repeat(5001) }],
  ])("refuse avant tout appel : %s", async (_nom, invalide) => {
    await expect(creerCapture(invalide)).rejects.toThrow();
    expect(fake.appels).toHaveLength(0);
  });

  it("base en panne : lève, pour rester en file", async () => {
    installer((a) => (a.action === "upsert" ? { error: { message: "panne" } } : undefined));
    await expect(creerCapture(nouvelle)).rejects.toThrow("panne");
  });
});

describe("classerCapture", () => {
  it("une partie classée : l'autre reste à classer", async () => {
    poser(proposition(P1, element()), proposition(P2, element({ type: "note", titre: "Idée", notes: "idée" })));
    const r = await classerCapture(C, P1, element());
    expect(r).toMatchObject({ ok: true, data: { classement: { destination: "tache", ids: [P1] }, capture: { classee: false } } });
    expect(inserts("taches")).toHaveLength(1);
    expect(inserts("taches")[0].payload).toMatchObject({ id: P1, titre: "Dentiste", liste_id: L });
    const s = await classerCapture(C, P2, element({ type: "note", titre: "Idée", notes: "idée" }));
    expect(s).toMatchObject({ ok: true, data: { capture: { classee: true } } });
    expect(inserts("notes")[0].payload).toMatchObject({ id: P2, titre: "Idée" });
  });

  it("rejouée : rien n'est créé une deuxième fois", async () => {
    poser(proposition(P1, element()));
    await classerCapture(C, P1, element());
    const r = await classerCapture(C, P1, element());
    expect(r).toMatchObject({ ok: true, data: { classement: { ids: [P1] } } });
    expect(inserts("taches")).toHaveLength(1);
  });

  it("élément déjà créé par un essai coupé (23505) : classé, pas d'erreur", async () => {
    installer((a) => (a.table === "evenements" && a.action === "insert" ? { error: { code: "23505", message: "doublon" } } : undefined));
    const e = element({ type: "evenement", date: "2026-12-31", heure: "10:00", dureeMinutes: 60 });
    poser(proposition(P1, e));
    expect(await classerCapture(C, P1, e)).toMatchObject({ ok: true, data: { classement: { destination: "evenement", ids: [P1] } } });
  });

  it("sans suggestion : classée à la main, corrections gardées avec la capture", async () => {
    table.poser({ id: C, texte: "idée", etat_analyse: "echec" });
    const r = await classerCapture(C, C, element({ type: "note", titre: "Corrigé", notes: "idée" }));
    expect(r).toMatchObject({ ok: true, data: { capture: { classee: true, propositions: [{ id: C, element: { titre: "Corrigé" } }] } } });
  });

  it("sous-tâches ajoutées avec la tâche ; leur échec n'est qu'un avertissement", async () => {
    installer((a) => (a.table === "sous_taches" && a.action === "insert" ? { error: { message: "panne" } } : undefined));
    const e = element({ sousTaches: ["valises", "billets"] });
    poser(proposition(P1, e));
    expect(await classerCapture(C, P1, e)).toMatchObject({ ok: true, data: { avertissement: expect.stringContaining("sous-tâches") } });
    expect(inserts("sous_taches")[0].payload).toEqual([
      { tache_id: P1, titre: "valises", ordre: 0 },
      { tache_id: P1, titre: "billets", ordre: 1 },
    ]);
  });

  it("liste supprimée entre-temps : liste par défaut", async () => {
    const e = element({ listeId: "00000000-0000-4000-8000-0000000000ff" });
    poser(proposition(P1, e));
    await classerCapture(C, P1, e);
    expect(inserts("taches")[0].payload).toMatchObject({ liste_id: L });
  });

  it("création refusée : la capture reste à classer", async () => {
    installer((a) => (a.table === "taches" && a.action === "insert" ? { error: { message: "panne" } } : undefined));
    poser(proposition(P1, element()));
    expect((await classerCapture(C, P1, element())).ok).toBe(false);
    expect(table.lignes()[0]).toMatchObject({ classee_le: null, propositions: [{ classement: null }] });
  });

  it("classement impossible à noter : l'élément créé est retiré (pas de doublon ensuite)", async () => {
    installer((a) => (a.table === "captures" && a.action === "update" ? { error: { message: "panne" } } : undefined));
    poser(proposition(P1, element()));
    expect((await classerCapture(C, P1, element())).ok).toBe(false);
    expect(suppressions("taches")).toHaveLength(1);
  });

  it("élément incomplet, destination inconnue ou capture absente : rien n'est créé", async () => {
    poser(proposition(P1, element()));
    expect(await classerCapture(C, P1, element({ titre: " " }))).toMatchObject({ ok: false, error: "Le titre est requis." });
    expect((await classerCapture(C, P1, { ...element(), type: "recette" as never })).ok).toBe(false);
    expect((await classerCapture(P2, P1, element())).ok).toBe(false);
    expect((await classerCapture("x", P1, element())).ok).toBe(false);
    expect(inserts("taches")).toHaveLength(0);
  });
});

describe("annulerClassement", () => {
  it("l'élément est retiré, la capture revient, et peut être classée ailleurs", async () => {
    poser(proposition(P1, element()));
    await classerCapture(C, P1, element());
    expect(await annulerClassement(C, P1)).toMatchObject({ ok: true, data: { classee: false, propositions: [{ classement: null }] } });
    expect(suppressions("taches")[0].filtres).toContainEqual(["eq", "id", P1]);
    await classerCapture(C, P1, element({ type: "note", titre: "Dentiste", notes: "x" }));
    expect(table.lignes()[0].propositions).toMatchObject([{ classement: { destination: "note" } }]);
  });

  it("suppression refusée : le classement est remis, pas de doublon possible", async () => {
    installer((a) => (a.table === "taches" && a.action === "delete" ? { error: { message: "panne" } } : undefined));
    poser(proposition(P1, element()));
    await classerCapture(C, P1, element());
    expect((await annulerClassement(C, P1)).ok).toBe(false);
    expect(table.lignes()[0].classee_le).not.toBeNull();
  });
});

describe("Wishlist, Films et séries, Carnet d'adresses", () => {
  const film = { id: 438631, media: "film" as const, titre: "Dune", annee: 2021, affiche: "/dune.jpg" };
  const cas = {
    wishlist: { e: element({ type: "wishlist", titre: "Casque", prix: "79,90", etiquettes: ["Tech"] }), table: "wishlist_items", attendu: { id: P1, nom: "Casque", prix_estime: 79.9, etiquettes: ["Tech"], pour: null } },
    contact: { e: element({ type: "contact", titre: "Dr Martin", role: "Dentiste", telephone: "06 12 34 56 78" }), table: "contacts", attendu: { id: P1, nom: "Dr Martin", role: "Dentiste", telephone: "06 12 34 56 78", email: null } },
  } as const;

  describe.each(Object.entries(cas))("%s", (destination, { e, table: nom, attendu }) => {
    const repondre = (deja = false): Repondre => (a) => {
      if (a.table !== nom) return undefined;
      if (a.action === "insert") return deja ? { error: { code: "23505", message: "doublon" } } : { data: a.payload };
      return { data: { id: P1 } };
    };

    it("créé avec l'id de la proposition, puis retiré par « Annuler »", async () => {
      installer(repondre());
      poser(proposition(P1, e));
      expect(await classerCapture(C, P1, e)).toMatchObject({ ok: true, data: { classement: { destination, ids: [P1] } } });
      expect(inserts(nom)[0].payload).toMatchObject(attendu);
      expect(suppressions(nom)).toHaveLength(0);
      expect((await annulerClassement(C, P1)).ok).toBe(true);
      expect(suppressions(nom).map((a) => a.filtres)).toEqual([[["eq", "id", P1]]]);
    });

    it("déjà créé par un essai coupé : classé, sans doublon ni erreur", async () => {
      installer(repondre(true));
      poser(proposition(P1, e));
      expect(await classerCapture(C, P1, e)).toMatchObject({ ok: true, data: { classement: { ids: [P1] } } });
    });

    it("saisie refusée par le module : rien n'est écrit", async () => {
      installer(repondre());
      poser(proposition(P1, e));
      expect(await classerCapture(C, P1, { ...e, titre: " " })).toMatchObject({ ok: false, error: "Le nom est requis." });
      expect(inserts(nom)).toHaveLength(0);
    });
  });

  const e = element({ type: "film", titre: "Dune", film });
  const liste = (inserees: unknown[]): Repondre => (a) => (a.table === "films_watchlist" ? { data: a.action === "upsert" ? inserees : [{ created_at: "x", vu_le: null }] } : undefined);

  it("film : ajouté à voir, « Annuler » le retire", async () => {
    installer(liste([{ tmdb_id: film.id }]));
    poser(proposition(P1, e));
    expect(await classerCapture(C, P1, e)).toMatchObject({ ok: true, data: { classement: { destination: "film", ids: ["film:438631"] } } });
    expect(fake.appels.find((a) => a.action === "upsert" && a.table === "films_watchlist")?.payload).toMatchObject({ tmdb_id: 438631, media: "film", titre: "Dune", annee: 2021 });
    expect((await annulerClassement(C, P1)).ok).toBe(true);
    expect(suppressions("films_watchlist").map((a) => a.filtres)).toEqual([[["eq", "media", "film"], ["eq", "tmdb_id", 438631]]]);
  });

  it("film déjà dans la liste : classé sans doublon, et « Annuler » ne l'en retire pas", async () => {
    installer(liste([]));
    poser(proposition(P1, e));
    expect(await classerCapture(C, P1, e)).toMatchObject({ ok: true, data: { classement: { ids: [] }, capture: { classee: true } } });
    expect(await annulerClassement(C, P1)).toMatchObject({ ok: true, data: { classee: false } });
    expect(suppressions("films_watchlist")).toHaveLength(0);
  });

  it("film pas encore choisi : rien n'est écrit", async () => {
    poser(proposition(P1, e));
    expect(await classerCapture(C, P1, { ...e, film: null })).toMatchObject({ ok: false, error: expect.stringContaining("Choisis") });
    expect(fake.appels.filter((a) => a.table === "films_watchlist")).toHaveLength(0);
  });
});

describe("supprimerCapture", () => {
  it("entière : la ligne part ; rejouée : sans erreur", async () => {
    poser(proposition(P1, element()));
    expect(await supprimerCapture(C)).toEqual({ ok: true, data: null });
    expect(await supprimerCapture(C)).toEqual({ ok: true, data: null });
    expect(table.lignes()).toHaveLength(0);
  });

  it("une partie : l'autre reste", async () => {
    poser(proposition(P1, element()), proposition(P2, element()));
    expect(await supprimerCapture(C, P1)).toMatchObject({ ok: true, data: { propositions: [{ id: P2 }] } });
  });

  it("ce qui est déjà classé n'est pas touché", async () => {
    poser(proposition(P1, element()), proposition(P2, element()));
    await classerCapture(C, P1, element());
    expect(await supprimerCapture(C, P2)).toMatchObject({ ok: true, data: { classee: true, propositions: [{ id: P1 }] } });
    expect(suppressions("taches")).toHaveLength(0);
  });
});
