// Barre « Ajoute… » et bloc « À classer » de l'accueil. Le rig n'a pas de clé
// Gemini : les suggestions viennent de captures déposées dans le faux Supabase, et
// une phrase tapée vérifie le classement à la main.
import { test, expect } from "@playwright/test";
import { ecritures, reinitialiserMock } from "./ecritures";

test.describe.configure({ mode: "serial" });

const MOCK = process.env.E2E_SUPABASE_URL ?? "http://localhost:54321";
const VIDE = {
  cle: "e0", titre: "", date: "", heure: "", heureProposee: false, touteLaJournee: false, dureeMinutes: null, listeId: "", listeDeduite: false,
  tagIds: [], nouveauxTags: [], sousTaches: [], rappelMinutes: null, rappelOrigine: null, frequence: "", finRecurrence: "", notes: "", articles: [],
};
const id = (n: number) => `0ca90000-0000-4000-8000-00000000000${n}`;

async function deposer(texte: string, elements: object[], n: number, etat = "analysee") {
  await fetch(`${MOCK}/rest/v1/captures`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      id: id(n),
      texte,
      etat_analyse: etat,
      propositions: elements.map((e, i) => ({ id: id(n * 2 + 2 + i), element: { ...VIDE, ...e }, classement: null })),
    }),
  });
}

test.beforeEach(reinitialiserMock);

test("deux suggestions d'une phrase : l'une validée, l'autre reste ; « Annuler » la fait revenir", async ({ page }) => {
  await deposer(
    "dentiste le 7 janvier à 14h et acheter du lait et du pain",
    [
      { type: "evenement", titre: "Dentiste", date: "2027-01-07", heure: "14:00", dureeMinutes: 60, rappelMinutes: 0, rappelOrigine: "defaut" },
      { type: "courses", titre: "lait, pain", articles: ["lait", "pain"] },
    ],
    1
  );
  await page.goto("/");
  await expect(page.getByRole("heading", { name: "À classer (2)" })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("a-classer.png") });

  await page.getByRole("button", { name: "Valider « Dentiste »" }).click();
  await expect(page.getByRole("heading", { name: "À classer (1)" })).toBeVisible();
  await expect.poll(async () => (await ecritures("evenements", "POST")).length).toBe(1);

  await page.getByRole("button", { name: /^Annuler le classement/ }).click();
  await expect(page.getByRole("heading", { name: "À classer (2)" })).toBeVisible();
  expect(await ecritures("evenements", "DELETE")).toHaveLength(1);
});

test("« Changer » : autre destination, champs corrigés", async ({ page }) => {
  await deposer("repeindre le salon en vert", [{ type: "tache", titre: "Repeindre le salon en vert" }], 1);
  await page.goto("/");
  await page.getByRole("button", { name: /^Changer/ }).click();
  const feuille = page.getByRole("dialog");
  await expect(feuille.getByLabel("Liste")).toBeVisible();
  await page.waitForTimeout(400); // fin de l'ouverture, pour la capture d'écran
  await page.screenshot({ path: test.info().outputPath("changer.png") });
  await feuille.getByRole("button", { name: "Note", exact: true }).click();
  await expect(feuille.getByLabel("Contenu")).toHaveValue("repeindre le salon en vert");
  await feuille.getByRole("button", { name: "Valider" }).click();
  await expect(page.getByRole("heading", { name: /À classer/ })).toHaveCount(0);
  expect(await ecritures("notes", "POST")).toMatchObject([{ titre: "Repeindre le salon en vert", contenu: "repeindre le salon en vert" }]);
  expect(await ecritures("taches", "POST")).toHaveLength(0);
});

test("phrase tapée : champ vidé, capture gardée, classée à la main sans Gemini", async ({ page }) => {
  await page.goto("/");
  test.skip(!(await page.evaluate(() => navigator.onLine)), "Chromium se croit hors ligne (pile isolée).");
  const champ = page.getByPlaceholder(/Ajoute…/);
  await champ.fill("une idée en passant");
  await champ.press("Enter");
  await expect(champ).toHaveValue("");
  await expect(page.getByText(/^Pas de suggestion/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("sans-suggestion.png") });
  expect(await ecritures("captures", "POST")).toHaveLength(1);
  await page.getByRole("button", { name: "Classer « une idée en passant »" }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Valider" }).click();
  await expect(page.getByRole("heading", { name: /À classer/ })).toHaveCount(0);
  expect(await ecritures("notes", "POST")).toHaveLength(1);
});

test("hors ligne : gardée sur le téléphone après fermeture, envoyée une seule fois au retour du réseau", async ({ page, context }) => {
  await page.goto("/");
  test.skip(!(await page.evaluate(() => navigator.onLine)), "Chromium se croit hors ligne (pile isolée).");
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.reload();
  await page.waitForLoadState("networkidle");
  await context.setOffline(true);
  const champ = page.getByPlaceholder(/Ajoute…/);
  await champ.fill("pensée hors ligne");
  await champ.press("Enter");
  await expect(page.getByText(/Gardée sur ce téléphone/)).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("hors-ligne.png") });
  await page.reload();
  await expect(page.getByText("pensée hors ligne")).toBeVisible();
  await context.setOffline(false);
  await expect(page.getByText(/Gardée sur ce téléphone/)).toHaveCount(0, { timeout: 20_000 });
  await expect(page.getByRole("heading", { name: "À classer (1)" })).toBeVisible();
  expect(await ecritures("captures", "POST")).toHaveLength(1);
});
