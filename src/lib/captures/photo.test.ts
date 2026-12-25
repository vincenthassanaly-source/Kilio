// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";
import sharp from "sharp";
import { fauxSupabase, type Repondre, type RepondreStockage } from "@/test/fake-supabase";
import { tableCaptures } from "@/test/table-captures";
import { enregistrerPhoto, faireMenage, signerPhotos } from "./photo";
import { versCapture } from "./compute";
import type { ClientCaptures } from "./stockage";

const id = (n: number) => `00000000-0000-4000-8000-00000000000${n}`;
const BUCKET = "captures-photos";
const HEURE = 3_600_000;
const MAINTENANT = Date.parse("2026-12-25T12:00:00Z");
const ilYA = (heures: number) => new Date(MAINTENANT - heures * HEURE).toISOString();

let table: ReturnType<typeof tableCaptures>;
let fake: ReturnType<typeof fauxSupabase>;
let supabase: ClientCaptures;

function installer(surcharge: Repondre = () => undefined, stockage?: RepondreStockage) {
  fake = fauxSupabase((a) => surcharge(a) ?? table.repondre(a), stockage);
  supabase = fake.client as unknown as ClientCaptures;
}
const chemins = () => [...fake.fichiers.keys()];
const image = (largeur = 40, hauteur = 20) => sharp({ create: { width: largeur, height: hauteur, channels: 3, background: "#a33" } });
const jpeg = async () => new File([new Uint8Array(await image().jpeg().toBuffer())], "photo.jpg", { type: "image/jpeg" });

beforeEach(() => {
  vi.spyOn(console, "error").mockImplementation(() => {});
  table = tableCaptures();
  installer();
});

describe("enregistrerPhoto", () => {
  it("garde un JPEG redressé et sans métadonnées, puis la capture", async () => {
    const octets = await image().withExif({ IFD0: { Artist: "secret" } }).withMetadata({ orientation: 6 }).jpeg().toBuffer();
    const c = await enregistrerPhoto(supabase, id(1), new File([new Uint8Array(octets)], "x", { type: "text/plain" }), ilYA(0));
    expect(c).toMatchObject({ id: id(1), texte: "Photo", etat: "a_analyser", photo: { gardee: null } });
    const meta = await sharp(fake.fichiers.get(`${BUCKET}/${id(1)}.jpg`)!.octets as Buffer).metadata();
    expect(meta).toMatchObject({ format: "jpeg", width: 20, height: 40 });
    expect(meta.exif).toBeUndefined();
    expect(meta.orientation).toBeUndefined();
  });

  it("renvoyée : une seule capture, jamais réécrite", async () => {
    await enregistrerPhoto(supabase, id(1), await jpeg(), ilYA(0));
    await enregistrerPhoto(supabase, id(1), await jpeg(), ilYA(0));
    expect(table.lignes()).toHaveLength(1);
    expect(fake.stockage.filter((o) => o.action === "upload")).toHaveLength(1);
  });

  it.each([
    ["texte déguisé en photo", "bonjour"],
    ["SVG", '<svg xmlns="http://www.w3.org/2000/svg"><script/></svg>'],
    ["vide", ""],
    ["JPEG tronqué", new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11])],
  ])("refuse sans rien écrire : %s", async (_nom, contenu) => {
    expect(await enregistrerPhoto(supabase, id(1), new File([contenu], "a.jpg", { type: "image/jpeg" }), "")).toBe("format");
    expect(chemins()).toEqual([]);
    expect(table.lignes()).toEqual([]);
  });

  it("refuse une photo trop lourde", async () => {
    expect(await enregistrerPhoto(supabase, id(1), new File([new Uint8Array(3.7 * 1024 * 1024)], "a.jpg"), "")).toBe("lourde");
  });

  it("bucket ou colonne absents : lève, pour que le téléphone la garde", async () => {
    installer(undefined, () => ({ error: { message: "Bucket not found" } }));
    await expect(enregistrerPhoto(supabase, id(1), await jpeg(), "")).rejects.toThrow("Bucket not found");
    expect(table.lignes()).toEqual([]);
    installer((a) => (a.action === "upsert" ? { error: { code: "PGRST204", message: "photo_path absente" } } : undefined));
    await expect(enregistrerPhoto(supabase, id(1), await jpeg(), "")).rejects.toThrow("photo_path");
  });
});

describe("signerPhotos", () => {
  it("URL signée pour les photos seulement, jamais publique", async () => {
    table.poser({ id: id(1), texte: "Photo", photo_path: `${id(1)}.jpg` });
    table.poser({ id: id(2), texte: "une idée" });
    const [photo, texte] = await signerPhotos(supabase, table.lignes().map(versCapture));
    expect(photo.photo?.url).toContain(`/object/sign/${BUCKET}/${id(1)}.jpg`);
    expect(texte.photo).toBeNull();
  });
});

describe("faireMenage", () => {
  /** Une capture et son fichier, vieux de `age` heures. */
  function poser(n: number, age: number, ligne: { classee_le: string | null } | null) {
    fake.fichiers.set(`${BUCKET}/${id(n)}.jpg`, { octets: "x", modifieLe: ilYA(age) });
    if (ligne) table.poser({ id: id(n), texte: "Photo", photo_path: `${id(n)}.jpg`, ...ligne });
  }

  it("n'efface que les photos classées ou orphelines depuis plus de 24 h", async () => {
    poser(1, 100, { classee_le: null });
    poser(2, 100, { classee_le: ilYA(23) });
    poser(3, 100, { classee_le: ilYA(25) });
    poser(4, 1, null); // envoi en cours
    poser(5, 30, null); // orphelin
    expect(await faireMenage(supabase, MAINTENANT)).toBe(2);
    expect(chemins()).toEqual([1, 2, 4].map((n) => `${BUCKET}/${id(n)}.jpg`));
    expect(table.lignes().find((l) => l.id === id(3))).toMatchObject({ photo_path: null, classee_le: ilYA(25) });
    expect(table.lignes().find((l) => l.id === id(1))?.photo_path).not.toBeNull();
  });

  it("effacement raté : repris au passage suivant", async () => {
    poser(3, 100, { classee_le: ilYA(25) });
    const { fichiers } = fake;
    installer(undefined, (o) => (o.action === "remove" ? { error: { message: "panne" } } : undefined));
    for (const [cle, f] of fichiers) fake.fichiers.set(cle, f);
    await expect(faireMenage(supabase, MAINTENANT)).rejects.toThrow("panne");
    const restants = fake.fichiers;
    installer();
    for (const [cle, f] of restants) fake.fichiers.set(cle, f);
    expect(await faireMenage(supabase, MAINTENANT)).toBe(1);
  });

  it("base muette ou bucket absent : rien n'est effacé", async () => {
    installer((a) => (a.action === "select" ? { error: { message: "panne" } } : undefined));
    poser(5, 30, null);
    await expect(faireMenage(supabase, MAINTENANT)).rejects.toThrow("panne");
    expect(chemins()).toHaveLength(1);
    installer(undefined, () => ({ error: { message: "Bucket not found" } }));
    expect(await faireMenage(supabase, MAINTENANT)).toBe(0);
  });
});
