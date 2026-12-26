// Module Mémo : retrouver une fiche, taper le poids, lire la dose ; révision.
import { test, expect } from "@playwright/test";

const captures = process.env.MEMO_CAPTURES;

test("recherche, calcul de la dose selon le poids, puis révision", async ({ page }) => {
  await page.goto("/memo");
  await page.getByRole("searchbox", { name: "Chercher un mémo" }).fill("parace");
  await page.getByRole("link", { name: /Paracétamol enfant/ }).click();
  await page.getByLabel("Poids (kg)").fill("14");
  await expect(page.getByText("210 mg par prise")).toBeVisible();
  await expect(page.getByText("Sirop 2,4 % : 8,8 mL")).toBeVisible();
  if (captures) await page.screenshot({ path: `${captures}/fiche-${test.info().project.name}.png` });

  await page.goto("/memo/revision");
  await page.getByRole("button", { name: "Voir la réponse" }).click();
  await expect(page.getByRole("button", { name: /Bien/ })).toBeVisible();

  await page.goto("/memo");
  await page.getByRole("button", { name: /Ajouter un mémo/ }).click();
  await page.getByRole("button", { name: "Ajouter une ligne de dose" }).click();
  await expect(page.getByRole("group", { name: "Ligne 1" })).toBeVisible();
  if (captures) await page.screenshot({ path: `${captures}/formulaire-${test.info().project.name}.png` });
});
