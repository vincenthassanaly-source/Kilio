// Officine : rendus que jsdom ne peut pas vérifier (hauteurs calculées, couleurs résolues).
// Données : partie B des fixtures du faux Supabase (rural, semaine 40), voir gen-officine-fixtures.ts.
import { test, expect } from "@playwright/test";

const PARTIE_B = "/officine/00000000-0000-4000-8000-0000000f0002";

test.describe("Bord de la partie B", () => {
  test("les barres des ventes ont des hauteurs proportionnelles aux montants", async ({ page }) => {
    await page.goto(PARTIE_B);
    const liste = page.getByRole("list", { name: "Chiffre d'affaires par jour" });
    await expect(liste).toBeVisible();

    const barres = liste.getByRole("img");
    await expect(barres).toHaveCount(7);
    const mesures: { nom: string; hauteur: number }[] = [];
    for (let i = 0; i < 7; i++) {
      const barre = barres.nth(i);
      const boite = await barre.boundingBox();
      mesures.push({ nom: (await barre.getAttribute("aria-label")) ?? "", hauteur: boite?.height ?? 0 });
    }

    const ouvertes = mesures.filter((m) => !m.nom.endsWith("fermé"));
    expect(ouvertes.length).toBeGreaterThanOrEqual(5);
    // Régression : toutes les barres étaient écrasées à la même hauteur (90 px) par la colonne flex.
    expect(new Set(ouvertes.map((m) => Math.round(m.hauteur))).size).toBeGreaterThanOrEqual(3);
    // La plus haute remplit la zone (hauteur de 7 rem moins la lettre du jour), les autres restent plus basses.
    const hauteurs = ouvertes.map((m) => m.hauteur);
    expect(Math.max(...hauteurs)).toBeGreaterThan(Math.min(...hauteurs) + 2);
    expect(Math.max(...hauteurs)).toBeGreaterThan(70);
  });

  test("les liens « Comprendre » ont un contraste de texte d'au moins 4,5:1 (AA)", async ({ page }) => {
    await page.goto(PARTIE_B);
    const lien = page.getByRole("button", { name: /Comprendre|Rotation|Taux de service/ }).first();
    await expect(lien).toBeVisible();

    const contraste = await lien.evaluate((el) => {
      // Couleur résolue en sRGB via un canvas (les couleurs oklch() ne se lisent pas directement).
      const enRgb = (css: string): [number, number, number, number] => {
        const c = document.createElement("canvas");
        c.width = c.height = 1;
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = css;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
        return [r, g, b, a / 255];
      };
      const luminance = ([r, g, b]: number[]) => {
        const l = [r, g, b].map((v) => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
      };
      const texte = enRgb(getComputedStyle(el).color);
      let fond: [number, number, number, number] = [255, 255, 255, 1];
      for (let n: Element | null = el; n; n = n.parentElement) {
        const c = enRgb(getComputedStyle(n).backgroundColor);
        if (c[3] > 0.99) {
          fond = c;
          break;
        }
      }
      const [a, b] = [luminance(texte), luminance(fond)].sort((x, y) => y - x);
      return (a + 0.05) / (b + 0.05);
    });

    expect(contraste).toBeGreaterThanOrEqual(4.5);
  });
});
