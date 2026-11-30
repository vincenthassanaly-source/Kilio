// Position du glossaire dans Savoir (partie B), et ce que lit un lecteur d'écran du badge de confiance.
import { createRequire } from "node:module"; import path from "node:path";
const { chromium } = createRequire(path.join(process.cwd(), "package.json"))("playwright");
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: "fr-FR" })).newPage();
await page.goto("http://localhost:3100/officine/00000000-0000-4000-8000-0000000f0002", { waitUntil: "networkidle" });
await page.getByRole("button", { name: "Comprendre : explications et glossaire" }).click(); await page.waitForTimeout(1500);
console.log(await page.evaluate(() => ({ glossaireTop: Math.round(document.getElementById("comprendre-glossaire").getBoundingClientRect().top), ecran: innerHeight, docH: document.documentElement.scrollHeight })));
console.log(await page.locator("article").first().ariaSnapshot());
await b.close();
