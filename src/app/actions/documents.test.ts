// @vitest-environment node
import sharp from "sharp";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ecritures, fauxSupabase, type Repondre, type RepondreStockage } from "@/test/fake-supabase";

const etat = vi.hoisted(() => ({ client: null as unknown, revalidatePath: vi.fn(), redirect: vi.fn() }));

vi.mock("next/cache", () => ({ revalidatePath: etat.revalidatePath }));
vi.mock("next/navigation", () => ({ redirect: etat.redirect }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => etat.client }));

import {
  createDocument,
  deleteDocument,
  creerDocumentVracAvecId,
  deleteDocumentFichier,
  enregistrerApercuPdf,
  getDocument,
  getDocuments,
  updateDocument,
} from "./documents";

const ID = "11111111-1111-4111-8111-111111111111";
const FICHIER = "22222222-2222-4222-8222-222222222222";
const BUCKET = "documents-fichiers";
const URL_PUBLIQUE = `https://stockage.test/storage/v1/object/public/${BUCKET}`;

function brancher(repondre?: Repondre, stockage?: RepondreStockage) {
  const fake = fauxSupabase(repondre, stockage);
  etat.client = fake.client;
  return fake;
}

async function png() {
  return sharp({ create: { width: 4, height: 4, channels: 3, background: "#ffffff" } }).png().toBuffer();
}

async function fichierImage(nom = "photo.png") {
  return new File([new Uint8Array(await png())], nom, { type: "image/png" });
}

function fichierPdf(nom = "doc.pdf") {
  return new File([new TextEncoder().encode("%PDF-1.4 contenu")], nom, { type: "application/pdf" });
}

function form(champs: Record<string, string | File | (string | File)[]>) {
  const f = new FormData();
  for (const [k, v] of Object.entries(champs)) {
    if (Array.isArray(v)) v.forEach((x) => f.append(k, x));
    else f.set(k, v);
  }
  return f;
}

const reponseCreation: Repondre = (a) =>
  a.table === "documents" && a.action === "insert"
    ? { data: { id: ID } }
    : // « Assurance » existe dans documents_categories ; « Loisir » (test de validation) non.
      a.table === "documents_categories" && a.filtres.some((f) => f[0] === "eq" && f[2] === "Assurance")
      ? { data: { id: "C1" } }
      : undefined;

beforeEach(() => {
  vi.clearAllMocks();
  etat.redirect.mockImplementation((url: string) => {
    throw new Error(`REDIRECT:${url}`);
  });
});

describe("createDocument : validation", () => {
  it("refuse un nom vide, une catégorie inconnue ou l'absence de fichier", async () => {
    const fake = brancher();
    expect(await createDocument({ error: null }, form({ nom: " " }))).toEqual({ error: "Le nom est requis." });
    expect(await createDocument({ error: null }, form({ nom: "CNI", categorie: "Loisir" }))).toEqual({
      error: "Catégorie invalide.",
    });
    expect(await createDocument({ error: null }, form({ nom: "CNI" }))).toEqual({
      error: "Au moins un fichier (photo ou PDF) est requis.",
    });
    // Seule la vérification de la catégorie interroge la base : rien n'est écrit.
    expect(ecritures(fake.appels, "documents")).toHaveLength(0);
    expect(fake.appels.filter((a) => a.table !== "documents_categories")).toHaveLength(0);
  });

  it("ignore un fichier vide", async () => {
    const fake = brancher();
    const vide = new File([], "vide.pdf", { type: "application/pdf" });
    expect(await createDocument({ error: null }, form({ nom: "CNI", fichiers: vide }))).toEqual({
      error: "Au moins un fichier (photo ou PDF) est requis.",
    });
    expect(fake.appels).toHaveLength(0);
  });
});

describe("createDocument : migration des catégories pas encore appliquée", () => {
  it("accepte une catégorie d'origine quand la table documents_categories est absente", async () => {
    const fake = brancher((a) => {
      if (a.table === "documents_categories") return { error: { message: 'relation "documents_categories" does not exist' } };
      return reponseCreation(a);
    });

    const res = await createDocument({ error: null }, form({ nom: "Contrat", categorie: "Assurance", fichiers: fichierPdf() }));

    expect(res).toEqual({ error: null });
    expect(ecritures(fake.appels, "documents", "insert")[0].payload).toMatchObject({ categorie: "Assurance" });
  });

  it("refuse toujours une catégorie inconnue quand la table est absente", async () => {
    brancher((a) =>
      a.table === "documents_categories" ? { error: { message: "relation does not exist" } } : reponseCreation(a)
    );

    expect(await createDocument({ error: null }, form({ nom: "CNI", categorie: "Loisir", fichiers: fichierPdf() }))).toEqual({
      error: "Catégorie invalide.",
    });
  });
});

describe("createDocument", () => {
  it("enregistre le document normalisé puis ses fichiers PDF", async () => {
    const fake = brancher(reponseCreation);

    const res = await createDocument(
      { error: null },
      form({
        nom: " Assurance auto ",
        categorie: "Assurance",
        notes: "  contrat n°12  ",
        fichiers: [fichierPdf()],
      })
    );

    expect(res).toEqual({ error: null });
    expect(ecritures(fake.appels, "documents", "insert")[0].payload).toEqual({
      nom: "Assurance auto",
      categorie: "Assurance",
      notes: "contrat n°12",
    });
    expect(fake.stockage).toHaveLength(1);
    expect(fake.stockage[0]).toMatchObject({ bucket: BUCKET, action: "upload", contentType: "application/pdf" });
    expect(fake.stockage[0].chemin).toMatch(/^[0-9a-f-]{36}\.pdf$/);
    const [ligne] = ecritures(fake.appels, "document_fichiers", "insert")[0].payload as Record<string, unknown>[];
    expect(ligne).toMatchObject({ document_id: ID, fichier_type: "pdf", apercu_url: null, ordre: 0 });
    expect(ligne.url).toBe(`${URL_PUBLIQUE}/${fake.stockage[0].chemin}`);
    expect(etat.revalidatePath).toHaveBeenCalledWith("/documents");
  });

  it("met les champs facultatifs à null", async () => {
    const fake = brancher(reponseCreation);
    await createDocument({ error: null }, form({ nom: "CNI", fichiers: fichierPdf() }));
    expect(ecritures(fake.appels, "documents", "insert")[0].payload).toEqual({
      nom: "CNI",
      categorie: null,
      notes: null,
    });
  });

  it("compresse les images en JPEG avant l'envoi", async () => {
    const fake = brancher(reponseCreation);
    await createDocument({ error: null }, form({ nom: "Photo", fichiers: await fichierImage() }));
    expect(fake.stockage[0]).toMatchObject({ contentType: "image/jpeg" });
    expect(fake.stockage[0].chemin).toMatch(/\.jpg$/);
    const [ligne] = ecritures(fake.appels, "document_fichiers", "insert")[0].payload as Record<string, unknown>[];
    expect(ligne).toMatchObject({ fichier_type: "image", apercu_url: null });
  });

  it("reconnaît un PDF sans type MIME d'après sa signature", async () => {
    const fake = brancher(reponseCreation);
    const sansType = new File([new TextEncoder().encode("%PDF-1.7 ...")], "Swiss_Life_Document", { type: "" });
    await createDocument({ error: null }, form({ nom: "Assurance", fichiers: sansType }));
    expect(fake.stockage[0]).toMatchObject({ contentType: "application/pdf" });
  });

  it("refuse un format non supporté et signale l'erreur", async () => {
    const fake = brancher(reponseCreation);
    const texte = new File([new TextEncoder().encode("bonjour")], "note.txt", { type: "text/plain" });
    expect(await createDocument({ error: null }, form({ nom: "Texte", fichiers: texte }))).toEqual({
      error: "Format de fichier non supporté (image ou PDF uniquement).",
    });
    // Les fichiers passent d'abord : aucun document n'a été créé.
    expect(ecritures(fake.appels, "documents")).toHaveLength(0);
  });

  it("joint l'aperçu d'un PDF quand il est fourni", async () => {
    const fake = brancher(reponseCreation);
    await createDocument(
      { error: null },
      form({ nom: "Contrat", fichiers: fichierPdf(), "apercu:fichiers:0": await fichierImage("apercu.png") })
    );

    expect(fake.stockage.map((s) => s.contentType)).toEqual(["application/pdf", "image/jpeg"]);
    const [ligne] = ecritures(fake.appels, "document_fichiers", "insert")[0].payload as Record<string, unknown>[];
    expect(ligne.apercu_url).toBe(`${URL_PUBLIQUE}/${fake.stockage[1].chemin}`);
  });

  it("garde le PDF même si l'envoi de l'aperçu échoue", async () => {
    const fake = brancher(reponseCreation, (op) =>
      op.contentType === "image/jpeg" ? { error: { message: "quota" } } : undefined
    );
    const res = await createDocument(
      { error: null },
      form({ nom: "Contrat", fichiers: fichierPdf(), "apercu:fichiers:0": await fichierImage("apercu.png") })
    );
    expect(res).toEqual({ error: null });
    const [ligne] = ecritures(fake.appels, "document_fichiers", "insert")[0].payload as Record<string, unknown>[];
    expect(ligne.apercu_url).toBeNull();
  });

  it("ignore un aperçu illisible", async () => {
    const fake = brancher(reponseCreation);
    const corrompu = new File([new Uint8Array([1, 2, 3])], "apercu.png", { type: "image/png" });
    await createDocument({ error: null }, form({ nom: "Contrat", fichiers: fichierPdf(), "apercu:fichiers:0": corrompu }));
    const [ligne] = ecritures(fake.appels, "document_fichiers", "insert")[0].payload as Record<string, unknown>[];
    expect(ligne.apercu_url).toBeNull();
  });

  it("place recto et verso d'abord avec leur rôle, puis les autres fichiers, à la suite de l'existant", async () => {
    const fake = brancher((a) => {
      if (a.table === "documents" && a.action === "insert") return { data: { id: ID } };
      if (a.table === "document_fichiers" && a.action === "select") return { data: { ordre: 2 } };
      return undefined;
    });

    await createDocument(
      { error: null },
      form({ nom: "CNI", fichier_recto: fichierPdf("r.pdf"), fichier_verso: fichierPdf("v.pdf"), fichiers: fichierPdf("x.pdf") })
    );

    const insertions = ecritures(fake.appels, "document_fichiers", "insert").map((i) => i.payload as Record<string, unknown>[]);
    // Une seule écriture : tous les fichiers sont rattachés, ou aucun.
    expect(insertions).toHaveLength(1);
    expect(insertions[0].map((l) => [l.role, l.ordre])).toEqual([["recto", 3], ["verso", 4], [null, 5]]);
  });

  it("accepte un verso seul comme unique fichier", async () => {
    const fake = brancher(reponseCreation);
    expect(await createDocument({ error: null }, form({ nom: "CNI", fichier_verso: fichierPdf() }))).toEqual({ error: null });
    const [ligne] = ecritures(fake.appels, "document_fichiers", "insert")[0].payload as Record<string, unknown>[];
    expect(ligne).toMatchObject({ role: "verso", ordre: 0 });
  });

  it("renvoie l'erreur d'insertion du document, d'envoi et d'enregistrement des fichiers", async () => {
    brancher((a) => (a.table === "documents" ? { error: { message: "doc ko" } } : undefined));
    expect(await createDocument({ error: null }, form({ nom: "x", fichiers: fichierPdf() }))).toEqual({ error: "Le document n'a pas pu être enregistré. Réessaie." });

    brancher(reponseCreation, () => ({ error: { message: "envoi ko" } }));
    expect(await createDocument({ error: null }, form({ nom: "x", fichiers: fichierPdf() }))).toEqual({ error: "Le fichier n'a pas pu être envoyé. Réessaie." });

    brancher((a) =>
      a.table === "documents" ? { data: { id: ID } } : a.table === "document_fichiers" && a.action === "insert" ? { error: { message: "lignes ko" } } : undefined
    );
    expect(await createDocument({ error: null }, form({ nom: "x", fichiers: fichierPdf() }))).toEqual({ error: "Les fichiers n'ont pas pu être enregistrés. Réessaie." });
  });
});

describe("createDocument : envoi interrompu ou rejoué", () => {
  const BROUILLON = "33333333-3333-4333-8333-333333333333";
  const ID_FICHIER = "44444444-4444-4444-8444-444444444444";
  const DOUBLON = { message: "duplicate key", code: "23505" };
  const envoi = () =>
    form({ nom: "Bail", brouillon_id: BROUILLON, fichiers: fichierPdf(), "id:fichiers:0": ID_FICHIER });

  it("crée le document et ses fichiers avec les identifiants du téléphone", async () => {
    const fake = brancher((a) => (a.table === "documents" && a.action === "insert" ? { data: { id: BROUILLON } } : undefined));
    expect(await createDocument({ error: null }, envoi())).toEqual({ error: null });
    expect(ecritures(fake.appels, "documents", "insert")[0].payload).toMatchObject({ id: BROUILLON });
    const [ligne] = ecritures(fake.appels, "document_fichiers", "insert")[0].payload as Record<string, unknown>[];
    expect(ligne).toMatchObject({ id: ID_FICHIER, document_id: BROUILLON });
  });

  it("réponse perdue puis nouvel essai : ni second document, ni second fichier", async () => {
    const fake = brancher((a) => {
      if (a.table === "documents" && a.action === "insert") return { error: DOUBLON };
      if (a.table === "document_fichiers" && a.action === "select") return { data: [{ id: ID_FICHIER }] };
      return undefined;
    });
    expect(await createDocument({ error: null }, envoi())).toEqual({ error: null });
    // La saisie, peut-être corrigée entre les deux essais, est reprise.
    expect(ecritures(fake.appels, "documents", "update")[0]).toMatchObject({ payload: { nom: "Bail" } });
    expect(fake.stockage).toHaveLength(0);
    expect(ecritures(fake.appels, "document_fichiers")).toHaveLength(0);
  });

  it("premier essai encore en cours : ses lignes font foi, l'envoi en double est retiré du stockage", async () => {
    const fake = brancher((a) => {
      if (a.table === "documents" && a.action === "insert") return { error: DOUBLON };
      if (a.table === "document_fichiers" && a.action === "insert") return { error: DOUBLON };
      return undefined;
    });
    expect(await createDocument({ error: null }, envoi())).toEqual({ error: null });
    const [recu, retire] = fake.stockage;
    expect(retire).toMatchObject({ action: "remove", chemins: [recu.chemin] });
    expect(ecritures(fake.appels, "documents", "delete")).toHaveLength(0);
  });

  it("un fichier sur deux refusé : l'autre est retiré du stockage et rien n'est créé", async () => {
    const fake = brancher(reponseCreation);
    const texte = new File([new TextEncoder().encode("bonjour")], "note.txt", { type: "text/plain" });
    expect(await createDocument({ error: null }, form({ nom: "x", fichiers: [fichierPdf(), texte] }))).toEqual({
      error: "Format de fichier non supporté (image ou PDF uniquement).",
    });
    const envoye = fake.stockage.find((s) => s.action === "upload")!;
    expect(fake.stockage.at(-1)).toMatchObject({ action: "remove", chemins: [envoye.chemin] });
    expect(ecritures(fake.appels, "documents")).toHaveLength(0);
  });

  it("document refusé par la base : les fichiers envoyés sont retirés du stockage", async () => {
    const fake = brancher((a) => (a.table === "documents" ? { error: { message: "ko" } } : undefined));
    expect(await createDocument({ error: null }, form({ nom: "x", fichiers: fichierPdf() }))).toMatchObject({
      error: expect.any(String),
    });
    expect(fake.stockage.map((s) => s.action)).toEqual(["upload", "remove"]);
  });
});

describe("createDocument : longueurs", () => {
  it("refuse un nom ou des notes démesurés avant toute écriture", async () => {
    const fake = brancher();
    expect(await createDocument({ error: null }, form({ nom: "x".repeat(201), fichiers: fichierPdf() }))).toEqual({
      error: "Le nom est trop long (200 caractères au plus).",
    });
    expect(
      await createDocument({ error: null }, form({ nom: "x", notes: "n".repeat(10_001), fichiers: fichierPdf() }))
    ).toEqual({ error: "Les notes sont trop longues (10000 caractères au plus)." });
    expect(fake.appels).toHaveLength(0);
  });
});

describe("updateDocument", () => {
  const base = { id: ID, nom: "CNI" };
  // La mise à jour renvoie la ligne modifiée (`.select("id")`) : vide = document introuvable.
  const trouve: Repondre = (a) => (a.table === "documents" && a.action === "update" ? { data: [{ id: ID }] } : undefined);

  it("refuse sans id ou avec un nom vide", async () => {
    brancher();
    expect(await updateDocument({ error: null }, form({ nom: "x" }))).toEqual({ error: "Document introuvable." });
    expect(await updateDocument({ error: null }, form({ id: ID, nom: "" }))).toEqual({ error: "Le nom est requis." });
  });

  it("met à jour le nom, la catégorie et les notes, et revalide la page du document", async () => {
    const fake = brancher((a) => {
      if (a.table === "documents_categories") return { data: { id: "C1" } };
      return trouve(a);
    });
    const res = await updateDocument(
      { error: null },
      form({ ...base, nom: " Carte d'identité ", categorie: "Identité", notes: " recto-verso " })
    );
    expect(res).toEqual({ error: null });
    expect(ecritures(fake.appels, "documents", "update")[0].payload).toEqual({
      nom: "Carte d'identité",
      categorie: "Identité",
      notes: "recto-verso",
    });
    expect(etat.revalidatePath).toHaveBeenCalledWith(`/documents/${ID}`);
  });

  it("ne touche plus à l'étiquette, à l'échéance ni au mois concerné", async () => {
    const fake = brancher(trouve);
    await updateDocument(
      { error: null },
      form({ ...base, etiquette_id: "E1", date_echeance: "2027-01-01", periode_mois: "2026-09" })
    );
    const payload = ecritures(fake.appels, "documents", "update")[0].payload as Record<string, unknown>;
    expect(Object.keys(payload).sort()).toEqual(["categorie", "nom", "notes"]);
  });

  it("signale un document introuvable", async () => {
    brancher((a) => (a.table === "documents" && a.action === "update" ? { data: [] } : undefined));
    expect(await updateDocument({ error: null }, form(base))).toEqual({ error: "Document introuvable." });
  });

  it("ajoute de nouveaux fichiers sans en exiger en édition", async () => {
    const fake = brancher(trouve);
    await updateDocument({ error: null }, form(base));
    expect(fake.stockage).toHaveLength(0);

    await updateDocument({ error: null }, form({ ...base, fichiers: fichierPdf() }));
    expect(fake.stockage).toHaveLength(1);
  });

  it("réponse perdue puis nouvel essai : le fichier déjà ajouté ne l'est pas deux fois", async () => {
    const fake = brancher((a) =>
      a.table === "document_fichiers" && a.action === "select" ? { data: [{ id: FICHIER }] } : trouve(a)
    );
    const res = await updateDocument({ error: null }, form({ ...base, fichiers: fichierPdf(), "id:fichiers:0": FICHIER }));
    expect(res).toEqual({ error: null });
    expect(fake.stockage).toHaveLength(0);
    expect(ecritures(fake.appels, "document_fichiers")).toHaveLength(0);
  });

  it("renvoie l'erreur de mise à jour et d'envoi", async () => {
    brancher((a) => (a.action === "update" ? { error: { message: "maj ko" } } : undefined));
    expect(await updateDocument({ error: null }, form(base))).toEqual({ error: "Le document n'a pas pu être enregistré. Réessaie." });

    brancher(trouve, () => ({ error: { message: "envoi ko" } }));
    expect(await updateDocument({ error: null }, form({ ...base, fichiers: fichierPdf() }))).toEqual({ error: "Le fichier n'a pas pu être envoyé. Réessaie." });
  });
});

describe("deleteDocumentFichier", () => {
  const fichier = {
    url: `${URL_PUBLIQUE}/aaa.pdf`,
    apercu_url: `${URL_PUBLIQUE}/bbb.jpg`,
    document_id: ID,
  };

  it("supprime le fichier et son aperçu du stockage, puis la ligne", async () => {
    const fake = brancher((a) => (a.action === "select" ? { data: fichier } : undefined));
    await deleteDocumentFichier(FICHIER);
    expect(fake.stockage).toEqual([{ bucket: BUCKET, action: "remove", chemins: ["aaa.pdf", "bbb.jpg"] }]);
    expect(ecritures(fake.appels, "document_fichiers", "delete")[0].filtres).toContainEqual(["eq", "id", FICHIER]);
    expect(etat.revalidatePath).toHaveBeenCalledWith(`/documents/${ID}`);
  });

  it("ne signale pas d'échec pour un fichier déjà supprimé", async () => {
    const fake = brancher();
    await expect(deleteDocumentFichier(FICHIER)).resolves.toBeUndefined();
    expect(ecritures(fake.appels, "document_fichiers")).toHaveLength(0);
  });

  it("n'appelle pas le stockage quand l'URL n'appartient pas au bucket", async () => {
    const fake = brancher((a) => (a.action === "select" ? { data: { url: "https://ailleurs.test/x.pdf", apercu_url: null, document_id: ID } } : undefined));
    await deleteDocumentFichier(FICHIER);
    expect(fake.stockage).toHaveLength(0);
    expect(ecritures(fake.appels, "document_fichiers", "delete")).toHaveLength(1);
  });

  it("lève les erreurs et ne supprime pas la ligne si le stockage échoue", async () => {
    brancher((a) => (a.action === "select" ? { error: { message: "lecture ko" } } : undefined));
    await expect(deleteDocumentFichier(FICHIER)).rejects.toThrow("lecture ko");

    const fake = brancher((a) => (a.action === "select" ? { data: fichier } : undefined), () => ({ error: { message: "stockage ko" } }));
    await expect(deleteDocumentFichier(FICHIER)).rejects.toThrow("stockage ko");
    expect(ecritures(fake.appels, "document_fichiers", "delete")).toHaveLength(0);

    brancher((a) => (a.action === "select" ? { data: fichier } : { error: { message: "ligne ko" } }));
    await expect(deleteDocumentFichier(FICHIER)).rejects.toThrow("ligne ko");
  });
});

describe("deleteDocument", () => {
  it("nettoie le stockage puis supprime le document, sans rediriger", async () => {
    const fake = brancher((a) =>
      a.table === "document_fichiers"
        ? { data: [{ url: `${URL_PUBLIQUE}/a.jpg`, apercu_url: null }, { url: `${URL_PUBLIQUE}/b.pdf`, apercu_url: `${URL_PUBLIQUE}/c.jpg` }] }
        : undefined
    );
    await deleteDocument(ID);
    expect(etat.redirect).not.toHaveBeenCalled();
    expect(fake.stockage[0].chemins).toEqual(["a.jpg", "b.pdf", "c.jpg"]);
    expect(ecritures(fake.appels, "documents", "delete")[0].filtres).toContainEqual(["eq", "id", ID]);
  });

  it("supprime un document sans fichier sans toucher au stockage", async () => {
    const fake = brancher();
    await deleteDocument(ID);
    expect(fake.stockage).toHaveLength(0);
  });

  it("ne supprime pas le document si le nettoyage du stockage échoue", async () => {
    const fake = brancher(
      (a) => (a.table === "document_fichiers" ? { data: [{ url: `${URL_PUBLIQUE}/a.jpg`, apercu_url: null }] } : undefined),
      () => ({ error: { message: "stockage ko" } })
    );
    await expect(deleteDocument(ID)).rejects.toThrow("stockage ko");
    expect(ecritures(fake.appels, "documents")).toHaveLength(0);
    expect(etat.redirect).not.toHaveBeenCalled();
  });

  it("lève l'erreur de lecture ou de suppression", async () => {
    brancher((a) => (a.table === "document_fichiers" ? { error: { message: "lecture ko" } } : undefined));
    await expect(deleteDocument(ID)).rejects.toThrow("lecture ko");
    brancher((a) => (a.table === "documents" ? { error: { message: "suppression ko" } } : undefined));
    await expect(deleteDocument(ID)).rejects.toThrow("suppression ko");
  });
});

describe("enregistrerApercuPdf", () => {
  const pdfSansApercu = { fichier_type: "pdf", apercu_url: null, document_id: ID };

  it("refuse sans aperçu", async () => {
    const fake = brancher();
    expect(await enregistrerApercuPdf(FICHIER, form({}))).toEqual({ ok: false, error: "Aperçu manquant." });
    expect(fake.appels).toHaveLength(0);
  });

  it("enregistre l'aperçu d'un PDF qui n'en a pas, sans écraser un aperçu concurrent", async () => {
    const fake = brancher((a) => (a.action === "select" ? { data: pdfSansApercu } : undefined));
    expect(await enregistrerApercuPdf(FICHIER, form({ apercu: await fichierImage() }))).toMatchObject({ ok: true });
    const [maj] = ecritures(fake.appels, "document_fichiers", "update");
    expect(maj.payload).toEqual({ apercu_url: expect.stringContaining(`${URL_PUBLIQUE}/`) });
    expect(maj.filtres).toContainEqual(["is", "apercu_url", null]);
    // Aucune ligne modifiée ici : l'autre onglet a gagné, l'image en trop est retirée.
    expect(fake.stockage.map((s) => s.action)).toEqual(["upload", "remove"]);
  });

  it.each([
    ["une image", { fichier_type: "image", apercu_url: null, document_id: ID }],
    ["un PDF qui a déjà un aperçu", { fichier_type: "pdf", apercu_url: "https://x/a.jpg", document_id: ID }],
    ["un fichier introuvable", null],
  ])("ne fait rien pour %s", async (_nom, ligne) => {
    const fake = brancher((a) => (a.action === "select" ? { data: ligne } : undefined));
    expect(await enregistrerApercuPdf(FICHIER, form({ apercu: await fichierImage() }))).toMatchObject({ ok: true });
    expect(fake.stockage).toHaveLength(0);
    expect(ecritures(fake.appels, "document_fichiers")).toHaveLength(0);
  });

  it("renvoie les erreurs de lecture, d'envoi et d'écriture", async () => {
    brancher((a) => (a.action === "select" ? { error: { message: "lecture ko" } } : undefined));
    expect(await enregistrerApercuPdf(FICHIER, form({ apercu: await fichierImage() }))).toEqual({ ok: false, error: "Impossible d'enregistrer l'aperçu." });

    brancher((a) => (a.action === "select" ? { data: pdfSansApercu } : undefined), () => ({ error: { message: "x" } }));
    expect(await enregistrerApercuPdf(FICHIER, form({ apercu: await fichierImage() }))).toEqual({
      ok: false,
      error: "Impossible d'enregistrer l'aperçu.",
    });

    brancher((a) => (a.action === "select" ? { data: pdfSansApercu } : { error: { message: "maj ko" } }));
    expect(await enregistrerApercuPdf(FICHIER, form({ apercu: await fichierImage() }))).toEqual({ ok: false, error: "Impossible d'enregistrer l'aperçu." });
  });
});

describe("getDocuments et getDocument", () => {
  const ligne = {
    id: ID,
    nom: "CNI",
    document_fichiers: [{ id: "f1" }],
  };

  it("renomme les fichiers", async () => {
    brancher(() => ({ data: [ligne] }));
    const [doc] = await getDocuments();
    expect(doc).toMatchObject({ id: ID, fichiers: [{ id: "f1" }] });
    expect(doc).not.toHaveProperty("document_fichiers");
  });

  it("ne lit plus les étiquettes", async () => {
    const fake = brancher();
    await getDocuments();
    expect(JSON.stringify(fake.appels[0])).not.toContain("etiquette");
  });

  it("trie les plus récents d'abord", async () => {
    const fake = brancher();
    await getDocuments();
    expect(fake.appels[0].modificateurs).toContainEqual(["order", "created_at", { ascending: false }]);
    expect(fake.appels[0].modificateurs).not.toContainEqual(expect.arrayContaining(["date_echeance"]));
  });

  it("getDocument renvoie null si absent, le document sinon, et lève sur erreur", async () => {
    brancher();
    expect(await getDocument(ID)).toBeNull();
    brancher(() => ({ data: ligne }));
    expect(await getDocument(ID)).toMatchObject({ id: ID, fichiers: [{ id: "f1" }] });
    brancher(() => ({ error: { message: "ko" } }));
    await expect(getDocument(ID)).rejects.toThrow("ko");
    await expect(getDocuments()).rejects.toThrow("ko");
  });
});

describe("creerDocumentVracAvecId (photo d'une capture)", () => {
  it("crée un document en vrac et son fichier, sous l'id donné", async () => {
    const fake = brancher();
    expect(await creerDocumentVracAvecId(ID, " Ordonnance ", await fichierImage())).toEqual({ ok: true });
    expect(ecritures(fake.appels, "documents")[0].payload).toEqual({ id: ID, nom: "Ordonnance", en_vrac: true });
    expect(ecritures(fake.appels, "document_fichiers")[0].payload).toMatchObject([{ id: ID, document_id: ID, ordre: 0 }]);
  });

  it("rejouée après une réponse perdue : rien de plus n'est écrit", async () => {
    const fake = brancher((a) => (a.table === "document_fichiers" && a.action === "select" ? { data: [{ id: ID }] } : undefined));
    expect(await creerDocumentVracAvecId(ID, "x", await fichierImage())).toEqual({ ok: true });
    expect(ecritures(fake.appels, "documents")).toHaveLength(0);
    expect(fake.stockage).toHaveLength(0);
  });

  it("base en panne : le fichier envoyé est retiré, l'échec est renvoyé", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const fake = brancher((a) => (a.table === "documents" && a.action === "insert" ? { error: { message: "ko" } } : undefined));
    expect((await creerDocumentVracAvecId(ID, "x", await fichierImage())).ok).toBe(false);
    expect(fake.fichiers.size).toBe(0);
  });
});
