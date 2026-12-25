// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import type { NextRequest } from "next/server";
import { fauxSupabase, type RepondreStockage } from "@/test/fake-supabase";
import { tableCaptures } from "@/test/table-captures";

const faux = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => faux.client }));

import { POST } from "./route";

const C = "00000000-0000-4000-8000-000000000001";
let table: ReturnType<typeof tableCaptures>;

async function envoyer(champs: { id?: string; photo?: File | string }, entetes: Record<string, string> = {}) {
  const corps = new FormData();
  corps.append("id", champs.id ?? C);
  corps.append("creeLe", "2026-12-20T08:00:00.000Z");
  if (champs.photo) corps.append("photo", champs.photo);
  const res = await POST(
    new Request("http://localhost/api/captures/photo", { method: "POST", headers: { "sec-fetch-site": "same-origin", ...entetes }, body: corps }) as unknown as NextRequest
  );
  return { status: res.status, json: await res.json() };
}
const photo = async () =>
  new File([new Uint8Array(await sharp({ create: { width: 4, height: 4, channels: 3, background: "red" } }).png().toBuffer())], "a.png", { type: "image/png" });

function installer(stockage?: RepondreStockage) {
  faux.client = fauxSupabase((a) => table.repondre(a), stockage).client;
}

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  table = tableCaptures();
  installer();
});

describe("POST /api/captures/photo", () => {
  it("renvoie la capture avec une URL signée ; un second envoi ne crée rien", async () => {
    for (let i = 0; i < 2; i++) {
      const { status, json } = await envoyer({ photo: await photo() });
      expect(status).toBe(200);
      expect(json.capture).toMatchObject({ id: C, creeLe: "2026-12-20T08:00:00.000Z", photo: { url: expect.stringContaining("/object/sign/") } });
    }
    expect(table.lignes()).toHaveLength(1);
  });

  it("refus définitifs, sans rien enregistrer", async () => {
    expect((await envoyer({ photo: await photo() }, { "sec-fetch-site": "cross-site" })).status).toBe(403);
    expect((await envoyer({ photo: await photo() }, { "content-length": "9000000" })).status).toBe(413);
    expect((await envoyer({ id: "../x", photo: await photo() })).status).toBe(400);
    expect((await envoyer({})).status).toBe(400);
    expect((await envoyer({ photo: new File(["%PDF-1.4"], "a.jpg", { type: "image/jpeg" }) })).status).toBe(415);
    expect(table.lignes()).toEqual([]);
  });

  it("stockage en panne ou migration absente : 503, le téléphone réessaiera", async () => {
    installer(() => ({ error: { message: "Bucket not found" } }));
    expect((await envoyer({ photo: await photo() })).status).toBe(503);
  });
});
