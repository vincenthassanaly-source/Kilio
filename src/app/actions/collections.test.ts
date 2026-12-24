// @vitest-environment node
import sharp from "sharp";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ecritures, fauxSupabase, type Appel, type Repondre, type RepondreStockage } from "@/test/fake-supabase";

const etat = vi.hoisted(() => ({
  client: null as unknown,
  revalidatePath: vi.fn(),
  redirect: vi.fn(),
  metadonnees: vi.fn(),
  metadonneesOuLien: vi.fn(),
  metadonneesTiktok: vi.fn(),
}));

vi.mock("next/cache", () => ({ revalidatePath: etat.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: etat.redirect }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => etat.client }));
vi.mock("@/lib/collection/video", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/collection/video")>()),
  recupererMetadonneesVideo: etat.metadonnees,
  recupererMetadonneesVideoOuLien: etat.metadonneesOuLien,
}));
vi.mock("@/lib/collection/tiktok", async (importOriginal) => ({
  ...(await importOriginal<typeof import("@/lib/collection/tiktok")>()),
  recupererMetadonneesTiktok: etat.metadonneesTiktok,
}));

import {
  ajouterLienVideo,
  createCollection,
  deleteCollection,
  deleteCollectionItem,
  getCollectionAvecPhotos,
  getCollections,
  getCollectionsAvecApercu,
  rafraichirMiniatureVideo,
  rattacherPhotoACollection,
  recupererLienVideoPartage,
  renameCollection,
  televerserPhotosPartagees,
  uploadCollectionPhotos,
  uploaderPhotosPartagees,
} from "./collections";

const ID = "11111111-1111-4111-8111-111111111111";
const BUCKET = "collection-images";
const P1 = "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa";
const P2 = "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb";
/** Lecture « ces adresses servent-elles encore ailleurs ? » avant d'effacer des fichiers. */
const estPartage = (a: Appel) => a.action === "select" && a.filtres.some((f) => f[0] === "in" && f[1] === "url");
const URL_PUBLIQUE = `https://stockage.test/storage/v1/object/public/${BUCKET}`;

function brancher(repondre?: Repondre, stockage?: RepondreStockage) {
  const fake = fauxSupabase(repondre, stockage);
  etat.client = fake.client;
  return fake;
}

async function photo(nom = "p.png") {
  const buffer = await sharp({ create: { width: 4, height: 4, channels: 3, background: "#fff" } }).png().toBuffer();
  return new File([new Uint8Array(buffer)], nom, { type: "image/png" });
}

function form(champs: Record<string, string | File | (string | File)[]>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) {
    if (Array.isArray(v)) v.forEach((x) => f.append(k, x));
    else f.set(k, v);
  }
  return f;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.spyOn(console, "error").mockImplementation(() => {});
  etat.redirect.mockImplementation((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  });
});

describe("lectures", () => {
  it("getCollectionsAvecApercu limite la mosaïque à 4 vignettes et compte toutes les photos", async () => {
    const items = Array.from({ length: 6 }, (_, i) => ({
      url: `https://x/${i}.jpg`,
      thumbnail_url: i === 0 ? "https://x/miniature.jpg" : null,
      type: i === 1 ? "tiktok" : "photo",
      ordre: i,
    }));
    brancher(() => ({ data: [{ id: ID, nom: "Voyage", collection_items: items }] }));

    const [col] = await getCollectionsAvecApercu();

    expect(col.nb_photos).toBe(6);
    expect(col.photos_apercu).toEqual([
      { url: "https://x/miniature.jpg", type: "photo" },
      { url: "https://x/1.jpg", type: "tiktok" },
      { url: "https://x/2.jpg", type: "photo" },
      { url: "https://x/3.jpg", type: "photo" },
    ]);
    expect(col).not.toHaveProperty("collection_items");
  });

  it("getCollectionsAvecApercu, getCollections renvoient [] sans données et lèvent sur erreur", async () => {
    brancher();
    expect(await getCollectionsAvecApercu()).toEqual([]);
    expect(await getCollections()).toEqual([]);
    brancher(() => ({ error: { message: "ko" } }));
    await expect(getCollectionsAvecApercu()).rejects.toThrow("ko");
    await expect(getCollections()).rejects.toThrow("ko");
  });

  it("getCollectionAvecPhotos renomme les items en photos, null si absente", async () => {
    brancher(() => ({ data: { id: ID, nom: "Voyage", collection_items: [{ id: "i1" }] } }));
    expect(await getCollectionAvecPhotos(ID)).toEqual({ id: ID, nom: "Voyage", photos: [{ id: "i1" }] });
    brancher();
    expect(await getCollectionAvecPhotos(ID)).toBeNull();
    brancher(() => ({ error: { message: "ko" } }));
    await expect(getCollectionAvecPhotos(ID)).rejects.toThrow("ko");
  });
});

describe("createCollection et renameCollection", () => {
  it("createCollection refuse un nom vide", async () => {
    const fake = brancher();
    expect(await createCollection({ error: null }, form({ nom: " " }))).toEqual({ error: "Le nom est requis." });
    expect(fake.appels).toHaveLength(0);
  });

  it("createCollection insère à la suite et revalide", async () => {
    const fake = brancher((a) => {
      if (a.action === "select") return { data: { ordre: 4 } };
      if (a.action === "insert") return { data: { id: ID } };
      return undefined;
    });
    expect(await createCollection({ error: null }, form({ nom: " Voyage " }))).toEqual({ error: null });
    expect(ecritures(fake.appels, "collections", "insert")[0].payload).toEqual({ nom: "Voyage", ordre: 5 });
    expect(etat.revalidatePath).toHaveBeenCalledWith("/collection");
  });

  it("createCollection renvoie l'erreur Supabase", async () => {
    brancher((a) => (a.action === "insert" ? { error: { message: "ko" } } : undefined));
    const erreur = vi.spyOn(console, "error").mockImplementation(() => {});
    // Le message Postgres brut ne doit jamais atteindre l'écran.
    expect(await createCollection({ error: null }, form({ nom: "x" }))).toEqual({
      error: "La collection n'a pas pu être créée. Réessaie.",
    });
    erreur.mockRestore();
  });

  it("renameCollection nettoie, refuse le vide et revalide le détail", async () => {
    const fake = brancher();
    expect(await renameCollection(ID, "  ")).toEqual({ ok: false, error: "Le nom est requis." });
    await renameCollection(ID, " Été ");
    expect(ecritures(fake.appels, "collections", "update")[0].payload).toEqual({ nom: "Été" });
    expect(etat.revalidatePath).toHaveBeenCalledWith(`/collection/${ID}`);
    brancher(() => ({ error: { message: "ko" } }));
    await expect(renameCollection(ID, "x")).rejects.toThrow("ko");
  });

  it("renameCollection signale une collection disparue au lieu d'annoncer un succès", async () => {
    brancher((a) => (a.action === "update" ? { data: [] } : undefined));
    expect(await renameCollection(ID, "x")).toEqual({ ok: false, error: "Cette collection n'existe plus." });
  });

  it("createCollection : un nouvel essai après une réponse perdue ne crée pas de doublon", async () => {
    const fake = brancher((a) => (a.action === "insert" ? { error: { message: "duplicate key", code: "23505" } } : undefined));
    expect(await createCollection({ error: null }, form({ nom: "Voyage", id: P1 }))).toEqual({ error: null });
    expect(ecritures(fake.appels, "collections", "insert")[0].payload).toMatchObject({ id: P1 });
  });
});

describe("deleteCollection", () => {
  it("supprime les images du stockage (hors liens vidéo externes) puis la collection", async () => {
    const fake = brancher((a) =>
      a.table === "collection_items" && !estPartage(a)
        ? { data: [{ url: `${URL_PUBLIQUE}/a.jpg` }, { url: "https://www.tiktok.com/@x/video/1" }, { url: `${URL_PUBLIQUE}/b.jpg` }] }
        : undefined
    );
    await deleteCollection(ID);
    expect(fake.stockage).toEqual([{ bucket: BUCKET, action: "remove", chemins: ["a.jpg", "b.jpg"] }]);
    expect(ecritures(fake.appels, "collections", "delete")[0].filtres).toContainEqual(["eq", "id", ID]);
  });

  it("garde le fichier d'une photo rangée aussi dans une autre collection", async () => {
    const fake = brancher((a) => {
      if (estPartage(a)) return { data: [{ url: `${URL_PUBLIQUE}/a.jpg` }] };
      return a.table === "collection_items" ? { data: [{ url: `${URL_PUBLIQUE}/a.jpg` }, { url: `${URL_PUBLIQUE}/b.jpg` }] } : undefined;
    });
    await deleteCollection(ID);
    expect(fake.stockage).toEqual([{ bucket: BUCKET, action: "remove", chemins: ["b.jpg"] }]);
  });

  it("n'efface rien si l'usage des fichiers n'a pas pu être vérifié", async () => {
    const fake = brancher((a) => {
      if (estPartage(a)) return { error: { message: "lecture ko" } };
      return a.table === "collection_items" ? { data: [{ url: `${URL_PUBLIQUE}/a.jpg` }] } : undefined;
    });
    await expect(deleteCollection(ID)).rejects.toThrow("lecture ko");
    expect(fake.stockage).toHaveLength(0);
    expect(ecritures(fake.appels, "collections")).toHaveLength(0);
  });

  it("ne touche pas au stockage quand il n'y a que des liens externes", async () => {
    const fake = brancher((a) => (a.table === "collection_items" ? { data: [{ url: "https://youtu.be/x" }] } : undefined));
    await deleteCollection(ID);
    expect(fake.stockage).toHaveLength(0);
  });

  it("garde la collection si le nettoyage du stockage échoue, et lève les autres erreurs", async () => {
    const fake = brancher(
      (a) => (a.table === "collection_items" && !estPartage(a) ? { data: [{ url: `${URL_PUBLIQUE}/a.jpg` }] } : undefined),
      () => ({ error: { message: "stockage ko" } })
    );
    await expect(deleteCollection(ID)).rejects.toThrow("stockage ko");
    expect(ecritures(fake.appels, "collections")).toHaveLength(0);

    brancher((a) => (a.table === "collection_items" ? { error: { message: "lecture ko" } } : undefined));
    await expect(deleteCollection(ID)).rejects.toThrow("lecture ko");
    brancher((a) => (a.table === "collections" ? { error: { message: "suppression ko" } } : undefined));
    await expect(deleteCollection(ID)).rejects.toThrow("suppression ko");
  });
});

describe("uploadCollectionPhotos", () => {
  it("ne fait rien sans photo", async () => {
    const fake = brancher();
    await uploadCollectionPhotos(ID, form({}));
    await uploadCollectionPhotos(ID, form({ photos: new File([], "vide.png") }));
    expect(fake.appels).toHaveLength(0);
  });

  it("compresse en JPEG, envoie et numérote à la suite de l'existant", async () => {
    const fake = brancher((a) => (a.terminal === "maybeSingle" ? { data: { ordre: 9 } } : undefined));
    const res = await uploadCollectionPhotos(ID, form({ photos: [await photo("a.png"), await photo("b.png")], ids: [P1, P2] }));

    expect(res).toEqual({ ok: true, data: [] });
    expect(fake.stockage.map((s) => s.contentType)).toEqual(["image/jpeg", "image/jpeg"]);
    const lignes = ecritures(fake.appels, "collection_items", "insert")[0].payload as Record<string, unknown>[];
    expect(lignes.map((l) => [l.id, l.collection_id, l.ordre])).toEqual([[P1, ID, 10], [P2, ID, 11]]);
    expect(String(lignes[0].url)).toMatch(new RegExp(`^${URL_PUBLIQUE}/[0-9a-f-]{36}\\.jpg$`));
    expect(etat.revalidatePath).toHaveBeenCalledWith(`/collection/${ID}`);
  });

  it("ne renvoie pas une photo déjà enregistrée à l'essai précédent", async () => {
    const fake = brancher((a) => (a.filtres.some((f) => f[0] === "in") ? { data: [{ id: P1 }] } : undefined));
    const res = await uploadCollectionPhotos(ID, form({ photos: [await photo("a.png"), await photo("b.png")], ids: [P1, P2] }));
    expect(res).toEqual({ ok: true, data: [] });
    expect(fake.stockage).toHaveLength(1);
    expect(ecritures(fake.appels, "collection_items", "insert")[0].payload).toMatchObject([{ id: P2 }]);
  });

  it("une photo illisible n'empêche pas les autres d'être enregistrées", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fake = brancher();
    const abimee = new File(["pas une image"], "b.heic", { type: "image/heic" });
    const res = await uploadCollectionPhotos(ID, form({ photos: [abimee, await photo("a.png")], ids: [P1, P2] }));
    expect(res).toEqual({ ok: true, data: [P1] });
    expect(ecritures(fake.appels, "collection_items", "insert")[0].payload).toMatchObject([{ id: P2, ordre: 0 }]);
  });

  it("signale toutes les photos refusées par le stockage, sans rien insérer", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fake = brancher(undefined, () => ({ error: { message: "envoi ko" } }));
    expect(await uploadCollectionPhotos(ID, form({ photos: await photo(), ids: P1 }))).toEqual({ ok: true, data: [P1] });
    expect(ecritures(fake.appels, "collection_items")).toHaveLength(0);
  });

  it("retire les fichiers envoyés si l'enregistrement échoue, avec un message lisible", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fake = brancher((a) => (a.action === "insert" ? { error: { message: "insert ko" } } : undefined));
    expect(await uploadCollectionPhotos(ID, form({ photos: await photo(), ids: P1 }))).toEqual({
      ok: false,
      error: "L'envoi des photos a échoué. Réessaie.",
    });
    expect(fake.stockage.map((o) => o.action)).toEqual(["upload", "remove"]);

    brancher((a) => (a.action === "insert" ? { error: { message: "fk", code: "23503" } } : undefined));
    expect(await uploadCollectionPhotos(ID, form({ photos: await photo(), ids: P1 }))).toEqual({
      ok: false,
      error: "Cette collection n'existe plus.",
    });
  });
});

describe("ajouterLienVideo", () => {
  const meta = { type: "youtube", url: "https://youtu.be/abc", thumbnailUrl: "https://i/a.jpg", titre: "Titre" };

  it("refuse un lien vide ou introuvable", async () => {
    const fake = brancher();
    expect(await ajouterLienVideo(ID, "  ")).toEqual({ ok: false, error: "Le lien est requis." });
    etat.metadonnees.mockResolvedValue(null);
    expect(await ajouterLienVideo(ID, "https://exemple.fr")).toEqual({
      ok: false,
      error: "Lien TikTok ou YouTube invalide ou introuvable.",
    });
    expect(fake.appels).toHaveLength(0);
  });

  it("insère le lien avec ses métadonnées à la suite de l'existant", async () => {
    etat.metadonnees.mockResolvedValue(meta);
    const fake = brancher((a) => (a.action === "select" ? { data: { ordre: 1 } } : undefined));
    await ajouterLienVideo(ID, " https://youtu.be/abc ");
    expect(etat.metadonnees).toHaveBeenCalledWith("https://youtu.be/abc");
    expect(ecritures(fake.appels, "collection_items", "insert")[0].payload).toEqual({
      collection_id: ID,
      type: "youtube",
      url: "https://youtu.be/abc",
      thumbnail_url: "https://i/a.jpg",
      titre: "Titre",
      ordre: 2,
    });
  });

  it("n'ajoute pas deux fois la même vidéo", async () => {
    etat.metadonnees.mockResolvedValue(meta);
    const fake = brancher((a) => (a.filtres.some((f) => f[1] === "url") ? { data: [{ id: P1 }] } : undefined));
    expect(await ajouterLienVideo(ID, "https://youtu.be/abc")).toEqual({ ok: false, error: "Cette vidéo est déjà dans la collection." });
    expect(ecritures(fake.appels, "collection_items")).toHaveLength(0);
  });

  it("met un titre vide à null et retourne l'échec d'insertion sans montrer le texte technique", async () => {
    etat.metadonnees.mockResolvedValue({ ...meta, titre: "" });
    const fake = brancher();
    expect(await ajouterLienVideo(ID, "https://youtu.be/abc")).toMatchObject({ ok: true });
    expect(ecritures(fake.appels, "collection_items", "insert")[0].payload).toMatchObject({ titre: null, ordre: 0 });

    vi.spyOn(console, "error").mockImplementation(() => {});
    brancher((a) => (a.action === "insert" ? { error: { message: "ko" } } : undefined));
    expect(await ajouterLienVideo(ID, "https://youtu.be/abc")).toEqual({ ok: false, error: "L'ajout du lien a échoué. Réessaie." });
  });
});

describe("deleteCollectionItem", () => {
  it("supprime l'image du stockage puis la ligne", async () => {
    const fake = brancher((a) => (a.action === "select" && !estPartage(a) ? { data: { url: `${URL_PUBLIQUE}/a.jpg`, collection_id: "C1" } } : undefined));
    await deleteCollectionItem(ID);
    expect(fake.stockage).toEqual([{ bucket: BUCKET, action: "remove", chemins: ["a.jpg"] }]);
    expect(ecritures(fake.appels, "collection_items", "delete")).toHaveLength(1);
    expect(etat.revalidatePath).toHaveBeenCalledWith("/collection/C1");
  });

  it("garde le fichier si la photo est rangée ailleurs, et ne signale rien si elle est déjà supprimée", async () => {
    const url = `${URL_PUBLIQUE}/a.jpg`;
    const fake = brancher((a) => (estPartage(a) ? { data: [{ url }] } : a.action === "select" ? { data: { url, collection_id: "C1" } } : undefined));
    await deleteCollectionItem(ID);
    expect(fake.stockage).toHaveLength(0);
    expect(ecritures(fake.appels, "collection_items", "delete")).toHaveLength(1);

    const vide = brancher();
    await deleteCollectionItem(ID);
    expect(ecritures(vide.appels, "collection_items")).toHaveLength(0);
  });

  it("ne touche pas au stockage pour un lien externe", async () => {
    const fake = brancher((a) => (a.action === "select" ? { data: { url: "https://youtu.be/x", collection_id: "C1" } } : undefined));
    await deleteCollectionItem(ID);
    expect(fake.stockage).toHaveLength(0);
  });

  it("lève les erreurs de lecture, de stockage et de suppression", async () => {
    brancher((a) => (a.action === "select" ? { error: { message: "lecture ko" } } : undefined));
    await expect(deleteCollectionItem(ID)).rejects.toThrow("lecture ko");

    const fake = brancher((a) => (a.action === "select" && !estPartage(a) ? { data: { url: `${URL_PUBLIQUE}/a.jpg`, collection_id: "C1" } } : undefined), () => ({
      error: { message: "stockage ko" },
    }));
    await expect(deleteCollectionItem(ID)).rejects.toThrow("stockage ko");
    expect(ecritures(fake.appels, "collection_items")).toHaveLength(0);

    brancher((a) => (a.action === "select" ? { data: { url: "https://youtu.be/x", collection_id: "C1" } } : { error: { message: "ligne ko" } }));
    await expect(deleteCollectionItem(ID)).rejects.toThrow("ligne ko");
  });
});

describe("miniatures TikTok copiées dans le bucket", () => {
  const CDN = "https://p16-sign-va.tiktokcdn.com/obj/a.jpeg?x-expires=1";
  const metaTiktok = { type: "tiktok", url: "https://www.tiktok.com/@x/video/1", thumbnailUrl: CDN, titre: "T" };

  async function reponseImage() {
    const buffer = await sharp({ create: { width: 8, height: 8, channels: 3, background: "#f00" } }).jpeg().toBuffer();
    return new Response(new Uint8Array(buffer), { status: 200, headers: { "content-type": "image/jpeg" } });
  }

  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it("copie la miniature à l'ajout et enregistre l'URL du bucket", async () => {
    etat.metadonnees.mockResolvedValue(metaTiktok);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(await reponseImage()));
    const fake = brancher();

    await ajouterLienVideo(ID, metaTiktok.url);

    expect(fake.stockage).toEqual([
      expect.objectContaining({ bucket: BUCKET, action: "upload", contentType: "image/jpeg", chemin: expect.stringMatching(/^miniatures\/.+\.jpg$/) }),
    ]);
    const insert = ecritures(fake.appels, "collection_items", "insert")[0].payload as { thumbnail_url: string };
    expect(insert.thumbnail_url).toMatch(new RegExp(`^${URL_PUBLIQUE}/miniatures/`));
  });

  it("garde l'URL d'origine si la copie échoue, et ne télécharge jamais un hôte inconnu", async () => {
    etat.metadonnees.mockResolvedValue(metaTiktok);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 403 })));
    const fake = brancher();
    await ajouterLienVideo(ID, metaTiktok.url);
    expect(ecritures(fake.appels, "collection_items", "insert")[0].payload).toMatchObject({ thumbnail_url: CDN });
    expect(fake.stockage).toHaveLength(0);

    const fetchEspion = vi.fn();
    vi.stubGlobal("fetch", fetchEspion);
    etat.metadonnees.mockResolvedValue({ ...metaTiktok, thumbnailUrl: "http://169.254.169.254/x.jpg" });
    brancher();
    await ajouterLienVideo(ID, metaTiktok.url);
    expect(fetchEspion).not.toHaveBeenCalled();
  });

  it("ne copie pas les miniatures YouTube", async () => {
    etat.metadonnees.mockResolvedValue({ type: "youtube", url: "https://youtu.be/abc", thumbnailUrl: "https://i.ytimg.com/a.jpg", titre: "" });
    const fetchEspion = vi.fn();
    vi.stubGlobal("fetch", fetchEspion);
    const fake = brancher();
    await ajouterLienVideo(ID, "https://youtu.be/abc");
    expect(fetchEspion).not.toHaveBeenCalled();
    expect(fake.stockage).toHaveLength(0);
  });

  it("supprime la copie orpheline si l'insertion échoue", async () => {
    etat.metadonnees.mockResolvedValue(metaTiktok);
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(await reponseImage()));
    const fake = brancher((a) => (a.action === "insert" ? { error: { message: "ko" } } : undefined));
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect(await ajouterLienVideo(ID, metaTiktok.url)).toEqual({ ok: false, error: "L'ajout du lien a échoué. Réessaie." });
    expect(fake.stockage.map((o) => o.action)).toEqual(["upload", "remove"]);
  });

  it("copie aussi la miniature d'un partage natif TikTok", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(await reponseImage()));
    const fake = brancher();
    await expect(
      rattacherPhotoACollection({ error: null }, form({ collection_id: ID, video_url: metaTiktok.url, video_type: "tiktok", video_thumbnail: CDN }))
    ).rejects.toThrow("REDIRECT");
    const items = ecritures(fake.appels, "collection_items", "insert")[0].payload as { thumbnail_url: string }[];
    expect(items[0].thumbnail_url).toMatch(new RegExp(`^${URL_PUBLIQUE}/miniatures/`));
  });

  describe("rafraichirMiniatureVideo", () => {
    const ligne = { url: metaTiktok.url, type: "tiktok", thumbnail_url: `${URL_PUBLIQUE}/miniatures/vieille.jpg` };

    it("redemande une miniature fraîche, met la ligne à jour et supprime l'ancienne copie", async () => {
      etat.metadonneesTiktok.mockResolvedValue({ url: metaTiktok.url, thumbnailUrl: CDN, titre: "" });
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(await reponseImage()));
      const fake = brancher((a) => (a.action === "select" ? { data: ligne } : undefined));

      const resultat = await rafraichirMiniatureVideo(ID);

      expect(resultat.ok).toBe(true);
      const nouvelle = ecritures(fake.appels, "collection_items", "update")[0].payload as { thumbnail_url: string };
      expect(resultat.data).toBe(nouvelle.thumbnail_url);
      expect(fake.stockage.map((o) => o.action)).toEqual(["upload", "remove"]);
      expect(fake.stockage[1].chemins).toEqual(["miniatures/vieille.jpg"]);
    });

    it("échoue proprement : vidéo introuvable, non TikTok, oEmbed ou copie en échec", async () => {
      brancher((a) => (a.action === "select" ? { error: { message: "introuvable" } } : undefined));
      expect((await rafraichirMiniatureVideo(ID)).ok).toBe(false);

      brancher((a) => (a.action === "select" ? { data: { ...ligne, type: "youtube" } } : undefined));
      expect((await rafraichirMiniatureVideo(ID)).ok).toBe(false);

      etat.metadonneesTiktok.mockResolvedValue(null);
      brancher((a) => (a.action === "select" ? { data: ligne } : undefined));
      expect((await rafraichirMiniatureVideo(ID)).ok).toBe(false);

      etat.metadonneesTiktok.mockResolvedValue({ url: metaTiktok.url, thumbnailUrl: CDN, titre: "" });
      vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response("", { status: 500 })));
      const fake = brancher((a) => (a.action === "select" ? { data: ligne } : undefined));
      expect((await rafraichirMiniatureVideo(ID)).ok).toBe(false);
      expect(ecritures(fake.appels, "collection_items")).toHaveLength(0);
    });
  });

  it("supprime aussi la miniature stockée avec l'item et avec la collection", async () => {
    const miniature = `${URL_PUBLIQUE}/miniatures/m.jpg`;
    const fake = brancher((a) => (a.action === "select" ? { data: { url: "https://www.tiktok.com/@x/video/1", thumbnail_url: miniature, collection_id: "C1" } } : undefined));
    await deleteCollectionItem(ID);
    expect(fake.stockage).toEqual([{ bucket: BUCKET, action: "remove", chemins: ["miniatures/m.jpg"] }]);

    const fake2 = brancher((a) =>
      a.table === "collection_items" ? { data: [{ url: "https://www.tiktok.com/@x/video/1", thumbnail_url: miniature }, { url: "https://youtu.be/x", thumbnail_url: "https://i.ytimg.com/a.jpg" }] } : undefined
    );
    await deleteCollection(ID);
    expect(fake2.stockage).toEqual([{ bucket: BUCKET, action: "remove", chemins: ["miniatures/m.jpg"] }]);
  });
});

describe("partage natif", () => {
  it("uploaderPhotosPartagees renvoie les URL publiques", async () => {
    brancher();
    const urls = await uploaderPhotosPartagees([await photo(), await photo()]);
    expect(urls).toHaveLength(2);
    urls.forEach((u) => expect(u).toMatch(new RegExp(`^${URL_PUBLIQUE}/`)));
  });

  it("televerserPhotosPartagees renvoie [] sans photo, les URL sinon, et un message en cas d'échec", async () => {
    brancher();
    expect(await televerserPhotosPartagees(form({}))).toEqual({ ok: true, data: [] });
    const res = await televerserPhotosPartagees(form({ photos: await photo() }));
    expect(res.ok && res.data).toHaveLength(1);

    brancher(undefined, () => ({ error: { message: "ko" } }));
    expect(await televerserPhotosPartagees(form({ photos: await photo() }))).toEqual({
      ok: false,
      error: "Les photos partagées n'ont pas pu être envoyées. Réessaie.",
    });
  });

  it("uploaderPhotosPartagees retire les photos déjà passées quand une autre échoue", async () => {
    const fake = brancher();
    await expect(uploaderPhotosPartagees([await photo(), new File(["x"], "b.heic", { type: "image/heic" })])).rejects.toThrow();
    expect(fake.stockage.map((o) => o.action)).toEqual(["upload", "remove"]);
    expect(fake.stockage[1].chemins).toEqual([fake.stockage[0].chemin]);
  });

  it("recupererLienVideoPartage délègue au dispatcher vidéo", async () => {
    etat.metadonneesOuLien.mockResolvedValue({ type: "tiktok" });
    expect(await recupererLienVideoPartage("https://vm.tiktok.com/x")).toEqual({ type: "tiktok" });
  });
});

describe("rattacherPhotoACollection", () => {
  const etatInitial = { error: null };

  it.each([
    ["rien à rattacher", { collection_id: ID }, "Rien à rattacher."],
    ["type de vidéo inconnu", { collection_id: ID, video_url: "https://x", video_type: "vimeo" }, "Type de vidéo inconnu."],
    ["aucune collection", { url: "https://x/a.jpg" }, "Choisis une collection ou crée-en une nouvelle."],
    ["photo en javascript:", { collection_id: ID, url: "javascript:alert(1)" }, "Adresse de photo invalide."],
    ["photo en data:", { collection_id: ID, url: "data:text/html,x" }, "Adresse de photo invalide."],
    [
      "lien vidéo en javascript:",
      { collection_id: ID, video_url: "javascript:alert(1)", video_type: "youtube" },
      "Lien vidéo invalide.",
    ],
    [
      "miniature en data:",
      { collection_id: ID, video_url: "https://youtu.be/abc", video_type: "youtube", video_thumbnail: "data:text/html,x" },
      "Miniature invalide.",
    ],
  ])("refuse : %s", async (_nom, champs, erreur) => {
    const fake = brancher();
    expect(await rattacherPhotoACollection(etatInitial, form(champs))).toEqual({ error: erreur });
    expect(fake.appels).toHaveLength(0);
  });

  it("rattache photos et vidéo à une collection existante dans l'ordre, puis redirige", async () => {
    const fake = brancher((a) => (a.terminal === "maybeSingle" ? { data: { ordre: 3 } } : undefined));

    await expect(
      rattacherPhotoACollection(
        etatInitial,
        form({
          collection_id: ID,
          url: ["https://x/a.jpg", "https://x/b.jpg"],
          video_url: "https://youtu.be/abc",
          video_type: "youtube",
          video_thumbnail: "https://i/a.jpg",
          video_titre: "Titre",
        })
      )
    ).rejects.toThrow(`REDIRECT:/collection/${ID}`);

    expect(ecritures(fake.appels, "collection_items", "insert")[0].payload).toEqual([
      { collection_id: ID, url: "https://x/a.jpg", ordre: 4 },
      { collection_id: ID, url: "https://x/b.jpg", ordre: 5 },
      { collection_id: ID, type: "youtube", url: "https://youtu.be/abc", thumbnail_url: "https://i/a.jpg", titre: "Titre", ordre: 6 },
    ]);
    expect(etat.revalidatePath).toHaveBeenCalledWith("/collection");
  });

  it("nouvel essai après une réponse perdue : ni collection ni photo en double", async () => {
    const fake = brancher((a) => {
      if (a.table === "collections" && a.action === "insert") return { error: { message: "duplicate key", code: "23505" } };
      return a.filtres.some((f) => f[0] === "in") ? { data: [{ url: "https://x/a.jpg" }] } : undefined;
    });
    await expect(
      rattacherPhotoACollection(etatInitial, form({ nouvelle_collection: "Italie", nouvelle_collection_id: P1, url: "https://x/a.jpg" }))
    ).rejects.toThrow(`REDIRECT:/collection/${P1}`);
    expect(ecritures(fake.appels, "collection_items")).toHaveLength(0);
    expect(ecritures(fake.appels, "collections", "delete")).toHaveLength(0);
  });

  it("crée la collection à la volée quand aucun id n'est choisi", async () => {
    const fake = brancher((a) => (a.table === "collections" && a.action === "insert" ? { data: { id: "NEUVE" } } : undefined));

    await expect(
      rattacherPhotoACollection(etatInitial, form({ nouvelle_collection: " Italie ", url: "https://x/a.jpg" }))
    ).rejects.toThrow("REDIRECT:/collection/NEUVE");

    expect(ecritures(fake.appels, "collections", "insert")[0].payload).toMatchObject({ nom: "Italie" });
    expect(ecritures(fake.appels, "collection_items", "insert")[0].payload).toEqual([
      { collection_id: "NEUVE", url: "https://x/a.jpg", ordre: 0 },
    ]);
  });

  it("met miniature et titre vides à null pour une vidéo", async () => {
    const fake = brancher();
    await expect(
      rattacherPhotoACollection(etatInitial, form({ collection_id: ID, video_url: "https://youtu.be/abc", video_type: "youtube" }))
    ).rejects.toThrow("REDIRECT");
    expect(ecritures(fake.appels, "collection_items", "insert")[0].payload).toEqual([
      expect.objectContaining({ thumbnail_url: null, titre: null }),
    ]);
  });

  it("renvoie l'erreur d'insertion sans rediriger", async () => {
    brancher((a) => (a.action === "insert" ? { error: { message: "insert ko" } } : undefined));
    expect(await rattacherPhotoACollection(etatInitial, form({ collection_id: ID, url: "https://x/a.jpg" }))).toEqual({
      error: "L'ajout a échoué. Réessaie.",
    });
    expect(etat.redirect).not.toHaveBeenCalled();
  });

  it("renvoie l'erreur de création de la collection sans rien rattacher", async () => {
    const fake = brancher((a) => (a.table === "collections" && a.action === "insert" ? { error: { message: "création ko" } } : undefined));
    expect(await rattacherPhotoACollection(etatInitial, form({ nouvelle_collection: "X", url: "https://x/a.jpg" }))).toEqual({
      error: "L'ajout a échoué. Réessaie.",
    });
    expect(ecritures(fake.appels, "collection_items")).toHaveLength(0);
  });
});
