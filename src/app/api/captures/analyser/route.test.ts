// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";
import { fauxSupabase, type Repondre } from "@/test/fake-supabase";
import { tableCaptures } from "@/test/table-captures";

const faux = vi.hoisted(() => ({ client: null as unknown, appelerGemini: vi.fn(), rechercher: vi.fn() }));
vi.mock("@/lib/films/tmdb", () => ({ rechercherEnCache: faux.rechercher }));
vi.mock("@/lib/gemini/appel", () => ({ appelerGemini: faux.appelerGemini }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => faux.client }));

const C = "00000000-0000-4000-8000-000000000001";
let POST: (typeof import("./route"))["POST"];
let table: ReturnType<typeof tableCaptures>;

const demander = async (corps: unknown = { id: C }, site = "same-origin") => {
  const res = await POST(
    new Request("http://localhost/api/captures/analyser", { method: "POST", headers: { "sec-fetch-site": site }, body: JSON.stringify(corps) }) as unknown as NextRequest
  );
  return { status: res.status, json: await res.json() };
};

function installer(surcharge: Repondre = () => undefined) {
  const contexte: Repondre = (a) => (a.table === "captures" ? undefined : { data: [] });
  faux.client = fauxSupabase((a) => surcharge(a) ?? contexte(a) ?? table.repondre(a)).client;
}

beforeEach(async () => {
  vi.resetAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  // Le plafond de débit est un état de module : on repart d'une instance neuve.
  vi.resetModules();
  ({ POST } = await import("./route"));
  table = tableCaptures();
  table.poser({ id: C, texte: "dentiste demain", created_at: "2026-12-21T10:00:00+00:00" });
  installer();
});

describe("POST /api/captures/analyser", () => {
  it("enregistre la suggestion, une seule fois, sans rien écrire dans les modules", async () => {
    faux.appelerGemini.mockResolvedValue({ ok: true, brut: { elements: [{ type: "tache", titre: "Dentiste" }, { type: "note", titre: "Idée" }] } });
    const { json } = await demander();
    expect(json).toMatchObject({ code: "ok", capture: { etat: "analysee", propositions: [{ element: { type: "tache" } }, { element: { type: "note" } }] } });
    expect((await demander()).json.code).toBe("ok");
    expect(faux.appelerGemini).toHaveBeenCalledTimes(1);
  });

  it("film : le titre trouvé sur TMDB est enregistré avec la suggestion", async () => {
    faux.appelerGemini.mockResolvedValue({ ok: true, brut: { elements: [{ type: "film", titre: "Dune (1984)", media: "film" }] } });
    const films = [{ id: 1, titre: "Dune : Deuxième partie", annee: 2024, affiche: "/b.jpg" }, { id: 2, titre: "Dune", annee: 2021, affiche: null }, { id: 3, titre: "Dune", annee: 1984, affiche: "/a.jpg" }];
    faux.rechercher.mockResolvedValue({ films });
    expect((await demander()).json.capture.propositions[0].element.film).toEqual({ id: 3, media: "film", titre: "Dune", annee: 1984, affiche: "/a.jpg" });
    expect(faux.rechercher).toHaveBeenCalledWith("film", "Dune", 1);
  });

  it("film introuvable : cherché dans les séries ; TMDB en panne : la suggestion reste, titre à choisir", async () => {
    faux.appelerGemini.mockResolvedValue({ ok: true, brut: { elements: [{ type: "film", titre: "Severance", media: "film" }] } });
    faux.rechercher.mockImplementation(async (media: string) => ({ films: media === "serie" ? [{ id: 9, titre: "Severance", annee: 2022, affiche: null }] : [] }));
    expect((await demander()).json.capture.propositions[0].element).toMatchObject({ media: "serie", film: { id: 9 } });

    const autre = "00000000-0000-4000-8000-000000000002";
    table.poser({ id: autre, texte: "voir Severance" });
    faux.rechercher.mockRejectedValue(new Error("panne"));
    expect((await demander({ id: autre })).json.capture).toMatchObject({ etat: "analysee", propositions: [{ element: { type: "film", titre: "Severance", film: null } }] });
  });

  it("étiquettes et rôles existants sont proposés à Gemini", async () => {
    installer((a) => (a.table === "wishlist_items" ? { data: [{ etiquettes: ["Tech"] }, { etiquettes: ["tech", "Maison"] }] } : a.table === "contacts" ? { data: [{ role: "Kiné" }] } : undefined));
    faux.appelerGemini.mockResolvedValue({ ok: true, brut: { elements: [] } });
    await demander();
    const { prompt } = faux.appelerGemini.mock.calls[0][0];
    expect(prompt).toContain("wishlist : Tech, Maison");
    expect(prompt).toContain("d'adresses : Kiné");
  });

  it("« demain » se lit depuis le jour de la saisie, pas de l'envoi", async () => {
    faux.appelerGemini.mockResolvedValue({ ok: true, brut: { elements: [] } });
    await demander();
    expect(faux.appelerGemini.mock.calls[0][0].prompt).toContain("2026-12-21");
  });

  it("quota épuisé : la capture reste, sans nouvel appel tant qu'on ne le demande pas", async () => {
    faux.appelerGemini.mockResolvedValue({ ok: false, code: "quota" });
    expect((await demander()).json).toMatchObject({ code: "ok", capture: { etat: "quota", propositions: [] } });
    await demander();
    expect(faux.appelerGemini).toHaveBeenCalledTimes(1);
    faux.appelerGemini.mockResolvedValue({ ok: true, brut: { elements: [{ type: "tache", titre: "Dentiste" }] } });
    expect((await demander({ id: C, relancer: true })).json.capture.etat).toBe("analysee");
  });

  it("réponse invalide : un second essai, puis « echec »", async () => {
    faux.appelerGemini.mockResolvedValue({ ok: true, brut: { nimporte: "quoi" } });
    expect((await demander()).json.capture.etat).toBe("echec");
    expect(faux.appelerGemini).toHaveBeenCalledTimes(2);
  });

  it("classée à la main pendant l'appel : la suggestion est ignorée", async () => {
    faux.appelerGemini.mockImplementation(async () => {
      table.repondre({ table: "captures", action: "update", payload: { etat_analyse: "analysee", classee_le: "2026-12-21T10:01:00Z" }, filtres: [["eq", "id", C]], modificateurs: [] });
      return { ok: true, brut: { elements: [{ type: "tache", titre: "Dentiste" }] } };
    });
    expect((await demander()).json.capture).toMatchObject({ classee: true, propositions: [] });
  });

  it("appel déjà en cours ailleurs : pas de second appel", async () => {
    installer((a) => (a.table === "captures" && a.action === "update" ? { data: null } : undefined));
    expect((await demander()).json).toEqual({ code: "en_cours" });
    expect(faux.appelerGemini).not.toHaveBeenCalled();
  });

  it("plafond de débit : au-delà de 8 par minute, la capture attend sans être marquée en échec", async () => {
    faux.appelerGemini.mockResolvedValue({ ok: false, code: "quota" });
    for (let i = 0; i < 8; i++) await demander({ id: C, relancer: true });
    table.poser({ id: "00000000-0000-4000-8000-000000000002", texte: "autre" });
    expect((await demander({ id: "00000000-0000-4000-8000-000000000002" })).json).toEqual({ code: "debit" });
    expect(table.lignes()[1].etat_analyse).toBe("a_analyser");
  });

  it("refuse une requête inter-sites ou un id invalide ; capture supprimée : « absente »", async () => {
    expect((await demander({ id: C }, "cross-site")).status).toBe(403);
    expect((await demander({ id: "x" })).status).toBe(400);
    expect((await demander({ id: "00000000-0000-4000-8000-000000000009" })).json).toEqual({ code: "absente" });
    expect(faux.appelerGemini).not.toHaveBeenCalled();
  });

  it("base en panne : 500, sans détail technique", async () => {
    installer((a) => (a.table === "captures" ? { error: { message: "secret" } } : undefined));
    expect(await demander()).toEqual({ status: 500, json: { code: "erreur" } });
  });
});
