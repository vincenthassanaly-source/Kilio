// Hors ligne dans un vrai navigateur, avec le service worker : l'accueil se rouvre
// sans réseau, une coche faite hors ligne part une seule fois au retour du réseau
// (même avec deux onglets), et un écran resté sur la veille se remet au jour.
// À lancer par e2e/run-instant-rig.sh : dans e2e/pile-isolee.sh, l'espace réseau
// n'a que l'interface locale et Chromium s'y croit toujours hors ligne (test sauté).
import { test, expect, type BrowserContext, type Page } from "@playwright/test";
import { ecritures, reinitialiserMock } from "./ecritures";

test.describe.configure({ mode: "serial" });

const TACHE = "Tâche e2e du jour";

// Le cache serveur des tâches (60 s) survit à la remise à zéro du faux Supabase : la
// tâche resterait cochée pour le second projet. Un seul projet, et la coche en dernier.
test.beforeEach(async () => {
  test.skip(test.info().project.name !== "mobile", "Un seul projet suffit (voir ci-dessus).");
  await reinitialiserMock();
});

/** Accueil ouvert, puis rechargé une fois sous contrôle du service worker (copie à jour en cache). */
async function accueilAvecCopie(page: Page) {
  await page.goto("/");
  test.skip(!(await page.evaluate(() => navigator.onLine)), "Chromium se croit hors ligne (pile isolée).");
  await page.waitForFunction(() => navigator.serviceWorker.controller !== null);
  await page.reload();
  await expect(caseTache(page)).toBeVisible();
  // Laisse la file Dexie se précharger (téléchargée au démarrage, avant toute coupure).
  await page.waitForLoadState("networkidle");
}

const caseTache = (page: Page) => page.getByLabel(`Marquer « ${TACHE} » comme fait`).first();
const coches = async () => (await ecritures("taches", "PATCH")).filter((e) => e.fait === true);

async function couper(contexte: BrowserContext) {
  await contexte.setOffline(true);
}

test("l'accueil ouvert hors ligne à 0h30 redemande le jour au serveur au retour du réseau", async ({ page, context }) => {
  await accueilAvecCopie(page);
  await couper(context);
  // Le lendemain à 0h30, heure de Paris : la copie affiche encore la veille.
  const demain = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Paris" }).format(Date.now() + 86_400_000);
  const decalage = new Intl.DateTimeFormat("en-GB", { timeZone: "Europe/Paris", timeZoneName: "longOffset" })
    .formatToParts(new Date(`${demain}T00:30:00Z`))
    .find((p) => p.type === "timeZoneName")!
    .value.slice(3);
  await page.clock.install({ time: new Date(`${demain}T00:30:00${decalage}`) });
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();

  const rafraichissement = page.waitForRequest((r) => r.headers()["rsc"] === "1" && new URL(r.url()).pathname === "/", {
    timeout: 20_000,
  });
  await context.setOffline(false);
  await rafraichissement;
  // Le rafraîchissement aboutit sur place, sans tomber sur l'écran « Hors connexion ».
  await expect(page.getByRole("heading", { name: "Hors connexion" })).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
});

test("une coche hors ligne part une seule fois au retour du réseau, avec deux onglets", async ({ page, context }) => {
  await accueilAvecCopie(page);
  const second = await context.newPage();
  await second.goto("/");

  await couper(context);
  await page.reload();
  await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
  await caseTache(page).click();
  await page.waitForTimeout(1500);
  expect(await coches()).toHaveLength(0);

  await context.setOffline(false);
  await expect.poll(async () => (await coches()).length, { timeout: 20_000 }).toBe(1);
  // Le second onglet entend aussi le retour du réseau : pas de second envoi.
  await page.waitForTimeout(4000);
  expect(await coches()).toHaveLength(1);
});
