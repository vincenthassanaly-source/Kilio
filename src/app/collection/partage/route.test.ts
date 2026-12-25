// @vitest-environment node
import { beforeEach, expect, it, vi } from "vitest";
import type { NextRequest } from "next/server";
import { lireTextePartage } from "@/lib/partage/capture";

vi.mock("@/app/actions/collections", () => ({
  uploaderPhotosPartagees: vi.fn(async () => ["https://stockage.test/a.jpg"]),
  recupererLienVideoPartage: vi.fn(async (url: string) => ({ url, thumbnailUrl: "", titre: "Clip", type: "youtube" })),
}));
vi.mock("@/app/actions/documents", () => ({ creerDocumentsVrac: vi.fn() }));

import { POST } from "./route";

async function partager(champs: Record<string, string | File>) {
  const corps = new FormData();
  for (const [nom, valeur] of Object.entries(champs)) corps.append(nom, valeur);
  const res = await POST(new Request("http://localhost/collection/partage", { method: "POST", body: corps }) as unknown as NextRequest);
  expect(res.status).toBe(303);
  return new URL(res.headers.get("location")!);
}

beforeEach(() => vi.clearAllMocks());

it("texte seul : un id par partage, le texte entier dans le fragment", async () => {
  const texte = `Idée & projet\n${"é".repeat(3000)}`;
  const url = await partager({ text: texte });
  expect(url.searchParams.get("partage")).toMatch(/^[0-9a-f-]{36}$/);
  expect(lireTextePartage(url.hash)).toBe(texte);
  expect(url.search.length).toBeLessThan(2000);
  expect((await partager({ text: texte })).searchParams.get("partage")).not.toBe(url.searchParams.get("partage"));
});

it("lien vidéo : le chemin vers les collections reste, avec « À classer » en plus", async () => {
  const url = await partager({ text: "Regarde https://youtu.be/dQw4w9WgXcQ" });
  expect(url.searchParams.get("video_type")).toBe("youtube");
  expect(lireTextePartage(url.hash)).toBe("Regarde https://youtu.be/dQw4w9WgXcQ");
});

it("avec une image : rien ne change, le texte ne partirait pas sans elle", async () => {
  const image = new File(["x"], "a.jpg", { type: "image/jpeg" });
  for (const url of [await partager({ photos: image, text: "Légende", title: "IMG_1.jpg" }), await partager({ attente: "abc", nb: "1", text: "Légende", title: "IMG_1.jpg" })]) {
    expect(url.searchParams.has("partage")).toBe(false);
    expect(url.hash).toBe("");
    expect(url.searchParams.get("tache_titre")).toBe("Légende");
  }
});

it("partage vide : écran « Rien reçu »", async () => {
  const url = await partager({ text: " " });
  expect([url.search, url.hash]).toEqual(["", ""]);
});
