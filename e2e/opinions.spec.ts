// Module Opinions : saisie rapide, éditeur d'idée quitté avec le bouton Retour,
// formulaires de partis.
import { test, expect } from "@playwright/test";
import { ecritures, reinitialiserMock } from "./ecritures";

test.beforeEach(async () => {
  await reinitialiserMock();
});

test("ajout rapide au double clic : une seule idée", async ({ page }) => {
  await page.goto("/opinions");
  await page.getByLabel("Nouvelle idée").fill("Une idée " + "longue".repeat(30));
  await page.getByRole("button", { name: "Ajouter", exact: true }).dblclick();
  await expect(page.getByText("Idée ajoutée aux brouillons")).toBeVisible();
  expect(await ecritures("opinions_idees", "POST")).toHaveLength(1);
  expect(await page.locator("main").evaluate((m) => m.scrollWidth - m.clientWidth)).toBeLessThanOrEqual(0);
});

test("éditeur : le bouton Retour demande avant de perdre une saisie", async ({ page }) => {
  await page.goto("/opinions");
  await page.getByRole("link", { name: /Taxer moins le travail/ }).click();
  const pour = page.getByLabel("Pour");
  await pour.fill("Un argument pas encore enregistré");
  for (let i = 0; i < 2; i++) {
    await page.goBack();
    const question = page.getByRole("dialog");
    await expect(question).toContainText("Quitter sans enregistrer ?");
    await question.getByRole("button", { name: "Garder" }).click();
    await expect(question).toBeHidden();
    await expect(pour).toHaveValue("Un argument pas encore enregistré");
  }
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Idée enregistrée")).toBeVisible();
  await page.goBack();
  await expect(page.getByLabel("Nouvelle idée")).toBeVisible();
});

test("parti : le bouton Retour ferme le formulaire sans quitter Opinions", async ({ page }) => {
  await page.goto("/plus");
  await page.goto("/opinions?onglet=partis");
  await page.getByRole("button", { name: /Ajouter un parti/ }).click();
  await expect(page.getByRole("dialog", { name: "Nouveau parti" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toBeHidden();
  await expect(page.getByRole("heading", { name: "Les partis", exact: true })).toBeVisible();
});

test("proposition : lu, favori, modification et suppression annulée", async ({ page }) => {
  await page.goto("/opinions?onglet=partis");
  await page.getByRole("button", { name: /^PE/ }).click();
  await page.getByRole("checkbox", { name: "Lu" }).first().click();
  await expect(page.getByRole("checkbox", { name: "Lu" }).first()).toBeChecked();
  await page.getByRole("button", { name: "Mettre en favori" }).first().click();
  await expect.poll(async () => (await ecritures("opinions_propositions", "PATCH")).length).toBe(2);
  await page.getByRole("button", { name: "Actions de la proposition" }).first().click();
  await page.getByRole("menuitem", { name: "Modifier la proposition" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Supprimer la proposition" }).click();
  await expect(page.getByText("Ses positions (1 proposition)")).toBeVisible();
  await page.getByRole("button", { name: "Annuler la suppression de la proposition" }).click();
  await expect(page.getByText("Ses positions (2 propositions)")).toBeVisible();
});

test("éditeur : une saisie laissée par la barre du bas est reprise au retour", async ({ page }) => {
  await page.goto("/opinions");
  await page.getByRole("link", { name: /Taxer moins le travail/ }).click();
  await page.getByLabel("Pour").fill("Un argument pas encore enregistré");
  // La barre du bas est masquée tant qu'un champ a le focus (clavier ouvert).
  await page.getByLabel("Pour").blur();
  await page.getByRole("link", { name: "Aujourd'hui" }).first().click();
  await page.waitForURL((url) => url.pathname === "/");
  await page.getByRole("link", { name: "Plus", exact: true }).first().click();
  await page.getByRole("link", { name: /Opinions/ }).first().click();
  await page.getByRole("link", { name: /Taxer moins le travail/ }).click();
  await expect(page.getByLabel("Pour")).toHaveValue("Un argument pas encore enregistré");
});

test("éditeur : « Quitter sans enregistrer » abandonne vraiment la saisie", async ({ page }) => {
  await page.goto("/opinions");
  const lien = page.getByRole("link", { name: /Taxer moins le travail/ });
  for (const parLien of [true, false]) {
    await lien.click();
    await expect(page.getByLabel("Pour")).toHaveValue("");
    await page.getByLabel("Pour").fill("Un argument à oublier");
    if (parLien) await page.getByRole("link", { name: "Retour vers Opinions" }).click();
    else await page.goBack();
    await page.getByRole("button", { name: "Quitter sans enregistrer" }).click();
    await expect(page.getByLabel("Nouvelle idée")).toBeVisible();
  }
  await lien.click();
  await expect(page.getByLabel("Pour")).toHaveValue("");
});
