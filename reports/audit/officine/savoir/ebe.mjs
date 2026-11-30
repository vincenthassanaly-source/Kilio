// Vérifie la présence de l'EBE dans Savoir (partie B), les requêtes, et le lien « Voir le chiffre » de la CAF.
// Usage : e2e/pile-isolee.sh node reports/audit/officine/savoir/ebe.mjs
import { createRequire } from "node:module"; import path from "node:path";
const req = createRequire(path.join(process.cwd(), "package.json"));
const { chromium } = req("playwright");
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: "fr-FR" });
const page = await ctx.newPage();
const reqs = []; page.on("response", (r) => { if (r.request().method() === "POST") reqs.push(`${r.status()} ${r.url().slice(-40)}`); });
page.on("console", (m) => console.log("console", m.type(), m.text().slice(0, 200)));
await page.goto("http://localhost:3100/officine/00000000-0000-4000-8000-0000000f0002", { waitUntil: "networkidle" });
await page.getByRole("button", { name: "Comprendre : explications et glossaire" }).click();
await page.waitForTimeout(6000);
const t = await page.evaluate(() => [...document.querySelectorAll("section")][1]?.innerText);
console.log("SECTION INDICATEURS:\n", t?.slice(0, 300), "\n...\n", t?.slice(-400));
console.log("POST", reqs);
// Compta pour comparer
await page.getByRole("button", { name: "Compta" }).click(); await page.waitForTimeout(3000);
const c = await page.evaluate(() => document.body.innerText.match(/.{0,80}(EBE|Excédent).{0,80}/g));
console.log("COMPTA EBE", c);
await page.getByRole("button", { name: "Comprendre : explications et glossaire" }).click(); await page.waitForTimeout(3000);
console.log("APRES COMPTA, EBE carte ?", await page.locator("#indicateur-ebe").count());
await page.getByRole("button", { name: /^Capacité/ }).click();
await page.getByRole("button", { name: "Voir le chiffre dans le jeu" }).click(); await page.waitForTimeout(800);
console.log("scrollY apres voir chiffre CAF", await page.evaluate(() => scrollY));
await page.screenshot({ path: "reports/audit/officine/savoir/mesures/b-caf-voir-chiffre.png" });
await browser.close();
