// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";

const etat = vi.hoisted(() => ({
  evenements: { data: [] as unknown[], error: null as { code?: string; message: string } | null },
  taches: { data: [] as unknown[], error: null as { message: string } | null },
  appels: 0,
}));
vi.mock("next/server", async (orig) => ({ ...(await orig<typeof import("next/server")>()), connection: async () => undefined }));
vi.mock("@/lib/date/paris", () => ({ aujourdhuiParis: () => "2026-05-04" }));
vi.mock("@/lib/supabase/admin", () => {
  const chaine = (res: () => unknown) => {
    const q: Record<string, unknown> = {};
    for (const m of ["select", "or", "eq", "gte", "lte"]) q[m] = () => q;
    q.then = (ok: (v: unknown) => unknown) => ok(res());
    return q;
  };
  return {
    createAdminClient: () => {
      etat.appels++;
      return { from: (t: string) => chaine(() => (t === "evenements" ? etat.evenements : etat.taches)) };
    },
  };
});

import { GET } from "./route";

const requete = (url: string) => ({ nextUrl: new URL(url) }) as unknown as NextRequest;

beforeEach(() => {
  etat.evenements = { data: [], error: null };
  etat.taches = { data: [], error: null };
  etat.appels = 0;
  vi.stubEnv("AGENDA_FEED_TOKEN", "secret-123");
});
afterEach(() => vi.unstubAllEnvs());

describe("GET /api/agenda/feed.ics", () => {
  it("404 si le jeton n'est pas configuré (route désactivée), sans toucher à la base", async () => {
    vi.stubEnv("AGENDA_FEED_TOKEN", "");
    const res = await GET(requete("http://x/api/agenda/feed.ics?token=secret-123"));
    expect(res.status).toBe(404);
    expect(etat.appels).toBe(0);
  });

  it.each([["absent", "http://x/f"], ["faux", "http://x/f?token=nope"], ["de longueur différente", "http://x/f?token=secret-1234"]])(
    "404 si le jeton est %s",
    async (_n, url) => {
      expect((await GET(requete(url))).status).toBe(404);
      expect(etat.appels).toBe(0);
    }
  );

  it("sert un calendrier ICS non mis en cache avec le bon jeton", async () => {
    const res = await GET(requete("http://x/f?token=secret-123"));
    expect(res.status).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/calendar");
    expect(res.headers.get("cache-control")).toBe("private, no-store");
    expect(await res.text()).toContain("BEGIN:VCALENDAR");
  });

  it("tolère une table evenements absente (42P01 / PGRST205)", async () => {
    etat.evenements = { data: [], error: { code: "PGRST205", message: "absent" } };
    expect((await GET(requete("http://x/f?token=secret-123"))).status).toBe(200);
  });

  it("500 sur une autre erreur d'événements ou sur une erreur de tâches", async () => {
    etat.evenements = { data: [], error: { code: "XX000", message: "boom" } };
    expect((await GET(requete("http://x/f?token=secret-123"))).status).toBe(500);
    etat.evenements = { data: [], error: null };
    etat.taches = { data: [], error: { message: "boom" } };
    expect((await GET(requete("http://x/f?token=secret-123"))).status).toBe(500);
  });
});
