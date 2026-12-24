// @vitest-environment node
// Appels directs aux Server Actions avec des entrées qu'aucun écran n'envoie :
// refusés avant toute requête à la base ou vers l'extérieur.
import { beforeEach, describe, expect, it, vi } from "vitest";
import { fauxSupabase } from "@/test/fake-supabase";
import { NAV_ITEMS } from "@/lib/navigation/registry";

const etat = vi.hoisted(() => ({ client: null as unknown }));
vi.mock("next/cache", () => ({ revalidatePath: vi.fn(), revalidateTag: vi.fn(), updateTag: vi.fn(), cacheLife: vi.fn(), cacheTag: vi.fn() }));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: () => etat.client }));

import { ajouterLienVideo, deleteCollection, deleteCollectionItem, renameCollection } from "./collections";
import { restoreCourseItems } from "./courses";
import { createEvenement, getEvenements } from "./evenements";
import { getHistoriqueHabitude } from "./habitudes";
import { modifierHuile, supprimerHuile } from "./huiles";
import { getJoursFeries } from "./jours-feries";
import { getJoursLibres } from "./jours-libres";
import { updateModulesBarreBasse, updateOrdreGrillePlus } from "./preferences-navigation";
import { updateEtape } from "./recette-etapes";
import { updateIngredientLibre } from "./recette-ingredients-libres";
import { createListe, createSousTache, createTag } from "./taches";

const ID = "11111111-1111-4111-8111-111111111111";
const LONG = "a".repeat(501);
let fake: ReturnType<typeof fauxSupabase>;
const reseau = vi.fn();

beforeEach(() => {
  fake = fauxSupabase();
  etat.client = fake.client;
  reseau.mockReset();
  vi.stubGlobal("fetch", reseau);
});

const formulaire = (champs: Record<string, string>) => {
  const fd = new FormData();
  for (const [cle, valeur] of Object.entries(champs)) fd.set(cle, valeur);
  return fd;
};

const aucunAppel = () => {
  expect(fake.appels).toHaveLength(0);
  expect(reseau).not.toHaveBeenCalled();
};

describe("plages de dates", () => {
  it("refuse une plage de plusieurs siècles", async () => {
    await expect(getJoursFeries("0001-01-01", "9999-12-31")).rejects.toThrow("Date invalide.");
    expect(await getEvenements("0001-01-01", "9999-12-31")).toEqual([]);
    await expect(getHistoriqueHabitude(ID, "0001-01-01", "9999-12-31")).rejects.toThrow("Date invalide.");
    await expect(getJoursLibres("x", "y")).rejects.toThrow("Date invalide.");
    aucunAppel();
  });
});

describe("identifiants", () => {
  it("refuse ce qui n'est pas un UUID", async () => {
    expect((await renameCollection("x", "Nom")).ok).toBe(false);
    expect((await ajouterLienVideo("x", "https://vm.tiktok.com/a/")).ok).toBe(false);
    await expect(deleteCollection("x")).rejects.toThrow("introuvable");
    await expect(deleteCollectionItem("x")).rejects.toThrow("introuvable");
    expect((await supprimerHuile("x")).ok).toBe(false);
    expect((await modifierHuile("x", {} as never)).ok).toBe(false);
    aucunAppel();
  });
});

describe("textes et couleurs", () => {
  it("refuse un texte démesuré", async () => {
    expect((await createSousTache(ID, LONG)).ok).toBe(false);
    expect((await renameCollection(ID, LONG)).ok).toBe(false);
    expect((await updateEtape(ID, ID, LONG, "Cuire", "")).ok).toBe(false);
    expect((await updateIngredientLibre(ID, ID, LONG, "")).ok).toBe(false);
    expect((await createEvenement({ titre: LONG, date: "2026-12-24", heure: "10:00", dureeMinutes: 30 })).ok).toBe(false);
    expect((await createListe({ error: null }, formulaire({ nom: LONG }))).error).toContain("trop long");
    await expect(
      restoreCourseItems([{ id: ID, libelle: LONG, coche: false, created_at: "2026-12-24T00:00:00Z", termine_le: null }])
    ).rejects.toThrow("trop long");
    aucunAppel();
  });

  it("refuse une couleur qui n'est pas hexadécimale", async () => {
    const champs = { nom: "Maison", couleur: "url(https://ailleurs.test/x)" };
    expect((await createListe({ error: null }, formulaire(champs))).error).toBe("Couleur invalide.");
    expect((await createTag({ error: null }, formulaire(champs))).error).toBe("Couleur invalide.");
    aucunAppel();
  });
});

describe("préférences de navigation", () => {
  const connus = NAV_ITEMS.map((i) => i.href);

  it("refuse une adresse hors du registre ou en double", async () => {
    await expect(updateOrdreGrillePlus(["https://ailleurs.test"])).rejects.toThrow("Module inconnu.");
    await expect(updateModulesBarreBasse([connus[0], connus[0], connus[1], connus[2]])).rejects.toThrow("Module inconnu.");
    aucunAppel();
  });

  it("enregistre des modules connus", async () => {
    // Une lecture de l'ordre enregistré, puis l'écriture.
    fake = fauxSupabase((a) =>
      a.action === "select" ? { data: { ordre_grille_plus: [], modules_barre_basse: [] } } : undefined
    );
    etat.client = fake.client;
    await updateModulesBarreBasse(connus.slice(0, 4));
    expect(fake.appels.map((a) => a.action)).toEqual(["select", "update"]);
  });
});
