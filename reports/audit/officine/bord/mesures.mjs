// Mesures DOM de l'onglet Bord (lecture seule) : tailles de police, zones tactiles,
// contrastes, débordement avec des montants extrêmes injectés côté client.
// Usage (racine du dépôt) : e2e/pile-isolee.sh node reports/audit/officine/bord/mesures.mjs
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
const req = createRequire(path.join(process.cwd(), "package.json"));
const { chromium } = req("playwright");
const base = "http://localhost:3100";
const B = "/officine/00000000-0000-4000-8000-0000000f0002";
const out = "reports/audit/officine/bord/mesures";
fs.mkdirSync(out, { recursive: true });
const browser = await chromium.launch();
const res = {};
for (const theme of ["light", "dark"]) {
  for (const width of [390, 360]) {
    const ctx = await browser.newContext({ viewport: { width, height: 844 }, hasTouch: true, locale: "fr-FR", colorScheme: theme });
    const page = await ctx.newPage();
    await page.goto(base + B, { waitUntil: "networkidle" });
    await page.getByText("Semaine du").first().waitFor();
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
      const liens = [...document.querySelectorAll("button[aria-label^='Comprendre :']")].map((b) => {
        const r = b.getBoundingClientRect(); const a = getComputedStyle(b, "::after");
        return { nom: b.getAttribute("aria-label"), texte: b.textContent, h: Math.round(r.height), w: Math.round(r.width), top: Math.round(r.top + scrollY), bottom: Math.round(r.bottom + scrollY), afterTop: a.top, afterBottom: a.bottom, textAlign: getComputedStyle(b).textAlign, contraste: ratio(b) };
      });
      const valeurs = [...document.querySelectorAll("p.font-display")].map((p) => ({ t: p.textContent, fs: getComputedStyle(p).fontSize, sw: p.scrollWidth, cw: p.clientWidth }));
      const eyebrows = [...document.querySelectorAll("p.text-small.text-ink-3")].slice(0, 2).map((p) => ({ t: p.textContent, contraste: ratio(p) }));
      const barres = [...document.querySelectorAll("ul[aria-label='Chiffre d\\'affaires par jour'] [role=img]")].map((d) => d.getAttribute("aria-label"));
      const svgs = [...document.querySelectorAll("svg[role=img]")].map((s) => s.getAttribute("aria-label"));
      const alertes = [...document.querySelectorAll("section h2")].map((h) => h.textContent);
      return { liens, valeurs, eyebrows, barres, svgs, alertes, debordement: document.documentElement.scrollWidth > innerWidth };
    });
    // Montants extrêmes injectés (simulation de valeurs possibles : découvert, gros CA annuel).
    const extreme = await page.evaluate(() => {
      const ps = [...document.querySelectorAll("p.font-display")];
      const F = new Intl.NumberFormat("fr-FR", { style: "currency", currency: "EUR", maximumFractionDigits: 0 }); const essais = [-1234567, 12345678, -12345678].map((v) => F.format(v));
      return essais.map((t) => { ps[2].textContent = t; return { t, sw: ps[2].scrollWidth, cw: ps[2].clientWidth, deborde: ps[2].scrollWidth > ps[2].clientWidth }; });
    });
    await page.screenshot({ path: `${out}/extreme-${theme}-${width}.png` });
    res[`${theme}-${width}`] = { ...m, extreme };
    await ctx.close();
  }
}
fs.writeFileSync(`${out}/mesures.json`, JSON.stringify(res, null, 2));
console.log(JSON.stringify(res["light-390"], null, 1));
console.log("dark liens", res["dark-390"].liens.map((l) => l.contraste), "eyebrows", res["dark-390"].eyebrows);
console.log("extremes 360", JSON.stringify(res["light-360"].extreme));
await browser.close();
