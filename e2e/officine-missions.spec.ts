// Missions guidées de l'officine, de bout en bout : ouvrir la mission 1, décider, jouer, lire le bilan, débloquer la 2.
import { test, expect, type Page } from "@playwright/test";

const BASE_FACTICE = process.env.E2E_SUPABASE_URL ?? "http://localhost:54321";

// Le faux Supabase garde son état d'un projet à l'autre (ordinateur puis mobile) : chaque test repart sans mission jouée.
test.beforeEach(async ({ request }) => {
  await request.delete(`${BASE_FACTICE}/rest/v1/officine_parties?nom=like.Mission*`);
});

const missions = (page: Page) => page.getByRole("region", { name: "Les missions" }).getByRole("listitem");

test("mission 1 : décider, jouer 8 semaines, lire le bilan, et la mission 2 se débloque", async ({ page }) => {
  await page.goto("/officine");
  await expect(missions(page)).toHaveCount(6);
  await expect(missions(page).nth(1)).toContainText("Verrouillée");
  // Les parties existantes restent dans « Partie libre ».
  const libres = page.getByRole("region", { name: "Partie libre" });
  await expect(libres.getByRole("link", { name: /Prochaine semaine/ })).not.toHaveCount(0);
  const avant = await libres.getByRole("link").count();

  await page.getByRole("button", { name: "Commencer" }).click();
  await expect(page).toHaveURL(/\/officine\/[0-9a-f-]{36}$/, { timeout: 10000 });
  await expect(page.getByRole("heading", { level: 1, name: /Mission 1/ })).toBeVisible();
  await page.getByRole("button", { name: "Faire mes choix" }).click();
  // Seuls les réglages de la mission sont là.
  await expect(page.getByRole("slider")).toHaveCount(2);
  await page.getByRole("slider", { name: "Prix de la vente libre" }).fill("1");

  await page.getByRole("button", { name: "+4 semaines" }).click();
  await expect(page.getByText("Semaine 4 sur 8", { exact: true })).toBeVisible({ timeout: 15000 });
  await page.getByRole("button", { name: "+4 semaines" }).click();
  await expect(page.getByRole("heading", { name: "Mission réussie" })).toBeVisible({ timeout: 15000 });
  await expect(page.getByRole("region", { name: "Ce que tes choix ont changé" })).toContainText(/Sans rien changer/);
  await expect(page.getByRole("heading", { name: "La règle à retenir" })).toBeVisible();

  await page.goto("/officine");
  await expect(missions(page).nth(0)).toContainText("Réussie");
  await expect(missions(page).nth(1)).toContainText("À faire");
  await expect(page.getByRole("heading", { name: /^Mission 2 : / })).toBeVisible();
  // La partie de mission n'entre pas dans la liste libre.
  await expect(libres.getByRole("link")).toHaveCount(avant);

  // Le bilan se relit depuis la liste.
  await missions(page).nth(0).getByRole("link").click();
  await expect(page.getByRole("heading", { name: "Mission réussie" })).toBeVisible({ timeout: 10000 });
});

test("mission 1 ratée sans rien changer : le bilan le dit, « Rejouer » repart du début, la mission 2 reste verrouillée", async ({ page }) => {
  await page.goto("/officine");
  await page.getByRole("button", { name: "Commencer" }).click();
  await expect(page.getByRole("heading", { level: 1, name: /Mission 1/ })).toBeVisible({ timeout: 10000 });
  const premiere = page.url();
  for (const semaine of [4, 8]) {
    await page.getByRole("button", { name: "+4 semaines" }).click();
    await expect(page.getByText(`Semaine ${semaine} sur 8`, { exact: true })).toBeVisible({ timeout: 15000 });
  }
  await expect(page.getByRole("heading", { name: "Mission ratée" })).toBeVisible();

  await page.getByRole("button", { name: "Rejouer" }).click();
  await expect(page).not.toHaveURL(premiere, { timeout: 10000 });
  await expect(page.getByText("8 semaines à jouer")).toBeVisible();
  await expect(page.getByRole("heading", { name: /^Objectif : / })).toBeVisible();

  // « Retour » mène à l'accueil, pas à la tentative effacée.
  await page.goBack();
  await expect(page).toHaveURL(/\/officine$/);
  await expect(missions(page).nth(1)).toContainText("Verrouillée");
  await expect(page.getByRole("button", { name: "Commencer" })).toBeVisible();
});

test("mission 6 : acheter en direct, négocier avec les trois laboratoires, réussir", async ({ page, request }) => {
  test.skip(test.info().project.name !== "mobile", "Un seul projet suffit : même état, même code.");
  // Dix semaines jouées et trois négociations : plus long que les 30 s par défaut.
  test.setTimeout(90_000);
  // Les cinq premières déjà réussies : une partie marquée par mission suffit à débloquer la sixième.
  for (const id of ["marge", "stock", "tresorerie", "tiers-payant", "prix-libre"]) {
    const reponse = await request.post(`${BASE_FACTICE}/rest/v1/rpc/officine_creer_partie`, {
      data: { p_nom: `Mission ${id}`, p_typologie: "urbain", p_graine: 1, p_date_debut: "2027-02-01", p_etat: { semaine: 0, mission: { id, issue: "reussie" } }, p_ecritures: [] },
    });
    expect(reponse.ok()).toBe(true);
  }
  await page.goto("/officine");
  await expect(page.getByRole("heading", { name: /^Mission 6 : / })).toBeVisible();
  await page.getByRole("button", { name: "Commencer" }).click();
  await page.getByRole("button", { name: "Faire mes choix" }).click({ timeout: 10000 });
  await page.getByRole("slider", { name: "Génériques achetés en direct" }).fill("1");
  for (const labo of ["Générika Santé", "Pharmédis Labs", "Biopharm Génériques"]) {
    await page.getByRole("button", { name: new RegExp(`^${labo}`) }).click();
    await page.getByRole("button", { name: `Voir sa proposition de ${labo}` }).click();
    await page.getByRole("button", { name: new RegExp(`^Accepter .* chez ${labo}$`) }).click();
    await expect(page.getByText(/^Accord enregistré/).last()).toBeVisible({ timeout: 10000 });
    await page.getByRole("button", { name: new RegExp(`^${labo}`) }).click();
  }
  for (const n of [4, 4, 2]) await page.getByRole("button", { name: `+${n} semaines` }).click({ timeout: 15000 });
  await expect(page.getByRole("heading", { name: "Mission réussie" })).toBeVisible({ timeout: 15000 });
  await page.getByRole("link", { name: "Voir les missions" }).click();
  await expect(page.getByRole("heading", { name: "Les 6 missions sont réussies" })).toBeVisible();
});

test("à 360 px, l'accueil et une mission ne débordent pas", async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  const deborde = () => page.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth);
  await page.goto("/officine");
  await expect(missions(page)).toHaveCount(6);
  expect(await deborde()).toBe(false);
  await page.getByRole("button", { name: "Commencer" }).click();
  await expect(page.getByRole("heading", { name: /^Objectif : / })).toBeVisible({ timeout: 10000 });
  expect(await deborde()).toBe(false);
  for (const semaine of [4, 8]) {
    await page.getByRole("button", { name: "+4 semaines" }).click();
    await expect(page.getByText(`Semaine ${semaine} sur 8`, { exact: true })).toBeVisible({ timeout: 15000 });
    expect(await deborde()).toBe(false);
  }
});
