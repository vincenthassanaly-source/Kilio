"use client";

import { showToast } from "@/components/toast/toast-store";
import type { ExerciceCatalogue } from "./serveur";
import { demarrerBrouillon } from "./brouillon";
import { reperesAvecCache } from "./cacheLocal";
import { brouillonPourRefaire, type EntrainementDetail } from "./historique";
import { exerciceDepuisRoutine, type RoutineDetail } from "./routines";
import { creerBrouillon, nomSeanceParDefaut, REPOS_PAR_DEFAUT_S, type Brouillon, type NouvelExercice } from "./seance";

const NB_SERIES_PAR_DEFAUT = 3;

/** Enregistre la séance qui démarre ; s'il y en avait déjà une, elle est gardée et on le dit. */
async function demarrer(nouveau: Brouillon): Promise<Brouillon> {
  const brouillon = await demarrerBrouillon(nouveau);
  if (brouillon.id !== nouveau.id) showToast(`« ${brouillon.nom.trim() || "Une séance"} » est déjà en cours : elle n'a pas été remplacée.`, 4500);
  return brouillon;
}

/** Exercice du catalogue, ajouté tout de suite à la séance ; ses repères suivent (`completerReperes`). */
export function exerciceSansReperes(exercice: ExerciceCatalogue): NouvelExercice {
  return {
    exerciceId: exercice.id,
    nom: exercice.nom,
    mode: exercice.mode,
    // Marche : une seule ligne (durée + vitesse), sans repos.
    reposS: exercice.mode === "duree_vitesse" ? 0 : (exercice.reposDefautS ?? REPOS_PAR_DEFAUT_S),
    nbSeries: exercice.mode === "duree_vitesse" ? 1 : NB_SERIES_PAR_DEFAUT,
    precedent: [],
    records: null,
    animation: exercice.animation,
  };
}

/** Exercice du catalogue avec ses repères (saisie d'une séance passée). */
export async function exerciceDepuisCatalogue(exercice: ExerciceCatalogue): Promise<NouvelExercice> {
  return { ...exerciceSansReperes(exercice), ...(await reperesAvecCache([exercice.id]))[exercice.id] };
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
  return demarrer(brouillon);
}

/** « Refaire cette séance » : mêmes exercices et séries qu'une séance de l'historique, poids et reps de la dernière performance. */
export async function demarrerDepuisEntrainement(detail: EntrainementDetail): Promise<Brouillon> {
  const reperes = Object.entries(await reperesAvecCache(detail.exercices.map((e) => e.exerciceId)));
  const brouillon = brouillonPourRefaire(
    detail,
    Object.fromEntries(reperes.flatMap(([id, r]) => (r.precedent.length > 0 ? [[id, r.precedent]] : []))),
    Object.fromEntries(reperes.flatMap(([id, r]) => (r.records ? [[id, r.records]] : []))),
    new Date().toISOString(),
  );
  return demarrer(brouillon);
}

/** Séance démarrée depuis une routine : les cibles de la routine, puis la dernière performance. */
export async function demarrerDepuisRoutine(routine: RoutineDetail): Promise<Brouillon> {
  const reperes = await reperesAvecCache(routine.exercices.map((e) => e.exerciceId));
  const base = creerBrouillon({
    nom: routine.nom,
    routineId: routine.id,
    maintenant: new Date().toISOString(),
    exercices: [],
  });
  const brouillon: Brouillon = {
    ...base,
    exercices: routine.exercices.map((e) =>
      exerciceDepuisRoutine(e, reperes[e.exerciceId]?.precedent ?? [], undefined, reperes[e.exerciceId]?.records ?? null),
    ),
  };
  return demarrer(brouillon);
}
