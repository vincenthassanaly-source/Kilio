// Parcours réels des modules Wishlist, Films, Séries, Collection, Revue et Réglages : saisies limites, pannes
// simulées, retour système, relecture après enregistrement.
import { expect, test, type Page } from "@playwright/test";
import { ecritures, reinitialiserMock, simulerPanneDurable } from "./ecritures";

test.beforeEach(async () => reinitialiserMock());
test.afterEach(async () => reinitialiserMock());

const sansDebordement = async (page: Page) =>
  expect(await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth)).toBeLessThanOrEqual(0);

test("wishlist : ajout, panne, nom très long, modification, suppression annulée", async ({ page }) => {
  await page.goto("/wishlist");
  await expect(page.getByText("Lampe de bureau")).toBeVisible();
  await page.getByRole("button", { name: /Ajouter un article/ }).click();
  const feuille = page.getByRole("dialog");
  await feuille.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(feuille.getByRole("alert")).toHaveText("Le nom est requis.");
  await feuille.getByLabel("Nom", { exact: true }).fill("Anticonstitutionnellement".repeat(4));
  await feuille.getByLabel(/Prix/).fill("abc");
  await feuille.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(feuille.getByRole("alert")).toContainText("prix");
  await feuille.getByLabel(/Prix/).fill("1 200,50");
  await simulerPanneDurable({ tables: ["wishlist_items"] });
  await feuille.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(feuille.getByRole("alert")).toContainText("n'a pas pu être ajouté");
  await simulerPanneDurable();
  await feuille.getByRole("button", { name: "Ajouter", exact: true }).dblclick();
  await expect(feuille).toHaveCount(0);
  await expect(page.getByText("AnticonstitutionnellementAnti")).toHaveCount(1);
  await sansDebordement(page);

  await page.getByRole("button", { name: /Lampe de bureau/ }).click();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/wishlist$/);

  await page.getByRole("button", { name: /Casque audio/ }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByRole("button", { name: /Casque audio, modifier/ })).toHaveCount(0);
  await page.getByRole("button", { name: /Annuler la suppression/ }).click();
  await expect(page.getByRole("button", { name: /Casque audio.*modifier/ })).toBeVisible();
  expect(await ecritures("wishlist_items", "DELETE")).toHaveLength(0);
});

test("films : « Ma liste » coche, retire et annule sans perdre « Vu »", async ({ page }) => {
  await page.goto("/films");
  await page.getByRole("radio", { name: "Ma liste" }).or(page.getByRole("button", { name: "Ma liste" })).first().click();
  await page.getByText(/^Vu · 1$/).click();
  await expect(page.getByText("Film déjà vu")).toBeVisible();
  await page.getByRole("button", { name: "Retirer" }).click();
  await expect(page.getByText("Film déjà vu", { exact: true })).toHaveCount(0);
  await page.getByRole("button", { name: "Annuler" }).click();
  await expect(page.getByText("Film déjà vu", { exact: true })).toBeVisible();
  await page.reload();
  await page.getByRole("radio", { name: "Ma liste" }).or(page.getByRole("button", { name: "Ma liste" })).first().click();
  await expect(page.getByText(/^Vu · 1$/)).toBeVisible();
  await expect(page.getByText(/^À voir · 2$/)).toBeVisible();
});

test("films : recherche, TMDB en panne, pages sans résultat, retour arrière", async ({ page }) => {
  await page.goto("/films");
  const champ = page.getByRole("searchbox");
  await champ.fill("panne " + Date.now());
  await expect(page.getByText(/TMDB ne répond pas/).first()).toBeVisible();
  await champ.fill("rien " + Date.now());
  await expect(page.getByText(/Aucun film ne correspond/)).toBeVisible();
  await champ.fill("dune");
  await page.getByRole("button", { name: "Ajouter « dune 1 » à ma liste" }).click();
  await expect(page.getByRole("button", { name: "Retirer « dune 1 » de ma liste" })).toBeVisible();
  await page.getByRole("link", { name: /dune 2/ }).first().click();
  await expect(page.getByRole("button", { name: "Ajouter à ma liste" })).toBeVisible();
  await sansDebordement(page);
  await page.goBack();
  await expect(champ).toHaveValue("dune");
  await page.getByRole("button", { name: "Sur mes plateformes" }).click();
  await champ.fill("ailleurs");
  await expect(page.getByRole("button", { name: "Continuer la recherche" })).toBeVisible({ timeout: 30_000 });
});

test("séries : fiche introuvable et plateformes enregistrées", async ({ page }) => {
  await page.goto("/series/999999");
  await expect(page.getByText("Introuvable sur TMDB.")).toBeVisible();
  await page.goto("/films/plateformes");
  await page.getByRole("searchbox").fill("arte");
  await page.getByRole("switch", { name: "Arte" }).click();
  await expect.poll(async () => (await ecritures("films_plateformes", "POST")).length).toBe(1);
  await page.reload();
  await expect(page.getByRole("switch", { name: "Arte" })).toBeChecked();
});

test("collection : nom gardé après une panne, doublon refusé, lien vide signalé", async ({ page }) => {
  await page.goto("/collection");
  await page.getByRole("button", { name: /Ajouter une collection/ }).click();
  const nom = page.getByLabel("Nom de la collection");
  await nom.fill("voyage LISBONNE");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(page.getByText(/s'appelle déjà/)).toBeVisible();
  await expect(nom).toHaveValue("voyage LISBONNE");
  await nom.fill("Balcon");
  await page.getByRole("button", { name: "Ajouter", exact: true }).dblclick();
  await expect(page.getByRole("link", { name: /Balcon/ })).toHaveCount(1);
  expect(await ecritures("collections", "POST")).toHaveLength(1);
  await page.getByRole("link", { name: /Balcon/ }).click();
  await page.getByRole("button", { name: "Lien vidéo" }).click();
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(page.getByText("Colle un lien TikTok ou YouTube.")).toBeVisible();
  await page.goBack();
  await expect(page).toHaveURL(/\/collection\/.+/);
  await sansDebordement(page);
});

test("collection : le retour ferme « Réorganiser » sans quitter l'écran", async ({ page }) => {
  await page.goto("/collection");
  await page.getByRole("button", { name: /Réorganiser/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/collection$/);
});

test("revue : chiffres conformes aux données, le retour ferme l'assistant", async ({ page }) => {
  await page.goto("/revue");
  const bilan = page.getByRole("region", { name: /7 derniers jours/ });
  await expect(bilan).toContainText("0tâches terminées");
  await expect(bilan).toContainText("1rendez-vous");
  await expect(bilan).toContainText("0en retard");
  await page.getByRole("button", { name: /Assistant IA/ }).click();
  await page.getByRole("button", { name: /Analyser ma semaine/ }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/revue$/);
  await sansDebordement(page);
});

test("réglages : nettoyage relus après rechargement, délai démesuré refusé", async ({ page }) => {
  await page.goto("/reglages");
  const delai = page.getByLabel(/Supprimer les items/);
  await delai.fill("99999999999");
  await delai.blur();
  await expect(delai).toHaveValue("30");
  await delai.fill("45");
  await delai.blur();
  await expect.poll(async () => (await ecritures("reglages_nettoyage", "PATCH")).length).toBe(1);
  await page.getByRole("switch", { name: /Nettoyage automatique/ }).click();
  await expect.poll(async () => (await ecritures("reglages_nettoyage", "PATCH")).length).toBe(2);
  await page.reload();
  await expect(page.getByRole("switch", { name: /Nettoyage automatique/ })).not.toBeChecked();
  await page.getByRole("switch", { name: /Nettoyage automatique/ }).click();
  await page.getByRole("button", { name: "Activer le nettoyage" }).dblclick();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/\/reglages$/);
  await expect(delai).toHaveValue("45");
  await sansDebordement(page);
});
