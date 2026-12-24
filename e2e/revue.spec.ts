// Module Revue : la fenêtre de l'assistant IA se ferme avec Retour, sans quitter
// l'écran. Gemini n'est pas joignable dans le banc : seule la fenêtre est
// vérifiée, pas la réponse.
import { test, expect } from "@playwright/test";
import { reinitialiserMock } from "./ecritures";

test.beforeEach(async () => {
  await reinitialiserMock();
});

test("Retour ferme l'assistant IA et reste sur la Revue", async ({ page }) => {
  await page.goto("/");
  await page.goto("/revue");
  await expect(page.getByRole("heading", { name: "3. Les 7 prochains jours" })).toBeVisible();

  const menu = page.getByRole("button", { name: /Assistant IA/ });
  await menu.click();
  await page.getByRole("button", { name: /Résumer les 7 prochains jours/ }).click();
  await expect(page.getByRole("dialog", { name: "Les 7 prochains jours" })).toBeVisible();

  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/revue$/);
  await expect(menu).toBeFocused();
});
