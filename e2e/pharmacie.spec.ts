// Module Pharmacie : révision interrompue par un rechargement, correction et
// suppression d'une notion, fiche d'huile essentielle, bouton Retour.
import { test, expect, type Page } from "@playwright/test";
import { ecritures, reinitialiserMock } from "./ecritures";

test.beforeEach(async ({ page }) => {
  await reinitialiserMock();
  // Réseau privé du rig : le navigateur s'y croit hors ligne et la file ne se rejouerait pas.
  await page.addInitScript(() => Object.defineProperty(navigator, "onLine", { get: () => true }));
});

const LONG = "https://exemple.fr/" + "a".repeat(180);
const sansDebordement = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - document.documentElement.clientWidth)).toBeLessThanOrEqual(0);

test("une note donnée juste avant un rechargement n'est pas perdue", async ({ page }) => {
  await page.goto("/pharmacie/revision");
  await page.getByRole("button", { name: "Voir la réponse" }).click();
  // Écart avec le geste précédent : un double tap est ignoré exprès.
  await page.waitForTimeout(400);
  await page.getByRole("button", { name: /^Bien/ }).click();
  await expect(page.getByText("Carte notée « Bien »")).toBeVisible();
  await page.reload();
  await expect.poll(async () => (await ecritures("pharma_cartes", "PATCH")).length, { timeout: 15_000 }).toBe(1);
});

test("séance complète, puis retour à l'accueil à jour", async ({ page }) => {
  await page.goto("/pharmacie/revision");
  const fin = page.getByText(/Séance terminée/);
  for (let i = 0; i < 10 && !(await fin.isVisible()); i++) {
    await page.getByRole("button", { name: "Voir la réponse" }).click();
    await page.waitForTimeout(400);
    await page.getByRole("button", { name: /^Facile/ }).click();
    await page.waitForTimeout(400);
  }
  await expect(fin).toBeVisible();
  await page.getByRole("link", { name: "Retour à la Pharmacie" }).click();
  await expect(page.getByText("Rien à réviser")).toBeVisible();
});

test("double tap sur « Voir la réponse » : la carte n'est pas notée", async ({ page }) => {
  await page.goto("/pharmacie/revision");
  await page.getByRole("button", { name: "Voir la réponse" }).dblclick();
  await page.waitForTimeout(500);
  await expect(page.getByText(/^Carte notée/)).toHaveCount(0);
  await expect(page.getByRole("list", { name: "Noter la carte" })).toBeVisible();
});

test("notion : saisie vide refusée, texte long sans débordement, suppression annulée", async ({ page }) => {
  await page.goto("/pharmacie/00000000-0000-4000-8000-0000000000a1/00000000-0000-4000-8000-0000000000b2");
  await page.getByRole("button", { name: "Modifier la notion Amoxicilline" }).click();
  const feuille = page.getByRole("dialog");
  await feuille.getByLabel("Titre").fill("   ");
  await feuille.getByRole("button", { name: "Enregistrer" }).click();
  await expect(feuille.getByRole("alert")).toHaveText("Le titre est requis.");
  await feuille.getByLabel("Titre").fill("T".repeat(200));
  await feuille.getByLabel("Contenu").fill(LONG);
  await feuille.getByLabel(/^Tags/).fill("x".repeat(120));
  await feuille.getByRole("button", { name: "Enregistrer" }).dblclick();
  await expect(feuille).toBeHidden();
  expect(await ecritures("pharma_notions", "PATCH")).toHaveLength(1);
  await expect(page.getByText(LONG)).toBeVisible();
  await sansDebordement(page);

  await page.getByRole("button", { name: /^Modifier la notion/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByText(LONG)).toBeHidden();
  await page.getByRole("button", { name: /^Annuler la suppression/ }).click();
  await expect(page.getByText(LONG)).toBeVisible();
});

test("huile : création au double clic sans doublon, champs longs sans débordement", async ({ page }) => {
  await page.goto("/pharmacie/huiles-essentielles");
  await page.getByRole("button", { name: "Ajouter une huile essentielle" }).click();
  const feuille = page.getByRole("dialog");
  await feuille.getByLabel("Nom français *").fill("Ravintsara");
  await feuille.getByLabel("Nom latin").fill("C".repeat(90));
  await feuille.getByLabel("Indications", { exact: true }).fill("rhume, " + "g".repeat(90));
  await feuille.getByLabel("Sources").fill(LONG);
  await feuille.getByRole("button", { name: "Ajouter l'huile" }).dblclick();
  await expect(page.getByRole("heading", { name: "Ravintsara", level: 1 })).toBeVisible();
  expect(await ecritures("pharma_he_huiles", "POST")).toHaveLength(1);
  await sansDebordement(page);
  // Un texte trop large est aussi rogné par <main>, sans élargir le document.
  expect(await page.locator("main").evaluate((m) => m.scrollWidth - m.clientWidth)).toBeLessThanOrEqual(0);
});

test("notion refermée en touchant à côté : la saisie est reprise à la réouverture", async ({ page }) => {
  await page.goto("/pharmacie/00000000-0000-4000-8000-0000000000a1/00000000-0000-4000-8000-0000000000b2");
  await page.getByRole("button", { name: /^Modifier la notion/ }).first().click();
  const feuille = page.getByRole("dialog");
  await feuille.getByLabel("Contenu").fill("saisie longue pas encore enregistrée");
  await page.mouse.click(5, 5);
  await expect(feuille).toBeHidden();
  await expect(page.getByText("Saisie gardée : rouvre la fiche pour la reprendre.")).toBeVisible();
  expect(await ecritures("pharma_notions", "PATCH")).toHaveLength(0);

  await page.getByRole("button", { name: /^Modifier la notion/ }).first().click();
  await expect(feuille.getByLabel("Contenu")).toHaveValue("saisie longue pas encore enregistrée");
  await expect(feuille.getByText("Ta saisie non enregistrée a été reprise.")).toBeVisible();
  await feuille.getByRole("button", { name: "Repartir de la notion" }).click();
  await expect(feuille.getByLabel("Contenu")).not.toHaveValue("saisie longue pas encore enregistrée");
});

test("réseau coupé en cours d'utilisation : les huiles déjà lues restent consultables, datées", async ({ page }) => {
  // Première lecture : dépose la copie locale. Rechargement : vide la mémoire de l'app, garde la copie.
  await page.goto("/pharmacie/huiles-essentielles");
  const fiches = page.locator('main a[href*="/huiles-essentielles/"]');
  await expect(fiches.first()).toBeVisible();
  await expect
    .poll(() => page.evaluate(async () => (await indexedDB.databases()).length), { timeout: 10_000 })
    .toBeGreaterThan(0);
  await page.waitForTimeout(1000);
  await page.goto("/pharmacie");
  await expect(page.getByRole("searchbox")).toBeVisible();

  await page.route("**/*", (r) => (r.request().method() === "POST" ? r.abort() : r.continue()));
  await page.evaluate(() => window.dispatchEvent(new Event("offline")));
  await page.getByRole("link", { name: "Huiles essentielles" }).click();
  await expect(page.getByText(/^Actualisation impossible : données du /)).toBeVisible({ timeout: 15_000 });
  await expect(fiches.first()).toBeVisible();
});
