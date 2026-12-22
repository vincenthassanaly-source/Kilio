// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const etat = vi.hoisted(() => ({ erreur: null as { message: string } | null, update: vi.fn(), eq: vi.fn(), revalidateTag: vi.fn() }));
vi.mock("next/cache", () => ({ revalidateTag: etat.revalidateTag }));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => ({
      update: (patch: unknown) => {
        etat.update(patch);
        return { eq: async (...a: unknown[]) => (etat.eq(...a), { error: etat.erreur }) };
      },
    }),
  }),
}));

import { POST } from "./route";

const ID = "123e4567-e89b-12d3-a456-426614174000";
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });

function requete(corps: unknown, site = "same-origin"): NextRequest {
  return new Request("http://localhost/x", {
    method: "POST",
    headers: { "sec-fetch-site": site },
    body: typeof corps === "string" ? corps : JSON.stringify(corps),
  }) as unknown as NextRequest;
}

beforeEach(() => {
  vi.resetAllMocks();
  etat.erreur = null;
  vi.useFakeTimers();
  vi.setSystemTime(new Date("2026-05-04T10:00:00.000Z"));
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => vi.useRealTimers());

describe("POST /api/taches/[id]/reporter-rappel", () => {
  it.each([
    ["1h", "2026-05-04T11:00:00.000Z"],
    ["1j", "2026-05-05T10:00:00.000Z"],
    ["1sem", "2026-05-11T10:00:00.000Z"],
  ])("reporte le rappel de %s", async (delai, attendu) => {
    const res = await POST(requete({ delai }), ctx(ID));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ ok: true, rappelReporteJusqua: attendu });
    expect(etat.update).toHaveBeenCalledWith({ rappel_reporte_jusqua: attendu });
    expect(etat.eq).toHaveBeenCalledWith("id", ID);
    expect(etat.revalidateTag).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["1j", "2027-03-27T08:00:00.000Z", "2027-03-28T07:00:00.000Z"],
    ["1sem", "2026-10-20T07:00:00.000Z", "2026-10-27T08:00:00.000Z"],
  ])("changement d'heure : %s garde 9 h à Paris", async (delai, maintenant, attendu) => {
    vi.setSystemTime(new Date(maintenant));
    await POST(requete({ delai }), ctx(ID));
    expect(etat.update).toHaveBeenCalledWith({ rappel_reporte_jusqua: attendu });
  });

  it.each([["délai inconnu", { delai: "2h" }], ["délai absent", {}], ["JSON invalide", "oups"], ["clé héritée d'Object", { delai: "constructor" }]])(
    "400 sur entrée invalide : %s",
    async (_nom, corps) => {
      const res = await POST(requete(corps), ctx(ID));
      expect(res.status).toBe(400);
      expect(etat.update).not.toHaveBeenCalled();
    }
  );

  it("404 sur un id non UUID, 403 inter-sites", async () => {
    expect((await POST(requete({ delai: "1h" }), ctx("x"))).status).toBe(404);
    expect((await POST(requete({ delai: "1h" }, "cross-site"), ctx(ID))).status).toBe(403);
    expect(etat.update).not.toHaveBeenCalled();
  });

  it("500 sans revalidation si la base échoue", async () => {
    etat.erreur = { message: "db down" };
    const res = await POST(requete({ delai: "1h" }), ctx(ID));
    expect(res.status).toBe(500);
    expect(etat.revalidateTag).not.toHaveBeenCalled();
  });
});
