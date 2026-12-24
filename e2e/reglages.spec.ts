// Réglages : rien ne se perd (heure choisie puis page quittée, gestes rapprochés dont
// le premier échoue) et le dialogue du nettoyage ne fait pas quitter l'écran.
import { test, expect, type Page } from "@playwright/test";
import { ecritures, reinitialiserMock } from "./ecritures";

test.describe.configure({ mode: "serial" });

test.beforeEach(async ({ page }) => {
  await reinitialiserMock();
  // Sans abonnement push, les rappels sont grisés : on en simule un.
  // (`grantPermissions` ne suffit pas : Chromium sans écran répond toujours « denied ».)
  await page.addInitScript(() => {
    Object.defineProperty(Notification, "permission", { get: () => "granted" });
    PushManager.prototype.getSubscription = async () => ({ endpoint: "https://push.example.com/e2e", toJSON: () => ({}) }) as never;
  });
});

const briefing = (page: Page) => page.getByRole("switch", { name: "Briefing du matin" });

async function ouvrir(page: Page) {
  await page.goto("/plus");
  await page.locator('a[href="/reglages"]').first().click();
  await expect(briefing(page)).toBeEnabled();
}

test("une heure choisie puis la page quittée par Retour est enregistrée", async ({ page }) => {
  await ouvrir(page);
  await briefing(page).click();
  await page.getByLabel("Heure d'envoi").fill("09:15");
  await page.goBack();
  await expect(page).toHaveURL(/\/plus/);
  await expect.poll(async () => (await ecritures("reglages_briefing", "PATCH")).at(-1)).toMatchObject({ actif: true, heure: "09:15" });
});

test("deux gestes rapprochés, le premier échoue : l'écran et la base finissent d'accord", async ({ page }) => {
  await ouvrir(page);
  let premier = true;
  await page.route("**/reglages", async (route) => {
    if (route.request().method() !== "POST" || !premier) return route.continue();
    premier = false;
    await new Promise((r) => setTimeout(r, 600));
    await route.abort();
  });
  const revue = page.getByRole("switch", { name: "Rappel de la revue hebdomadaire" });
  await revue.click();
  await page.getByLabel("Jour et heure").selectOption("3");
  await expect.poll(async () => (await ecritures("reglages_briefing", "PATCH")).at(-1)).toMatchObject({ revue_actif: true, revue_jour: 3 });
  await expect(revue).toHaveAttribute("aria-checked", "true");
  await expect(page.getByLabel("Jour et heure")).toHaveValue("3");
});

test("double tap sur « Activer le nettoyage » : on reste dans Réglages", async ({ page }) => {
  await ouvrir(page);
  const nettoyage = page.getByRole("switch", { name: /Nettoyage automatique/ });
  await nettoyage.click();
  await expect(nettoyage).toHaveAttribute("aria-checked", "false");
  await nettoyage.click();
  await page.getByRole("button", { name: "Activer le nettoyage" }).dblclick();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(nettoyage).toHaveAttribute("aria-checked", "true");
  await page.waitForTimeout(500);
  await expect(page).toHaveURL(/\/reglages/);
});
