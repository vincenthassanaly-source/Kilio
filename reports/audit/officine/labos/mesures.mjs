// Mesures DOM de l'onglet Labos (lecture seule) : zones tactiles, contrastes, tailles,
// noms accessibles, focus clavier, rendu à 360 px.
// Usage (racine du dépôt) : e2e/pile-isolee.sh node reports/audit/officine/labos/mesures.mjs
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
const req = createRequire(path.join(process.cwd(), "package.json"));
const { chromium } = req("playwright");
const base = "http://localhost:3100";
const A = "/officine/00000000-0000-4000-8000-0000000f0001";
const out = "reports/audit/officine/labos/mesures";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const res = {};
for (const theme of ["light", "dark"]) {
  for (const width of [390, 360]) {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: true, locale: "fr-FR", colorScheme: theme });
    const page = await ctx.newPage();
    await page.goto(base + A, { waitUntil: "networkidle" });
    await page.getByRole("button", { name: /^Laboratoires$/ }).click();
    await page.getByRole("button", { name: /Voir sa proposition/ }).first().click();
    await page.getByRole("button", { name: /^Accepter/ }).first().waitFor();
    const m = await page.evaluate(() => {
      const lum = (c) => {
        const cv = document.createElement("canvas").getContext("2d");
        cv.fillStyle = c; cv.fillRect(0, 0, 1, 1);
        const [r, g, b] = cv.getImageData(0, 0, 1, 1).data;
        const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
        return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
      };
      const bgOf = (el) => { while (el) { const b = getComputedStyle(el).backgroundColor; if (b && b !== "rgba(0, 0, 0, 0)") return b; el = el.parentElement; } return "white"; };
      const ratio = (el) => { const a = lum(getComputedStyle(el).color), b = lum(bgOf(el)); return +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2); };
      const box = (el) => { const r = el.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height) }; };
      const sliders = [...document.querySelectorAll("input[type=range]")].map((s) => ({ ...box(s), nom: s.labels?.[0]?.textContent, valuetext: s.getAttribute("aria-valuetext"), accent: getComputedStyle(s).accentColor }));
      const valeurs = [...document.querySelectorAll("span.text-label.tabular-nums")].map((s) => ({ t: s.textContent, ...box(s), lignes: Math.round(s.getBoundingClientRect().height / parseFloat(getComputedStyle(s).lineHeight)) }));
      const dd = [...document.querySelectorAll("dd")].slice(0, 3).map((d) => ({ t: d.textContent, fs: getComputedStyle(d).fontSize }));
      const h3 = [...document.querySelectorAll("section h3")].map((h) => ({ t: h.textContent, fs: getComputedStyle(h).fontSize, fam: getComputedStyle(h).fontFamily.split(",")[0] }));
      const meta = [...document.querySelectorAll("section p.text-small")].slice(0, 2).map((p) => ({ t: p.textContent.slice(0, 40), contraste: ratio(p) }));
      const boutons = [...document.querySelectorAll("section button")].slice(0, 3).map((b) => ({ t: b.textContent, ...box(b) }));
      const status = [...document.querySelectorAll("[role=status]")].map((s) => s.textContent.slice(0, 60));
      return { sliders, valeurs, dd, h3, meta, boutons, status, debordement: document.documentElement.scrollWidth > innerWidth };
    });
    // Focus clavier sur le curseur : anneau visible ?
    await page.locator("input[type=range]").first().focus();
    const focus = await page.evaluate(() => { const s = getComputedStyle(document.activeElement); return { outline: s.outlineStyle + " " + s.outlineWidth + " " + s.outlineColor, boxShadow: s.boxShadow }; });
    await page.locator("input[type=range]").first().scrollIntoViewIfNeeded();
    await page.screenshot({ path: `${out}/focus-curseur-${theme}-${width}.png` });
    res[`${theme}-${width}`] = { ...m, focus };
    await ctx.close();
  }
}
await browser.close();
fs.writeFileSync(`${out}/mesures.json`, JSON.stringify(res, null, 2));
console.log(JSON.stringify(res, null, 1));
