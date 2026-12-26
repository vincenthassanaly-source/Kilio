// Validation d'une fiche : appelée par la Server Action (l'entrée vient du
// client, non fiable) et par le formulaire pour afficher le refus tout de suite.
import { estUrlHttp } from "@/lib/url-sure";
import type { Concentration, FicheSaisie, LigneDose, QuestionLibre } from "./types";

export const FICHE_VIDE: FicheSaisie = {
  titre: "",
  marque: "",
  categorie: "",
  contenu: "",
  lignes: [],
  concentrations: [],
  questions: [],
  source_libelle: "",
  source_url: "",
  a_verifier: false,
};

export const LONGUEURS = { titre: 120, categorie: 60, contenu: 10000, court: 300, url: 1000 } as const;
const LIGNES_MAX = 80;

type Resultat = { ok: true; fiche: FicheSaisie } | { ok: false; erreur: string };

function texte(v: unknown, max: number): string {
  return typeof v === "string" ? v.trim().slice(0, max) : "";
}

function positif(v: unknown): number | null {
  return typeof v === "number" && Number.isFinite(v) && v > 0 ? v : null;
}

function liste(v: unknown): Record<string, unknown>[] {
  return Array.isArray(v) ? v.filter((x): x is Record<string, unknown> => typeof x === "object" && x !== null) : [];
}

export function nettoyerFiche(entree: unknown): Resultat {
  const e = (entree ?? {}) as Record<string, unknown>;
  const refus = (erreur: string): Resultat => ({ ok: false, erreur });

  const titre = texte(e.titre, LONGUEURS.titre);
  if (!titre) return refus("Le titre est requis.");

  const lignes: LigneDose[] = [];
  for (const [i, l] of liste(e.lignes).slice(0, LIGNES_MAX).entries()) {
    const ligne: LigneDose = {
      id: texte(l.id, 40) || `l${i}`,
      libelle: texte(l.libelle, LONGUEURS.court),
      poids_min: positif(l.poids_min),
      poids_max: positif(l.poids_max),
      type: l.type === "par_kg" ? "par_kg" : "fixe",
      dose: texte(l.dose, LONGUEURS.court),
      dose_mg: positif(l.dose_mg),
      mg_par_kg: positif(l.mg_par_kg),
      mg_par_kg_max: positif(l.mg_par_kg_max),
      base: l.base === "prise" ? "prise" : "jour",
      prises_par_jour: positif(l.prises_par_jour),
      max_mg_prise: positif(l.max_mg_prise),
      max_mg_jour: positif(l.max_mg_jour),
      note: texte(l.note, LONGUEURS.court),
    };
    const nom = `Ligne ${i + 1}`;
    if (ligne.type === "fixe" && !ligne.dose) return refus(`${nom} : écris la dose.`);
    if (ligne.type === "par_kg" && ligne.mg_par_kg === null) return refus(`${nom} : indique les mg par kg.`);
    if (ligne.poids_min !== null && ligne.poids_max !== null && ligne.poids_min > ligne.poids_max) {
      return refus(`${nom} : le poids minimum dépasse le maximum.`);
    }
    if (ligne.mg_par_kg !== null && ligne.mg_par_kg_max !== null && ligne.mg_par_kg > ligne.mg_par_kg_max) {
      return refus(`${nom} : la fourchette de mg/kg est à l'envers.`);
    }
    lignes.push(ligne);
  }

  const concentrations: Concentration[] = [];
  for (const c of liste(e.concentrations).slice(0, 12)) {
    const mg = positif(c.mg);
    const ml = positif(c.ml);
    if (mg === null || ml === null) return refus("Présentation buvable : indique les mg et les mL.");
    const pour = texte(c.pour, LONGUEURS.court);
    concentrations.push({ nom: texte(c.nom, LONGUEURS.court) || `${mg} mg/${ml} mL`, mg, ml, ...(pour && { pour }) });
  }

  const questions: QuestionLibre[] = [];
  for (const [i, q] of liste(e.questions).slice(0, LIGNES_MAX).entries()) {
    const question = texte(q.question, LONGUEURS.court);
    const reponse = texte(q.reponse, 2000);
    if (!question || !reponse) return refus("Carte de révision : il faut la question et la réponse.");
    questions.push({ id: texte(q.id, 40) || `q${i}`, question, reponse });
  }

  const source_url = texte(e.source_url, LONGUEURS.url);
  if (source_url && !estUrlHttp(source_url)) return refus("Le lien de la source doit commencer par http.");

  return {
    ok: true,
    fiche: {
      titre,
      marque: texte(e.marque, LONGUEURS.titre),
      categorie: texte(e.categorie, LONGUEURS.categorie),
      contenu: texte(e.contenu, LONGUEURS.contenu),
      lignes,
      concentrations,
      questions,
      source_libelle: texte(e.source_libelle, LONGUEURS.court),
      source_url,
      a_verifier: e.a_verifier === true,
    },
  };
}
