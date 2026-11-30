// Suivi des requêtes de la comptabilité depuis Savoir (partie B) : la requête part-elle, répond-elle ?
import { createRequire } from "node:module"; import path from "node:path";
const req = createRequire(path.join(process.cwd(), "package.json"));
const { chromium } = req("playwright");
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: "fr-FR" });
const page = await ctx.newPage();
const t0 = Date.now();
page.on("request", (r) => { if (r.method() === "POST") console.log(Date.now() - t0, "REQ", r.url().slice(-30), r.headers()["next-action"]?.slice(0, 12)); });
page.on("requestfinished", async (r) => { if (r.method() === "POST") { const resp = await r.response(); console.log(Date.now() - t0, "FIN", resp?.status(), (await resp?.text().catch(() => ""))?.slice(0, 160).replace(/\n/g, " ")); } });
page.on("requestfailed", (r) => console.log("FAILED", r.url(), r.failure()?.errorText));
await page.goto("http://localhost:3100/officine/00000000-0000-4000-8000-0000000f0002", { waitUntil: "networkidle" });
console.log(Date.now() - t0, "loaded");
await page.getByRole("button", { name: "Compta" }).click(); await page.waitForTimeout(40000);
console.log("COMPTA:", (await page.evaluate(() => document.querySelector("main")?.innerText ?? document.body.innerText)).slice(0, 700).replace(/\n+/g, " | "));
await page.getByRole("button", { name: "Comprendre : explications et glossaire" }).click(); await page.waitForTimeout(3000);
console.log("EBE?", await page.locator("#indicateur-ebe").count(), await page.getByText(/EBE/).allInnerTexts());
await browser.close();
