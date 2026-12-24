// Module Documents : un envoi dont la réponse se perd, et les fichiers en cours
// de suppression. Le faux Supabase garde les chemins envoyés au stockage, pas
// leur contenu : les vignettes s'affichent donc vides.
import { test, expect, type Page } from "@playwright/test";
import { ecritures, reinitialiserMock } from "./ecritures";

test.describe.configure({ mode: "serial" });

test.beforeEach(async () => {
  await reinitialiserMock();
});

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);
const photo = (name: string) => ({ name, mimeType: "image/png", buffer: PNG });
const nom = (base: string) => `${base} ${test.info().project.name}`;
const MOCK = process.env.E2E_SUPABASE_URL ?? "http://localhost:54321";

async function ouvrirAjout(page: Page, libelle: string) {
  await page.goto("/documents");
  await page.getByRole("button", { name: /Ajouter un document/ }).click();
  await page.getByLabel("Nom", { exact: true }).fill(libelle);
}

const fiche = (page: Page, libelle: string) => page.getByRole("listitem").filter({ hasText: libelle });

test("réponse perdue puis nouvel essai : un seul document, un seul fichier", async ({ page }) => {
  const libelle = nom("Bail");
  await ouvrirAjout(page, libelle);
  await page.locator('input[name="fichiers"]').setInputFiles(photo("bail.png"));

  // Le serveur traite la requête, mais le téléphone n'en reçoit jamais la réponse.
  let perdues = 0;
  await page.route("**/documents", async (route) => {
    if (route.request().method() !== "POST" || perdues > 0) return route.fallback();
    perdues += 1;
    await route.fetch();
    await route.abort("connectionreset");
  });
  await page.getByRole("button", { name: "Ajouter le document" }).click();
  await expect(page.getByText(/L'envoi a échoué|Pas de connexion/)).toBeVisible();
  expect(perdues).toBe(1);

  await page.getByRole("button", { name: "Ajouter le document" }).click();
  await expect(page.getByRole("button", { name: "Ajouter le document" })).toHaveCount(0);
  await expect(fiche(page, libelle)).toHaveCount(1);
  expect(await ecritures("document_fichiers", "POST")).toHaveLength(1);
  expect(await (await fetch(`${MOCK}/__stockage`)).json()).toHaveLength(1);
});

test("un fichier supprimé en modification disparaît aussi de la fiche, « Annuler » le ramène", async ({ page }) => {
  const libelle = nom("Carte");
  await ouvrirAjout(page, libelle);
  await page.locator('input[name="fichiers"]').setInputFiles([photo("a.png"), photo("b.png")]);
  await page.getByRole("button", { name: "Ajouter le document" }).click();
  await fiche(page, libelle).getByRole("link").click();

  const images = page.getByRole("button", { name: /Agrandir l'image/ });
  await expect(images).toHaveCount(2);
  await page.getByRole("button", { name: "Modifier", exact: true }).click();
  await page.getByRole("button", { name: "Supprimer ce fichier (1 sur 2)" }).click();

  // Retour ferme la modification, pas la fiche.
  await page.goBack();
  await expect(page.getByRole("button", { name: "Modifier", exact: true })).toBeFocused();
  await expect(images).toHaveCount(1);

  await page.getByRole("button", { name: "Annuler la suppression du fichier" }).click();
  await expect(images).toHaveCount(2);
});

test("changer de type de fichiers ne perd pas les photos choisies", async ({ page }) => {
  await ouvrirAjout(page, nom("Contrat"));
  await page.locator('input[name="fichiers"]').setInputFiles(photo("page1.png"));
  await page.getByRole("button", { name: "Recto / verso" }).click();
  await expect(page.getByRole("button", { name: /Retirer ce fichier/ })).toBeHidden();
  await page.getByRole("button", { name: "Document", exact: true }).click();
  await expect(page.getByRole("button", { name: /Retirer ce fichier/ })).toBeVisible();
});
