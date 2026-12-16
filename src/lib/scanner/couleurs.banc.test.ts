// Banc des couleurs de « Magique » : un logo ne doit pas noircir en son milieu, un tampon rouge à
// traits fins doit rester rouge.
import { describe, expect, it } from "vitest";
import { magicColor } from "./filtres";
import type { ImageDataLike } from "./geometrie";
import { pagesDeRendu, type PageRendu } from "./scenesEtendues";

const luma = (d: Uint8ClampedArray, i: number) => (77 * d[i] + 150 * d[i + 1] + 29 * d[i + 2]) / 256;

/** Part des pixels du logo sortis deux fois plus sombres que dans la référence. */
function partNoircie(sortie: ImageDataLike, page: PageRendu): number {
  const { width: w, height: h } = sortie;
  const [x0, y0, x1, y1] = page.zones.logo;
  let noircis = 0;
  let n = 0;
  for (let y = Math.ceil(y0 * h); y < Math.floor(y1 * h); y++) {
    for (let x = Math.ceil(x0 * w); x < Math.floor(x1 * w); x++) {
      const i = (y * w + x) * 4;
      if (luma(sortie.data, i) < 0.5 * luma(page.ideale.data, i)) noircis++;
      n++;
    }
  }
  return noircis / n;
}

/** Couleur moyenne des traits du tampon. */
function couleurTampon(sortie: ImageDataLike, ideale: ImageDataLike): [number, number, number] {
  const s: [number, number, number] = [0, 0, 0];
  let n = 0;
  for (let i = 0; i < ideale.data.length; i += 4) {
    if (ideale.data[i] !== 200 || ideale.data[i + 1] !== 32 || ideale.data[i + 2] !== 42) continue;
    for (let k = 0; k < 3; k++) s[k] += sortie.data[i + k];
    n++;
  }
  return [s[0] / n, s[1] / n, s[2] / n];
}

describe("Magique : logo et tampon", () => {
  const pages = pagesDeRendu();
  for (const page of [pages.normale, pages.ombreSurPhoto]) {
    const sortie = magicColor(page.image);
    const part = partNoircie(sortie, page);
    const [r, g, b] = couleurTampon(sortie, page.ideale);
    console.log(`${page.nom} : logo noirci ${(100 * part).toFixed(0)} %, tampon ${r.toFixed(0)},${g.toFixed(0)},${b.toFixed(0)}`);

    it(`ne noircit pas le logo (${page.nom})`, () => {
      expect(part).toBeLessThan(0.002);
    });
    it(`garde le tampon rouge (${page.nom})`, () => {
      expect(r).toBeGreaterThan(140);
      expect(r - Math.max(g, b)).toBeGreaterThan(100);
    });
  }
});
