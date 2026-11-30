// Vérifie combien de semaines « +13 semaines » joue réellement, depuis l'onglet Compta puis depuis le Bord.
import { createRequire } from "node:module"; import path from "node:path";
const { chromium } = createRequire(path.join(process.cwd(), "package.json"))("playwright");
const b = await chromium.launch();
for (const onglet of ["Compta", "Bord"]) {
  await fetch("http://localhost:54321/__reset").catch(() => {});
  const page = await (await b.newContext({ viewport: { width: 390, height: 844 }, locale: "fr-FR" })).newPage();
  const posts = [];
  page.on("request", (r) => { if (r.method() === "POST") posts.push({ t: Date.now(), action: r.headers()["next-action"]?.slice(0, 8) }); });
  await page.goto("http://localhost:3100/officine/00000000-0000-4000-8000-0000000f0002", { waitUntil: "networkidle" });
  if (onglet === "Compta") { await page.getByRole("button", { name: "Compta" }).click(); await page.getByRole("heading", { name: "Compte de résultat" }).waitFor({ timeout: 20000 }); }
  const t0 = Date.now(); posts.length = 0;
  await page.getByRole("button", { name: "+13 semaines" }).click();
  const vus = [];
  for (let i = 0; i < 40; i++) { const t = await page.locator("header p").first().textContent(); if (vus.at(-1)?.t !== t) vus.push({ ms: Date.now() - t0, t: t.split(" · prochaine")[0] }); await page.waitForTimeout(500); }
  const w = await (await fetch("http://localhost:54321/__writes")).json().catch(() => []);
  const rpc = w.filter((x) => String(x.table).includes("avancer"));
  console.log(onglet, "semaines vues :", JSON.stringify(vus), "| RPC avancer :", rpc.length, "| POST :", JSON.stringify(posts.map((p) => [p.t - t0, p.action])));
}
await b.close();
