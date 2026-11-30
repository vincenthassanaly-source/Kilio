// Captures défilées de l'onglet Compta (le contenu dépasse l'écran) : B clair/sombre, A, B après +13 semaines.
// Usage : reports/audit/officine/compta/outil/pile-isolee-offset.sh node reports/audit/officine/compta/defilement.mjs
import { createRequire } from "node:module"; import path from "node:path"; import fs from "node:fs";
const { chromium } = createRequire(path.join(process.cwd(), "package.json"))("playwright");
const out = "reports/audit/officine/compta/defilement"; fs.mkdirSync(out, { recursive: true });
const B = "/officine/00000000-0000-4000-8000-0000000f0002", A = "/officine/00000000-0000-4000-8000-0000000f0001";
const browser = await chromium.launch();
async function run(nom, url, theme, vues, avant) {
  const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: "fr-FR", timezoneId: "Europe/Paris", colorScheme: theme });
  const page = await ctx.newPage();
  await page.goto("http://localhost:3100" + url, { waitUntil: "networkidle" });
  if (avant) await avant(page);
  await page.getByRole("button", { name: "Compta" }).click();
  await page.getByRole("heading", { name: "Compte de résultat" }).waitFor({ timeout: 30000 });
  const info = {};
  for (const v of vues) {
    await page.getByRole("button", { name: v, exact: true }).click(); await page.waitForTimeout(300);
    for (let i = 0; i < 12; i++) {
      await page.screenshot({ path: `${out}/${nom}-${v.normalize("NFD").replace(/[^\w]/g, "")}-${i}.png` });
      const fin = await page.evaluate(() => { const el = [...document.querySelectorAll("*")].find((e) => e.scrollHeight > e.clientHeight + 10 && /auto|scroll/.test(getComputedStyle(e).overflowY)) ?? document.scrollingElement; const y = el.scrollTop; el.scrollTop += 560; return el.scrollTop === y; });
      await page.waitForTimeout(150);
      if (fin) break;
    }
    info[v] = await page.evaluate(() => { const el = [...document.querySelectorAll("*")].find((e) => e.scrollHeight > e.clientHeight + 10 && /auto|scroll/.test(getComputedStyle(e).overflowY)); const h = el?.scrollHeight; if (el) el.scrollTop = 0; return { scrollH: h, tag: el?.tagName }; });
  }
  console.log(nom, JSON.stringify(info));
  await ctx.close();
}
await run("B-clair", B, "light", ["Résultat", "Bilan", "Journal"]);
await run("B-sombre", B, "dark", ["Résultat", "Bilan"]);
await run("A-clair", A, "light", ["Résultat", "Journal"]);
await run("B13", B, "light", ["Résultat", "Bilan", "Journal"], async (page) => {
  await page.getByRole("button", { name: "+13 semaines" }).click();
  await page.getByText(/semaine 1 ·|semaine 1$/).first().waitFor({ timeout: 60000 }).catch(() => {});
  await page.waitForLoadState("networkidle");
});
await browser.close();
