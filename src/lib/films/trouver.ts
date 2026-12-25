import { normalizeSearch } from "@/lib/normalize";
import type { Film } from "./types";

// Retrouver un titre cité dans une phrase (« voir Dune ») parmi les résultats de
// TMDB : règles pures, communes à la suggestion et à la feuille « Changer ».

const VERBE_VOIR_RE = /^(?:[àa]\s+)?(?:revoir|voir|regarder)\s+/i;
const TYPE_RE = /^(?:le film|la s[ée]rie)\s+/i;
/** Année entre parenthèses seulement : « 1917 » et « Blade Runner 2049 » sont des titres. */
const ANNEE_RE = /\s*\((\d{4})\)\s*$/;

/** « Voir le film Dune » → « Dune ». Un texte qui n'aurait plus rien est rendu tel quel. */
export function titreCite(texte: string): string {
  const propre = texte.trim();
  return propre.replace(VERBE_VOIR_RE, "").replace(TYPE_RE, "").trim() || propre;
}

/** « Dune (1984) » → la requête à envoyer à TMDB et l'année qui départage les homonymes. */
export function lireRequeteFilm(texte: string): { requete: string; annee: number | null } {
  const annee = ANNEE_RE.exec(texte);
  const requete = texte.replace(ANNEE_RE, "").trim();
  return annee && requete ? { requete, annee: Number(annee[1]) } : { requete: texte.trim(), annee: null };
}

/** L'année demandée d'abord, puis le titre exact ; sinon l'ordre de TMDB. */
export function classerResultats<T extends Pick<Film, "titre" | "annee">>(films: readonly T[], requete: string, annee: number | null): T[] {
  const cle = normalizeSearch(requete);
  const rang = (f: T) => (annee !== null && f.annee === annee ? 0 : 2) + (normalizeSearch(f.titre) === cle ? 0 : 1);
  return [...films].sort((a, b) => rang(a) - rang(b));
}
