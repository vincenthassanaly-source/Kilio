// @vitest-environment node
import { readdirSync, readFileSync, statSync } from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";

// Garde-fou du lot 14 : le module officine tutoie partout, comme le reste de
// Kilio. Ce test parcourt les sources du module (interface, moteur, pédagogie,
// règles, actions serveur et leurs tests) et refuse tout vouvoiement :
// « vous », « votre », « vos », et les formes en -ez (« Choisissez »,
// « Réessayez », « vous avez »…). Les URL sont ignorées (une source citée peut
// contenir « votre » dans son adresse).

const RACINE = process.cwd();
const CIBLES = [
  "src/app/(app)/officine",
  "src/lib/officine",
  "src/app/actions/officine.ts",
  "src/app/actions/officine.test.ts",
];
const CE_FICHIER = path.join(RACINE, "src/lib/officine/tutoiement.test.ts");

const VOUVOIEMENT = /\b(vous|votre|vos)\b/giu;
// Mots en -ez qui ne sont pas des formes verbales de vouvoiement.
const MOTS_EN_EZ_PERMIS = new Set(["chez", "assez", "nez", "rez"]);
const MOT_EN_EZ = /(?<![\p{L}\p{N}_])[\p{L}]+ez(?![\p{L}\p{N}_])/gu;
const URL = /https?:\/\/\S+/g;

function fichiers(cible: string): string[] {
  const chemin = path.join(RACINE, cible);
  if (!statSync(chemin).isDirectory()) return [chemin];
  return readdirSync(chemin, { recursive: true, encoding: "utf8" })
    .map((relatif) => path.join(chemin, relatif))
    .filter((f) => /\.(ts|tsx)$/.test(f) && statSync(f).isFile());
}

function infractions(): string[] {
  const trouvees: string[] = [];
  for (const fichier of CIBLES.flatMap(fichiers)) {
    if (fichier === CE_FICHIER) continue;
    readFileSync(fichier, "utf8")
      .split("\n")
      .forEach((ligne, i) => {
        const texte = ligne.replace(URL, "");
        const mots = [
          ...(texte.match(VOUVOIEMENT) ?? []),
          ...(texte.match(MOT_EN_EZ) ?? []).filter((m) => !MOTS_EN_EZ_PERMIS.has(m.toLowerCase())),
        ];
        if (mots.length > 0) trouvees.push(`${path.relative(RACINE, fichier)}:${i + 1} (${mots.join(", ")})`);
      });
  }
  return trouvees;
}

describe("module officine : tutoiement partout", () => {
  it("aucun vouvoiement (vous, votre, vos, formes en -ez) dans les sources", () => {
    expect(infractions()).toEqual([]);
  });

  it("le détecteur repère bien les formes de vouvoiement", () => {
    expect("Choisissez votre remise".match(MOT_EN_EZ)).toEqual(["Choisissez"]);
    expect("Vous pourrez renégocier".match(VOUVOIEMENT)).toEqual(["Vous"]);
    expect("chez Pharmédis".match(MOT_EN_EZ)?.filter((m) => !MOTS_EN_EZ_PERMIS.has(m))).toEqual([]);
  });
});
