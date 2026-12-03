// Vérification de deux points ouverts (doublon de création en ligne ; carte EBE de Savoir).
// Usage (racine du dépôt) : e2e/pile-isolee.sh node reports/audit/officine/verification/verif.mjs [creation|ebe]
import { createRequire } from "node:module";
import fs from "node:fs";
import path from "node:path";
const req = createRequire(path.join(process.cwd(), "package.json"));
const { chromium } = req("playwright");
const BASE = "http://localhost:3100", MOCK = "http://localhost:54321";
const OUT = path.resolve("reports/audit/officine/verification/captures");
fs.mkdirSync(OUT, { recursive: true });
const quoi = process.argv[2] ?? "creation";
const browser = await chromium.launch();
const log = (...a) => console.log(...a);
const writes = async () => { try { return await (await fetch(`${MOCK}/__writes`)).json(); } catch { return []; } };
const nbCreations = async () => { try { return (await (await fetch(`${MOCK}/rest/v1/officine_parties?select=id,nom`)).json()).length; } catch { return -1; } };

async function contexte(enLigne) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: "fr-FR", timezoneId: "Europe/Paris" });
  if (enLigne) await ctx.addInitScript(() => Object.defineProperty(Navigator.prototype, "onLine", { get: () => true, configurable: true }));
  // Trace qui appelle history.back() (pile d'appel, pour la cause).
  await ctx.addInitScript(() => { const b = history.back.bind(history); history.back = () => { console.log("HISTORY.BACK " + (new Error().stack ?? "").split("\n").slice(2, 5).join(" <- ")); b(); }; });
  const page = await ctx.newPage();
  page.on("console", (m) => { if (m.text().startsWith("HISTORY.BACK")) log("  " + m.text().slice(0, 300)); });
  page.on("pageerror", (e) => log("  pageerror", e.message));
  return { ctx, page };
}
const badge = (page) => page.getByText(/^Hors ligne/).count();

async function creation(enLigne, mode) {
  await fetch(`${MOCK}/__reset`).catch(() => {});
  const tag = `${enLigne ? "enligne" : "horsligne"}-${mode}`;
  const { ctx, page } = await contexte(enLigne);
  const t0 = Date.now();
  page.on("request", (r) => { if (r.method() === "POST") log(`  ${Date.now() - t0} ms POST ${r.headers()["next-action"]?.slice(0, 10) ?? ""}`); });
  page.on("framenavigated", (f) => { if (f === page.mainFrame()) log(`  ${Date.now() - t0} ms URL ${f.url()}`); });
  await page.goto(`${BASE}/officine`, { waitUntil: "networkidle" });
  log(`[${tag}] navigator.onLine=${await page.evaluate(() => navigator.onLine)} badgeHorsLigne=${await badge(page)}`);
  await page.screenshot({ path: `${OUT}/${tag}-01-liste.png` });
  const avant = await nbCreations();
  await page.getByRole("button", { name: /Ajouter une partie/ }).click();
  await page.getByLabel("Nom de la partie").fill(`Test ${tag}`);
  // Bouton de validation de la feuille : « Ajouter », puis « Ajout… » pendant la création.
  const bouton = page.getByRole("dialog").locator('button[type="submit"]');
  const t1 = Date.now();
  if (mode === "double") {
    await bouton.click();
    // Second tap dès que le bouton redevient actif (fenêtre setEnCours(false) → router.push).
    const reactive = await bouton.waitFor({ state: "visible", timeout: 100 }).then(() => page.waitForFunction(() => {
      const b = document.querySelector('[role="dialog"] button[type="submit"]');
      return b && !b.disabled;
    }, null, { timeout: 8000, polling: 10 })).then(() => true, () => false);
    log(`  bouton réactivé avant de quitter : ${reactive} (${Date.now() - t1} ms)`);
    if (reactive) await bouton.click({ timeout: 1000 }).then(() => log("  second tap envoyé"), (e) => log("  second tap impossible :", e.message.split("\n")[0]));
  } else {
    await bouton.click();
  }
  // Suivi pendant 8 s
  for (let i = 0; i < 16; i++) {
    await page.waitForTimeout(500);
    if (i === 3) await page.screenshot({ path: `${OUT}/${tag}-02-2s.png` });
  }
  await page.screenshot({ path: `${OUT}/${tag}-03-8s.png` });
  const url = page.url();
  const feuille = await page.getByRole("dialog").count();
  const titre = await page.locator("h1").allInnerTexts();
  log(`[${tag}] après 8 s : url=${url} feuilleOuverte=${feuille} h1=${JSON.stringify(titre)} créations=${(await nbCreations()) - avant}`);
  await ctx.close();
}

async function ebe() {
  await fetch(`${MOCK}/__reset`).catch(() => {});
  const { ctx, page } = await contexte(true);
  page.setDefaultTimeout(20000);
  await page.goto(`${BASE}/officine/00000000-0000-4000-8000-0000000f0002`, { waitUntil: "networkidle" });
  log(`[ebe] navigator.onLine=${await page.evaluate(() => navigator.onLine)}`);
  // Compta : compte de résultat
  await page.getByRole("button", { name: "Compta", exact: true }).click();
  await page.getByText(/EBE|Excédent brut/).first().waitFor({ timeout: 30000 }).catch(() => log("  compta : EBE non trouvé"));
  await page.waitForTimeout(800);
  const compta = await page.locator("main").innerText();
  const ligne = compta.split("\n").map((s, i, a) => (/EBE|Excédent brut/.test(s) ? `${s} | ${a[i + 1] ?? ""} | ${a[i + 2] ?? ""}` : null)).filter(Boolean);
  log("  compta lignes EBE :", JSON.stringify(ligne));
  await page.getByText(/EBE|Excédent brut/).first().scrollIntoViewIfNeeded().catch(() => {});
  await page.screenshot({ path: `${OUT}/ebe-01-compta-B.png` });
  await savoir(page, "ebe-02-B-semaine40");
  // +13 semaines
  await page.getByRole("button", { name: "+13 semaines" }).click();
  await page.waitForFunction(() => /semaine|janv/i.test(document.querySelector("h1 + p")?.textContent ?? ""), null, { timeout: 5000 }).catch(() => {});
  await page.waitForFunction(() => ![...document.querySelectorAll("button")].find((b) => b.textContent?.includes("+13 semaines"))?.disabled, null, { timeout: 60000 }).catch(() => log("  +13 toujours en cours"));
  await page.waitForTimeout(1500);
  log("  après +13 :", (await page.locator("h1 + p").innerText().catch(() => "?")));
  await page.screenshot({ path: `${OUT}/ebe-05-apres13.png` });
  await page.getByRole("button", { name: "Compta", exact: true }).click();
  await page.waitForTimeout(4000);
  const compta2 = (await page.locator("main").innerText()).split("\n");
  log("  compta après +13 :", JSON.stringify(compta2.map((s, i, a) => (/EBE|Chiffre d'affaires|Exercice|Excédent/.test(s) ? `${s} | ${a[i + 1] ?? ""}` : null)).filter(Boolean)));
  await page.screenshot({ path: `${OUT}/ebe-06-compta-apres13.png` });
  await savoir(page, "ebe-07-B-semaine53");
  await ctx.close();
}

async function savoir(page, tag) {
  await page.getByRole("button", { name: "Comprendre : explications et glossaire" }).click();
  const t = Date.now();
  await page.waitForFunction(() => document.querySelector("#indicateur-ebe") || /L'EBE apparaît après|n'a pas pu/.test(document.body.innerText), null, { timeout: 30000 }).catch(() => {});
  const carte = page.locator("#indicateur-ebe");
  const n = await carte.count();
  const message = await page.getByText(/Calcul de l'EBE en cours|L'EBE apparaît après|L'EBE n'a pas pu/).allInnerTexts();
  log(`[${tag}] carte EBE=${n} (${Date.now() - t} ms) message=${JSON.stringify(message)}`);
  if (n) { await carte.scrollIntoViewIfNeeded(); log("  carte :", JSON.stringify(await carte.innerText())); }
  else await page.getByText(/EBE/).first().scrollIntoViewIfNeeded().catch(() => {});
  await page.screenshot({ path: `${OUT}/${tag}-a-carte.png` });
  for (const [nom, cle] of [["Excédent brut d'exploitation", "ebe"], ["Capacité d'autofinancement", "caf"]]) {
    await page.getByRole("button", { name: new RegExp(nom) }).first().click();
    await page.locator(`#terme-${cle}`).getByRole("button", { name: "Voir le chiffre dans le jeu" }).click().catch((e) => log("  pas de lien", cle, e.message.split("\n")[0]));
    await page.waitForTimeout(700);
    const visible = n ? await carte.evaluate((el) => { const r = el.getBoundingClientRect(); return r.top >= -5 && r.top < innerHeight; }) : false;
    log(`  ${cle} → Voir le chiffre : carte EBE à l'écran=${visible}`);
    await page.screenshot({ path: `${OUT}/${tag}-b-${cle}-voir-chiffre.png` });
  }
}

if (quoi === "creation") {
  for (const enLigne of [false, true]) for (const mode of ["simple", "double"]) await creation(enLigne, mode);
} else await ebe();
await browser.close();
