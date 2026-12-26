import { normalizeSearch } from "@/lib/normalize";
import type { Fiche } from "./types";

function texteDeFiche(f: Fiche): string {
  return normalizeSearch(
    [
      f.titre,
      f.marque,
      f.categorie,
      f.contenu,
      ...f.lignes.flatMap((l) => [l.libelle, l.dose, l.note]),
      ...f.concentrations.map((c) => c.nom),
      ...f.questions.flatMap((q) => [q.question, q.reponse]),
    ].join(" ")
  );
}

/** Fiches contenant tous les mots cherchés, dans la catégorie choisie (vide : toutes). */
export function filtrerFiches(fiches: Fiche[], requete: string, categorie: string): Fiche[] {
  const mots = normalizeSearch(requete).split(/\s+/).filter(Boolean);
  return fiches.filter((f) => {
    if (categorie && f.categorie !== categorie) return false;
    if (mots.length === 0) return true;
    const texte = texteDeFiche(f);
    return mots.every((m) => texte.includes(m));
  });
}

export function categoriesDe(fiches: Fiche[]): string[] {
  return [...new Set(fiches.map((f) => f.categorie).filter(Boolean))].sort((a, b) => a.localeCompare(b, "fr"));
}
