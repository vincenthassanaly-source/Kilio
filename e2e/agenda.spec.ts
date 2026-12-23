// Agenda : non-régression des correctifs de l'audit du module (reports/audit/agenda).
// Données fournies par e2e/mock-supabase.mjs : un événement « Rendez-vous e2e »
// (09:00-10:00) et une tâche « Tâche e2e du jour », tous deux aujourd'hui.
import { test, expect, type Locator, type Page } from "@playwright/test";

test.describe.configure({ mode: "serial" });

test.beforeEach(async () => {
  await fetch(`${process.env.E2E_SUPABASE_URL}/__reset`);
});

// Instant correspondant à `heure` (HH:MM) à Paris, aujourd'hui (voir aujourdhui.spec.ts).
function aujourdhuiParisA(heure: string): Date {
  const jour = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(new Date());
  const [hh] = heure.split(":");
  for (const decalage of ["+01:00", "+02:00"]) {
    const candidat = new Date(`${jour}T${heure}:00${decalage}`);
    const heureParis = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", hour: "2-digit", hourCycle: "h23" }).format(candidat);
    if (heureParis === hh) return candidat;
  }
  throw new Error(`Heure ${heure} introuvable à Paris le ${jour}`);
}

async function ouvrirAgenda(page: Page, heure = "10:50") {
  await page.clock.setFixedTime(aujourdhuiParisA(heure));
  await page.goto("/agenda");
  await expect(page.getByRole("group", { name: "Vue de l'agenda" })).toBeVisible();
}

const grille = (page: Page) => page.getByRole("region", { name: /Grille horaire du jour/ });

/** Ouvre une feuille : le clic peut précéder l'hydratation, on réessaie tant que `attendu` manque. */
async function ouvrirPar(bouton: Locator, attendu: Locator) {
  await expect(async () => {
    if (!(await attendu.isVisible())) await bouton.click({ timeout: 1000 });
    await expect(attendu).toBeVisible({ timeout: 1000 });
  }).toPass();
}

async function choisirVue(page: Page, vue: "Semaine" | "Mois") {
  // Le clic peut précéder l'hydratation : on réessaie tant que la vue n'est pas active.
  const bouton = page.getByRole("button", { name: vue, exact: true });
  await expect(async () => {
    if ((await bouton.getAttribute("aria-pressed")) !== "true") await bouton.click();
    await expect(bouton).toHaveAttribute("aria-pressed", "true", { timeout: 1000 });
  }).toPass();
}

test("grille Jour : l'événement déjà commencé n'est pas coupé en haut à l'ouverture", async ({ page }) => {
  await ouvrirAgenda(page);
  const bloc = grille(page).getByRole("button", { name: /Rendez-vous e2e/ });
  await expect(bloc).toBeVisible();
  // Le scroll initial vise l'heure courante (10h50) : sans correctif, le bloc de 09h00 était rogné.
  await expect
    .poll(async () => {
      const [b, g] = [await bloc.boundingBox(), await grille(page).boundingBox()];
      return b && g ? b.y - g.y : -999;
    })
    .toBeGreaterThanOrEqual(-0.5);
});

test("suppression d'un événement : plus de toast « modifié » périmé sous « supprimé »", async ({ page }) => {
  await ouvrirAgenda(page);
  await ouvrirPar(
    grille(page).getByRole("button", { name: /Rendez-vous e2e/ }),
    page.getByRole("textbox", { name: "Titre" })
  );
  await page.getByRole("textbox", { name: "Titre" }).fill("Rendez-vous modifié");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Événement modifié")).toBeVisible();

  await grille(page).getByRole("button", { name: /Rendez-vous modifié/ }).click();
  await page.getByRole("button", { name: "Supprimer" }).click();

  await expect(page.getByText(/« Rendez-vous modifié » supprimé/)).toBeVisible();
  await expect(page.getByText("Événement modifié")).toHaveCount(0);
  await expect(page.getByRole("button", { name: /Annuler la suppression/ })).toBeVisible();
});

test("formulaire événement : « Le titre est requis. » apparaît juste sous le champ Titre", async ({ page }) => {
  await ouvrirAgenda(page);
  const choixEvenement = page.getByRole("button", { name: "Événement", exact: true });
  await ouvrirPar(page.getByRole("button", { name: /Ajouter une tâche ou un événement/ }), choixEvenement);
  await choixEvenement.click();
  const titre = page.getByRole("textbox", { name: "Titre" });
  await expect(titre).toBeVisible();
  await page.getByRole("button", { name: "Ajouter", exact: true }).click();

  const alerte = page.getByRole("alert").filter({ hasText: "Le titre est requis." });
  await expect(alerte).toBeVisible();
  await expect(titre).toHaveAttribute("aria-invalid", "true");
  const [champ, message] = [await titre.boundingBox(), await alerte.boundingBox()];
  expect(message!.y - (champ!.y + champ!.height)).toBeLessThan(40);
});

test("vue Semaine : indice de défilement à droite, et message sur une semaine vide", async ({ page }, testInfo) => {
  await ouvrirAgenda(page);
  await choisirVue(page, "Semaine");
  // Sur grand écran les 7 colonnes tiennent : l'indice n'a de sens qu'en mobile.
  if (testInfo.project.name === "mobile") {
    // À l'ouverture la grille est défilée jusqu'au jour courant (variable selon le
    // jour de la semaine) : on revient au bord gauche pour tester l'indice de droite.
    await page.locator("[data-swipe-ignore]").evaluate((el) => {
      el.scrollLeft = 0;
    });
    await expect(page.getByTestId("indice-defilement-semaine")).toBeVisible();
  }
  await page.getByRole("button", { name: "Semaine suivante" }).click();
  await expect(page.getByText("Rien de prévu cette semaine.")).toBeVisible();
});

test("vue Semaine : à l'ouverture sur mobile, la colonne d'aujourd'hui est visible", async ({ page }, testInfo) => {
  test.skip(testInfo.project.name !== "mobile", "Sur grand écran les 7 colonnes tiennent.");
  await ouvrirAgenda(page);
  await choisirVue(page, "Semaine");
  const grilleSemaine = page.locator("[data-swipe-ignore]");
  const aujourdhui = grilleSemaine.locator('[aria-current="date"]');
  await expect(aujourdhui).toBeVisible();
  // Poll : le défilement part dès la mesure de la largeur, juste après l'affichage.
  await expect
    .poll(async () => {
      const [col, cadre] = [await aujourdhui.boundingBox(), await grilleSemaine.boundingBox()];
      return col && cadre ? col.x >= cadre.x - 0.5 && col.x + col.width <= cadre.x + cadre.width + 0.5 : false;
    })
    .toBe(true);
  // Une seule fois : changer de semaine ne rebouge pas la grille vers un « aujourd'hui » absent.
  await page.getByRole("button", { name: "Semaine suivante" }).click();
  await expect(page.getByText("Rien de prévu cette semaine.")).toBeVisible();
});

test("vue Mois : légende limitée à ce qui s'affiche, message sur un mois vide", async ({ page }) => {
  await ouvrirAgenda(page);
  await choisirVue(page, "Mois");
  await expect(page.getByText("Rien de prévu ce mois-ci.")).toHaveCount(0);
  // Plus de « tâche(s) » / « événement(s) » en forme de formulaire, ni de « 12 férié » ambigu.
  await expect(page.getByText("tâche(s)")).toHaveCount(0);
  await expect(page.getByText("événement(s)")).toHaveCount(0);
  await expect(page.getByText(/12\s*férié/)).toHaveCount(0);

  await page.getByRole("button", { name: "Mois suivant" }).click();
  await page.getByRole("button", { name: "Mois suivant" }).click();
  await expect(page.getByText("Rien de prévu ce mois-ci.")).toBeVisible();
});

// Next garde l'agenda en mémoire (<Activity>) quand on le quitte : un lien suivi
// ensuite retrouvait l'ancien jour affiché.
test("lien de la recherche après une première visite : ouvre le jour de l'événement", async ({ page }) => {
  await ouvrirAgenda(page);
  await choisirVue(page, "Mois");
  await page.getByRole("button", { name: "Mois suivant" }).click();
  await page.getByRole("navigation").getByRole("link", { name: "Aujourd'hui" }).click();
  const modeRecherche = page.getByRole("button", { name: "Mode recherche" });
  await ouvrirPar(modeRecherche, page.getByPlaceholder(/echerch/));
  await page.getByPlaceholder(/echerch/).fill("Rendez-vous");
  await page.getByRole("link", { name: /Rendez-vous e2e/ }).or(page.getByRole("option", { name: /Rendez-vous e2e/ })).first().click();
  await expect(grille(page).getByRole("button", { name: /Rendez-vous e2e/ })).toBeVisible();
  await expect(page).toHaveURL(/\/agenda$/);
});

test("grille Jour : le soir, « plus tôt » ramène au rendez-vous du matin", async ({ page }) => {
  await ouvrirAgenda(page, "20:00");
  const bouton = page.getByRole("button", { name: "1 plus tôt" });
  await expect(bouton).toBeVisible();
  await bouton.click();
  await expect(grille(page).getByRole("button", { name: /Rendez-vous e2e/ })).toBeInViewport();
  await expect(bouton).toHaveCount(0);
});

test("clavier : changer de jour garde le focus sur la flèche", async ({ page }) => {
  await ouvrirAgenda(page);
  const suivant = page.getByRole("button", { name: "Jour suivant" });
  await expect(async () => {
    await suivant.press("Enter");
    await expect(page.getByRole("button", { name: "Aujourd'hui", exact: true })).toBeVisible({ timeout: 1000 });
  }).toPass();
  await expect(suivant).toBeFocused();
});
