// Mesures DOM de l'onglet Savoir (lecture seule) : textes, EBE, contrastes, zones tactiles,
// focus après « Voir la notion », captures pleine page clair/sombre, parties A et B.
// Usage (racine du dépôt) : e2e/pile-isolee.sh node reports/audit/officine/savoir/mesures.mjs
import { createRequire } from "node:module";
import path from "node:path";
import fs from "node:fs";
const req = createRequire(path.join(process.cwd(), "package.json"));
const { chromium } = req("playwright");
const base = "http://localhost:3100";
const P = { A: "/officine/00000000-0000-4000-8000-0000000f0001", B: "/officine/00000000-0000-4000-8000-0000000f0002" };
const out = "reports/audit/officine/savoir/mesures";
const browser = await chromium.launch();
const res = {};
const mesurer = () => {
  const lum = (c) => { const cv = document.createElement("canvas").getContext("2d"); cv.fillStyle = c; cv.fillRect(0, 0, 1, 1);
    const [r, g, b] = cv.getImageData(0, 0, 1, 1).data; const f = (v) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const bgOf = (el) => { while (el) { const b = getComputedStyle(el).backgroundColor; if (b && b !== "rgba(0, 0, 0, 0)") return b; el = el.parentElement; } return "white"; };
  const ratio = (el) => { const a = lum(getComputedStyle(el).color), b = lum(bgOf(el)); return +((Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)).toFixed(2); };
  const uniq = (arr) => [...new Map(arr.map((x) => [x.cls + x.contraste, x])).values()];
  const boutonsNotion = [...document.querySelectorAll("button")].filter((b) => /Voir la notion|Voir le chiffre/.test(b.textContent)).map((b) => ({ t: b.textContent, contraste: ratio(b), h: Math.round(b.getBoundingClientRect().height) }));
  const pills = uniq([...document.querySelectorAll("span")].filter((s) => /^(Confiance [ABCN]|Proche|Au-dessus|En dessous)$/.test(s.textContent)).map((s) => ({ cls: s.textContent, contraste: ratio(s), fs: getComputedStyle(s).fontSize, title: s.title })));
  const meta = uniq([...document.querySelectorAll("p,h3,a")].filter((p) => p.offsetParent).map((p) => ({ cls: p.className.split(" ").filter((c) => c.startsWith("text-")).join(" "), contraste: ratio(p) }))).sort((a, b) => a.contraste - b.contraste).slice(0, 6);
  const cartes = [...document.querySelectorAll("article[id^=indicateur-]")].map((a) => a.innerText.replace(/\n+/g, " | "));
  const valeurs = [...document.querySelectorAll("article p.font-display")].map((p) => getComputedStyle(p).fontSize);
  const debrief = document.querySelector("section")?.innerText;
  const titres = [...document.querySelectorAll("h1,h2,h3")].map((h) => h.tagName + " " + h.textContent);
  const petits = [...document.querySelectorAll("button, a, input")].filter((b) => b.offsetParent).map((b) => { const r = b.getBoundingClientRect(); return { t: (b.textContent || b.getAttribute("aria-label") || b.tagName).slice(0, 40), h: Math.round(r.height), w: Math.round(r.width) }; }).filter((x) => x.h < 24);
  const scrollMargin = getComputedStyle(document.querySelector("[id^=terme-]") || document.body).scrollMarginTop;
  return { debrief, cartes, valeurs, boutonsNotion, pills, metaMinContraste: meta, titres, petits, scrollMargin, debordement: document.documentElement.scrollWidth > innerWidth };
};
for (const [nomP, url] of Object.entries(P)) for (const theme of ["light", "dark"]) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: "fr-FR", colorScheme: theme });
  const page = await ctx.newPage();
  await page.goto(base + url, { waitUntil: "networkidle" });
  await page.getByRole("button", { name: "Comprendre : explications et glossaire" }).click();
  await page.waitForTimeout(3000);
  // Déplier toutes les « Règle et source » et la notion MBG pour mesurer les liens.
  for (const b of await page.getByRole("button", { name: "Règle et source" }).all()) await b.click();
  await page.getByRole("button", { name: /^Marge brute globale/ }).click().catch(() => {});
  await page.waitForTimeout(300);
  const m = await page.evaluate(mesurer);
  await page.screenshot({ path: `${out}/${nomP}-${theme}-plein.png`, fullPage: true });
  // Focus après « Voir la notion » (clavier).
  let focus = null;
  const voir = page.getByRole("button", { name: /Voir la notion/ }).first();
  if (await voir.count()) { await voir.focus(); await page.keyboard.press("Enter"); await page.waitForTimeout(500);
    focus = await page.evaluate(() => ({ actif: document.activeElement?.tagName + " " + (document.activeElement?.textContent || "").slice(0, 40), haut: Math.round(document.querySelector("#terme-mbg")?.getBoundingClientRect().top ?? -1) })); }
  res[`${nomP}-${theme}`] = { ...m, focus };
  await ctx.close();
}
fs.writeFileSync(`${out}/mesures.json`, JSON.stringify(res, null, 2));
for (const [k, v] of Object.entries(res)) console.log(k, JSON.stringify({ ...v, debrief: undefined, cartes: k.endsWith("light") ? v.cartes : v.cartes.length }, null, 1));
await browser.close();
