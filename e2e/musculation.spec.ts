// Musculation dans un vrai navigateur. Next garde les trois derniers écrans en vie
// (<Activity>, cacheComponents) : un écran rouvert retrouve son ancien état React. Ces
// tests vérifient qu'une seconde séance ne repart jamais sur l'état de la première.
import { test, expect as expectBase, type Page } from "@playwright/test";
import { ecritures, reinitialiserMock } from "./ecritures";

// Le faux Supabase simule un réseau lent et Next enchaîne les Server Actions une par une.
const expect = expectBase.configure({ timeout: 15_000 });
test.setTimeout(90_000);

test.beforeEach(async () => {
  test.skip(test.info().project.name !== "mobile", "Un seul projet suffit : même état, même code.");
  await reinitialiserMock();
});

/** Séries cochées de la séance en cours, relues sur le téléphone (IndexedDB). */
const seriesSauvees = (page: Page) =>
  page.evaluate(
    () =>
      new Promise<number>((resolve) => {
        const ouverture = indexedDB.open("kilio-offline");
        ouverture.onsuccess = () => {
          const lecture = ouverture.result.transaction("musculation_brouillon").objectStore("musculation_brouillon").get("courant");
          lecture.onsuccess = () => {
            const seance = lecture.result?.valeur as { exercices: { series: { fait: boolean }[] }[] } | undefined;
            resolve(seance ? seance.exercices.flatMap((e) => e.series).filter((s) => s.fait).length : -1);
            ouverture.result.close();
          };
        };
      }),
  );

const nomSeance = (page: Page) => page.locator("input[aria-label='Nom de la séance']:visible");

async function demarrer(page: Page, routine: string) {
  await page.getByRole("button", { name: `Démarrer la routine ${routine}` }).click();
  await expect(nomSeance(page)).toHaveValue(routine);
}

async function terminer(page: Page) {
  await page.getByRole("button", { name: "Terminer", exact: true }).click();
  await page.getByRole("button", { name: "Terminer et enregistrer" }).click();
  await expect(page).toHaveURL(/\/musculation\/historique\//);
}

async function versMusculation(page: Page) {
  await page.getByRole("link", { name: "Historique" }).first().click();
  await expect(page).toHaveURL(/\/musculation\/historique$/);
  await page.getByRole("link", { name: "Musculation" }).first().click();
  await expect(page).toHaveURL(/\/musculation$/);
}

test("une seconde séance lancée juste après la première est bien sauvegardée et enregistrée", async ({ page }) => {
  await page.goto("/musculation");
  await demarrer(page, "Push A");
  await page.getByRole("button", { name: "Valider la série 1" }).first().click();
  await expect.poll(() => seriesSauvees(page)).toBe(1);
  await terminer(page);

  await versMusculation(page);
  await demarrer(page, "Pull A");
  await page.getByRole("button", { name: "Valider la série 1" }).first().click();
  await expect.poll(() => seriesSauvees(page)).toBe(1);
  await terminer(page);
  const noms = (await ecritures("entrainements", "POST")).map((e) => e.titre);
  expect(noms).toEqual(["Push A", "Pull A"]);
});

test("une séance relancée depuis l'accueil après une première est bien sauvegardée", async ({ page }) => {
  await page.goto("/musculation");
  await demarrer(page, "Push A");
  await page.getByRole("button", { name: "Valider la série 1" }).first().click();
  await terminer(page);

  await page.getByRole("link", { name: "Aujourd'hui" }).first().click();
  await page.getByRole("button", { name: /^Commencer Pull A/ }).click();
  await expect(nomSeance(page)).toHaveValue("Pull A");
  await page.getByRole("button", { name: "Valider la série 1" }).first().click();
  await expect.poll(() => seriesSauvees(page)).toBe(1);
  await terminer(page);
  expect((await ecritures("entrainements", "POST")).map((e) => e.titre)).toEqual(["Push A", "Pull A"]);
});

test("deux séances passées saisies à la suite ne s'écrasent pas", async ({ page }) => {
  await page.goto("/musculation/historique");
  for (const nom of ["Première", "Seconde"]) {
    await page.getByRole("link", { name: "+ Séance passée" }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Séance passée" })).toBeVisible();
    await expect(page.getByText("Aucun exercice pour l'instant.")).toBeVisible();
    await page.getByLabel("Nom", { exact: true }).fill(nom);
    await page.getByRole("button", { name: "+ Ajouter un exercice" }).click();
    await page.getByRole("dialog").getByRole("button", { name: /^Butterfly/ }).click();
    await page.getByLabel("Répétitions de la série 1").fill("10");
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page).toHaveURL(/\/historique\/[0-9a-f-]{36}$/);
    await page.getByRole("link", { name: "Historique" }).first().click();
  }
  const seances = await ecritures("entrainements", "POST");
  expect(seances.map((e) => e.titre)).toEqual(["Première", "Seconde"]);
  expect(new Set(seances.map((e) => e.id)).size).toBe(2);
});

test("réseau coupé en pleine séance : les séries, la fin et l'envoi suivent", async ({ page, context }) => {
  await page.goto("/musculation");
  test.skip(!(await page.evaluate(() => navigator.onLine)), "Chromium se croit hors ligne (pile isolée).");
  await demarrer(page, "Push A");
  await page.waitForLoadState("networkidle");

  await context.setOffline(true);
  await page.getByRole("button", { name: "Valider la série 1" }).first().click();
  await expect.poll(() => seriesSauvees(page)).toBe(1);
  await page.getByRole("button", { name: "Terminer", exact: true }).click();
  await page.getByRole("button", { name: "Terminer et enregistrer" }).click();
  await expect(page).toHaveURL(/\/musculation$/);
  await expect(page.getByText("« Push A » est gardée sur ton téléphone")).toBeVisible();
  // Les routines restent disponibles : on peut enchaîner sans réseau.
  await expect(page.getByRole("button", { name: "Démarrer la routine Pull A" })).toBeEnabled();
  expect(await ecritures("entrainements", "POST")).toHaveLength(0);

  await context.setOffline(false);
  await expect.poll(async () => (await ecritures("entrainements", "POST")).map((e) => e.titre)).toEqual(["Push A"]);
  await expect(page.getByText("« Push A » est gardée sur ton téléphone")).toHaveCount(0);
});

test("une routine rouverte montre la dernière version enregistrée", async ({ page }) => {
  await page.goto("/musculation");
  for (const [avant, apres] of [["Push A", "Push B"], ["Push B", "Push C"]]) {
    await page.getByRole("link", { name: `Modifier la routine ${avant}` }).click();
    const nom = page.getByLabel("Nom", { exact: true }).locator("visible=true");
    await expect(nom).toHaveValue(avant);
    await nom.fill(apres);
    await page.getByRole("button", { name: "Enregistrer", exact: true }).click();
    await expect(page).toHaveURL(/\/musculation$/);
  }
  await expect(page.getByRole("link", { name: "Modifier la routine Push C" })).toBeVisible();
});
