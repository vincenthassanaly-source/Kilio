// Mesures ponctuelles (lecture seule) : tailles des cibles, typo du titre, durée de +13 semaines.
import { createRequire } from "node:module"; import path from "node:path";
const req = createRequire(path.join(process.cwd(), "package.json"));
const { chromium } = req("playwright");
const b = await chromium.launch(); const ctx = await b.newContext({ viewport: { width: 390, height: 844 }, hasTouch: true, locale: "fr-FR" });
const p = await ctx.newPage(); const base = "http://localhost:3100";
await p.goto(base + "/officine/00000000-0000-4000-8000-0000000f0001", { waitUntil: "networkidle" });
const m = await p.evaluate(() => {
  const r = (el) => { const x = el.getBoundingClientRect(); return `${el.textContent.trim()}: ${Math.round(x.width)}x${Math.round(x.height)} @x=${Math.round(x.left)}..${Math.round(x.right)}`; };
  const h1 = document.querySelector("main h1, h1"); const cs = getComputedStyle(h1);
  return { h1: `${h1.textContent} ${cs.fontSize} ${cs.fontWeight} ${cs.fontFamily.slice(0,30)}`, h1count: document.querySelectorAll("h1").length,
    boutons: [...document.querySelectorAll("main button, button")].filter(e=>/semaine|Bord|Réglages|Labos|Compta|Savoir/.test(e.textContent)).map(r),
    groupe: (()=>{const g=document.querySelector('[role=group]');const x=g.getBoundingClientRect();return `${Math.round(x.left)}..${Math.round(x.right)} scrollW=${g.scrollWidth} clientW=${g.clientWidth}`})() };
});
console.log(JSON.stringify(m, null, 1));
const t0 = Date.now();
await p.getByRole("button", { name: "+13 semaines" }).click();
await p.waitForTimeout(200);
console.log("aria-busy pendant:", await p.evaluate(() => [...document.querySelectorAll("[aria-busy=true]")].length), "status/live:", await p.evaluate(() => [...document.querySelectorAll("[aria-live],[role=status]")].map(e=>e.textContent.trim()).join(" | ")));
await p.getByText("semaine 13 ").first().waitFor({ timeout: 60000 });
console.log("+13 semaines (semaine 0→13) en ms :", Date.now() - t0);
// focus visible après clic sur Semaine suivante : où va le focus ?
await p.getByRole("button", { name: "Semaine suivante" }).click();
await p.getByText("semaine 14").first().waitFor({ timeout: 20000 });
console.log("focus après jeu :", await p.evaluate(() => document.activeElement?.textContent?.trim() + " disabled=" + document.activeElement?.disabled));
await p.goto(base + "/officine/00000000-0000-4000-8000-00000000dead", { waitUntil: "networkidle" });
console.log("introuvable h1:", await p.evaluate(() => document.querySelectorAll("h1").length), "liens:", await p.evaluate(() => [...document.querySelectorAll("main a")].map(a=>a.textContent).join("|")), "title:", await p.title());
await p.goto(base + "/officine/00000000-0000-4000-8000-0000000f0002", { waitUntil: "networkidle" });
console.log("title B:", await p.title());
await b.close();
