// Mesures de l'onglet Réglages (à lancer via e2e/pile-isolee.sh depuis la racine du dépôt).
// Tailles des curseurs, précision au doigt, attributs ARIA, focus, retour après enregistrement.
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
const req = createRequire(path.join(process.cwd(), "package.json"));
let chromium;
try { ({ chromium } = req("playwright")); } catch { ({ chromium } = req("@playwright/test")); }
const out = "reports/audit/officine/reglages/mesures";
fs.mkdirSync(out, { recursive: true });
const base = "http://localhost:3100/officine/00000000-0000-4000-8000-0000000f0001";
const browser = await chromium.launch();
const resultat = {};
for (const theme of ["light", "dark"]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: "fr-FR", colorScheme: theme });
  const page = await ctx.newPage();
  await page.goto(base, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Réglages" }).click();
  await page.waitForTimeout(300);
  if (theme === "dark") {
    resultat.sombre = await page.evaluate(() => [...document.querySelectorAll("input[type=range]")].map((i) => getComputedStyle(i).accentColor));
    await ctx.close();
    continue;
  }
  resultat.curseurs = await page.evaluate(() =>
    [...document.querySelectorAll("input[type=range]")].map((i) => {
      const r = i.getBoundingClientRect();
      const pas = Number(i.step), plage = Number(i.max) - Number(i.min);
      return {
        id: i.id, type: i.type, inputmode: i.inputMode, min: i.min, max: i.max, step: i.step, value: i.value,
        largeur: Math.round(r.width), hauteur: Math.round(r.height),
        crans: Math.round(plage / pas), pxParCran: +(r.width / (plage / pas)).toFixed(1),
        ariaValuetext: i.getAttribute("aria-valuetext"), ariaDescribedby: i.getAttribute("aria-describedby"),
        accent: getComputedStyle(i).accentColor,
      };
    }));
  resultat.champsTexte = await page.evaluate(() => document.querySelectorAll("main input:not([type=range])").length);
  // Focus clavier : style de l'anneau sur le premier curseur
  await page.locator("#reglage-joursStockCible").focus();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowLeft");
  resultat.focus = await page.evaluate(() => {
    const s = getComputedStyle(document.activeElement);
    return { el: document.activeElement.id, outline: `${s.outlineStyle} ${s.outlineWidth} ${s.outlineColor}`, boxShadow: s.boxShadow };
  });
  await page.screenshot({ path: `${out}/focus-curseur.png` });
  // Précision au doigt : taps successifs à 1 px d'écart sur le curseur du stock
  const boite = await page.locator("#reglage-joursStockCible").boundingBox();
  const lus = [];
  for (let dx = 0; dx <= 8; dx += 1) {
    await page.touchscreen.tap(boite.x + boite.width / 2 + dx, boite.y + boite.height / 2);
    lus.push(await page.locator("#reglage-joursStockCible").inputValue());
  }
  resultat.tapsStockPixelParPixel = lus;
  // Prix : peut-on viser exactement +5 % au doigt ?
  const bp = await page.locator("#reglage-coefficientPrixNonRemboursable").boundingBox();
  const prix = [];
  for (let dx = 0; dx <= 8; dx += 2) {
    await page.touchscreen.tap(bp.x + bp.width * 0.5 + dx, bp.y + bp.height / 2);
    prix.push(await page.locator("#reglage-coefficientPrixNonRemboursable").inputValue());
  }
  resultat.tapsPrix = prix;
  // Visibilité du bouton Enregistrer au repos (sous la barre du bas ?)
  await page.evaluate(() => window.scrollTo(0, 0));
  resultat.enregistrer = await page.evaluate(() => {
    const b = [...document.querySelectorAll("button")].find((x) => x.textContent.includes("Enregistrer les choix"));
    const nav = document.querySelector("nav[aria-label], nav");
    const r = b.getBoundingClientRect();
    const n = nav ? nav.getBoundingClientRect() : null;
    return { haut: Math.round(r.top), bas: Math.round(r.bottom), hauteur: Math.round(r.height), navHaut: n ? Math.round(n.top) : null, viewport: innerHeight };
  });
  // Retour après enregistrement : toast / région live / focus
  await page.locator("#reglage-partDirectGeneriques").focus();
  await page.keyboard.press("ArrowRight");
  const bouton = page.getByRole("button", { name: "Enregistrer les choix" });
  await bouton.scrollIntoViewIfNeeded();
  await bouton.focus();
  await page.keyboard.press("Enter");
  await page.waitForTimeout(150);
  resultat.pendant = await page.evaluate(() => ({
    busy: document.querySelectorAll("[aria-busy=true]").length,
    texteBouton: [...document.querySelectorAll("button")].find((x) => x.textContent.includes("Enregistrer"))?.textContent,
  }));
  await page.waitForTimeout(2500);
  resultat.apres = await page.evaluate(() => ({
    actif: document.activeElement?.tagName + "#" + (document.activeElement?.id || ""),
    statuts: [...document.querySelectorAll("[role=status],[role=alert],[aria-live]")].map((e) => (e.textContent || "").trim()).filter(Boolean),
    boutonDisabled: [...document.querySelectorAll("button")].find((x) => x.textContent.includes("Enregistrer"))?.disabled,
  }));
  await page.screenshot({ path: `${out}/apres-enregistrer.png` });
  // Valeur forcée hors limites dans le DOM : le navigateur la borne-t-il ?
  resultat.horsLimitesDom = await page.evaluate(() => {
    const i = document.querySelector("#reglage-joursStockCible");
    const res = {};
    for (const v of ["200", "-5", "abc", "", "30.5"]) { i.value = v; res[JSON.stringify(v)] = i.value; }
    return res;
  });
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/mesures.json`, JSON.stringify(resultat, null, 2));
console.log(JSON.stringify(resultat, null, 2));
