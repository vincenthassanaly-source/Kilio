"use client";

import { getDernieresSeries, getRecordsExercices } from "@/app/actions/musculation";
import type { ExerciceCatalogue } from "./serveur";
import { ecrireBrouillon } from "./brouillon";
import { brouillonPourRefaire, type EntrainementDetail } from "./historique";
import { exerciceDepuisRoutine, type RoutineDetail } from "./routines";
import type { RecordsExercice } from "./stats";
import { creerBrouillon, nomSeanceParDefaut, REPOS_PAR_DEFAUT_S, type Brouillon, type NouvelExercice, type SeriePrecedente } from "./seance";

const NB_SERIES_PAR_DEFAUT = 3;
/** Au-delà, on s'entraîne sans ces repères : sur un réseau qui ne répond pas, la requête pourrait durer une minute. */
const DELAI_REPERES_MS = 4_000;

/** Résultat de `charger`, ou `{}` s'il échoue ou tarde trop : jamais d'exception ni d'attente sans fin. */
async function ouRienVite<T>(charger: () => Promise<Record<string, T>>): Promise<Record<string, T>> {
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  try {
    return await Promise.race([
      charger(),
      new Promise<Record<string, T>>((resolve) => {
        minuteur = setTimeout(() => resolve({}), DELAI_REPERES_MS);
      }),
    ]);
  } catch {
    return {};
  } finally {
    clearTimeout(minuteur);
  }
}

/**
 * Dernières séries de chaque exercice (repère « Précédent » et préremplissage).
 * Hors ligne ou en cas d'erreur, la séance démarre simplement sans historique :
 * ne jamais empêcher de s'entraîner.
 */
async function chargerPrecedents(ids: string[]): Promise<Record<string, SeriePrecedente[]>> {
  if (ids.length === 0) return {};
  return ouRienVite(() => getDernieresSeries(ids));
}

/**
 * Records de chaque exercice, pour annoncer un nouveau record pendant la séance.
 * Même règle que les précédents : sans réseau, la séance démarre sans eux.
 */
async function chargerRecords(ids: string[]): Promise<Record<string, RecordsExercice>> {
  if (ids.length === 0) return {};
  return ouRienVite(() => getRecordsExercices(ids));
}

/** Exercice du catalogue, prêt à ajouter à une séance en cours. */
export async function exerciceDepuisCatalogue(exercice: ExerciceCatalogue): Promise<NouvelExercice> {
  const [precedents, records] = await Promise.all([chargerPrecedents([exercice.id]), chargerRecords([exercice.id])]);
  return {
    exerciceId: exercice.id,
    nom: exercice.nom,
    mode: exercice.mode,
    // Marche : une seule ligne (durée + vitesse), sans repos.
    reposS: exercice.mode === "duree_vitesse" ? 0 : (exercice.reposDefautS ?? REPOS_PAR_DEFAUT_S),
    nbSeries: exercice.mode === "duree_vitesse" ? 1 : NB_SERIES_PAR_DEFAUT,
    precedent: precedents[exercice.id] ?? [],
    records: records[exercice.id] ?? null,
    animation: exercice.animation,
  };
}

/** Séance libre : on ajoute les exercices au fil de l'entraînement. */
export async function demarrerSeanceVide(): Promise<Brouillon> {
  const maintenant = new Date();
  const brouillon = creerBrouillon({
    nom: nomSeanceParDefaut(maintenant),
    routineId: null,
    maintenant: maintenant.toISOString(),
    exercices: [],
  });
  await ecrireBrouillon(brouillon, true);
  return brouillon;
}

/** « Refaire cette séance » : mêmes exercices et séries qu'une séance de l'historique, poids et reps de la dernière performance. */
export async function demarrerDepuisEntrainement(detail: EntrainementDetail): Promise<Brouillon> {
  const ids = detail.exercices.map((e) => e.exerciceId);
  const [precedents, records] = await Promise.all([chargerPrecedents(ids), chargerRecords(ids)]);
  const brouillon = brouillonPourRefaire(detail, precedents, records, new Date().toISOString());
  await ecrireBrouillon(brouillon, true);
  return brouillon;
}

/** Séance démarrée depuis une routine : les cibles de la routine, puis la dernière performance. */
export async function demarrerDepuisRoutine(routine: RoutineDetail): Promise<Brouillon> {
  const ids = routine.exercices.map((e) => e.exerciceId);
  const [precedents, records] = await Promise.all([chargerPrecedents(ids), chargerRecords(ids)]);
  const base = creerBrouillon({
    nom: routine.nom,
    routineId: routine.id,
    maintenant: new Date().toISOString(),
    exercices: [],
  });
  const brouillon: Brouillon = {
    ...base,
    exercices: routine.exercices.map((e) =>
      exerciceDepuisRoutine(e, precedents[e.exerciceId] ?? [], undefined, records[e.exerciceId] ?? null),
    ),
  };
  await ecrireBrouillon(brouillon, true);
  return brouillon;
}
