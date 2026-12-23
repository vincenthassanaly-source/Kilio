import { beforeEach, describe, expect, it, vi } from "vitest";

const ID = "00000000-0000-4000-8000-000000000001";
const BUCKET_URL = "https://x.supabase.co/storage/v1/object/public/wishlist-images";

type Reponse = { data: unknown; error: { message: string } | null };
type Requete = { op: string; valeur?: Record<string, unknown> };

// Faux client : chaque requête (select, insert, update, delete) prend la réponse
// suivante de sa file.
const etat = vi.hoisted(() => ({
  requetes: [] as { op: string; valeur?: Record<string, unknown> }[],
  reponses: {} as Record<string, { data: unknown; error: { message: string } | null }[]>,
}));
const stockage = vi.hoisted(() => ({ envoyer: vi.fn(), retirer: vi.fn() }));

vi.mock("next/cache", () => ({ revalidatePath: vi.fn() }));
vi.mock("@/lib/storage/objets", async (original) => ({
  extraireCheminStorage: (await original<typeof import("@/lib/storage/objets")>()).extraireCheminStorage,
  compresserEtUploaderImage: stockage.envoyer,
  retirerObjetsStorage: stockage.retirer,
}));
vi.mock("@/lib/supabase/admin", () => ({
  createAdminClient: () => ({
    from: () => {
      let requete: Requete | null = null;
      const debut = (op: string, valeur?: Record<string, unknown>) => {
        if (!requete) etat.requetes.push((requete = { op, valeur }));
        return chaine;
      };
      const chaine: Record<string, unknown> = {
        select: () => debut("select"),
        insert: (v: Record<string, unknown>) => debut("insert", v),
        update: (v: Record<string, unknown>) => debut("update", v),
        delete: () => debut("delete"),
        eq: () => chaine,
        order: () => chaine,
        single: () => chaine,
        maybeSingle: () => chaine,
        then: (suite: (r: Reponse) => unknown) =>
          Promise.resolve(etat.reponses[requete!.op]?.shift() ?? { data: null, error: null }).then(suite),
      };
      return chaine;
    },
  }),
}));

import { creerEnvie, getEnvies, modifierEnvie, supprimerEnvie } from "./wishlist";

function formulaire(champs: Record<string, string | File> = {}) {
  const f = new FormData();
  for (const [cle, valeur] of Object.entries({ nom: "Lampe", ...champs })) f.set(cle, valeur);
  return f;
}
const photo = (type = "image/jpeg") => new File(["contenu"], "photo.jpg", { type });
const panne = { data: null, error: { message: "panne" } };

beforeEach(() => {
  etat.requetes.length = 0;
  etat.reponses = {};
  stockage.envoyer.mockReset().mockResolvedValue(`${BUCKET_URL}/nouvelle.jpg`);
  stockage.retirer.mockReset().mockResolvedValue(null);
  vi.spyOn(console, "error").mockImplementation(() => {});
});

describe("getEnvies", () => {
  it("rend un message lisible quand la lecture échoue", async () => {
    etat.reponses.select = [panne];
    expect(await getEnvies()).toEqual({ ok: false, error: "Impossible de charger la wishlist. Réessaie." });
  });
});

describe("creerEnvie", () => {
  it("refuse un nom vide ou un fichier qui n'est pas une image, sans rien écrire", async () => {
    expect((await creerEnvie(formulaire({ nom: " " }))).ok).toBe(false);
    expect((await creerEnvie(formulaire({ photo: photo("application/pdf") }))).ok).toBe(false);
    expect(etat.requetes).toEqual([]);
    expect(stockage.envoyer).not.toHaveBeenCalled();
  });

  it("enregistre la saisie nettoyée et la photo", async () => {
    etat.reponses.insert = [{ data: { id: ID }, error: null }];
    expect((await creerEnvie(formulaire({ nom: " Lampe  bleue", prix: "49,90", photo: photo() }))).ok).toBe(true);
    expect(etat.requetes[0].valeur).toEqual({
      nom: "Lampe bleue",
      prix_estime: 49.9,
      etiquettes: [],
      pour: null,
      image_url: `${BUCKET_URL}/nouvelle.jpg`,
    });
  });

  it("n'écrit rien si la photo n'a pas pu être envoyée", async () => {
    stockage.envoyer.mockRejectedValue(new Error("format inconnu"));
    expect((await creerEnvie(formulaire({ photo: photo() }))).ok).toBe(false);
    expect(etat.requetes).toEqual([]);
  });

  it("retire la photo déjà envoyée si l'écriture échoue", async () => {
    etat.reponses.insert = [panne];
    expect((await creerEnvie(formulaire({ photo: photo() }))).ok).toBe(false);
    expect(stockage.retirer).toHaveBeenCalledWith(expect.anything(), "wishlist-images", ["nouvelle.jpg"]);
  });
});

describe("modifierEnvie", () => {
  const avant = { data: { image_url: `${BUCKET_URL}/ancienne.jpg` }, error: null };

  it("refuse un identifiant invalide ou un article disparu", async () => {
    expect(await modifierEnvie("1", formulaire())).toEqual({ ok: false, error: "Article introuvable." });
    expect(await modifierEnvie(ID, formulaire())).toEqual({ ok: false, error: "Article introuvable." });
  });

  it("garde la photo quand elle n'est pas touchée", async () => {
    etat.reponses = { select: [avant], update: [{ data: { id: ID }, error: null }] };
    expect((await modifierEnvie(ID, formulaire())).ok).toBe(true);
    expect(etat.requetes[1].valeur).toMatchObject({ image_url: `${BUCKET_URL}/ancienne.jpg` });
    expect(stockage.retirer).not.toHaveBeenCalled();
  });

  it("retire l'ancienne photo une fois remplacée", async () => {
    etat.reponses = { select: [avant], update: [{ data: { id: ID }, error: null }] };
    await modifierEnvie(ID, formulaire({ photo: photo() }));
    expect(stockage.retirer).toHaveBeenCalledExactlyOnceWith(expect.anything(), "wishlist-images", ["ancienne.jpg"]);
  });

  it("garde l'ancienne photo et retire la nouvelle si l'écriture échoue", async () => {
    etat.reponses = { select: [avant], update: [panne] };
    expect((await modifierEnvie(ID, formulaire({ photo: photo() }))).ok).toBe(false);
    expect(stockage.retirer).toHaveBeenCalledExactlyOnceWith(expect.anything(), "wishlist-images", ["nouvelle.jpg"]);
  });
});

describe("supprimerEnvie", () => {
  it("supprime la ligne puis la photo qu'elle portait, sans lecture préalable", async () => {
    etat.reponses.delete = [{ data: [{ image_url: `${BUCKET_URL}/ancienne.jpg` }], error: null }];
    expect((await supprimerEnvie(ID)).ok).toBe(true);
    expect(etat.requetes.map((r) => r.op)).toEqual(["delete"]);
    expect(stockage.retirer).toHaveBeenCalledWith(expect.anything(), "wishlist-images", ["ancienne.jpg"]);
  });

  it("garde la photo si la suppression échoue", async () => {
    etat.reponses.delete = [panne];
    expect((await supprimerEnvie(ID)).ok).toBe(false);
    expect(stockage.retirer).not.toHaveBeenCalled();
  });

  it("un article déjà supprimé n'est pas une erreur", async () => {
    etat.reponses.delete = [{ data: [], error: null }];
    expect((await supprimerEnvie(ID)).ok).toBe(true);
  });
});
