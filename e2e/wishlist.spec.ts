import { expect, test, type Page } from "@playwright/test";
import { ecritures, reinitialiserMock } from "./ecritures";

// Wishlist dans un vrai navigateur : ce que jsdom ne voit pas (position des
// boutons au moment du tap, coupure du réseau, photo qui ne charge pas).
const MOCK = process.env.E2E_SUPABASE_URL ?? "http://localhost:54321";

async function semer(...articles: Record<string, unknown>[]) {
  for (const article of articles) {
    await fetch(`${MOCK}/rest/v1/wishlist_items`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ prix_estime: null, image_url: null, etiquettes: [], pour: null, ...article }),
    });
  }
}

const creations = async () => (await ecritures("wishlist_items", "POST")).filter((e) => !("id" in e));

async function ouvrirCreation(page: Page) {
  await page.getByRole("button", { name: /Ajouter un article/ }).click();
  return page.getByRole("dialog", { name: "Nouvel article" });
}

test.beforeEach(reinitialiserMock);

test("créer un article, le retrouver après rechargement, puis le modifier", async ({ page }) => {
  await page.goto("/wishlist");
  await expect(page.getByText("Rien dans ta wishlist")).toBeVisible();
  const feuille = await ouvrirCreation(page);
  await feuille.getByLabel("Nom").fill("Lampe de bureau");
  await feuille.getByLabel(/Prix estimé/).fill("49,90");
  await feuille.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(feuille).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Lampe de bureau.*49,90/ })).toBeVisible();

  await page.reload();
  await page.getByRole("button", { name: /Lampe de bureau/ }).click();
  const modification = page.getByRole("dialog", { name: "Modifier l'article" });
  await modification.getByLabel("Nom").fill("Lampe de chevet");
  await modification.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("button", { name: /Lampe de chevet/ })).toBeVisible();
  await expect(modification).toHaveCount(0);
});

// Quitter le champ ajoutait la pastille pendant l'appui : le bouton descendait
// sous le doigt et le tap était perdu.
test("une étiquette tapée puis un seul tap sur « Ajouter » enregistre l'article avec son étiquette", async ({ page }) => {
  // Hauteur d'un téléphone courant, barre du navigateur affichée : la feuille défile.
  await page.setViewportSize({ width: 390, height: 664 });
  await page.goto("/wishlist");
  const feuille = await ouvrirCreation(page);
  await feuille.getByLabel("Nom").fill("Écharpe");
  await feuille.getByRole("textbox", { name: "Nouvelle étiquette" }).fill("Cadeaux");
  const bouton = feuille.getByRole("button", { name: "Ajouter", exact: true });
  await bouton.scrollIntoViewIfNeeded();
  const boite = (await bouton.boundingBox())!;
  await page.mouse.click(boite.x + boite.width / 2, boite.y + boite.height / 2, { delay: 80 });
  await expect(feuille).toHaveCount(0);
  expect(await creations()).toMatchObject([{ nom: "Écharpe", etiquettes: ["Cadeaux"] }]);
});

test("réseau coupé avant le premier chargement : un message, pas un squelette sans fin", async ({ page, context }) => {
  await semer({ id: "00000000-0000-4000-8000-00000000f001", nom: "Tapis" });
  await page.goto("/plus");
  await page.waitForLoadState("networkidle");
  await context.setOffline(true);
  await page.getByRole("link", { name: "Wishlist" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Wishlist" })).toBeVisible();
  await expect(page.getByText(/Pas de connexion/)).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByRole("button", { name: /Tapis/ })).toBeVisible();
});

test("une photo introuvable laisse place au pictogramme", async ({ page }) => {
  await semer({
    id: "00000000-0000-4000-8000-00000000f002",
    nom: "Tapis",
    image_url: "https://vsmtkopkqasrdnjceegp.supabase.co/storage/v1/object/public/wishlist-images/absente.jpg",
  });
  await page.route("**/_next/image**", (route) => route.fulfill({ status: 404 }));
  await page.goto("/wishlist");
  const ligne = page.getByRole("button", { name: /Tapis/ });
  await expect(ligne).toBeVisible();
  await expect(ligne.locator("svg")).toBeVisible();
  await expect(ligne.locator("img")).toHaveCount(0);
});
