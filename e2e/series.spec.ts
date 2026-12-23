// Séries : les écrans propres à /series (le reste est partagé avec /films).
import { test, expect } from "@playwright/test";
import { instant } from "@next/playwright";

test("fiche : le retour vers les séries est dans la coquille instantanée", async ({ page, baseURL }) => {
  await instant(
    page,
    async () => {
      await page.goto("/series/1396");
      await expect(page.getByRole("link", { name: "Retour vers Séries", exact: true })).toBeVisible();
      await expect(page.getByRole("navigation").getByRole("link", { name: "Plus", exact: true })).toBeVisible();
    },
    { baseURL }
  );
});

test("adresse invalide : « Série introuvable » dans le module, avec retour", async ({ page }) => {
  await page.goto("/series/abc");
  await expect(page.getByRole("heading", { level: 1, name: "Série introuvable" })).toBeVisible();
  await expect(page.getByRole("navigation").getByRole("link", { name: "Plus", exact: true })).toBeVisible();
  await page.getByRole("link", { name: "Retour vers Séries", exact: true }).click();
  await expect(page).toHaveURL(/\/series$/);
  await expect(page.getByRole("link", { name: "Séries", exact: true })).toHaveAttribute("aria-current", "page");
});
