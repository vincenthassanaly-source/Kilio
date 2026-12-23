// Lecture du journal d'écritures du faux Supabase (e2e/mock-supabase.mjs,
// route /__writes) : permet de vérifier ce que l'app a réellement envoyé à la
// base, au-delà de ce qu'affiche l'écran.
import type { Locator, Page } from "@playwright/test";

const MOCK = process.env.E2E_SUPABASE_URL ?? "http://localhost:54321";

type Ecriture = { method: string; table: string; body: unknown };

/** Remet le faux Supabase dans son état initial (données et journal d'écritures). */
export async function reinitialiserMock(): Promise<void> {
  await fetch(`${MOCK}/__reset`);
}

/**
 * Corps des écritures reçues pour une table, à plat (un insert groupé donne une
 * ligne par élément). `methode` : POST = insert/upsert, PATCH = update,
 * DELETE = suppression.
 */
export async function ecritures(table: string, methode: "POST" | "PATCH" | "DELETE"): Promise<Record<string, unknown>[]> {
  const toutes: Ecriture[] = await (await fetch(`${MOCK}/__writes`)).json();
  return toutes
    .filter((e) => e.method === methode && e.table === table)
    .flatMap((e) => (Array.isArray(e.body) ? e.body : [e.body]) as Record<string, unknown>[]);
}

/** Simule une panne : `tables` répondent 500, `tmdb` répond 503. Sans argument, tout remarche. */
export async function simulerPanneDurable({ tables = [], tmdb = false }: { tables?: string[]; tmdb?: boolean } = {}): Promise<void> {
  await fetch(`${MOCK}/__panne?tables=${tables.join(",")}${tmdb ? "&tmdb=1" : ""}`);
}

/** Fait échouer (500) les prochaines requêtes du faux Supabase sur une table (`storage` : le stockage). */
export async function simulerPanne(table: string, methode: "GET" | "POST" | "PATCH" | "DELETE", fois = 1): Promise<void> {
  await fetch(`${MOCK}/__panne?table=${table}&methode=${methode}&fois=${fois}`);
}

/** Tape sans arrêt à l'endroit du bouton, jusqu'à ce qu'il ait disparu (animation de fermeture comprise). */
export async function marteler(page: Page, bouton: Locator): Promise<void> {
  await bouton.scrollIntoViewIfNeeded();
  const boite = (await bouton.boundingBox())!;
  const fin = Date.now() + 6000;
  while (Date.now() < fin && (await bouton.count()) > 0) {
    await page.mouse.click(boite.x + boite.width / 2, boite.y + boite.height / 2);
    await page.waitForTimeout(20);
  }
}

/** Pile isolée : sans carte réseau, Chromium se croit hors ligne. `window.__horsLigne = true` simule la coupure. */
export async function forcerEnLigne(page: Page): Promise<void> {
  await page.addInitScript(() =>
    Object.defineProperty(navigator, "onLine", { get: () => !(window as unknown as { __horsLigne?: boolean }).__horsLigne })
  );
}
