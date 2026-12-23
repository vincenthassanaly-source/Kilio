// Module Habitudes : créer, cocher, saisir une valeur, archiver, désarchiver.
//
// Isolation : le cache serveur survit à la remise à zéro du faux Supabase (y
// compris entre bureau et mobile) : chaque test crée ses propres habitudes sous
// un nom unique et n'affirme rien sur le reste de la liste.
import { test, expect, type Page } from "@playwright/test";
import { ecritures, reinitialiserMock } from "./ecritures";

test.describe.configure({ mode: "serial" });

test.beforeEach(async () => {
  await reinitialiserMock();
});

const nom = (base: string) => `${base} ${test.info().project.name}`;
const onglet = (page: Page, libelle: string) =>
  page.getByRole("group", { name: "Vue des habitudes" }).getByRole("button", { name: libelle }).click();
const coche = (page: Page, libelle: string) => page.getByRole("button", { name: libelle, exact: true });

async function creer(page: Page, libelle: string, quantite?: { unite: string; objectif: string }) {
  await page.goto("/habitudes");
  await page.getByRole("button", { name: "Ajouter une habitude" }).last().click();
  const feuille = page.getByRole("dialog");
  await feuille.getByLabel("Nom").fill(libelle);
  if (quantite) {
    await feuille.getByRole("button", { name: "Quantité" }).click();
    await feuille.getByLabel("Unité").fill(quantite.unite);
    await feuille.getByLabel("Objectif (optionnel)").fill(quantite.objectif);
  }
  await feuille.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(page.locator("main li", { hasText: libelle })).toHaveCount(1);
}

test("cocher une habitude l'enregistre et la montre dans l'historique", async ({ page }) => {
  const libelle = nom("Lire");
  await creer(page, libelle);
  await onglet(page, "Historique");
  await page.getByLabel("Habitude affichée").selectOption({ label: libelle });
  await expect(page.locator("[aria-current=date]")).toContainText("non fait");

  await onglet(page, "Aujourd'hui");
  await coche(page, libelle).click();
  await expect(coche(page, libelle)).toHaveAttribute("aria-pressed", "true");
  await expect.poll(async () => (await ecritures("habitude_entries", "POST")).map((e) => e.valeur)).toEqual([1]);

  await onglet(page, "Historique");
  await page.getByLabel("Habitude affichée").selectOption({ label: libelle });
  await expect(page.locator("[aria-current=date]")).toContainText(": fait");
});

test("une valeur du jour s'affiche tout de suite et un champ vidé la rétablit", async ({ page }) => {
  const libelle = nom("Eau");
  await creer(page, libelle, { unite: "verres", objectif: "2.5" });
  const carte = page.locator("main li", { hasText: libelle });
  const champ = page.getByLabel(`Valeur de ${libelle}`);
  await expect(carte).toContainText("verres / 2,5");
  await champ.fill("3");
  await champ.press("Enter");
  await expect(carte).toContainText("objectif atteint");
  await expect.poll(async () => (await ecritures("habitude_entries", "POST")).map((e) => e.valeur)).toEqual([3]);
  await expect(champ).toBeEnabled();
  await champ.fill("");
  await champ.press("Enter");
  await expect(champ).toHaveValue("3");
  expect(await ecritures("habitude_entries", "POST")).toHaveLength(1);
});

test("archiver reste stable d'un onglet à l'autre, puis se désarchive", async ({ page }) => {
  const libelle = nom("Méditer");
  await creer(page, libelle);
  await page.getByRole("button", { name: `Actions pour « ${libelle} »` }).click();
  await page.getByRole("menuitem", { name: "Archiver" }).click();
  await expect(coche(page, libelle)).toHaveCount(0);
  await onglet(page, "Archives");
  await onglet(page, "Aujourd'hui");
  await expect(coche(page, libelle)).toHaveCount(0);

  // Délai « Annuler » écoulé pendant qu'on regarde les archives : elle y apparaît seule.
  await onglet(page, "Archives");
  const ligne = page.locator("main li", { hasText: libelle });
  await expect(ligne).toBeVisible({ timeout: 12_000 });
  await ligne.getByRole("button", { name: "Désarchiver" }).click();
  await expect(ligne).toHaveCount(0);
  await onglet(page, "Aujourd'hui");
  await expect(coche(page, libelle)).toBeVisible();
});

// À l'appui, le « … » de la carte suivante passait devant le menu ouvert.
test("le menu ouvert reste devant les cartes suivantes pendant l'appui", async ({ page }) => {
  const premiere = nom("Menu A");
  await creer(page, premiere);
  await creer(page, nom("Menu B"));
  await page.getByRole("button", { name: `Actions pour « ${premiere} »` }).click();
  const choix = page.getByRole("menuitem", { name: "Archiver" });
  const cadre = (await choix.boundingBox())!;
  await page.mouse.move(cadre.x + 20, cadre.y + cadre.height / 2);
  await page.mouse.down();
  const recouverts = await page.evaluate(({ x, y, width, height }) => {
    const hors: string[] = [];
    for (let i = x + 4; i < x + width - 4; i += 6)
      for (let j = y + 4; j < y + height - 4; j += 6)
        if (!document.elementFromPoint(i, j)?.closest("[role=menu]")) hors.push(`${i},${j}`);
    return hors;
  }, cadre);
  expect(recouverts).toEqual([]);
  await page.mouse.move(2, 2);
  await page.mouse.up();
});
