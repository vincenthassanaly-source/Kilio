"use client";

import { getDernieresSeries, getExercices, getRecordsExercices, getRoutine, getRoutines } from "@/app/actions/musculation";
import { aujourdhuiParis } from "@/lib/date/paris";
import { urlPoster, urlVideo, type CleAnimation } from "./animations";
import { compteDansLeVolume } from "./constantes";
import type { Brouillon, SeriePrecedente } from "./seance";
import { calculerRecords, fusionnerRecords, type RecordsExercice } from "./stats";

// Copie locale (Dexie, table `cache_lecture`) du catalogue d'exercices et des
// routines : en salle, le réseau est mauvais ou absent, et démarrer une routine
// ou choisir un exercice ne doit pas dépendre de lui. Le réseau reste la
// source de vérité : la copie ne sert que si le réseau échoue ou tarde trop.
// Toute erreur de stockage est avalée, la copie n'est qu'un repli de confort.

const PREFIXE = "musculation:";
/** Au-delà, on sert la copie locale sans attendre davantage le réseau. */
const DELAI_RESEAU_MS = 4_000;

async function base() {
  return (await import("@/lib/offline/db")).db;
}

async function lireCache<T>(cle: string): Promise<{ valeur: T } | null> {
  try {
    const ligne = await (await base()).cache_lecture.get(PREFIXE + cle);
    return ligne ? { valeur: ligne.valeur as T } : null;
  } catch {
    return null;
  }
}

async function ecrireCache(cle: string, valeur: unknown): Promise<void> {
  try {
    await (await base()).cache_lecture.put({ cle: PREFIXE + cle, valeur, enregistre_le: new Date().toISOString() });
  } catch {
    // Stockage indisponible : la copie locale est facultative.
  }
}

/**
 * Charge depuis le réseau et garde une copie locale. Si le réseau échoue ou
 * dépasse `delaiMs` et qu'une copie existe, elle est servie ; sans copie,
 * l'erreur réseau remonte comme avant.
 */
export async function avecCacheLocal<T>(
  cle: string,
  chargeur: () => Promise<T>,
  delaiMs = DELAI_RESEAU_MS,
): Promise<T> {
  const enCache = await lireCache<T>(cle);
  const reseau = chargeur().then(async (valeur) => {
    // `null` (introuvable) n'est pas une donnée à garder.
    if (valeur !== null && valeur !== undefined) await ecrireCache(cle, valeur);
    return valeur;
  });
  if (!enCache) return reseau;
  // Le réseau continue en tâche de fond : sa réponse met la copie à jour.
  reseau.catch(() => {});
  return Promise.race([
    reseau.catch(() => enCache.valeur),
    new Promise<T>((resolve) => setTimeout(() => resolve(enCache.valeur), delaiMs)),
  ]);
}

// Next exécute les Server Actions une par une : un préchargement en cours ferait
// attendre la séance qu'on vient de lancer. Dès que l'utilisateur demande quelque
// chose, le préchargement s'arrête ; il reprendra à la prochaine ouverture.
let prechargementInterrompu = false;

export function exercicesAvecCache() {
  prechargementInterrompu = true;
  return avecCacheLocal("exercices", getExercices);
}

export function routineAvecCache(id: string) {
  prechargementInterrompu = true;
  return avecCacheLocal(`routine:${id}`, () => getRoutine(id));
}

// --- Repères : dernière séance et records de chaque exercice ----------------

export type Reperes = { precedent: SeriePrecedente[]; records: RecordsExercice | null };

const cleReperes = (exerciceId: string) => `reperes:${exerciceId}`;
// Plafond des Server Actions (dernieresSeries, recordsDesExercices) : au-delà, les identifiants sont ignorés.
const REPERES_PAR_APPEL = 60;

/**
 * Dernières séries (« Précédent », préremplissage) et records des exercices. Jamais
 * d'exception ni d'attente sans fin : sans réseau, ou s'il dépasse `delaiMs`, la copie
 * du téléphone sert, et à défaut l'exercice démarre sans repère. Ne jamais empêcher
 * de s'entraîner.
 */
export function reperesAvecCache(ids: string[], delaiMs?: number): Promise<Record<string, Reperes>> {
  prechargementInterrompu = true;
  return lireReperes(ids, delaiMs);
}

async function lireReperes(ids: string[], delaiMs = DELAI_RESEAU_MS): Promise<Record<string, Reperes>> {
  const uniques = [...new Set(ids)];
  if (uniques.length === 0) return {};
  const copies = new Map<string, Reperes>();
  await Promise.all(
    uniques.map(async (id) => {
      const copie = await lireCache<Reperes>(cleReperes(id));
      if (copie) copies.set(id, copie.valeur);
    }),
  );

  // Chaque réponse est prise dès qu'elle arrive : les records qui tardent ne privent pas du « Précédent ».
  const recu: { precedents?: Record<string, SeriePrecedente[]>; records?: Record<string, RecordsExercice> } = {};
  const reseau = Promise.all([
    getDernieresSeries(uniques).then((valeur) => void (recu.precedents = valeur)),
    getRecordsExercices(uniques).then((valeur) => void (recu.records = valeur)),
  ]);
  // Même arrivée après le délai, la réponse met la copie à jour pour la prochaine fois.
  void reseau
    .then(() =>
      Promise.all(
        uniques.map((id) =>
          ecrireCache(cleReperes(id), { precedent: recu.precedents?.[id] ?? [], records: recu.records?.[id] ?? null }),
        ),
      ),
    )
    .catch(() => {});
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  await Promise.race([reseau.catch(() => {}), new Promise((resolve) => (minuteur = setTimeout(resolve, delaiMs)))]);
  clearTimeout(minuteur);

  return Object.fromEntries(
    uniques.map((id) => [
      id,
      {
        precedent: recu.precedents ? (recu.precedents[id] ?? []) : (copies.get(id)?.precedent ?? []),
        records: recu.records ? (recu.records[id] ?? null) : (copies.get(id)?.records ?? null),
      },
    ]),
  );
}

/**
 * Séance terminée : ses séries deviennent la « dernière séance » de la copie locale.
 * Une autre séance lancée avant le retour du réseau reprend ainsi les bons poids et
 * n'annonce pas deux fois le même record.
 */
export async function memoriserReperes(b: Brouillon): Promise<void> {
  const date = aujourdhuiParis(new Date(b.debutA));
  for (const e of b.exercices) {
    const series = e.series.filter((s) => s.fait && compteDansLeVolume(s.type));
    if (series.length === 0) continue;
    const connus = e.records ?? (await lireCache<Reperes>(cleReperes(e.exerciceId)))?.valeur.records ?? null;
    const faits = calculerRecords(
      series.map((s) => ({ ...s, entrainementId: b.id, date, debutA: b.debutA, exerciceId: e.exerciceId })),
    );
    await ecrireCache(cleReperes(e.exerciceId), {
      precedent: series.map(({ poids, reps, duree, distance, vitesse }) => ({ poids, reps, duree, distance, vitesse: vitesse ?? null })),
      // Records jamais lus : ceux de cette seule séance passeraient pour les meilleurs de toujours.
      records: connus ? fusionnerRecords(connus, faits) : null,
    } satisfies Reperes);
  }
}

// --- Routines : liste, détail de chacune et animations ----------------------

const NB_ROUTINES_PRECHARGEES_MAX = 20;
const INTERVALLE_PRECHARGEMENT_MS = 10 * 60_000;
let dernierPrechargement = 0;

function connexionEconome(): boolean {
  const connexion = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
  return connexion?.saveData === true;
}

/** Met en cache les animations (via le service worker, qui les garde) avec peu de requêtes à la fois. */
async function prechaufferAnimations(cles: CleAnimation[]): Promise<void> {
  const urls = [...new Set(cles)].flatMap((cle) => [urlPoster(cle), urlVideo(cle)]);
  const aFaire = [...urls];
  const travailleur = async () => {
    for (let url = aFaire.shift(); url; url = aFaire.shift()) {
      try {
        await fetch(url);
      } catch {
        return; // réseau perdu : inutile d'insister
      }
    }
  };
  await Promise.all([travailleur(), travailleur()]);
}

/**
 * Garde en local le détail de chaque routine, les repères et les animations de
 * leurs exercices, pour démarrer une séance hors ligne. Discret : une fois par
 * quelques minutes, jamais en mode économie de données.
 */
async function prechargerRoutines(ids: string[]): Promise<void> {
  if (typeof navigator === "undefined" || !navigator.onLine || connexionEconome()) return;
  if (Date.now() - dernierPrechargement < INTERVALLE_PRECHARGEMENT_MS) return;
  dernierPrechargement = Date.now();
  const cles: CleAnimation[] = [];
  const exercices = new Set<string>();
  prechargementInterrompu = false;
  const interrompu = () => {
    if (prechargementInterrompu) dernierPrechargement = 0;
    return prechargementInterrompu;
  };
  for (const id of ids.slice(0, NB_ROUTINES_PRECHARGEES_MAX)) {
    if (interrompu()) return;
    try {
      const routine = await getRoutine(id);
      if (!routine) continue;
      await ecrireCache(`routine:${id}`, routine);
      for (const exercice of routine.exercices) {
        exercices.add(exercice.exerciceId);
        if (exercice.animation) cles.push(exercice.animation);
      }
    } catch {
      // Réseau perdu en route : on réessaiera à la prochaine ouverture, sans attendre dix minutes.
      dernierPrechargement = 0;
      return;
    }
  }
  const aLire = [...exercices];
  for (let i = 0; i < aLire.length; i += REPERES_PAR_APPEL) {
    if (interrompu()) return;
    await lireReperes(aLire.slice(i, i + REPERES_PAR_APPEL));
  }
  await prechaufferAnimations(cles);
}

export async function routinesAvecCache() {
  const data = await avecCacheLocal("routines", getRoutines);
  void prechargerRoutines(data.routines.map((r) => r.id));
  return data;
}
