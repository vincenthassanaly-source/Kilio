/**
 * Texte de recherche : sans accents, en minuscules, avec les ligatures
 * développées (« œuf » se trouve en tapant « oeuf », « cœur » en tapant
 * « coeur », et inversement).
 */
export function normalizeSearch(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/œ/g, "oe")
    .replace(/æ/g, "ae")
    .trim();
}
