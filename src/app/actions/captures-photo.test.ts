import { beforeEach, describe, expect, it, vi } from "vitest";
import { fauxSupabase, type Repondre, type RepondreStockage } from "@/test/fake-supabase";
import { tableCaptures } from "@/test/table-captures";
import { elementManuel } from "@/lib/saisie/compute";
import type { Json } from "@/lib/supabase/types";

const etat = vi.hoisted(() => ({ client: null as unknown, appelerGemini: vi.fn() }));
vi.mock("server-only", () => ({}));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => etat.client }));
vi.mock("@/lib/gemini/appel", () => ({ appelerGemini: etat.appelerGemini }));
vi.mock("@/lib/films/tmdb", () => ({ ficheEnCache: vi.fn(async () => null), rechercherEnCache: vi.fn(), ErreurTmdb: class extends Error {}, MESSAGES_TMDB: {} }));
const modules = vi.hoisted(() => ({ creerDoc: vi.fn(), supprimerDoc: vi.fn(), envoyerCollection: vi.fn(), supprimerItem: vi.fn() }));
vi.mock("./documents", () => ({ creerDocumentVracAvecId: modules.creerDoc, deleteDocument: modules.supprimerDoc }));
vi.mock("./collections", () => ({ uploadCollectionPhotos: modules.envoyerCollection, deleteCollectionItem: modules.supprimerItem }));

import { analyserCapture } from "@/lib/captures/analyser";
import type { ClientCaptures } from "@/lib/captures/stockage";
import { annulerPhotoGardee, classerCapture, garderPhoto, getCaptures, supprimerCapture } from "./captures";

const C = "00000000-0000-4000-8000-000000000001";
const P1 = "00000000-0000-4000-8000-000000000002";
const P2 = "00000000-0000-4000-8000-000000000003";
const COL = "00000000-0000-4000-8000-00000000000c";
const FICHIER = `captures-photos/${C}.jpg`;

let table: ReturnType<typeof tableCaptures>;
let fake: ReturnType<typeof fauxSupabase>;

function installer(surcharge: Repondre = () => undefined, stockage?: RepondreStockage) {
  fake = fauxSupabase((a) => {
    const force = surcharge(a);
    if (force) return force;
    if (a.table === "collections") return { data: { nom: "Vacances" } };
    if (a.table === "notes" && a.action === "insert") return { data: { id: (a.payload as { id: string }).id } };
    return a.table === "captures" ? table.repondre(a) : { data: [] };
  }, stockage);
  fake.fichiers.set(FICHIER, { octets: "jpeg", modifieLe: new Date().toISOString() });
  etat.client = fake.client;
}
const note = (id: string) => ({ id, element: { ...elementManuel("x"), titre: "Idée", notes: "idée" }, classement: null });
const poser = (propositions: ReturnType<typeof note>[] = [], etat_analyse = "analysee") =>
  table.poser({ id: C, texte: "Affiche du concert", photo_path: `${C}.jpg`, etat_analyse, propositions: propositions as unknown as Json });
const ligne = () => table.lignes()[0];
const analyser = (relancer = false) => analyserCapture(etat.client as ClientCaptures, C, relancer);

beforeEach(() => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  modules.creerDoc.mockResolvedValue({ ok: true });
  modules.envoyerCollection.mockResolvedValue({ ok: true, data: [] });
  table = tableCaptures();
  installer();
});

describe("lecture d'une photo", () => {
  it("la photo part à Gemini ; légende et suggestions sont proposées, rien n'est écrit ailleurs", async () => {
    poser([], "a_analyser");
    etat.appelerGemini.mockResolvedValue({
      ok: true,
      brut: { legende: " Ordonnance  du Dr Martin ", elements: [{ type: "tache", titre: "Aller à la pharmacie", notes: "Doliprane 1 g" }] },
    });
    const r = await analyser();
    expect(etat.appelerGemini.mock.calls[0][0]).toMatchObject({ images: [{ mimeType: "image/jpeg", data: Buffer.from("jpeg").toString("base64") }] });
    expect(r).toMatchObject({
      code: "ok",
      capture: {
        texte: "Ordonnance du Dr Martin",
        photo: { url: expect.stringContaining("/object/sign/") },
        propositions: [{ element: { type: "tache", notes: "Doliprane 1 g" }, classement: null }],
      },
    });
    expect(fake.appels.filter((a) => a.table !== "captures" && a.action !== "select")).toEqual([]);
  });

  it("rien à classer : la capture reste ouverte avec sa photo, classable à la main", async () => {
    poser([], "a_analyser");
    etat.appelerGemini.mockResolvedValue({ ok: true, brut: { legende: "", elements: [] } });
    expect(await analyser()).toMatchObject({ capture: { texte: "Affiche du concert", etat: "analysee", propositions: [], classee: false, photo: { gardee: null } } });
    expect(await classerCapture(C, C, note(C).element)).toMatchObject({ ok: true, data: { capture: { classee: true } } });
    expect(fake.fichiers.has(FICHIER)).toBe(true);
  });

  it.each(["quota", "erreur"])("Gemini indisponible (%s) : la capture et sa photo restent", async (code) => {
    poser([], "a_analyser");
    etat.appelerGemini.mockResolvedValue({ ok: false, code });
    expect(await analyser()).toMatchObject({ capture: { etat: code === "quota" ? "quota" : "echec", classee: false, photo: { gardee: null } } });
  });

  it("photo illisible dans le stockage : « echec », sans appel à Gemini", async () => {
    poser([], "a_analyser");
    installer(undefined, (o) => (o.action === "download" ? { error: { message: "panne" } } : undefined));
    expect(await analyser()).toMatchObject({ capture: { etat: "echec" } });
    expect(etat.appelerGemini).not.toHaveBeenCalled();
  });
});

describe("supprimer", () => {
  it("écarter la dernière suggestion garde la photo à classer", async () => {
    poser([note(P1)]);
    expect(await supprimerCapture(C, P1)).toMatchObject({ ok: true, data: { classee: false, propositions: [], photo: { gardee: null } } });
    expect(fake.fichiers.has(FICHIER)).toBe(true);
  });

  it("toute la capture : la photo est effacée du stockage", async () => {
    poser([note(P1)]);
    expect(await supprimerCapture(C)).toEqual({ ok: true, data: null });
    expect(table.lignes()).toEqual([]);
    expect(fake.fichiers.has(FICHIER)).toBe(false);
  });

  it("base en panne : la photo n'est pas effacée", async () => {
    poser([]);
    installer((a) => (a.action === "delete" ? { error: { message: "panne" } } : undefined));
    expect((await supprimerCapture(C)).ok).toBe(false);
    expect(fake.fichiers.has(FICHIER)).toBe(true);
  });

  it("déjà classée en partie : close, la photo reste le temps d'un « Annuler »", async () => {
    poser([note(P1), note(P2)]);
    await classerCapture(C, P1, note(P1).element);
    expect(await supprimerCapture(C)).toMatchObject({ ok: true, data: { classee: true } });
    expect(fake.fichiers.has(FICHIER)).toBe(true);
  });
});

describe("garderPhoto", () => {
  it("dans Documents : une seule copie même rejouée, la capture reste à classer", async () => {
    poser([note(P1)]);
    for (let i = 0; i < 2; i++) {
      expect(await garderPhoto(C, null)).toMatchObject({ ok: true, data: { gardee: { module: "documents", id: C }, capture: { classee: false } } });
    }
    expect(modules.creerDoc).toHaveBeenCalledTimes(1);
    const [id, nom, fichier] = modules.creerDoc.mock.calls[0];
    expect([id, nom, await fichier.text()]).toEqual([C, "Affiche du concert", "jpeg"]);
  });

  it("dans une collection, sans rien d'autre à classer : la capture est close ; « Annuler » la rouvre", async () => {
    poser();
    const r = await garderPhoto(C, COL);
    expect(r).toMatchObject({ ok: true, data: { gardee: { module: "collection", id: C, collectionId: COL, nom: "Vacances" }, capture: { classee: true } } });
    expect(modules.envoyerCollection.mock.calls[0][0]).toBe(COL);
    expect(modules.envoyerCollection.mock.calls[0][1].get("ids")).toBe(C);
    expect(await annulerPhotoGardee(C)).toMatchObject({ ok: true, data: { classee: false, photo: { gardee: null } } });
    expect(modules.supprimerItem).toHaveBeenCalledWith(C);
  });

  it("module en échec : rien n'est noté sur la capture", async () => {
    poser();
    modules.creerDoc.mockResolvedValue({ ok: false, error: "Stockage plein." });
    expect(await garderPhoto(C, null)).toEqual({ ok: false, error: "Stockage plein." });
    modules.envoyerCollection.mockResolvedValue({ ok: true, data: [C] });
    expect((await garderPhoto(C, COL)).ok).toBe(false);
    expect(ligne().photo_gardee).toBeNull();
  });

  it("copiée mais pas notée : la copie est retirée", async () => {
    poser();
    installer((a) => (a.table === "captures" && a.action === "update" ? { error: { message: "panne" } } : undefined));
    expect((await garderPhoto(C, null)).ok).toBe(false);
    expect(modules.supprimerDoc).toHaveBeenCalledWith(C);
  });

  it("collection supprimée entre-temps : message clair", async () => {
    poser();
    installer((a) => (a.table === "collections" ? { data: null } : undefined));
    expect(await garderPhoto(C, COL)).toEqual({ ok: false, error: "Cette collection n'existe plus." });
  });

  it("capture texte : refusé", async () => {
    table.poser({ id: C, texte: "une idée" });
    expect((await garderPhoto(C, null)).ok).toBe(false);
  });
});

describe("annulerPhotoGardee", () => {
  it("copie impossible à retirer : la capture reste marquée gardée", async () => {
    poser([note(P1)]);
    await garderPhoto(C, null);
    modules.supprimerDoc.mockRejectedValue(new Error("panne"));
    expect((await annulerPhotoGardee(C)).ok).toBe(false);
    expect(ligne().photo_gardee).toMatchObject({ module: "documents" });
  });

  it("original déjà effacé : la copie, seule restante, n'est pas supprimée", async () => {
    poser();
    await garderPhoto(C, null);
    ligne().photo_path = null;
    expect((await annulerPhotoGardee(C)).ok).toBe(false);
    expect(modules.supprimerDoc).not.toHaveBeenCalled();
    expect(ligne().photo_gardee).not.toBeNull();
  });
});

describe("getCaptures", () => {
  it("stockage muet : les captures s'affichent quand même, sans vignette", async () => {
    poser();
    fake.client.storage.from = () => {
      throw new Error("panne");
    };
    expect(await getCaptures()).toMatchObject([{ id: C, photo: { url: null } }]);
  });
});
