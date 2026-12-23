// Carnet d'adresses : ajout, modification, suppression, recherche et cas limites.
import { test, expect, type Page } from "@playwright/test";
import { ecritures, forcerEnLigne, marteler, reinitialiserMock, simulerPanne } from "./ecritures";

test.beforeEach(async ({ page }) => {
  await forcerEnLigne(page);
  await reinitialiserMock();
});

async function ouvrir(page: Page) {
  await page.goto("/carnet-adresses");
  await expect(page.getByRole("button", { name: "Modifier Marie Durand" })).toBeVisible();
}

test("ajoute un contact, une seule fois malgré un double tap", async ({ page }) => {
  await ouvrir(page);
  await page.getByRole("button", { name: /Ajouter un contact/ }).click();
  const feuille = page.getByRole("dialog");
  await feuille.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(feuille.getByText("Le nom est requis.")).toBeVisible();
  await feuille.getByLabel("Nom", { exact: true }).fill("Jeanne Petit");
  await feuille.getByRole("button", { name: "Ajouter", exact: true }).dblclick();
  await expect(page.getByRole("button", { name: "Modifier Jeanne Petit" })).toBeVisible();
  await expect(feuille).toHaveCount(0);
  expect(await ecritures("contacts", "POST")).toHaveLength(1);
});

test("un tap pendant la fermeture de la feuille n'ajoute pas de doublon", async ({ page }) => {
  await ouvrir(page);
  await page.getByRole("button", { name: /Ajouter un contact/ }).click();
  await page.getByLabel("Nom", { exact: true }).fill("Jeanne Petit");
  await marteler(page, page.getByRole("dialog").getByRole("button", { name: /^Ajout/ }));
  await expect(page.getByRole("button", { name: "Modifier Jeanne Petit" })).toHaveCount(1);
  expect(await ecritures("contacts", "POST")).toHaveLength(1);
});

test("la recherche trouve par plusieurs mots, numéro et rue", async ({ page }) => {
  await ouvrir(page);
  const champ = page.getByRole("searchbox", { name: "Chercher un contact" });
  for (const q of ["durand kine", "marie martigues", "0612345678", "06 12 34", "rue du port", "marie@"]) {
    await champ.fill(q);
    await expect(page.getByRole("button", { name: "Modifier Marie Durand" }), q).toBeVisible();
    await expect(page.getByRole("button", { name: "Modifier Paul Martin" }), q).toHaveCount(0);
  }
});

test("erreur serveur : message et saisie conservée, puis nouvel essai", async ({ page }) => {
  await ouvrir(page);
  await page.getByRole("button", { name: "Modifier Paul Martin" }).click();
  await page.getByLabel("Ville").fill("Fos");
  await simulerPanne("contacts", "PATCH");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Réessaie");
  await expect(page.getByLabel("Ville")).toHaveValue("Fos");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("button", { name: "Modifier Paul Martin" })).toContainText("Fos");
});

test("retour arrière ferme la feuille, suppression annulable", async ({ page }) => {
  await ouvrir(page);
  await page.getByRole("button", { name: "Modifier Paul Martin" }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page).toHaveURL(/carnet-adresses/);
  await page.getByRole("button", { name: "Modifier Paul Martin" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByRole("button", { name: "Modifier Paul Martin" })).toHaveCount(0);
  await page.getByRole("button", { name: /Annuler la suppression/ }).click();
  await expect(page.getByRole("button", { name: "Modifier Paul Martin" })).toBeVisible();
  expect(await ecritures("contacts", "DELETE")).toHaveLength(0);
});

test("textes très longs : rien ne déborde de l'écran", async ({ page }) => {
  await ouvrir(page);
  await page.getByRole("button", { name: /Ajouter un contact/ }).click();
  await page.getByLabel("Nom", { exact: true }).fill("Anticonstitutionnellement".repeat(4));
  await page.getByLabel("Rôle", { exact: true }).fill("Hippopotomonstrosesquippedaliophobie".padEnd(60, "x"));
  await page.getByLabel("Ville").fill("Llanfairpwllgwyngyllgogerychwyrndrobwllllantysiliogogogoch");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  const deborde = () =>
    page.evaluate(() => {
      const main = document.querySelector("main")!;
      return [...main.querySelectorAll("li, li *, h2")].filter((e) => e.getBoundingClientRect().right > window.innerWidth + 1 && !e.closest("[role=group]")).map((e) => `${e.tagName} ${e.className}`.slice(0, 80));
    });
  expect(await deborde()).toEqual([]);
  await page.getByRole("searchbox").fill("anticons");
  await expect(page.getByRole("button", { name: /Modifier Anticons/ })).toBeVisible();
  expect(await deborde()).toEqual([]);
});
