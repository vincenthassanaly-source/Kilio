// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";
import { calculerPropositions } from "@/lib/reveil/cycles";

const gemini = vi.hoisted(() => ({ appelerGemini: vi.fn() }));
vi.mock("@/lib/gemini/appel", () => ({ appelerGemini: gemini.appelerGemini, MESSAGE_QUOTA_GEMINI: "quota atteint" }));

type Route = typeof import("./route");
let POST: Route["POST"];

function requete(corps: unknown, site = "same-origin"): NextRequest {
  return new Request("http://localhost/api/reveil", {
    method: "POST",
    headers: { "sec-fetch-site": site },
    body: typeof corps === "string" ? corps : JSON.stringify(corps),
  }) as unknown as NextRequest;
}

const brutCorrect = (heure: string) => ({ propositions: calculerPropositions(heure).map(({ cycles, heure: h }) => ({ cycles, heure: h })) });

beforeEach(async () => {
  vi.resetAllMocks();
  // Le plafond de débit est un état de module : on repart d'une instance neuve.
  vi.resetModules();
  ({ POST } = await import("./route"));
});

describe("POST /api/reveil", () => {
  it("renvoie les propositions validées par rapport au calcul de référence", async () => {
    gemini.appelerGemini.mockResolvedValue({ ok: true, brut: brutCorrect("23:00") });
    const res = await POST(requete({ heureActuelle: "23:00" }));
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.ok).toBe(true);
    expect(json.recommande).toBe(5);
    expect(json.propositions.map((p: { heure: string }) => p.heure)).toEqual(calculerPropositions("23:00").map((p) => p.heure));
  });

  it("refuse une requête inter-sites sans appeler Gemini", async () => {
    const res = await POST(requete({ heureActuelle: "23:00" }, "cross-site"));
    expect(res.status).toBe(403);
    expect(gemini.appelerGemini).not.toHaveBeenCalled();
  });

  it.each([["JSON invalide", "oups"], ["heure absente", {}], ["heure non texte", { heureActuelle: 2300 }], ["format incorrect", { heureActuelle: "25:99" }]])(
    "400 sur entrée invalide : %s",
    async (_nom, corps) => {
      const res = await POST(requete(corps));
      expect(res.status).toBe(400);
      expect(gemini.appelerGemini).not.toHaveBeenCalled();
    }
  );

  it("429 avec le message de quota quand Gemini est à court de quota", async () => {
    gemini.appelerGemini.mockResolvedValue({ ok: false, code: "quota", detail: "HTTP 429" });
    const res = await POST(requete({ heureActuelle: "23:00" }));
    expect(res.status).toBe(429);
    expect(await res.json()).toMatchObject({ ok: false, message: "quota atteint", detail: "HTTP 429" });
  });

  it("502 quand Gemini échoue (clé absente comprise), sans réessayer", async () => {
    gemini.appelerGemini.mockResolvedValue({ ok: false, code: "echec", detail: "GEMINI_API_KEY absente" });
    const res = await POST(requete({ heureActuelle: "23:00" }));
    expect(res.status).toBe(502);
    expect(await res.json()).toMatchObject({ ok: false, detail: "GEMINI_API_KEY absente" });
    expect(gemini.appelerGemini).toHaveBeenCalledTimes(1);
  });

  it("réessaie une fois si les heures sont incohérentes, puis réussit", async () => {
    gemini.appelerGemini
      .mockResolvedValueOnce({ ok: true, brut: { propositions: [{ cycles: 4, heure: "00:00" }] } })
      .mockResolvedValueOnce({ ok: true, brut: brutCorrect("23:00") });
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const res = await POST(requete({ heureActuelle: "23:00" }));
    expect(res.status).toBe(200);
    expect(gemini.appelerGemini).toHaveBeenCalledTimes(2);
  });

  it("502 avec le détail reçu/attendu après deux réponses incohérentes", async () => {
    gemini.appelerGemini.mockResolvedValue({ ok: true, brut: { propositions: [] } });
    vi.spyOn(console, "warn").mockImplementation(() => undefined);
    const res = await POST(requete({ heureActuelle: "23:00" }));
    expect(res.status).toBe(502);
    expect(gemini.appelerGemini).toHaveBeenCalledTimes(2);
    expect((await res.json()).detail).toContain("attendu");
  });

  it("limite le débit : 429 à partir du 7e appel dans la minute", async () => {
    gemini.appelerGemini.mockResolvedValue({ ok: true, brut: brutCorrect("23:00") });
    for (let i = 0; i < 6; i++) expect((await POST(requete({ heureActuelle: "23:00" }))).status).toBe(200);
    const res = await POST(requete({ heureActuelle: "23:00" }));
    expect(res.status).toBe(429);
    expect(gemini.appelerGemini).toHaveBeenCalledTimes(6);
  });
});
