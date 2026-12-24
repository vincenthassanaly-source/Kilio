// Module Collection : photos envoyées sans perte ni doublon malgré le réseau,
// création d'une collection, suppression et accès sans réseau. Le faux Supabase
// garde les chemins envoyés au stockage, pas leur contenu.
import { test, expect, type Page } from "@playwright/test";
import { ecritures, reinitialiserMock } from "./ecritures";

test.describe.configure({ mode: "serial" });

test.beforeEach(async () => {
  await reinitialiserMock();
});

const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
  "base64"
);
const photo = (name: string) => ({ name, mimeType: "image/png", buffer: PNG });
const MOCK = process.env.E2E_SUPABASE_URL ?? "http://localhost:54321";
const DETAIL = "/collection/00000000-0000-4000-8000-000000001001";

/** L'écran seul : pendant le streaming, Next garde une copie cachée du contenu hors de `main`. */
const ecran = (page: Page) => page.getByRole("main");
const tuiles = (page: Page) => page.getByRole("button", { name: /^Agrandir la photo/ });

/** Le serveur traite la première écriture, mais le téléphone n'en reçoit jamais la réponse. */
async function perdrePremiereReponse(page: Page, motif: string) {
  let perdues = 0;
  await page.route(motif, async (route) => {
    if (route.request().method() !== "POST" || perdues > 0) return route.fallback();
    perdues += 1;
    await route.fetch();
    await route.abort("connectionreset");
  });
}

test("photos : réponse perdue puis « Réessayer », rien en double", async ({ page }) => {
  await page.goto(DETAIL);
  await expect(ecran(page).getByText("Aucun élément pour l'instant")).toBeVisible();
  await perdrePremiereReponse(page, "**/collection/*");
  await ecran(page).getByLabel("Galerie").setInputFiles([photo("a.png"), photo("b.png")]);
  await expect(ecran(page).getByText(/2 photos n'ont pas été envoyées/)).toBeVisible();
  await page.getByRole("button", { name: "Réessayer l'envoi (2)" }).click();
  await expect(page.getByRole("button", { name: /Réessayer/ })).toHaveCount(0);
  await expect(tuiles(page)).toHaveCount(2);
  // Deux lignes en tout (une par photo), pas quatre.
  expect(await ecritures("collection_items", "POST")).toHaveLength(2);
  expect(await (await fetch(`${MOCK}/__stockage`)).json()).toHaveLength(2);
});

test("une photo illisible ne bloque pas les autres", async ({ page }) => {
  await page.goto(DETAIL);
  await ecran(page).getByLabel("Galerie").setInputFiles([
    { name: "x.heic", mimeType: "image/heic", buffer: Buffer.from("illisible") },
    photo("b.png"),
  ]);
  await expect(ecran(page).getByText("1 photo n'a pas été envoyée.")).toBeVisible();
  await expect(tuiles(page)).toHaveCount(1);
  await page.getByRole("button", { name: "Abandonner" }).click();
  await expect(ecran(page).getByText("1 photo n'a pas été envoyée.")).toHaveCount(0);
});

test("on peut quitter l'écran pendant un envoi", async ({ page }) => {
  await page.goto(DETAIL);
  let liberer = () => {};
  const attente = new Promise<void>((r) => (liberer = r));
  await page.route("**/collection/*", async (route) => {
    if (route.request().method() === "POST") await attente;
    await route.fallback();
  });
  await ecran(page).getByLabel("Galerie").setInputFiles(photo("a.png"));
  await expect(ecran(page).getByText("Envoi…").first()).toBeVisible();
  await page.getByRole("link", { name: "Retour vers Collection" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Collection" })).toBeVisible();
  liberer();
  await expect.poll(async () => (await ecritures("collection_items", "POST")).length).toBe(1);
});

test("création : coupure réseau, le nom reste et une seule collection est créée", async ({ page }) => {
  await page.goto("/collection");
  await page.getByRole("button", { name: /Ajouter une collection/ }).click();
  await ecran(page).getByLabel("Nom de la collection").fill("Recettes");
  await perdrePremiereReponse(page, "**/collection");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(ecran(page).getByText(/Pas de connexion|n'a pas pu être créée/)).toBeVisible();
  await expect(ecran(page).getByLabel("Nom de la collection")).toHaveValue("Recettes");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(ecran(page).getByLabel("Nom de la collection")).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole("listitem").filter({ hasText: "Recettes" })).toHaveCount(1);
});

test("renommer puis supprimer une photo : nom à jour, fichier retiré après le délai", async ({ page }) => {
  await page.goto(DETAIL);
  await page.getByRole("button", { name: "Renommer" }).click();
  await ecran(page).getByLabel("Nom de la collection").fill("Lisbonne 2027");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Lisbonne 2027" })).toBeVisible();
  await expect(page.getByRole("button", { name: "Renommer" })).toBeFocused();

  await ecran(page).getByLabel("Galerie").setInputFiles(photo("a.png"));
  await expect(tuiles(page)).toHaveCount(1);
  await page.getByRole("button", { name: /^Supprimer la photo/ }).click();
  await expect(tuiles(page)).toHaveCount(0);
  await expect.poll(async () => (await fetch(`${MOCK}/__stockage`)).json(), { timeout: 12_000 }).toHaveLength(0);
});

test("partage : une coupure garde le choix, puis tout est rangé une seule fois", async ({ page }) => {
  const video = new URLSearchParams({ video_url: "https://www.youtube.com/watch?v=dQw4w9WgXcQ", video_type: "youtube", video_titre: "Clip" });
  await page.goto(`/collection/partage/choisir?${video}`);
  await ecran(page).getByLabel("Nouvelle collection").fill("Musique");
  // La suggestion de Gemini est aussi un POST : seul l'envoi du formulaire doit se perdre.
  await expect(ecran(page).getByText("Gemini cherche la meilleure collection…")).toHaveCount(0);
  await perdrePremiereReponse(page, "**/collection/partage/choisir**");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(ecran(page).getByText(/Pas de connexion|L'ajout a échoué/)).toBeVisible();
  await expect(ecran(page).getByLabel("Nouvelle collection")).toHaveValue("Musique");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(page.getByRole("heading", { level: 1, name: "Musique" })).toBeVisible();
  await expect(page.getByRole("button", { name: /^Lire la vidéo YouTube/ })).toHaveCount(1);
});
