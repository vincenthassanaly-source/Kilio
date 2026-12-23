// Module Notes en usage réel : gestes répétés, liste qui bouge, pannes, retour arrière.
// Titres uniques par projet : le cache serveur des notes survit à la remise à zéro du faux Supabase.
import { test, expect, type Page } from "@playwright/test";
import { ecritures, forcerEnLigne, marteler, reinitialiserMock, simulerPanne } from "./ecritures";

test.beforeEach(async ({ page }) => {
  await forcerEnLigne(page);
  await reinitialiserMock();
});

const nom = (base: string) => `${base} ${test.info().project.name}`;

async function creer(page: Page, titre: string, items?: string[]) {
  await page.getByRole("button", { name: /Ajouter une note/ }).first().click();
  if (items) await page.getByRole("button", { name: "Checklist" }).click();
  await page.getByRole("textbox", { name: /^Titre/ }).fill(titre);
  if (items) {
    for (const i of items) {
      await page.getByRole("textbox", { name: "Ajouter un item" }).fill(i);
      await page.keyboard.press("Enter");
    }
  } else await page.getByRole("textbox", { name: "Contenu" }).fill("texte");
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();
  await expect(page.getByRole("button", { name: `Ouvrir la note ${titre}` })).toBeVisible();
}
const editer = async (page: Page, titre: string) => {
  // Une tuile qui change de colonne est affichée deux fois le temps de son animation.
  await expect(page.getByRole("button", { name: `Ouvrir la note ${titre}` })).toHaveCount(1);
  await page.getByRole("button", { name: `Ouvrir la note ${titre}` }).click();
  await page.getByRole("button", { name: "Modifier", exact: true }).click();
  await expect(page.getByRole("dialog", { name: "Modifier la note" })).toBeVisible();
};

test("un tap répété sur « Ajouter » ne crée qu'une note", async ({ page }) => {
  await page.goto("/notes", { waitUntil: "networkidle" });
  await page.getByRole("button", { name: /Ajouter une note/ }).first().click();
  await page.getByRole("textbox", { name: "Titre" }).fill(nom("Unique"));
  await page.getByRole("textbox", { name: "Contenu" }).fill("texte");
  await marteler(page, page.getByRole("main").locator('button[type="submit"]'));
  await expect(page.getByRole("button", { name: `Ouvrir la note ${nom("Unique")}` })).toBeVisible();
  expect(await ecritures("notes", "POST")).toHaveLength(1);
});

test("supprimer une note ne ferme pas une autre note en cours d'édition", async ({ page }) => {
  test.setTimeout(60_000);
  await page.goto("/notes", { waitUntil: "networkidle" });
  const [a, b] = [nom("Ancienne"), nom("Récente")];
  await creer(page, a);
  await creer(page, b);
  await page.getByRole("button", { name: `Ouvrir la note ${b}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Supprimer" }).click();
  await editer(page, a);
  await page.getByRole("textbox", { name: "Contenu" }).fill("un long texte en cours");
  await expect.poll(async () => (await ecritures("notes", "DELETE")).length, { timeout: 12_000 }).toBe(1);
  await page.waitForTimeout(1500);
  await expect(page.getByRole("textbox", { name: "Contenu" })).toHaveValue("un long texte en cours");
});

test("une note supprimée ne réapparaît pas en filtrant la liste", async ({ page }) => {
  await page.goto("/notes", { waitUntil: "networkidle" });
  const t = nom("Jetable");
  await creer(page, nom("Gardée"));
  await creer(page, t);
  await page.getByRole("button", { name: `Ouvrir la note ${t}` }).click();
  await page.getByRole("dialog").getByRole("button", { name: "Supprimer" }).click();
  await expect(page.getByRole("button", { name: `Ouvrir la note ${t}` })).toHaveCount(0);
  const champ = page.getByRole("searchbox", { name: "Rechercher une note" });
  await champ.fill("zzzz");
  await expect(page.getByText("Aucune note ne correspond")).toBeVisible();
  await champ.fill("jetable");
  await page.waitForTimeout(600);
  await expect(page.getByRole("button", { name: `Ouvrir la note ${t}` })).toHaveCount(0);
});

test("édition d'une checklist : double Entrée, item non validé, libellé vidé", async ({ page }) => {
  await page.goto("/notes", { waitUntil: "networkidle" });
  const t = nom("Valise");
  await creer(page, t, ["Pull", "Gants"]);
  await editer(page, t);
  const dialogue = page.getByRole("dialog");
  const champ = dialogue.getByRole("textbox", { name: "Ajouter un item" });
  await champ.fill("Bonnet");
  await champ.press("Enter");
  await champ.press("Enter");
  await champ.pressSequentially("Écharpe", { delay: 60 });
  await expect(dialogue.getByRole("textbox", { name: /« Bonnet »/ })).toHaveCount(1);
  await page.waitForTimeout(800);
  await expect(champ).toHaveValue("Écharpe");
  // Libellé vidé : l'ancien revient, on ne laisse pas une ligne blanche trompeuse.
  const pull = dialogue.getByRole("textbox", { name: "Libellé de l'item « Pull »" });
  await pull.fill("");
  await pull.blur();
  await expect(pull).toHaveValue("Pull");
  // « Enregistrer » emporte l'item tapé mais pas encore ajouté.
  await dialogue.getByRole("button", { name: "Enregistrer" }).click();
  await expect(dialogue).toHaveCount(0);
  await expect.poll(async () => (await ecritures("note_items", "POST")).map((i) => i.libelle)).toEqual(["Pull", "Gants", "Bonnet", "Écharpe"]);
});

test("renommer un item puis toucher un autre bouton : les deux gestes comptent", async ({ page }) => {
  await page.goto("/notes", { waitUntil: "networkidle" });
  const t = nom("Ordre");
  await creer(page, t, ["Un", "Deux"]);
  await editer(page, t);
  const dialogue = page.getByRole("dialog");
  await dialogue.getByRole("textbox", { name: "Libellé de l'item « Un »" }).fill("Premier");
  await dialogue.getByRole("button", { name: "Monter « Deux »" }).click();
  await expect.poll(async () => (await ecritures("note_items", "PATCH")).length).toBe(3);
});

test("erreur serveur à l'enregistrement : la saisie reste", async ({ page }) => {
  await page.goto("/notes", { waitUntil: "networkidle" });
  const t = nom("Panne");
  await creer(page, t);
  await editer(page, t);
  await page.getByRole("textbox", { name: "Contenu" }).fill("texte précieux");
  await page.route("**/notes", (r) => (r.request().method() === "POST" ? r.fulfill({ status: 502, body: "Bad gateway" }) : r.continue()));
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  await expect(page.getByRole("textbox", { name: "Contenu" })).toHaveValue("texte précieux");
  await page.unroute("**/notes");
  await simulerPanne("notes", "PATCH");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText("Réessaie");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
});

test("retour arrière dans l'assistant IA : seul l'assistant se ferme", async ({ page }) => {
  await page.goto("/notes", { waitUntil: "networkidle" });
  const t = nom("Assistée");
  await creer(page, t);
  await page.getByRole("button", { name: `Ouvrir la note ${t}` }).click();
  await page.getByRole("button", { name: "Assistant IA" }).click();
  await expect(page.getByRole("dialog", { name: "Assistant IA" })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole("dialog", { name: "Assistant IA" })).toHaveCount(0);
  await expect(page.getByRole("dialog", { name: t })).toBeVisible();
});
