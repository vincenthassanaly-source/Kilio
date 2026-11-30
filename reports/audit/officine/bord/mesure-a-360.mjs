// Partie A (semaine 0) à 360 px : débordement des montants à 7 chiffres.
import { createRequire } from "node:module"; import path from "node:path";
const { chromium } = createRequire(path.join(process.cwd(), "package.json"))("playwright");
const b = await chromium.launch(); const p = await (await b.newContext({ viewport: { width: 360, height: 844 }, locale: "fr-FR" })).newPage();
await p.goto("http://localhost:3100/officine/00000000-0000-4000-8000-0000000f0001", { waitUntil: "networkidle" });
await p.getByText("Votre officine à la reprise").waitFor();
console.log(JSON.stringify(await p.evaluate(() => [...document.querySelectorAll("p.font-display")].map((e) => [e.textContent, e.scrollWidth, e.clientWidth]))));
await p.mouse.wheel(0, 300); await p.waitForTimeout(400);
await p.screenshot({ path: "reports/audit/officine/bord/mesures/a-depart-360.png" }); await b.close();
