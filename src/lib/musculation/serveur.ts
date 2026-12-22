// Accès base du module Musculation, partagé par les Server Actions
// (src/app/actions/musculation.ts). Module neutre (ni "use server" ni "use
// client") : il reçoit le client admin en paramètre, ce qui le rend testable
// avec le faux Supabase.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/lib/supabase/types";
import { aujourdhuiParis } from "@/lib/date/paris";
import { fetchAllRows } from "@/lib/supabase/pagination";
import { estTypeSeance } from "@/lib/seances/compute";
import { cleAnimationOuNull, type CleAnimation } from "./animations";
import { estModeSaisie, estMuscle, estTypeSerie, type ModeSaisie, type Muscle } from "./constantes";
import type {
  DossierRoutines,
  RoutineDetail,
  RoutineEntree,
  RoutineExerciceDetail,
  RoutineResume,
  RoutineSerie,
} from "./routines";
import { modeOuDefaut } from "./routines";
import { resumerEntrainement, type EntrainementDetail, type EntrainementResume } from "./historique";
import type { EntrainementPayload, SeriePrecedente } from "./seance";
import {
  calculerRecords,
  resumerPeriode,
  type RecordsExercice,
  type ResumePeriode,
  type SerieHistorique,
} from "./stats";

type Client = SupabaseClient<Database>;

export type ExerciceCatalogue = {
  id: string;
  nom: string;
  mode: ModeSaisie;
  muscle: Muscle;
  materiel: string | null;
  reposDefautS: number | null;
  /** Animation de l'exercice (voir animations.ts), `null` s'il n'en a pas. */
  animation: CleAnimation | null;
};

/**
 * Nombre d'exercices du catalogue. Retourne 0 si la table est absente ou
 * inaccessible (migration pas encore appliquée) : l'écran reste alors sur son
 * état vide plutôt que de planter.
 */
export async function compterExercices(supabase: Client): Promise<number> {
  const { count, error } = await supabase.from("exercices").select("id", { count: "exact", head: true });
  if (error) return 0;
  return count ?? 0;
}

/** Catalogue complet, trié par nom (il reste de taille raisonnable : quelques centaines de lignes). */
export async function listerExercices(supabase: Client): Promise<ExerciceCatalogue[]> {
  const { data, error } = await supabase
    .from("exercices")
    .select("id, nom, mode_saisie, muscle_principal, materiel, repos_defaut_s, animation")
    .order("nom")
    .limit(2000);
  if (error) throw new Error(error.message);
  return (data ?? []).map((l) => ({
    id: l.id,
    nom: l.nom,
    mode: estModeSaisie(l.mode_saisie) ? l.mode_saisie : "poids_reps",
    muscle: estMuscle(l.muscle_principal) ? l.muscle_principal : "corps_entier",
    materiel: l.materiel,
    reposDefautS: l.repos_defaut_s,
    animation: cleAnimationOuNull(l.animation),
  }));
}

const FENETRE_HISTORIQUE_PAR_EXERCICE = 30;
// Plafond de lignes d'une réponse PostgREST (voir lib/supabase/pagination.ts).
const LIGNES_MAX_PAR_REPONSE = 1000;
// Un filtre `.in()` part dans l'URL : au-delà d'une centaine d'uuid, elle devient trop longue.
const IDS_PAR_REQUETE = 100;

/** Lit des lignes par paquets d'identifiants, puis les met bout à bout. */
async function lireParLots<T>(ids: readonly string[], lire: (lot: string[]) => Promise<T[]>): Promise<T[]> {
  const lots: string[][] = [];
  for (let i = 0; i < ids.length; i += IDS_PAR_REQUETE) lots.push(ids.slice(i, i + IDS_PAR_REQUETE));
  return (await Promise.all(lots.map(lire))).flat();
}

/**
 * Séries de travail de la dernière séance où figurait chaque exercice, dans
 * l'ordre : repère « Précédent » et préremplissage au démarrage d'un exercice.
 */
export async function dernieresSeries(supabase: Client, exerciceIds: string[]): Promise<Record<string, SeriePrecedente[]>> {
  const ids = [...new Set(exerciceIds)].slice(0, 60);
  if (ids.length === 0) return {};

  const lireOccurrences = async (exercices: string[]) => {
    const { data, error } = await supabase
      .from("entrainement_exercices")
      .select("id, exercice_id, entrainement_id")
      .in("exercice_id", exercices)
      .order("created_at", { ascending: false })
      .limit(Math.min(LIGNES_MAX_PAR_REPONSE, exercices.length * FENETRE_HISTORIQUE_PAR_EXERCICE));
    if (error) throw new Error(error.message);
    return data ?? [];
  };

  const occurrences = await lireOccurrences(ids);
  if (occurrences.length === 0) return {};
  // La fenêtre est commune à tous les exercices : ceux qu'on fait souvent peuvent
  // la remplir à eux seuls. Un exercice plus rare est alors relu à part, sinon
  // son « Précédent » (et le préremplissage) disparaîtrait.
  if (occurrences.length >= Math.min(LIGNES_MAX_PAR_REPONSE, ids.length * FENETRE_HISTORIQUE_PAR_EXERCICE)) {
    const vus = new Set(occurrences.map((o) => o.exercice_id));
    const absents = ids.filter((id) => !vus.has(id));
    occurrences.push(...(await Promise.all(absents.map((id) => lireOccurrences([id])))).flat());
  }

  const entrainements = await lireParLots([...new Set(occurrences.map((o) => o.entrainement_id))], async (lot) => {
    const { data, error } = await supabase.from("entrainements").select("id, debut_at").in("id", lot);
    if (error) throw new Error(error.message);
    return data ?? [];
  });
  const debut = new Map(entrainements.map((e) => [e.id, Date.parse(e.debut_at)]));

  // Pour chaque exercice, l'occurrence dont l'entraînement est le plus récent.
  const recente = new Map<string, { id: string; debut: number }>();
  for (const o of occurrences) {
    const instant = debut.get(o.entrainement_id);
    if (instant === undefined) continue;
    const courante = recente.get(o.exercice_id);
    if (!courante || instant > courante.debut) recente.set(o.exercice_id, { id: o.id, debut: instant });
  }
  if (recente.size === 0) return {};

  const { data: series, error: erreurSeries } = await supabase
    .from("entrainement_series")
    .select("entrainement_exercice_id, ordre, type_serie, poids_kg, reps, duree_s, distance_m, vitesse_kmh")
    .in("entrainement_exercice_id", [...recente.values()].map((r) => r.id))
    .order("ordre");
  if (erreurSeries) throw new Error(erreurSeries.message);

  const parOccurrence = new Map<string, SeriePrecedente[]>();
  for (const s of series ?? []) {
    if (s.type_serie === "echauffement") continue;
    const liste = parOccurrence.get(s.entrainement_exercice_id) ?? [];
    liste.push({ poids: s.poids_kg, reps: s.reps, duree: s.duree_s, distance: s.distance_m, vitesse: s.vitesse_kmh });
    parOccurrence.set(s.entrainement_exercice_id, liste);
  }

  const resultat: Record<string, SeriePrecedente[]> = {};
  for (const [exerciceId, { id }] of recente) {
    const liste = parOccurrence.get(id);
    if (liste && liste.length > 0) resultat[exerciceId] = liste;
  }
  return resultat;
}

export type ResultatEnregistrement = { error: string | null };

/**
 * Le jour n'est plus un jour d'entraînement s'il n'y reste aucune séance (sinon
 * la cible kcal « entraînement » du Carnet reste appliquée). Best effort : la
 * modification principale est déjà faite.
 */
async function decocherJourSansSeance(supabase: Client, date: string): Promise<void> {
  const { count } = await supabase.from("entrainements").select("id", { count: "exact", head: true }).eq("date", date);
  if (count !== 0) return;
  const { error } = await supabase
    .from("jours_entrainement")
    .upsert({ date, entraine: false, updated_at: new Date().toISOString() }, { onConflict: "date" });
  if (error) console.error("decocherJourSansSeance: jour d'entraînement non réinitialisé", error);
}

/**
 * Enregistre une séance terminée. Idempotent : les identifiants viennent du
 * client, donc renvoyer la même séance (reconnexion après un envoi dont la
 * réponse s'est perdue) la remplace sans créer de doublon.
 * Pour une séance déjà enregistrée (correction depuis l'historique), les
 * nouvelles lignes sont écrites AVANT de retirer les anciennes : un échec en
 * cours de route ne fait jamais perdre la séance, et un nouvel essai répare.
 * Le jour devient un jour d'entraînement (cible kcal du Journal). Le type
 * (Push / Pull / Legs) est celui de la routine suivie, sinon celui choisi à la
 * fin d'une séance libre : c'est lui qui coche la semaine dans Aujourd'hui.
 */
export async function enregistrerEntrainement(supabase: Client, payload: EntrainementPayload): Promise<ResultatEnregistrement> {
  const echec = { error: "La séance n'a pas pu être enregistrée. Réessaie." };
  const jour = aujourdhuiParis(new Date(payload.debutA));
  const dureeS = Math.max(0, Math.round((Date.parse(payload.finA) - Date.parse(payload.debutA)) / 1000));

  // Une routine supprimée entre-temps ne doit pas faire échouer l'envoi.
  let routineId = payload.routineId;
  let typeSeance = payload.typeSeance ?? null;
  if (routineId) {
    const { data } = await supabase.from("routines").select("id, type_seance").eq("id", routineId).maybeSingle();
    if (!data) routineId = null;
    else if (data.type_seance && estTypeSeance(data.type_seance)) typeSeance = data.type_seance;
  }

  // Valide le catalogue avant d'écrire quoi que ce soit : un exercice supprimé
  // ne doit pas laisser une séance vide dans l'historique et dans la semaine.
  const idsExercices = [...new Set(payload.exercices.map((e) => e.exerciceId))];
  if (idsExercices.length > 0) {
    const { data: connus, error: erreurCatalogue } = await supabase.from("exercices").select("id").in("id", idsExercices);
    if (erreurCatalogue) return echec;
    if ((connus ?? []).length !== idsExercices.length) {
      return { error: "Un exercice de la séance n'existe plus dans le catalogue." };
    }
  }

  const { data: existante, error: erreurLecture } = await supabase
    .from("entrainements")
    .select("date")
    .eq("id", payload.id)
    .maybeSingle();
  if (erreurLecture) return echec;
  // Une séance neuve restée incomplète est retirée (cascade) : elle ne doit ni
  // cocher la semaine ni rester vide dans l'historique. Le client la renverra.
  const annulerSiNeuve = async () => {
    if (!existante) await supabase.from("entrainements").delete().eq("id", payload.id);
  };

  const { error: erreurEntrainement } = await supabase.from("entrainements").upsert({
    id: payload.id,
    type_seance: typeSeance,
    routine_id: routineId,
    titre: payload.nom.trim(),
    date: jour,
    debut_at: payload.debutA,
    fin_at: payload.finA,
    duree_s: dureeS,
  });
  if (erreurEntrainement) return echec;

  // Séries d'avant la correction, à retirer une fois les nouvelles écrites.
  const cles = payload.exercices.map((e) => e.cle);
  let seriesPerimees: string[] = [];
  let exercicesPerimes: string[] = [];
  if (existante) {
    try {
      const anciens = await fetchAllRows((from, to) =>
        supabase.from("entrainement_exercices").select("id").eq("entrainement_id", payload.id).order("id").range(from, to),
      );
      exercicesPerimes = anciens.map((l) => l.id).filter((id) => !cles.includes(id));
      const nouvelles = new Set(payload.exercices.flatMap((e) => e.series.map((serie) => serie.id)));
      const anciennes = await lireParLots(
        anciens.map((l) => l.id),
        (lot) =>
          fetchAllRows((from, to) =>
            supabase.from("entrainement_series").select("id").in("entrainement_exercice_id", lot).order("id").range(from, to),
          ),
      );
      seriesPerimees = anciennes.map((l) => l.id).filter((id) => !nouvelles.has(id));
    } catch {
      return echec;
    }
  }

  const { error: erreurExercices } = await supabase.from("entrainement_exercices").upsert(
    payload.exercices.map((e, ordre) => ({
      id: e.cle,
      entrainement_id: payload.id,
      exercice_id: e.exerciceId,
      ordre,
      repos_s: e.reposS,
    })),
  );
  if (erreurExercices) {
    await annulerSiNeuve();
    return { error: "Un exercice de la séance n'existe plus dans le catalogue." };
  }

  const { error: erreurSeries } = await supabase.from("entrainement_series").upsert(
    payload.exercices.flatMap((e) =>
      e.series.map((s, ordre) => ({
        id: s.id,
        entrainement_exercice_id: e.cle,
        ordre,
        type_serie: s.type,
        poids_kg: s.poids === null ? null : Math.round(s.poids * 100) / 100,
        reps: s.reps,
        duree_s: s.duree,
        distance_m: s.distance,
        vitesse_kmh: s.vitesse ?? null,
      })),
    ),
  );
  if (erreurSeries) {
    await annulerSiNeuve();
    return echec;
  }

  try {
    await lireParLots(seriesPerimees, async (lot) => {
      const { error } = await supabase.from("entrainement_series").delete().in("id", lot);
      if (error) throw new Error(error.message);
      return [];
    });
    await lireParLots(exercicesPerimes, async (lot) => {
      const { error } = await supabase.from("entrainement_exercices").delete().in("id", lot);
      if (error) throw new Error(error.message);
      return [];
    });
  } catch {
    return echec;
  }

  // Séance déplacée à une autre date : l'ancien jour n'est peut-être plus un jour d'entraînement.
  if (existante?.date && existante.date !== jour) await decocherJourSansSeance(supabase, existante.date);

  // Best effort : la séance est déjà enregistrée, un échec ici ne doit pas la faire rejouer.
  const { error } = await supabase
    .from("jours_entrainement")
    .upsert({ date: jour, entraine: true, updated_at: new Date().toISOString() }, { onConflict: "date" });
  if (error) console.error("enregistrerEntrainement: jour d'entraînement non marqué", error);

  return { error: null };
}

// --- Routines -------------------------------------------------------------

export type RoutinesEtDossiers = { dossiers: DossierRoutines[]; routines: RoutineResume[] };

const typeOuNull = (valeur: string | null) => (valeur && estTypeSeance(valeur) ? valeur : null);

/** Dossiers et routines (avec leur nombre d'exercices). Vide si les tables sont absentes. */
export async function listerRoutines(supabase: Client): Promise<RoutinesEtDossiers> {
  const [dossiers, routines, exercices] = await Promise.all([
    supabase.from("routine_dossiers").select("id, nom").order("ordre").order("nom"),
    supabase.from("routines").select("id, nom, type_seance, dossier_id").order("ordre").order("nom"),
    supabase.from("routine_exercices").select("routine_id"),
  ]);
  const erreur = dossiers.error ?? routines.error ?? exercices.error;
  if (erreur) throw new Error(erreur.message);

  const nombre = new Map<string, number>();
  for (const l of exercices.data ?? []) nombre.set(l.routine_id, (nombre.get(l.routine_id) ?? 0) + 1);

  return {
    dossiers: (dossiers.data ?? []).map((d) => ({ id: d.id, nom: d.nom })),
    routines: (routines.data ?? []).map((r) => ({
      id: r.id,
      nom: r.nom,
      typeSeance: typeOuNull(r.type_seance),
      dossierId: r.dossier_id,
      nbExercices: nombre.get(r.id) ?? 0,
    })),
  };
}

/** Routine complète (exercices du catalogue et séries cibles), ou `null` si introuvable. */
export async function lireRoutine(supabase: Client, id: string): Promise<RoutineDetail | null> {
  const { data: routine, error } = await supabase
    .from("routines")
    .select("id, nom, type_seance, dossier_id")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!routine) return null;

  const { data: lignes, error: erreurLignes } = await supabase
    .from("routine_exercices")
    .select("id, exercice_id, ordre, repos_s")
    .eq("routine_id", id)
    .order("ordre");
  if (erreurLignes) throw new Error(erreurLignes.message);

  const ids = (lignes ?? []).map((l) => l.id);
  const idsExercices = [...new Set((lignes ?? []).map((l) => l.exercice_id))];
  const [catalogue, series] = await Promise.all([
    idsExercices.length > 0
      ? supabase.from("exercices").select("id, nom, mode_saisie, repos_defaut_s, animation").in("id", idsExercices)
      : Promise.resolve({ data: [], error: null }),
    ids.length > 0
      ? supabase
          .from("routine_series")
          .select("routine_exercice_id, ordre, type_serie, poids_kg, reps, duree_s, distance_m, vitesse_kmh")
          .in("routine_exercice_id", ids)
          .order("ordre")
      : Promise.resolve({ data: [], error: null }),
  ]);
  const erreurDetail = catalogue.error ?? series.error;
  if (erreurDetail) throw new Error(erreurDetail.message);

  const exo = new Map((catalogue.data ?? []).map((e) => [e.id, e]));
  const seriesParLigne = new Map<string, RoutineSerie[]>();
  for (const s of series.data ?? []) {
    const liste = seriesParLigne.get(s.routine_exercice_id) ?? [];
    liste.push({
      type: estTypeSerie(s.type_serie) ? s.type_serie : "normale",
      poids: s.poids_kg,
      reps: s.reps,
      duree: s.duree_s,
      distance: s.distance_m,
      vitesse: s.vitesse_kmh,
    });
    seriesParLigne.set(s.routine_exercice_id, liste);
  }

  const exercices: RoutineExerciceDetail[] = [];
  for (const l of lignes ?? []) {
    const e = exo.get(l.exercice_id);
    if (!e) continue;
    exercices.push({
      exerciceId: l.exercice_id,
      nom: e.nom,
      mode: modeOuDefaut(e.mode_saisie),
      reposS: l.repos_s,
      reposExerciceS: e.repos_defaut_s,
      animation: cleAnimationOuNull(e.animation),
      series: seriesParLigne.get(l.id) ?? [],
    });
  }

  return {
    id: routine.id,
    nom: routine.nom,
    typeSeance: typeOuNull(routine.type_seance),
    dossierId: routine.dossier_id,
    exercices,
  };
}

export type ResultatRoutine = { error: string | null; id?: string };

/**
 * Crée ou met à jour une routine. La mise à jour remplace tous les exercices
 * et séries (l'ordre fait foi) : l'éditeur envoie toujours la routine entière.
 * Les nouvelles lignes sont écrites avant de retirer les anciennes : un échec
 * laisse la routine telle qu'elle était, jamais vide.
 */
export async function enregistrerRoutine(supabase: Client, entree: RoutineEntree): Promise<ResultatRoutine> {
  const echec = { error: "La routine n'a pas pu être enregistrée. Réessaie." };

  // Un dossier supprimé entre-temps ne doit pas faire échouer l'enregistrement.
  let dossierId = entree.dossierId;
  if (dossierId) {
    const { data } = await supabase.from("routine_dossiers").select("id").eq("id", dossierId).maybeSingle();
    if (!data) dossierId = null;
  }

  const champs = { nom: entree.nom.trim(), type_seance: entree.typeSeance, dossier_id: dossierId };
  let id = entree.id;
  if (id) {
    const { data, error } = await supabase.from("routines").update(champs).eq("id", id).select("id");
    if (error) return echec;
    if (!data || data.length === 0) return { error: "Cette routine n'existe plus." };
  } else {
    const { data, error } = await supabase.from("routines").insert(champs).select("id").single();
    if (error || !data) return echec;
    id = data.id;
  }

  let anciennes: string[] = [];
  if (entree.id) {
    const { data, error } = await supabase.from("routine_exercices").select("id").eq("routine_id", id);
    if (error) return echec;
    anciennes = (data ?? []).map((l) => l.id);
  }

  const lignes = entree.exercices.map((e, ordre) => ({
    id: crypto.randomUUID(),
    routine_id: id,
    exercice_id: e.exerciceId,
    ordre,
    repos_s: e.reposS,
  }));
  // Retire ce qui vient d'être écrit (les séries partent en cascade) : la routine neuve, ou ses nouvelles lignes.
  const annuler = async () => {
    if (!entree.id) await supabase.from("routines").delete().eq("id", id);
    else await supabase.from("routine_exercices").delete().in("id", lignes.map((l) => l.id));
  };
  const { error: erreurExercices } = await supabase.from("routine_exercices").insert(lignes);
  if (erreurExercices) {
    await annuler();
    return { error: "Un exercice de la routine n'existe plus dans le catalogue." };
  }

  const { error: erreurSeries } = await supabase.from("routine_series").insert(
    entree.exercices.flatMap((e, i) =>
      e.series.map((s, ordre) => ({
        routine_exercice_id: lignes[i].id,
        ordre,
        type_serie: s.type,
        poids_kg: s.poids === null ? null : Math.round(s.poids * 100) / 100,
        reps: s.reps,
        duree_s: s.duree,
        distance_m: s.distance,
        vitesse_kmh: s.vitesse ?? null,
      })),
    ),
  );
  if (erreurSeries) {
    await annuler();
    return echec;
  }

  if (anciennes.length > 0) {
    const { error: erreurSuppression } = await supabase.from("routine_exercices").delete().in("id", anciennes);
    if (erreurSuppression) {
      // Sans ce retrait, la routine aurait chaque exercice en double.
      await annuler();
      return echec;
    }
  }

  return { error: null, id };
}

export async function supprimerRoutine(supabase: Client, id: string): Promise<ResultatRoutine> {
  const { error } = await supabase.from("routines").delete().eq("id", id);
  return { error: error ? "La routine n'a pas pu être supprimée. Réessaie." : null };
}

export async function creerDossier(supabase: Client, nom: string): Promise<ResultatRoutine> {
  const { data, error } = await supabase.from("routine_dossiers").insert({ nom: nom.trim() }).select("id").single();
  if (error || !data) return { error: "Le dossier n'a pas pu être créé. Réessaie." };
  return { error: null, id: data.id };
}

export async function renommerDossier(supabase: Client, id: string, nom: string): Promise<ResultatRoutine> {
  const { error } = await supabase.from("routine_dossiers").update({ nom: nom.trim() }).eq("id", id);
  return { error: error ? "Le dossier n'a pas pu être renommé. Réessaie." : null };
}

/** Supprime le dossier ; ses routines ne sont pas supprimées, elles passent « sans dossier ». */
export async function supprimerDossier(supabase: Client, id: string): Promise<ResultatRoutine> {
  const { error } = await supabase.from("routine_dossiers").delete().eq("id", id);
  return { error: error ? "Le dossier n'a pas pu être supprimé. Réessaie." : null };
}

// --- Historique -----------------------------------------------------------

type LigneSerie = {
  entrainement_exercice_id: string;
  ordre: number;
  type_serie: string;
  poids_kg: number | null;
  reps: number | null;
  duree_s: number | null;
  distance_m: number | null;
  vitesse_kmh: number | null;
};

function enSerie(l: LigneSerie): RoutineSerie {
  return {
    type: estTypeSerie(l.type_serie) ? l.type_serie : "normale",
    poids: l.poids_kg,
    reps: l.reps,
    duree: l.duree_s,
    distance: l.distance_m,
    vitesse: l.vitesse_kmh,
  };
}

/** Séries d'une liste de lignes `entrainement_exercices`, groupées par ligne et dans l'ordre. */
async function lireSeriesParLigne(supabase: Client, ids: string[]): Promise<Map<string, RoutineSerie[]>> {
  const parLigne = new Map<string, RoutineSerie[]>();
  if (ids.length === 0) return parLigne;
  const lignes = await lireParLots(ids, (lot) =>
    fetchAllRows((from, to) =>
      supabase
        .from("entrainement_series")
        .select("entrainement_exercice_id, ordre, type_serie, poids_kg, reps, duree_s, distance_m, vitesse_kmh")
        .in("entrainement_exercice_id", lot)
        .order("ordre")
        .order("id")
        .range(from, to),
    ),
  );
  for (const l of lignes) {
    const liste = parLigne.get(l.entrainement_exercice_id) ?? [];
    liste.push(enSerie(l));
    parLigne.set(l.entrainement_exercice_id, liste);
  }
  return parLigne;
}

/** Séances terminées, de la plus récente à la plus ancienne, avec leur synthèse. */
export async function listerEntrainements(supabase: Client, limite: number): Promise<EntrainementResume[]> {
  const { data: entrainements, error } = await supabase
    .from("entrainements")
    .select("id, titre, date, duree_s, debut_at, type_seance")
    .order("date", { ascending: false })
    .order("debut_at", { ascending: false })
    .limit(Math.min(Math.max(1, limite), LIGNES_MAX_PAR_REPONSE));
  if (error) throw new Error(error.message);
  if (!entrainements || entrainements.length === 0) return [];

  const lignes = await lireParLots(entrainements.map((e) => e.id), (lot) =>
    fetchAllRows((from, to) =>
      supabase.from("entrainement_exercices").select("id, entrainement_id").in("entrainement_id", lot).order("id").range(from, to),
    ),
  );

  const series = await lireSeriesParLigne(supabase, lignes.map((l) => l.id));
  const parEntrainement = new Map<string, { series: RoutineSerie[] }[]>();
  for (const l of lignes) {
    const liste = parEntrainement.get(l.entrainement_id) ?? [];
    liste.push({ series: series.get(l.id) ?? [] });
    parEntrainement.set(l.entrainement_id, liste);
  }

  return entrainements.map((e) =>
    resumerEntrainement(
      { id: e.id, titre: e.titre, date: e.date, dureeS: e.duree_s, typeSeance: typeOuNull(e.type_seance) },
      parEntrainement.get(e.id) ?? [],
    ),
  );
}

/** Séance complète pour l'affichage, l'édition ou la création d'une routine, ou `null`. */
export async function lireEntrainement(supabase: Client, id: string): Promise<EntrainementDetail | null> {
  const { data: e, error } = await supabase
    .from("entrainements")
    .select("id, titre, date, debut_at, fin_at, duree_s, type_seance, routine_id")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!e) return null;

  const { data: lignes, error: erreurLignes } = await supabase
    .from("entrainement_exercices")
    .select("id, exercice_id, ordre, repos_s")
    .eq("entrainement_id", id)
    .order("ordre");
  if (erreurLignes) throw new Error(erreurLignes.message);

  const idsExercices = [...new Set((lignes ?? []).map((l) => l.exercice_id))];
  const [catalogue, series] = await Promise.all([
    idsExercices.length > 0
      ? supabase.from("exercices").select("id, nom, mode_saisie").in("id", idsExercices)
      : Promise.resolve({ data: [], error: null }),
    lireSeriesParLigne(supabase, (lignes ?? []).map((l) => l.id)),
  ]);
  if (catalogue.error) throw new Error(catalogue.error.message);

  const exo = new Map((catalogue.data ?? []).map((x) => [x.id, x]));
  const exercices: EntrainementDetail["exercices"] = [];
  for (const l of lignes ?? []) {
    const x = exo.get(l.exercice_id);
    if (!x) continue;
    exercices.push({
      cle: l.id,
      exerciceId: l.exercice_id,
      nom: x.nom,
      mode: modeOuDefaut(x.mode_saisie),
      reposS: l.repos_s,
      series: series.get(l.id) ?? [],
    });
  }

  return {
    id: e.id,
    titre: e.titre,
    date: e.date,
    debutA: e.debut_at,
    finA: e.fin_at,
    dureeS: e.duree_s,
    routineId: e.routine_id,
    typeSeance: typeOuNull(e.type_seance),
    exercices,
  };
}

/** Supprime la séance (exercices et séries en cascade). Le type fait de la semaine s'en déduit : supprimer l'entraînement décoche. */
export async function supprimerEntrainement(supabase: Client, id: string): Promise<ResultatRoutine> {
  const { data: seance } = await supabase.from("entrainements").select("date").eq("id", id).maybeSingle();
  const { error } = await supabase.from("entrainements").delete().eq("id", id);
  if (error) return { error: "La séance n'a pas pu être supprimée. Réessaie." };

  if (seance?.date) await decocherJourSansSeance(supabase, seance.date);
  return { error: null };
}

// --- Statistiques ---------------------------------------------------------

type LigneSerieStats = {
  type_serie: string;
  poids_kg: number | null;
  reps: number | null;
  duree_s: number | null;
  distance_m: number | null;
  entrainement_exercices: {
    exercice_id: string;
    entrainement_id: string;
    entrainements: { date: string; debut_at: string } | null;
  } | null;
};

const COLONNES_STATS =
  "type_serie, poids_kg, reps, duree_s, distance_m, entrainement_exercices!inner(exercice_id, entrainement_id, entrainements!inner(date, debut_at))";

function enSerieHistorique(l: LigneSerieStats): SerieHistorique | null {
  const ligne = l.entrainement_exercices;
  const seance = ligne?.entrainements;
  if (!ligne || !seance) return null;
  return {
    entrainementId: ligne.entrainement_id,
    date: seance.date,
    debutA: seance.debut_at,
    exerciceId: ligne.exercice_id,
    type: estTypeSerie(l.type_serie) ? l.type_serie : "normale",
    poids: l.poids_kg,
    reps: l.reps,
    duree: l.duree_s,
    distance: l.distance_m,
  };
}

/** Toutes les séries enregistrées d'un exercice (pour ses records et sa courbe). */
export async function seriesDeExercice(supabase: Client, exerciceId: string): Promise<SerieHistorique[]> {
  const data = await fetchAllRows((from, to) =>
    supabase
      .from("entrainement_series")
      .select(COLONNES_STATS)
      .eq("entrainement_exercices.exercice_id", exerciceId)
      .order("id")
      .range(from, to),
  );
  return (data as unknown as LigneSerieStats[]).flatMap((l) => enSerieHistorique(l) ?? []);
}

/** Records de plusieurs exercices (repère « PR » au démarrage d'une séance). */
export async function recordsDesExercices(
  supabase: Client,
  exerciceIds: string[],
): Promise<Record<string, RecordsExercice>> {
  const ids = [...new Set(exerciceIds)].slice(0, 60);
  if (ids.length === 0) return {};
  const data = await fetchAllRows((from, to) =>
    supabase
      .from("entrainement_series")
      .select(COLONNES_STATS)
      .in("entrainement_exercices.exercice_id", ids)
      .order("id")
      .range(from, to),
  );

  const parExercice = new Map<string, SerieHistorique[]>();
  for (const l of data as unknown as LigneSerieStats[]) {
    const s = enSerieHistorique(l);
    if (!s) continue;
    const liste = parExercice.get(s.exerciceId) ?? [];
    liste.push(s);
    parExercice.set(s.exerciceId, liste);
  }
  return Object.fromEntries([...parExercice].map(([id, series]) => [id, calculerRecords(series)]));
}

export type ExerciceAvecHistorique = { id: string; nom: string; muscle: Muscle; nbSeances: number; derniereSeance: string };

/** Exercices déjà réalisés au moins une fois, du plus pratiqué au moins pratiqué. */
export async function exercicesAvecHistorique(supabase: Client): Promise<ExerciceAvecHistorique[]> {
  const data = await fetchAllRows((from, to) =>
    supabase
      .from("entrainement_exercices")
      .select("exercice_id, entrainement_id, entrainements!inner(date)")
      .order("created_at", { ascending: false })
      .order("id")
      .range(from, to),
  );

  const parExercice = new Map<string, { seances: Set<string>; derniere: string }>();
  for (const l of data as unknown as { exercice_id: string; entrainement_id: string; entrainements: { date: string } | null }[]) {
    const date = l.entrainements?.date;
    if (!date) continue;
    const courant = parExercice.get(l.exercice_id) ?? { seances: new Set<string>(), derniere: date };
    courant.seances.add(l.entrainement_id);
    if (date > courant.derniere) courant.derniere = date;
    parExercice.set(l.exercice_id, courant);
  }
  if (parExercice.size === 0) return [];

  const { data: catalogue, error: erreurCatalogue } = await supabase
    .from("exercices")
    .select("id, nom, muscle_principal")
    .in("id", [...parExercice.keys()]);
  if (erreurCatalogue) throw new Error(erreurCatalogue.message);

  return (catalogue ?? [])
    .map((e) => {
      const stats = parExercice.get(e.id)!;
      return {
        id: e.id,
        nom: e.nom,
        muscle: estMuscle(e.muscle_principal) ? e.muscle_principal : ("corps_entier" as Muscle),
        nbSeances: stats.seances.size,
        derniereSeance: stats.derniere,
      };
    })
    .sort((a, b) => b.nbSeances - a.nbSeances || a.nom.localeCompare(b.nom));
}

/** Résumé d'une période (bornes incluses, AAAA-MM-JJ) : séances, volume, répartition par muscle. */
export async function resumeDePeriode(supabase: Client, debut: string, fin: string): Promise<ResumePeriode> {
  const { data: seances, error } = await supabase
    .from("entrainements")
    .select("id, date, duree_s")
    .gte("date", debut)
    .lte("date", fin)
    .limit(500);
  if (error) throw new Error(error.message);
  if (!seances || seances.length === 0) return resumerPeriode([], []);

  const lignes = await fetchAllRows((from, to) =>
    supabase
      .from("entrainement_series")
      .select(
        "type_serie, poids_kg, reps, entrainement_exercices!inner(exercice_id, entrainement_id, entrainements!inner(date))",
      )
      .gte("entrainement_exercices.entrainements.date", debut)
      .lte("entrainement_exercices.entrainements.date", fin)
      .order("id")
      .range(from, to),
  );

  type Ligne = {
    type_serie: string;
    poids_kg: number | null;
    reps: number | null;
    entrainement_exercices: { exercice_id: string; entrainement_id: string } | null;
  };
  const brutes = (lignes as unknown as Ligne[]).filter((l) => l.entrainement_exercices);
  const idsExercices = [...new Set(brutes.map((l) => l.entrainement_exercices!.exercice_id))];
  const muscles = new Map<string, Muscle>();
  if (idsExercices.length > 0) {
    const { data: catalogue, error: erreurCatalogue } = await supabase
      .from("exercices")
      .select("id, muscle_principal")
      .in("id", idsExercices);
    if (erreurCatalogue) throw new Error(erreurCatalogue.message);
    for (const e of catalogue ?? []) muscles.set(e.id, estMuscle(e.muscle_principal) ? e.muscle_principal : "corps_entier");
  }

  return resumerPeriode(
    seances.map((s) => ({ id: s.id, date: s.date, dureeS: s.duree_s })),
    brutes.map((l) => ({
      entrainementId: l.entrainement_exercices!.entrainement_id,
      muscle: muscles.get(l.entrainement_exercices!.exercice_id) ?? "corps_entier",
      type: estTypeSerie(l.type_serie) ? l.type_serie : "normale",
      poids: l.poids_kg,
      reps: l.reps,
    })),
  );
}

/** Un exercice du catalogue, ou `null`. */
export async function lireExercice(supabase: Client, id: string): Promise<ExerciceCatalogue | null> {
  const { data, error } = await supabase
    .from("exercices")
    .select("id, nom, mode_saisie, muscle_principal, materiel, repos_defaut_s, animation")
    .eq("id", id)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) return null;
  return {
    id: data.id,
    nom: data.nom,
    mode: estModeSaisie(data.mode_saisie) ? data.mode_saisie : "poids_reps",
    muscle: estMuscle(data.muscle_principal) ? data.muscle_principal : "corps_entier",
    materiel: data.materiel,
    reposDefautS: data.repos_defaut_s,
    animation: cleAnimationOuNull(data.animation),
  };
}
