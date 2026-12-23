// Finitions visuelles transverses que jsdom ne peut pas vérifier : ce qui flotte ne se
// recouvre pas, les derniers choix d'un menu restent atteignables, le texte agrandi tient.
import { test, expect, type Locator } from "@playwright/test";

async function cadre(element: Locator) {
  await expect(element).toBeVisible();
  const boite = await element.boundingBox();
  if (!boite) throw new Error("élément sans cadre");
  return { haut: boite.y, bas: boite.y + boite.height, gauche: boite.x, droite: boite.x + boite.width };
}

test("les boutons « + » restent au-dessus du bandeau de séance", async ({ page }) => {
  await page.addInitScript(() => Object.defineProperty(navigator, "onLine", { get: () => true }));
  await page.goto("/musculation");
  await page.getByRole("button", { name: "Démarrer une séance" }).click();
  await expect(page).toHaveURL(/\/musculation\/seance/);
  await expect(page.getByRole("button", { name: "Terminer", exact: true })).toBeVisible();

  for (const [chemin, bouton] of [
    ["/habitudes", "Ajouter une habitude"],
    ["/agenda", "Ajouter une tâche ou un événement"],
  ] as const) {
    await page.goto(chemin);
    const bandeau = page.getByRole("link", { name: /Retourner à la séance en cours/ });
    await expect(bandeau).toBeVisible();
    const plus = page.locator("button[data-masquer-saisie], [data-masquer-saisie] button").and(page.getByRole("button", { name: bouton }));
    await expect.poll(async () => (await cadre(bandeau)).haut - (await cadre(plus)).bas, { message: chemin }).toBeGreaterThanOrEqual(0);
  }
});

test("menu « … » en bas d'écran : tous ses choix restent atteignables au-dessus de la barre", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 560 });
  await page.goto("/documents/categories");
  const boutons = page.getByRole("main").locator('button[aria-haspopup="menu"]');
  await expect(boutons.first()).toBeVisible();
  await page.getByRole("main").evaluate((main) => (main.scrollTop = main.scrollHeight));
  await boutons.last().click();
  const dernier = page.getByRole("menuitem").last();
  await expect(dernier).toBeVisible();
  const nav = await cadre(page.getByRole("navigation", { name: "Navigation principale" }));
  expect((await cadre(dernier)).bas).toBeLessThanOrEqual(nav.haut);
});

test("Journal en texte agrandi à 360 px : « Transcrire » reste entier à l'écran", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/journal");
  await page.addStyleTag({ content: "html { font-size: 20px !important }" });
  expect((await cadre(page.getByRole("button", { name: "Transcrire" }))).droite).toBeLessThanOrEqual(360);
});

test("chaque page a son titre", async ({ page }) => {
  for (const [chemin, titre] of [
    ["/", "Aujourd'hui · Kilio"],
    ["/taches", "Tâches · Kilio"],
    ["/pharmacie/revision", "Révision · Kilio"],
    ["/pharmacie/huiles-essentielles", "Huiles essentielles · Kilio"],
    ["/officine/00000000-0000-4000-8000-0000000f0002", "Pharmacie des Tilleuls (an 1) · Officine"],
  ] as const) {
    await page.goto(chemin);
    await expect(page).toHaveTitle(titre);
  }
});

test("Bilan en texte agrandi à 360 px : les ronds de la semaine ne se chevauchent pas", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/nutrition/bilan");
  await page.addStyleTag({ content: "html { font-size: 20px !important }" });
  const ronds = page.locator(".grid-cols-7").first().locator("a > span.rounded-full");
  await expect(ronds).toHaveCount(7);
  for (let i = 1; i < 7; i++) {
    expect((await cadre(ronds.nth(i))).gauche).toBeGreaterThanOrEqual((await cadre(ronds.nth(i - 1))).droite);
  }
});
