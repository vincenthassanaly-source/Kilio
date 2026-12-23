// Module Documents en usage réel : ajout, fichiers refusés, retour arrière, suppression annulable.
import { test, expect, type Page } from "@playwright/test";
import { ecritures, forcerEnLigne, reinitialiserMock, simulerPanne } from "./ecritures";

const MOCK = process.env.E2E_SUPABASE_URL ?? "http://localhost:54321";
const PNG = Buffer.from("iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==", "base64");
const image = (name: string) => ({ name, mimeType: "image/png", buffer: PNG });
const objets = async (): Promise<string[]> => (await fetch(`${MOCK}/__objets`)).json();
const FICHE = "/documents/d0c00000-0000-4000-8000-000000000001";

test.beforeEach(async ({ page }) => {
  await forcerEnLigne(page);
  await reinitialiserMock();
});

async function ouvrirAjout(page: Page, nom: string) {
  await page.goto("/documents");
  await page.getByRole("button", { name: /Ajouter un document/ }).click();
  await page.getByLabel("Nom", { exact: true }).fill(nom);
}
const envoyer = (page: Page) => page.getByRole("button", { name: "Ajouter le document" }).click();
const alerte = (page: Page) => page.locator("form").getByRole("alert");

test("ajoute un document avec deux photos, une seule fois", async ({ page }) => {
  await ouvrirAjout(page, "Facture");
  await page.locator('input[name="fichiers"]').setInputFiles([image("a.png")]);
  await page.locator('input[name="fichiers"]').setInputFiles([image("b.png")]);
  await page.getByRole("button", { name: "Ajouter le document" }).dblclick();
  await expect(page.getByRole("link", { name: /Facture/ })).toBeVisible();
  expect(await ecritures("documents", "POST")).toHaveLength(1);
  expect(await ecritures("document_fichiers", "POST")).toHaveLength(2);
});

test("image illisible ou format inconnu : message clair, rien n'est créé ni laissé dans le stockage", async ({ page }) => {
  await ouvrirAjout(page, "Raté");
  await page.locator('input[name="fichiers"]').setInputFiles([image("ok.png"), { name: "photo.heic", mimeType: "image/heic", buffer: Buffer.from("pas une image") }]);
  await envoyer(page);
  await expect(alerte(page)).toContainText("« photo.heic » est illisible");
  await expect(page.getByLabel("Nom", { exact: true })).toHaveValue("Raté");
  expect(await objets()).toEqual([]);
  await page.locator("form").getByRole("button", { name: "Retirer ce fichier de la sélection" }).last().click();
  await page.locator('input[name="fichiers"]').setInputFiles([{ name: "lettre.docx", mimeType: "application/msword", buffer: Buffer.from("doc") }]);
  await envoyer(page);
  await expect(alerte(page)).toContainText("Format de fichier non supporté");
  await page.locator("form").getByRole("button", { name: "Retirer ce fichier de la sélection" }).last().click();
  await envoyer(page);
  await expect(page.getByRole("link", { name: /Raté/ })).toBeVisible();
});

test("PDF trop lourd : refusé avant l'envoi, avec la marche à suivre", async ({ page }) => {
  await ouvrirAjout(page, "Gros");
  await page.locator('input[name="fichiers"]').setInputFiles([{ name: "gros.pdf", mimeType: "application/pdf", buffer: Buffer.alloc(5 * 1024 * 1024, "%PDF-") }]);
  await envoyer(page);
  await expect(alerte(page)).toContainText("trop lourds");
  await expect(alerte(page)).toContainText("Partager");
  expect(await ecritures("documents", "POST")).toHaveLength(0);
});

test("panne du stockage puis nouvel essai : un seul document", async ({ page }) => {
  await ouvrirAjout(page, "Contrat");
  await page.locator('input[name="fichiers"]').setInputFiles([image("a.png")]);
  await simulerPanne("storage", "POST");
  await envoyer(page);
  await expect(alerte(page)).toContainText("Réessaie");
  await envoyer(page);
  await expect(page.getByRole("link", { name: /Contrat/ })).toHaveCount(1);
});

test("retour arrière : referme l'édition, la description et le tri sans quitter l'écran", async ({ page }) => {
  await page.goto(FICHE);
  await page.getByRole("button", { name: "Modifier", exact: true }).click();
  await expect(page.getByLabel("Nom", { exact: true })).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel("Nom", { exact: true })).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(FICHE));
  await page.getByRole("button", { name: /Description de/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(new RegExp(FICHE));
  await page.goto("/documents?vrac=1");
  await page.getByRole("button", { name: "Trier", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/documents/);
});

test("fichier retiré puis « Enregistrer » : il ne réapparaît pas sur la fiche", async ({ page }) => {
  await page.goto(FICHE);
  await expect(page.getByRole("button", { name: "Agrandir le verso" })).toBeVisible();
  await page.getByRole("button", { name: "Modifier", exact: true }).click();
  await page.getByRole("button", { name: "Supprimer le verso" }).click();
  // Le toast « Annuler » est encore affiché : il ne doit pas recouvrir ce bouton (cas du grand écran).
  await expect(page.getByRole("button", { name: "Annuler la suppression du verso" })).toBeVisible();
  await page.getByRole("button", { name: "Enregistrer", exact: true }).click({ timeout: 3000 });
  await expect(page.getByRole("button", { name: "Agrandir le recto" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Agrandir le verso" })).toHaveCount(0);
  await page.getByRole("button", { name: "Annuler la suppression du verso" }).click();
  await expect(page.getByRole("button", { name: "Agrandir le verso" })).toBeVisible();
});

test("catégories : créer, refuser un doublon, renommer, supprimer puis annuler", async ({ page }) => {
  await page.goto("/documents/categories");
  const champ = page.getByLabel("Nouvelle catégorie");
  await champ.fill("Banque");
  await champ.press("Enter");
  await expect(page.getByRole("link", { name: /catégorie Banque/ })).toBeVisible();
  await expect(champ).toHaveValue("");
  await champ.fill("banque");
  await champ.press("Enter");
  await expect(page.getByRole("alert").filter({ hasText: "existe déjà" })).toBeVisible();
  await page.getByRole("button", { name: "Actions pour « Banque »" }).click();
  await page.getByRole("menuitem", { name: "Modifier" }).click();
  await page.getByLabel("Nouveau nom de la catégorie Banque").fill("Banques");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("link", { name: /catégorie Banques/ })).toBeVisible();
  await page.getByRole("button", { name: "Actions pour « Banques »" }).click();
  await page.getByRole("menuitem", { name: "Supprimer" }).click();
  await expect(page.getByRole("link", { name: /catégorie Banques/ })).toHaveCount(0);
  await page.getByRole("button", { name: /Annuler la suppression/ }).click();
  await expect(page.getByRole("link", { name: /catégorie Banques/ })).toBeVisible();
});
