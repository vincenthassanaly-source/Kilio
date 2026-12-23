// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const actions = vi.hoisted(() => ({ programmerRappelRepos: vi.fn(), annulerRappelRepos: vi.fn() }));
vi.mock("@/app/actions/rappel-repos", () => actions);

import { DELETE, POST } from "./route";

function requete(corps: unknown, site = "same-origin"): NextRequest {
  return new Request("http://localhost/api/rappel-repos", {
    method: "POST",
    headers: { "sec-fetch-site": site },
    body: typeof corps === "string" ? corps : JSON.stringify(corps),
  }) as unknown as NextRequest;
}

beforeEach(() => vi.resetAllMocks());

describe("POST /api/rappel-repos", () => {
  it("programme le rappel et répond ok", async () => {
    actions.programmerRappelRepos.mockResolvedValue({ ok: true });
    const res = await POST(requete({ finA: "2026-01-01T10:00:00Z", titre: "Repos", corps: "Reprends" }));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
    expect(actions.programmerRappelRepos).toHaveBeenCalledWith({ finA: "2026-01-01T10:00:00Z", titre: "Repos", corps: "Reprends" });
  });

  it("refuse une requête inter-sites (403) sans rien programmer", async () => {
    const res = await POST(requete({ finA: "a", titre: "b", corps: "c" }, "cross-site"));
    expect(res.status).toBe(403);
    expect(actions.programmerRappelRepos).not.toHaveBeenCalled();
  });

  it.each([["JSON invalide", "pas du json"], ["corps null", "null"], ["champ manquant", { finA: "x", titre: "y" }], ["mauvais type", { finA: 1, titre: "y", corps: "z" }]])(
    "400 sur entrée invalide : %s",
    async (_nom, corps) => {
      const res = await POST(requete(corps));
      expect(res.status).toBe(400);
      expect(await res.json()).toEqual({ error: "Rappel invalide." });
      expect(actions.programmerRappelRepos).not.toHaveBeenCalled();
    }
  );

  it("renvoie l'erreur de l'action en 400", async () => {
    actions.programmerRappelRepos.mockResolvedValue({ ok: false, error: "Heure de fin de repos hors limites." });
    const res = await POST(requete({ finA: "x", titre: "y", corps: "z" }));
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: "Heure de fin de repos hors limites." });
  });
});

describe("programmerRappelRepos : base en panne", () => {
  it("répond 500 pour que le téléphone retente (un 400 abandonnait le rappel)", async () => {
    vi.doMock("@/lib/supabase/admin", () => ({
      createAdminClient: () => ({ from: () => ({ upsert: async () => ({ error: { message: "panne" } }) }) }),
    }));
    const vraies = await vi.importActual<typeof import("@/app/actions/rappel-repos")>("@/app/actions/rappel-repos");
    actions.programmerRappelRepos.mockImplementation(vraies.programmerRappelRepos);
    const res = await POST(requete({ finA: new Date(Date.now() + 60_000).toISOString(), titre: "t", corps: "c" }));
    expect(res.status).toBe(500);
  });
});

describe("DELETE /api/rappel-repos", () => {
  it("annule le rappel", async () => {
    actions.annulerRappelRepos.mockResolvedValue({ ok: true });
    const res = await DELETE(requete("{}"));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true });
  });

  it("refuse une requête inter-sites", async () => {
    const res = await DELETE(requete("{}", "cross-site"));
    expect(res.status).toBe(403);
    expect(actions.annulerRappelRepos).not.toHaveBeenCalled();
  });

  it("500 si l'annulation échoue", async () => {
    actions.annulerRappelRepos.mockResolvedValue({ ok: false, error: "boom" });
    const res = await DELETE(requete("{}"));
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "boom" });
  });
});
