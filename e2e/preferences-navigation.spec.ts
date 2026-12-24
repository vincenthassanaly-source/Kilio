// Mutation (checklist G de l'optimizer) : les préférences de navigation sont
// en cache ("use cache", tag preferences-navigation) et figées dans la
// coquille statique de chaque route. Après un épinglage depuis /plus, un
// nouveau chargement de n'importe quelle page doit montrer la nouvelle barre
// du bas (updateTag dans updateModulesBarreBasse).
//
// Les relectures se font dans un contexte navigateur neuf : `next start`
// sert les pages statiques avec `s-maxage, stale-while-revalidate`, que
// Chrome applique aussi à son propre cache HTTP ; on mesure ici la fraîcheur
// côté serveur, pas le cache du navigateur de test.
import { test, expect, type Browser, type Locator, type Page } from "@playwright/test";

const navLink = (page: Page, href: string) => page.getByRole("navigation").locator(`a[href="${href}"]`);

// `boundingBox()` renvoie null si l'élément est re-rendu entre le contrôle de
// visibilité et la lecture (remontage à l'hydratation). On attend donc une
// boîte non nulle et identique sur deux lectures successives.
async function boite(locator: Locator) {
  type Boite = NonNullable<Awaited<ReturnType<Locator["boundingBox"]>>>;
  const etat: { cle: string | null; boite: Boite | null } = { cle: null, boite: null };
  await expect
    .poll(async () => {
      const lue = await locator.boundingBox();
      const cle = lue ? JSON.stringify(lue) : null;
      etat.boite = lue !== null && cle === etat.cle ? lue : null;
      etat.cle = cle;
      return etat.boite !== null;
    })
    .toBe(true);
  return etat.boite!;
}

async function epingler(page: Page, href: string, slotHref: string) {
  await page.goto("/plus");
  const tile = page.locator(`a[data-nav-edit-tile][href="${href}"]`);
  const slot = navLink(page, slotHref);
  await expect(tile).toBeVisible();
  await expect(slot).toBeVisible();

  const from = await boite(tile);
  const to = await boite(slot);
  const action = page.waitForResponse((r) => r.request().method() === "POST" && r.request().headers()["next-action"] !== undefined);

  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  // Appui long : activationConstraint { delay: 400 } du PointerSensor.
  await page.waitForTimeout(600);
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 15 });
  await page.mouse.up();
  expect((await action).ok()).toBe(true);
}

test.describe.configure({ mode: "serial" });

async function barreDuBas(browser: Browser, path: string) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto(path);
  await expect(page.getByRole("navigation").getByRole("link", { name: "Plus", exact: true })).toBeVisible();
  const hrefs = await page.getByRole("navigation").locator("a").evaluateAll((links) => links.map((a) => a.getAttribute("href")));
  await context.close();
  return hrefs;
}

test("épingler un module met à jour la barre du bas au rechargement", async ({ page, browser }) => {
  await page.goto("/taches");
  await expect(navLink(page, "/agenda")).toBeVisible();
  await expect(navLink(page, "/courses")).toHaveCount(0);

  await epingler(page, "/courses", "/agenda");

  // Même onglet : l'état client est à jour sans rechargement.
  await expect(navLink(page, "/courses")).toBeVisible();
  for (const path of ["/taches", "/notes"]) {
    expect(await barreDuBas(browser, path)).toEqual(["/", "/courses", "/taches", "/notes", "/plus"]);
  }

  // Remise en état (et seconde mutation vérifiée).
  await epingler(page, "/agenda", "/courses");
  expect(await barreDuBas(browser, "/taches")).toEqual(["/", "/agenda", "/taches", "/notes", "/plus"]);
});

async function grillePlus(browser: Browser) {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.goto("/plus");
  const tiles = page.locator("a[data-nav-edit-tile]");
  await expect(tiles.first()).toBeVisible();
  const hrefs = await tiles.evaluateAll((links) => links.map((a) => a.getAttribute("href")));
  await context.close();
  return hrefs;
}

async function deplacerTuile(page: Page, href: string, surHref: string) {
  await page.goto("/plus");
  const tile = page.locator(`a[data-nav-edit-tile][href="${href}"]`);
  const cible = page.locator(`a[data-nav-edit-tile][href="${surHref}"]`);
  await expect(tile).toBeVisible();
  const from = await boite(tile);
  const to = await boite(cible);
  const action = page.waitForResponse((r) => r.request().method() === "POST" && r.request().headers()["next-action"] !== undefined);

  await page.mouse.move(from.x + from.width / 2, from.y + from.height / 2);
  await page.mouse.down();
  await page.waitForTimeout(600);
  await page.mouse.move(to.x + to.width / 2, to.y + to.height / 2, { steps: 15 });
  await page.mouse.up();
  expect((await action).ok()).toBe(true);
}

test("réorganiser la grille Plus est visible au rechargement", async ({ page, browser }) => {
  const avant = await grillePlus(browser);
  expect(avant.slice(0, 3)).toEqual(["/", "/agenda", "/taches"]);

  await deplacerTuile(page, "/taches", "/");
  const apres = await grillePlus(browser);
  expect(apres.slice(0, 3)).toEqual(["/taches", "/", "/agenda"]);

  // Remise en état.
  await deplacerTuile(page, "/taches", "/agenda");
  expect(await grillePlus(browser)).toEqual(avant);
});

test("un module déjà dans la barre échange sa place, sans doublon", async ({ page, browser }) => {
  await epingler(page, "/taches", "/agenda");
  expect(await barreDuBas(browser, "/notes")).toEqual(["/", "/taches", "/agenda", "/notes", "/plus"]);
  // Remise en état dans un contexte neuf (cache HTTP du navigateur, voir en tête).
  const contexte = await browser.newContext();
  await epingler(await contexte.newPage(), "/agenda", "/taches");
  await contexte.close();
  expect(await barreDuBas(browser, "/notes")).toEqual(["/", "/agenda", "/taches", "/notes", "/plus"]);
});

test("la poignée « Réorganiser » déplace une tuile au clavier", async ({ page }) => {
  // Rien n'est enregistré : sinon le projet suivant part d'un ordre modifié.
  await page.route("**/*", (route) => (route.request().method() === "POST" ? undefined : route.continue()));
  await page.goto("/plus?edition=1");
  const hrefs = () => page.locator("a[data-nav-edit-tile]").evaluateAll((l) => l.map((a) => a.getAttribute("href")));
  const poignee = page.getByRole("button", { name: "Réorganiser « Agenda »" });
  await expect(poignee).toBeVisible();
  const avant = await hrefs();
  await poignee.focus();
  for (const touche of ["Space", "ArrowDown", "Space"]) {
    await page.keyboard.press(touche);
    await page.waitForTimeout(300);
  }
  await expect.poll(hrefs).not.toEqual(avant);
});

// Un vrai geste tactile (CDP) : le navigateur y arbitre entre déplacement et
// défilement, ce que la souris ne montre pas. Avant le correctif, tout trajet
// vertical finissait en `pointercancel` et rien ne bougeait.
async function glisserAuDoigt(page: Page, depuis: Locator, vers: Locator, attenteMs: number) {
  const a = await boite(depuis);
  const b = await boite(vers);
  const de = { x: a.x + a.width / 2, y: a.y + a.height / 2 };
  const a2 = { x: b.x + b.width / 2, y: b.y + b.height / 2 };
  const cdp = await page.context().newCDPSession(page);
  const toucher = (type: "touchStart" | "touchMove" | "touchEnd", points: { x: number; y: number }[]) =>
    cdp.send("Input.dispatchTouchEvent", { type, touchPoints: points });
  await toucher("touchStart", [de]);
  await page.waitForTimeout(attenteMs);
  for (let i = 1; i <= 15; i++) {
    await toucher("touchMove", [{ x: de.x + ((a2.x - de.x) * i) / 15, y: de.y + ((a2.y - de.y) * i) / 15 }]);
    await page.waitForTimeout(16);
  }
  await toucher("touchEnd", []);
}

test("au doigt : appui long puis trajet vertical déplace la tuile ou l'épingle, un balayage fait défiler", async ({ browser }) => {
  const contexte = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true });
  const page = await contexte.newPage();
  // Rien n'est enregistré : l'état partagé avec les autres tests reste intact.
  await page.route("**/*", (route) => (route.request().method() === "POST" ? undefined : route.continue()));
  await page.goto("/plus");
  const tuile = (href: string) => page.locator(`a[data-nav-edit-tile][href="${href}"]`);
  await expect(tuile("/")).toBeVisible();

  await glisserAuDoigt(page, tuile("/collection"), tuile("/"), 0);
  await expect.poll(() => page.evaluate(() => document.querySelector("main")!.scrollTop + window.scrollY)).toBeGreaterThan(50);
  await expect(page.getByRole("button", { name: "Terminé" })).toHaveCount(0);

  await page.goto("/plus");
  await glisserAuDoigt(page, tuile("/taches"), tuile("/"), 600);
  await expect(page.locator("a[data-nav-edit-tile]").first()).toHaveAttribute("href", "/taches");
  await glisserAuDoigt(page, tuile("/courses"), navLink(page, "/agenda"), 600);
  await expect(navLink(page, "/courses")).toBeVisible();
  await expect(navLink(page, "/agenda")).toHaveCount(0);
  await contexte.close();
});

test("un écran périmé n'écrase pas l'ordre enregistré ailleurs", async ({ page, browser }) => {
  const avant = await grillePlus(browser);
  // Tuiles prises dans l'ordre actuel, jamais par nom : les tests précédents
  // (état partagé en CI) peuvent avoir laissé n'importe quelle disposition.
  const [premiere, deuxieme, troisieme, quatrieme] = avant as [string, string, string, string];
  const contexte = await browser.newContext();
  const perimee = await contexte.newPage();
  await perimee.goto("/plus");
  await expect(perimee.locator("a[data-nav-edit-tile]").first()).toBeVisible();

  await deplacerTuile(page, deuxieme, premiere);
  const ailleurs = await grillePlus(browser);
  expect(ailleurs[0]).toBe(deuxieme);

  const poignee = perimee.locator(`a[data-nav-edit-tile][href="${quatrieme}"]`);
  const cible = perimee.locator(`a[data-nav-edit-tile][href="${troisieme}"]`);
  const de = await boite(poignee);
  const vers = await boite(cible);
  await perimee.mouse.move(de.x + de.width / 2, de.y + de.height / 2);
  await perimee.mouse.down();
  await perimee.waitForTimeout(600);
  await perimee.mouse.move(vers.x + vers.width / 2, vers.y + vers.height / 2, { steps: 15 });
  await perimee.mouse.up();
  await expect(perimee.getByText("La disposition avait changé ailleurs")).toBeVisible();
  await expect
    .poll(() => perimee.locator("a[data-nav-edit-tile]").evaluateAll((l) => l.map((a) => a.getAttribute("href"))))
    .toEqual(ailleurs);
  expect(await grillePlus(browser)).toEqual(ailleurs);
  await contexte.close();

  // Remise en état, dans un contexte neuf (cache HTTP du navigateur, voir en tête).
  const neuf = await browser.newContext();
  await deplacerTuile(await neuf.newPage(), deuxieme, premiere);
  await neuf.close();
  expect(await grillePlus(browser)).toEqual(avant);
});
