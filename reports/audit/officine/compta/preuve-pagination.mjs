// Preuve : avec le faux Supabase d'origine, la Compta de B (1 162 lignes > 1 page de 1 000) se charge-t-elle ?
import { createRequire } from "node:module"; import path from "node:path";
const { chromium } = createRequire(path.join(process.cwd(), "package.json"))("playwright");
const b = await chromium.launch(); const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR" })).newPage();
await page.goto("http://localhost:3100/officine/00000000-0000-4000-8000-0000000f0002", { waitUntil: "networkidle" });
await page.getByRole("button", { name: "Compta" }).click(); const t0 = Date.now();
const ok = await page.getByRole("heading", { name: "Compte de résultat" }).waitFor({ timeout: 25000 }).then(() => true, () => false);
console.log("compta B chargée :", ok, Date.now() - t0, "ms");
await page.screenshot({ path: "reports/audit/officine/compta/mesures/preuve-mock-origine-B-25s.png" }); await b.close();
