// Recherche globale : comparaison sans accents ni casse (fonctions pures).
import { normalizeSearch } from "@/lib/normalize";
import { echapperLike } from "@/lib/supabase/like";

/** Texte comparable : sans accents, en minuscules, « œ » écrit « oe ». */
export function sansAccents(texte: string): string {
  return normalizeSearch(texte).replace(/œ/g, "oe").replace(/æ/g, "ae");
}

export function contient(champ: string | null | undefined, recherche: string): boolean {
  return Boolean(champ) && sansAccents(champ!).includes(sansAccents(recherche));
}

/**
 * Motif `ilike` « contient » qui ignore les accents : `ilike` distingue
 * « creme » de « crème », donc chaque lettre qui peut porter un accent devient
 * `_` (n'importe quel caractère). Trop large par construction : filtrer
 * ensuite avec `contient`.
 */
export function motifSansAccents(recherche: string): string {
  const base = echapperLike(sansAccents(recherche))
    .replace(/oe|ae/g, "%")
    .replace(/[aceinouy]/g, "_");
  return `%${base}%`;
}

const AVANT = 20;
const LONGUEUR_EXTRAIT = 120;

/** Début du texte, ou passage autour du mot trouvé s'il est plus loin. */
export function extraitAutour(texte: string | null | undefined, recherche: string): string {
  const plat = (texte ?? "").replace(/\s+/g, " ").trim();
  const position = sansAccents(plat).indexOf(sansAccents(recherche));
  const debut = position > AVANT * 2 ? position - AVANT : 0;
  return `${debut > 0 ? "…" : ""}${plat.slice(debut, debut + LONGUEUR_EXTRAIT)}`;
}
