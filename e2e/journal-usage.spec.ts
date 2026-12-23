// Journal intime en usage réel : texte du jour, saisie pendant l'envoi, retour arrière, pannes.
import { test, expect, type Page } from "@playwright/test";
import { ecritures, forcerEnLigne, reinitialiserMock, simulerPanne } from "./ecritures";

test.beforeEach(async ({ page }) => {
  await forcerEnLigne(page);
  await reinitialiserMock();
});

const champ = (page: Page) => page.getByRole("textbox", { name: "Ce que tu as en tête" });

async function ajouterNote(page: Page, texte: string) {
  await page.getByRole("button", { name: "Clavier" }).click();
  await champ(page).fill(texte);
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(champ(page)).toHaveValue("");
}
async function ouvrirTexte(page: Page) {
  await page.getByRole("button", { name: "Plus d'actions" }).click();
  await page.getByRole("menuitem", { name: /texte du jour/i }).click();
  await expect(page.getByRole("dialog", { name: "Texte du jour" })).toBeVisible();
}

test("ce qui est tapé pendant l'envoi n'est pas effacé", async ({ page }) => {
  await page.goto("/journal");
  await page.getByRole("button", { name: "Clavier" }).click();
  await champ(page).fill("Première idée");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await champ(page).press("End");
  await champ(page).pressSequentially(" et la suite");
  await expect(page.getByText("Texte ajouté à ta journée")).toBeVisible();
  await expect(champ(page)).toHaveValue("et la suite");
});

test("retour arrière dans le texte du jour : corrections enregistrées, on reste sur le Journal", async ({ page }) => {
  await page.goto("/journal");
  await ajouterNote(page, "Une note");
  await ouvrirTexte(page);
  const zone = page.getByRole("dialog").getByRole("textbox");
  await zone.fill("Texte corrigé");
  await simulerPanne("feuilles_vidage", "PATCH");
  await page.goBack();
  // Panne : la fenêtre reste ouverte avec la correction, un second retour réessaie.
  await expect(page.getByText("Le texte n'a pas pu être enregistré. Réessaie.")).toBeVisible();
  await expect(zone).toHaveValue("Texte corrigé");
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/journal$/);
  expect((await ecritures("feuilles_vidage", "PATCH")).at(-1)).toMatchObject({ transcription: "Texte corrigé" });
});

test("texte supprimé, écran rouvert, note ajoutée : la note n'est pas emportée", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/journal");
  await ajouterNote(page, "Ancien texte");
  await ouvrirTexte(page);
  await page.getByRole("dialog").getByRole("button", { name: "Supprimer le texte" }).click();
  await page.getByRole("link", { name: "Calendrier" }).click();
  await expect(page.getByRole("heading", { name: "Calendrier" })).toBeVisible();
  await page.getByRole("link", { name: "Journal", exact: true }).click();
  await ajouterNote(page, "Nouvelle note");
  await page.waitForTimeout(7000);
  expect((await ecritures("feuilles_vidage", "PATCH")).some((p) => p.transcription === null)).toBe(false);
});
