// Photos de l'accueil : bouton de la barre « Ajoute… », carte dans « À classer »,
// « Garder la photo » et hors ligne. Le rig n'a pas de clé Gemini : la lecture d'une photo
// envoyée échoue toujours, les suggestions viennent de captures déposées dans le faux Supabase.
import { test, expect, type Page } from "@playwright/test";
import sharp from "sharp";
import { ecritures, reinitialiserMock } from "./ecritures";

test.describe.configure({ mode: "serial" });

const MOCK = process.env.E2E_SUPABASE_URL ?? "http://localhost:54321";
const ID = "0ca90000-0000-4000-8000-0000000000a1";
const P = "0ca90000-0000-4000-8000-0000000000a2";
const FICHIER = `captures-photos/${ID}.jpg`;

const affiche = () =>
  sharp(
    Buffer.from(
      '<svg xmlns="http://www.w3.org/2000/svg" width="900" height="1200"><rect width="900" height="1200" fill="#7a1f2b"/><text x="450" y="420" font-size="110" fill="#fff" text-anchor="middle">Concert</text><text x="450" y="560" font-size="80" fill="#f3d9a4" text-anchor="middle">7 janvier 20 h</text></svg>'
    )
  )
    .jpeg()
    .toBuffer();
const stockage = async (): Promise<string[]> => (await fetch(`${MOCK}/__stockage`)).json();
const photosStockees = async () => (await stockage()).filter((f) => f.startsWith("captures-photos/"));

async function deposer(avecSuggestion: boolean) {
  await fetch(`${MOCK}/storage/v1/object/${FICHIER}`, { method: "POST", headers: { "content-type": "image/jpeg" }, body: new Uint8Array(await affiche()) });
  const element = {
    cle: "e0", type: "evenement", titre: "Concert de Noël", date: "2027-01-07", heure: "20:00", heureProposee: false, touteLaJournee: false, dureeMinutes: 60,
    listeId: "", listeDeduite: false, tagIds: [], nouveauxTags: [], sousTaches: [], rappelMinutes: null, rappelOrigine: null, frequence: "", finRecurrence: "",
    notes: "Salle Pleyel, 25 €", articles: [],
  };
  await fetch(`${MOCK}/rest/v1/captures`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      id: ID,
      texte: "Affiche du concert de Noël",
      etat_analyse: "analysee",
      photo_path: `${ID}.jpg`,
      propositions: avecSuggestion ? [{ id: P, element, classement: null }] : [],
    }),
  });
}

async function prendrePhoto(page: Page) {
  await page.getByRole("button", { name: "Ajouter une photo" }).click();
  await page.getByLabel("Galerie").setInputFiles({ name: "affiche.jpg", mimeType: "image/jpeg", buffer: await affiche() });
}
const vignette = (page: Page) => page.getByRole("button", { name: /^Agrandir la photo/ });
const chargee = (page: Page) => expect.poll(() => vignette(page).locator("img").evaluate((i: HTMLImageElement) => i.naturalWidth)).toBeGreaterThan(0);

test.beforeEach(reinitialiserMock);

test("la barre tient à 360 px, bouton photo compris", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto("/");
  await page.getByRole("button", { name: "Ajouter une photo" }).click();
  await expect(page.getByText("Prendre une photo")).toBeVisible();
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(360);
  await page.screenshot({ path: test.info().outputPath("barre-360.png") });
  await page.getByPlaceholder(/Ajoute…/).fill("acheter du lait");
  await expect(page.getByRole("button", { name: "Ajouter une photo" })).toHaveCount(0);
  await page.screenshot({ path: test.info().outputPath("barre-360-texte.png") });
});

test("suggestion validée puis annulée : la photo est toujours là", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await deposer(true);
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "À classer (1)" })).toBeVisible();
  await chargee(page);
  await page.screenshot({ path: test.info().outputPath("carte-photo.png") });
  await vignette(page).click();
  await expect(page.getByRole("dialog", { name: "Photo agrandie" })).toBeVisible();
  await page.waitForTimeout(500); // fondu
  await page.screenshot({ path: test.info().outputPath("agrandie.png") });
  await page.getByRole("dialog").getByRole("button", { name: "Fermer" }).click();

  expect(await ecritures("evenements", "POST")).toHaveLength(0);
  await page.getByRole("button", { name: "Valider « Concert de Noël »" }).click();
  await expect(page.getByRole("heading", { name: /À classer/ })).toHaveCount(0);
  await expect.poll(async () => (await ecritures("evenements", "POST")).length).toBe(1);
  await page.getByRole("button", { name: /^Annuler le classement/ }).click();
  await expect(vignette(page)).toBeVisible();
  await chargee(page);
  expect(await stockage()).toContain(FICHIER);
});

test("rien à classer : gardée dans Documents, puis annulée, puis supprimée du stockage", async ({ page }) => {
  await deposer(false);
  await page.goto("/");
  await expect(page.getByText("Pas de suggestion pour cette photo.")).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("rien-trouve.png") });

  await page.getByRole("button", { name: "Classer « Affiche du concert de Noël »" }).click();
  await expect(page.getByRole("dialog").getByLabel("Titre")).toBeVisible();
  await page.waitForTimeout(400);
  await page.screenshot({ path: test.info().outputPath("classer-a-la-main.png") });
  await page.getByRole("dialog").getByRole("button", { name: "Fermer" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);

  await page.getByRole("button", { name: /^Garder la photo/ }).click();
  await expect(page.getByRole("dialog").getByRole("button", { name: "Documents, à trier" })).toBeVisible();
  await expect(page.getByRole("dialog").getByText("Chargement…")).toHaveCount(0);
  await expect(page.getByRole("dialog").getByRole("alert")).toHaveCount(0);
  await page.waitForTimeout(400);
  await page.screenshot({ path: test.info().outputPath("garder.png") });
  await page.getByRole("dialog").getByRole("button", { name: "Documents, à trier" }).click();
  await expect(page.getByText("Photo gardée dans Documents")).toBeVisible();
  await expect(page.getByRole("heading", { name: /À classer/ })).toHaveCount(0);
  expect(await ecritures("documents", "POST")).toMatchObject([{ id: ID, nom: "Affiche du concert de Noël", en_vrac: true }]);
  expect(await ecritures("document_fichiers", "POST")).toHaveLength(1);

  await page.getByRole("button", { name: /^Annuler et retirer/ }).click();
  await expect(vignette(page)).toBeVisible();
  expect(await ecritures("documents", "DELETE")).toHaveLength(1);
  expect(await stockage()).toEqual([FICHIER]);

  await page.getByRole("button", { name: "Supprimer « Affiche du concert de Noël »" }).click();
  await expect(page.getByRole("heading", { name: /À classer/ })).toHaveCount(0);
  await expect.poll(stockage, { timeout: 15_000 }).toEqual([]);
});

test("photo prise en ligne : une capture, une photo, lue puis classable à la main", async ({ page }) => {
  await page.goto("/");
  test.skip(!(await page.evaluate(() => navigator.onLine)), "Chromium se croit hors ligne (pile isolée).");
  await prendrePhoto(page);
  await expect(page.getByText(/^Pas de suggestion/)).toBeVisible({ timeout: 20_000 });
  await chargee(page);
  await page.screenshot({ path: test.info().outputPath("sans-gemini.png") });
  expect(await photosStockees()).toHaveLength(1);
  expect(await ecritures("captures", "POST")).toHaveLength(1);
});

test("hors ligne : gardée après fermeture, envoyée une seule fois au retour du réseau", async ({ page, context }) => {
  await page.goto("/");
  test.skip(!(await page.evaluate(() => navigator.onLine)), "Chromium se croit hors ligne (pile isolée).");
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.reload();
  await page.waitForLoadState("networkidle");
  await context.setOffline(true);
  await prendrePhoto(page);
  await expect(page.getByText(/Gardée sur ce téléphone/)).toBeVisible();
  await chargee(page);
  await page.screenshot({ path: test.info().outputPath("photo-hors-ligne.png") });
  await page.reload();
  await expect(page.getByText(/Gardée sur ce téléphone/)).toBeVisible();
  await chargee(page);
  expect(await photosStockees()).toHaveLength(0);
  await context.setOffline(false);
  await expect.poll(photosStockees, { timeout: 20_000 }).toHaveLength(1);
  // Reçue par le serveur : la carte locale a cédé la place à la capture.
  await expect(page.getByRole("button", { name: /^Garder la photo/ })).toBeVisible();
  await expect(page.getByRole("heading", { name: "À classer (1)" })).toBeVisible();
  await chargee(page);
  expect(await photosStockees()).toHaveLength(1);
  expect(await ecritures("captures", "POST")).toHaveLength(1);
});
