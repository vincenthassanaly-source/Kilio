// Mesures DOM des graphiques de l'onglet Bord (lecture seule). Lancer via e2e/pile-isolee.sh depuis la racine.
import fs from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";
const req = createRequire(path.join(process.cwd(), "package.json"));
const { chromium } = req("playwright");
const out = "reports/audit/officine/graphiques/mesures";
fs.mkdirSync(out, { recursive: true });
const B = "/officine/00000000-0000-4000-8000-0000000f0002";
const browser = await chromium.launch();
const res = {};
for (const theme of ["light", "dark"]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, isMobile: true, colorScheme: theme, locale: "fr-FR" });
  const page = await ctx.newPage();
  await page.goto("http://localhost:3100" + B, { waitUntil: "networkidle" });
  await page.getByText("Évolution récente").waitFor();
  res[theme] = await page.evaluate(() => {
    const parse = (c) => c;
    const bars = [...document.querySelectorAll('ul[aria-label="Chiffre d\'affaires par jour"] [role=img]')].map((b) => ({
      label: b.getAttribute("aria-label"), styleH: b.style.height, renduPx: Math.round(b.getBoundingClientRect().height), largeurPx: Math.round(b.getBoundingClientRect().width),
      li: Math.round(b.parentElement.getBoundingClientRect().height), bg: getComputedStyle(b).backgroundColor,
    }));
    const ul = document.querySelector('ul[aria-label="Chiffre d\'affaires par jour"]');
    const lettres = [...ul.querySelectorAll("span")].map((s) => ({ t: s.textContent, fs: getComputedStyle(s).fontSize, color: getComputedStyle(s).color }));
    const svgs = [...document.querySelectorAll("svg[role=img]")].filter((s) => s.querySelector("polyline")).map((s) => {
      const r = s.getBoundingClientRect(); const pl = s.querySelector("polyline");
      return { label: s.getAttribute("aria-label"), w: Math.round(r.width), h: Math.round(r.height), n: pl.getAttribute("points").split(" ").length, stroke: getComputedStyle(s).color, title: !!s.querySelector("title"), tabindex: s.getAttribute("tabindex") };
    });
    const carte = [...document.querySelectorAll("section")].find((s) => s.textContent.includes("Évolution récente"));
    const surface = getComputedStyle(carte).backgroundColor;
    const eyebrows = [...carte.querySelectorAll("p")].map((p) => ({ t: p.textContent, fs: getComputedStyle(p).fontSize, color: getComputedStyle(p).color }));
    return { bars, lettres, svgs, surface, eyebrows, carteTexte: carte.innerText, html: document.documentElement.className, overflowX: document.documentElement.scrollWidth > innerWidth };
  });
  // arbre d'accessibilité de la carte « Évolution récente » et « Ventes »
  const snap = await page.locator("section", { hasText: "Évolution récente" }).ariaSnapshot().catch((e) => String(e));
  const snap2 = await page.locator("section", { hasText: "Ventes de la semaine" }).ariaSnapshot().catch((e) => String(e));
  res[theme].aria = { evolution: snap, ventes: snap2 };
  // tap sur la courbe : quelque chose change-t-il ?
  const svg = page.locator('svg[aria-label="Évolution de la trésorerie"]');
  await svg.scrollIntoViewIfNeeded();
  const avant = await page.locator("section", { hasText: "Évolution récente" }).innerText();
  await svg.tap({ position: { x: 150, y: 20 } });
  await page.waitForTimeout(400);
  res[theme].tapChange = avant !== (await page.locator("section", { hasText: "Évolution récente" }).innerText());
  await page.locator("section", { hasText: "Ventes de la semaine" }).screenshot({ path: `${out}/ventes-${theme}.png` });
  await page.locator("section", { hasText: "Évolution récente" }).screenshot({ path: `${out}/evolution-${theme}.png` });
  // focus clavier : les graphiques sont-ils atteignables ?
  await ctx.close();
}
// Zoom texte 200 % (accessibilité) sur la carte ventes
{
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 1, locale: "fr-FR" });
  const page = await ctx.newPage();
  await page.goto("http://localhost:3100" + B, { waitUntil: "networkidle" });
  await page.addStyleTag({ content: "html{font-size:200% !important}" });
  await page.waitForTimeout(300);
  await page.locator("section", { hasText: "Ventes de la semaine" }).screenshot({ path: `${out}/ventes-texte-200.png` });
  await page.locator("section", { hasText: "Évolution récente" }).screenshot({ path: `${out}/evolution-texte-200.png` });
  res.zoom200overflow = await page.evaluate(() => document.documentElement.scrollWidth > innerWidth);
  await ctx.close();
}
await browser.close();
fs.writeFileSync(`${out}/mesures.json`, JSON.stringify(res, null, 2));
console.log(JSON.stringify(res, null, 2));
