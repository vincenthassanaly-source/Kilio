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

test("Wishlist et Carnet d'adresses : créés après validation, retirés par « Annuler »", async ({ page }) => {
  await deposer(
    "un casque à 80 € et Dr Martin dentiste 06 12 34 56 78",
    [
      { type: "wishlist", titre: "Casque", prix: "80", etiquettes: ["Tech"] },
      { type: "contact", titre: "Dr Martin", role: "Dentiste", telephone: "06 12 34 56 78" },
    ],
    1
  );
  await page.goto("/");
  await expect(page.getByText(/^80,00.€ · Tech$/)).toBeVisible();
  for (const [titre, table, attendu] of [
    ["Casque", "wishlist_items", { nom: "Casque", prix_estime: 80, etiquettes: ["Tech"] }],
    ["Dr Martin", "contacts", { nom: "Dr Martin", role: "Dentiste", telephone: "06 12 34 56 78" }],
  ] as const) {
    expect(await ecritures(table, "POST")).toHaveLength(0);
    await page.getByRole("button", { name: `Valider « ${titre} »` }).click();
    await expect(page.getByRole("heading", { name: "À classer (1)" })).toBeVisible();
    await expect.poll(() => ecritures(table, "POST")).toMatchObject([attendu]);
    await page.getByRole("button", { name: /^Annuler le classement/ }).click();
    await expect(page.getByRole("heading", { name: "À classer (2)" })).toBeVisible();
    await expect.poll(() => ecritures(table, "DELETE")).toHaveLength(1);
  }
});

test("film : la carte montre le titre trouvé ; déjà dans la liste, « Annuler » ne l'en retire pas", async ({ page }) => {
  const dune = { type: "film", titre: "dune", media: "film", film: { id: 438631, media: "film", titre: "Dune", annee: 2021, affiche: null } };
  await deposer("voir dune", [dune], 1);
  await deposer("regarder dune", [dune], 3);
  await page.goto("/");
  await expect(page.getByText("Film · 2021")).toHaveCount(2);
  await page.getByRole("button", { name: "Valider « Dune »" }).first().click();
  await expect(page.getByText("Ajouté aux films à voir : « Dune »")).toBeVisible();
  await page.getByRole("button", { name: "Valider « Dune »" }).click();
  await expect(page.getByText("Déjà dans ta liste : « Dune »")).toBeVisible();
  await page.getByRole("button", { name: /^Annuler le classement/ }).last().click();
  await expect(page.getByRole("heading", { name: "À classer (1)" })).toBeVisible();
  expect(await ecritures("films_watchlist", "DELETE")).toHaveLength(0);
});

test("partage Android d'un lien : « À classer » en tête, une seule capture même en revenant en arrière", async ({ page }) => {
  await page.goto("/");
  test.skip(!(await page.evaluate(() => navigator.onLine)), "Chromium se croit hors ligne (pile isolée).");
  // Ce qu'Android envoie pour le `share_target` du manifeste.
  const partager = () =>
    page.evaluate(() => {
      const f = Object.assign(document.createElement("form"), { method: "POST", action: "/collection/partage", enctype: "multipart/form-data" });
      for (const [name, value] of [["title", "Un article"], ["text", "https://exemple.fr/article?a=1&b=2"]]) {
        f.append(Object.assign(document.createElement("input"), { type: "hidden", name, value }));
      }
      document.body.append(f);
      f.submit();
    });
  await partager();
  const aClasser = page.getByRole("button", { name: /^À classer/ });
  await expect(aClasser).toBeEnabled();
  await expect(page.locator("main button").first()).toHaveText(/^À classer/);
  await expect(page.getByRole("button", { name: /^Ajouter une tâche/ })).toBeVisible();
  await page.screenshot({ path: test.info().outputPath("partage.png") });
  const adresse = page.url();
  await aClasser.click();
  await expect(page.getByRole("heading", { name: "À classer (1)" })).toBeVisible();
  await expect(page.getByText("https://exemple.fr/article?a=1&b=2")).toBeVisible();

  await page.goto(adresse);
  await aClasser.click();
  await expect(page.getByRole("heading", { name: "À classer (1)" })).toBeVisible();
  const envois = (await ecritures("captures", "POST")) as { id: string; texte: string }[];
  expect(new Set(envois.map((c) => c.id)).size).toBe(1);
  expect(envois[0].texte).toBe("Un article\nhttps://exemple.fr/article?a=1&b=2");
});
