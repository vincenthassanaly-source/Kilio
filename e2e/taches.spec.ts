// Module Tâches : créer, cocher, supprimer (avec « Annuler ») et filtrer depuis
// /taches. On vérifie à la fois l'écran et les écritures reçues par la base
// (e2e/mock-supabase.mjs).
//
// Isolation : le cache serveur des tâches (60 s de fraîcheur) survit à la remise
// à zéro du faux Supabase, y compris d'un projet (bureau/mobile) à l'autre. Chaque
// test crée donc SA tâche, sous un nom unique, et n'affirme rien sur la liste
// entière.
import { test, expect, type Page } from "@playwright/test";
import { ecritures, reinitialiserMock } from "./ecritures";

test.describe.configure({ mode: "serial" });

test.beforeEach(async () => {
  await reinitialiserMock();
});

/** Nom unique par projet : un résidu du cache d'un autre projet ne gêne pas. */
const nom = (base: string) => `${base} ${test.info().project.name}`;

const ligne = (page: Page, titre: string) => page.getByRole("listitem").filter({ hasText: titre });

async function creerTache(page: Page, titre: string) {
  await page.goto("/taches");
  await page.getByRole("button", { name: "Ajouter une tâche", exact: true }).click();
  await page.getByRole("textbox", { name: "Titre" }).fill(titre);
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(ligne(page, titre)).toBeVisible();
}

test("crée une tâche depuis le formulaire", async ({ page }) => {
  const titre = nom("Appeler le plombier");
  await creerTache(page, titre);

  await expect
    .poll(async () => (await ecritures("taches", "POST")).some((t) => t.titre === titre && t.liste_id !== undefined))
    .toBe(true);
});

test("le formulaire de création n'enregistre rien sans titre", async ({ page }) => {
  await page.goto("/taches");
  await page.getByRole("button", { name: "Ajouter une tâche", exact: true }).click();
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();

  // Le titre est requis : le formulaire reste ouvert, un message en français
  // s'affiche (pas la bulle native) et rien n'est envoyé.
  await expect(page.getByRole("textbox", { name: "Titre" })).toBeVisible();
  await expect(page.getByRole("alert").filter({ hasText: "Donne un titre à la tâche." })).toBeVisible();
  expect(await ecritures("taches", "POST")).toHaveLength(0);
});

test("fermer la feuille sans créer n'enregistre rien", async ({ page }) => {
  const titre = nom("Brouillon abandonné");
  await page.goto("/taches");
  await page.getByRole("button", { name: "Ajouter une tâche", exact: true }).click();
  await page.getByRole("textbox", { name: "Titre" }).fill(titre);
  // Le formulaire s'ouvre dans la feuille du « + » : on la ferme par « Fermer ».
  await page.getByRole("button", { name: "Fermer", exact: true }).click();

  await expect(page.getByRole("textbox", { name: "Titre" })).toHaveCount(0);
  await expect(ligne(page, titre)).toHaveCount(0);
  expect(await ecritures("taches", "POST")).toHaveLength(0);
});

test("coche une tâche : l'état est enregistré", async ({ page }) => {
  const titre = nom("Relire le contrat");
  await creerTache(page, titre);
  // Attend que la tâche soit enregistrée avant de la cocher.
  await expect.poll(async () => (await ecritures("taches", "POST")).length).toBe(1);

  await ligne(page, titre).getByRole("button", { name: `Marquer « ${titre} » comme fait` }).click();

  await expect
    .poll(async () => (await ecritures("taches", "PATCH")).some((t) => t.fait === true))
    .toBe(true);
});

test("supprime une tâche, puis « Annuler » la rétablit sans l'effacer de la base", async ({ page }) => {
  const titre = nom("Ranger le garage");
  await creerTache(page, titre);

  await ligne(page, titre).getByRole("button", { name: new RegExp(`${titre}\\s*\\(modifier\\)`) }).click();
  await page.getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByText(`« ${titre} » supprimée`)).toBeVisible();
  await expect(ligne(page, titre)).toHaveCount(0);

  await page.getByRole("button", { name: `Annuler la suppression de « ${titre} »` }).click();
  await expect(ligne(page, titre)).toBeVisible();
  expect(await ecritures("taches", "DELETE")).toHaveLength(0);
});

test("filtre les tâches avec la recherche", async ({ page }) => {
  const rapport = nom("Rapport trimestriel");
  const train = nom("Réserver le train");
  await creerTache(page, rapport);
  await creerTache(page, train);

  const recherche = page.getByRole("textbox", { name: "Rechercher une tâche" });
  await recherche.fill("train");
  await expect(ligne(page, train)).toBeVisible();
  await expect(ligne(page, rapport)).toHaveCount(0);

  await recherche.fill("");
  await expect(ligne(page, rapport)).toBeVisible();
});

test("un titre très long est tronqué dans la liste, en entier à l'édition", async ({ page }) => {
  const titre = nom(`Long ${"mot ".repeat(120)}`).trim();
  await creerTache(page, titre);

  const bouton = ligne(page, titre).getByRole("button", { name: /\(modifier\)/ });
  const hauteur = await bouton.evaluate((el) => el.getBoundingClientRect().height);
  const ligneHauteur = await bouton.evaluate((el) => parseFloat(getComputedStyle(el).lineHeight));
  expect(hauteur).toBeLessThanOrEqual(ligneHauteur * 3 + 2);
});

test("l'éditeur en ligne garde « Enregistrer », « Annuler » et « Supprimer » au-dessus de la barre du bas et du « + »", async ({ page }) => {
  const titre = nom("Tâche à éditer");
  await creerTache(page, titre);

  await ligne(page, titre).getByRole("button", { name: /\(modifier\)/ }).click();
  const editeur = page.getByRole("listitem").filter({ has: page.getByRole("textbox", { name: "Titre" }) });
  await expect(editeur).toBeVisible();

  // La barre du bas et le « + » sont fixes : aucune action de l'éditeur ne doit passer dessous
  // (le défilement qui les ramène à l'écran est animé : on attend qu'il se pose).
  const barre = await page.getByRole("navigation").first().evaluate((el) => el.getBoundingClientRect().top);
  const fab = await page.getByRole("button", { name: "Ajouter une tâche", exact: true }).evaluate((el) => el.getBoundingClientRect().top);
  const haut = Math.min(barre, fab);
  for (const nomBouton of ["Enregistrer", "Annuler", "Supprimer"]) {
    const bouton = editeur.getByRole("button", { name: nomBouton, exact: true });
    await expect(bouton).toBeVisible();
    await expect
      .poll(async () => {
        const boite = await bouton.boundingBox();
        return boite ? boite.y + boite.height : Infinity;
      })
      .toBeLessThanOrEqual(haut);
  }
});

test("changer d'onglet pendant une édition mène à la page demandée", async ({ page }) => {
  const titre = nom("Onglet pendant édition");
  await creerTache(page, titre);
  await ligne(page, titre).getByRole("button", { name: /\(modifier\)/ }).click();
  await expect(page.getByRole("button", { name: "Enregistrer" })).toBeVisible();
  await page.locator('a[href="/notes"]:visible').first().click();
  await expect(page).toHaveURL(/\/notes$/);
  // Le retour fantôme arrivait juste après la navigation.
  await page.waitForTimeout(800);
  await expect(page).toHaveURL(/\/notes$/);
});
