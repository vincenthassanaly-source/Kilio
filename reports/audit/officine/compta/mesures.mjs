// Mesures de l'onglet Compta (lecture seule) : temps de chargement, captures complètes
// de chaque vue (clair/sombre), débordements, montants affichés, contrastes, B après +13 semaines.
// Usage (racine du dépôt) : e2e/pile-isolee.sh node reports/audit/officine/compta/mesures.mjs
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
const req = createRequire(path.join(process.cwd(), "package.json"));
const { chromium } = req("playwright");
const base = "http://localhost:3100";
const P = { A: "/officine/00000000-0000-4000-8000-0000000f0001", B: "/officine/00000000-0000-4000-8000-0000000f0002" };
const out = "reports/audit/officine/compta/mesures";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const res = {};
const VUES = ["Résultat", "Bilan", "Balance", "Journal"];

async function attendreCompta(page) {
  const t0 = Date.now();
  await page.locator("h2", { hasText: /Compte de résultat|Actif|Balance générale|Dernières écritures/ }).first().waitFor({ timeout: 60000 }).catch(() => {});
  return Date.now() - t0;
}
async function mesurerVue(page) {
  return page.evaluate(() => {
    const lum = (c) => { const cv = document.createElement("canvas").getContext("2d"); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1); const [r, g, b] = cv.getImageData(0, 0, 1, 1).data; const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
    const bgOf = (el) => { while (el) { const b = getComputedStyle(el).backgroundColor; if (b && b !== "rgba(0, 0, 0, 0)") return b; el = el.parentElement; } return "white"; };
    const ratio = (el) => { const a = lum(getComputedStyle(el).color), b = lum(bgOf(el)); return +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2); };
    const sections = [...document.querySelectorAll("main section")].filter((s) => s.querySelector("h2"));
    const lignes = [];
    for (const s of sections) {
      for (const row of s.querySelectorAll(":scope > div, li")) {
        const spans = row.querySelectorAll(":scope > span");
        if (spans.length < 2) continue;
        const [g, d] = spans; const rg = g.getBoundingClientRect(), rd = d.getBoundingClientRect(), rr = row.getBoundingClientRect();
        lignes.push({ section: s.querySelector("h2").textContent, gauche: g.textContent, droite: d.textContent, h: Math.round(rr.height), lignesGauche: Math.round(rg.height / parseFloat(getComputedStyle(g).lineHeight || 20)), droiteW: Math.round(rd.width), droiteRight: Math.round(rd.right), droiteRetour: Math.round(rd.height) > 26, fs: getComputedStyle(row).fontSize, tab: getComputedStyle(d).fontVariantNumeric, contraste: ratio(d), contrasteGauche: ratio(g) });
      }
    }
    const petits = [...document.querySelectorAll("main .text-ink-3")].slice(0, 3).map((e) => ({ t: e.textContent.slice(0, 30), c: ratio(e), fs: getComputedStyle(e).fontSize }));
    return { titres: sections.map((s) => s.querySelector("h2").textContent), n: lignes.length, lignes, petits, debordement: document.documentElement.scrollWidth > innerWidth, hauteurDoc: document.documentElement.scrollHeight };
  });
}
async function parcourir(nom, id, theme, avant) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: "fr-FR", timezoneId: "Europe/Paris", colorScheme: theme });
  const page = await ctx.newPage();
  const actions = [];
  page.on("request", (r) => { if (r.method() === "POST") r._t0 = Date.now(); });
  page.on("requestfinished", async (r) => { if (r.method() === "POST") { const s = await r.sizes().catch(() => ({})); actions.push({ ms: Date.now() - r._t0, octets: s.responseBodySize }); } });
  await page.goto(base + id, { waitUntil: "networkidle" });
  if (avant) await avant(page);
  await page.getByRole("button", { name: "Compta" }).click();
  const chargement = await attendreCompta(page);
  const r = { chargement, vues: {} };
  for (const v of VUES) {
    await page.getByRole("button", { name: v, exact: true }).click();
    await page.waitForTimeout(400);
    r.vues[v] = await mesurerVue(page);
    await page.screenshot({ path: `${out}/${nom}-${v.normalize("NFD").replace(/[^\w]/g, "")}.png`, fullPage: true });
  }
  r.actionsServeur = actions;
  res[nom] = r;
  await ctx.close();
}
await parcourir("A-clair", P.A, "light");
await parcourir("B-clair", P.B, "light");
await parcourir("B-sombre", P.B, "dark");
await parcourir("B13-clair", P.B, "light", async (page) => {
  await page.getByRole("button", { name: "+13 semaines" }).click();
  await page.getByText("semaine 1 ·").first().waitFor({ timeout: 60000 }).catch(() => {});
  await page.waitForLoadState("networkidle");
  await page.screenshot({ path: `${out}/B13-bord.png`, fullPage: true });
});
fs.writeFileSync(`${out}/mesures.json`, JSON.stringify(res, null, 2));
for (const [k, v] of Object.entries(res)) {
  console.log(`\n### ${k} chargement=${v.chargement}ms actions=${JSON.stringify(v.actionsServeur)}`);
  for (const [vn, m] of Object.entries(v.vues)) {
    console.log(` ${vn}: ${m.n} lignes, débord=${m.debordement}, hauteur=${m.hauteurDoc}, petits=${JSON.stringify(m.petits)}`);
    const retours = m.lignes.filter((l) => l.droiteRetour || l.lignesGauche > 1).length;
    const cmin = Math.min(...m.lignes.map((l) => l.contraste)); console.log(`   retours à la ligne=${retours}, contraste min montants=${cmin}, tab=${m.lignes[0]?.tab}, fs=${m.lignes[0]?.fs}`);
    if (vn !== "Journal") for (const l of m.lignes) console.log(`   ${l.gauche.padEnd(55)} | ${l.droite} | h=${l.h}`);
    else for (const l of m.lignes.slice(0, 4).concat(m.lignes.slice(-3))) console.log(`   ${l.gauche} | ${l.droite} | h=${l.h}`);
  }
}
await browser.close();
