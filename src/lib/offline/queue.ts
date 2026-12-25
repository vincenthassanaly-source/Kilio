"use client";

import { argumentsAExecuter, decisionApresEchec, decisionAvantExecution, idsActionsRemplacees } from "./flush-policy";
import { showToast } from "@/components/toast/toast-store";
import { setTacheFait, deleteTache } from "@/app/actions/taches";
import { toggleNoteItem, deleteNote, toggleEpingle } from "@/app/actions/notes";
import {
  createCourseItem,
  toggleCourseItem,
  deleteCourseItem,
  updateCourseItem,
  deleteCourseItems,
  restoreCourseItems,
  ajouterArticlesCourses,
} from "@/app/actions/courses";
import { enregistrerEntreeHabitude, supprimerHabitude } from "@/app/actions/habitudes";
import { noterCarte } from "@/app/actions/pharmacie";
import { creerCapture } from "@/app/actions/captures";
import { estPannePassagere, isNetworkError } from "@/lib/network";

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- ActionFn : signatures d'actions hétérogènes
type ActionFn = (...args: any[]) => Promise<unknown>;

// Mapping module + nom d'action -> Server Action à rejouer. Limité aux
// écritures haute fréquence des 4 modules du scope (cf. 2.4 du prompt de
// session) : Recettes n'est volontairement pas couverts.
const ACTIONS: Record<string, Record<string, ActionFn>> = {
  taches: { setTacheFait, deleteTache },
  notes: { toggleNoteItem, deleteNote, toggleEpingle },
  courses: {
    createCourseItem,
    toggleCourseItem,
    deleteCourseItem,
    updateCourseItem,
    deleteCourseItems,
    restoreCourseItems,
    ajouterArticlesCourses,
  },
  habitudes: { enregistrerEntreeHabitude, supprimerHabitude },
  pharmacie: { noterCarte },
  captures: { creerCapture },
};

// Dexie (~100 Ko) est chargé à la demande : `db.ts` ne fait plus partie du JS
// initial des routes. `preloadOfflineDb` (appelé au démarrage, voir
// useOnlineSync.ts) le télécharge une fois en ligne, ce qui le place dans le
// cache du service worker pour qu'`enqueueAction` fonctionne ensuite hors
// ligne.
export async function preloadOfflineDb() {
  return (await import("./db")).db;
}

// Ré-exportée pour compat : tous les appelants existants importent
// `isNetworkError` depuis ce fichier (`@/lib/offline/queue`).
export { isNetworkError };

// Évènement émis à chaque mise en file : useOnlineSync planifie alors des
// rejeux à intervalles croissants (une erreur réseau peut survenir alors que le
// navigateur se croit en ligne, auquel cas aucun évènement `online` ne viendra).
export const EVENEMENT_FILE_AJOUT = "kilio:offline-enqueued";

export async function enqueueAction(module: string, actionName: string, payload: unknown[]) {
  const db = await preloadOfflineDb();
  const nouvelle = { module, action_name: actionName, payload };
  // Un état absolu posé deux fois sur la même cible (coche puis décoche) ne
  // garde que la dernière intention : voir `idsActionsRemplacees`.
  await db.transaction("rw", db.pending_actions, async () => {
    const remplacees = idsActionsRemplacees(await db.pending_actions.toArray(), nouvelle);
    if (remplacees.length > 0) await db.pending_actions.bulkDelete(remplacees);
    await db.pending_actions.add({ ...nouvelle, created_at: new Date().toISOString() });
  });
  if (typeof window !== "undefined") window.dispatchEvent(new Event(EVENEMENT_FILE_AJOUT));
}

// Dépôt de dernière minute : à la fermeture ou au rechargement de la page
// (`pagehide`), une écriture IndexedDB n'a pas le temps d'aboutir. localStorage
// est synchrone : l'action y attend la prochaine ouverture, qui la met en file.
const CLE_DEPOTS = "kilio:actions-au-depart";

type Depot = { module: string; actionName: string; payload: unknown[] };

function lireDepots(): Depot[] {
  const depots: unknown = JSON.parse(localStorage.getItem(CLE_DEPOTS) ?? "[]");
  return Array.isArray(depots) ? depots : [];
}

/** Dépôt synchrone dans localStorage. Faux si le stockage est indisponible ou plein. */
export function deposer(module: string, actionName: string, payload: unknown[]): boolean {
  try {
    localStorage.setItem(CLE_DEPOTS, JSON.stringify([...lireDepots(), { module, actionName, payload }]));
    return true;
  } catch {
    return false;
  }
}

/** Retire les dépôts qui répondent au critère (action partie autrement, ou annulée). */
export function retirerDepots(critere: (d: Depot) => boolean) {
  try {
    const depots = lireDepots();
    const gardes = depots.filter((d) => !critere(d));
    if (gardes.length === depots.length) return;
    if (gardes.length === 0) localStorage.removeItem(CLE_DEPOTS);
    else localStorage.setItem(CLE_DEPOTS, JSON.stringify(gardes));
  } catch {
    // Stockage indisponible : il n'y a pas de dépôt non plus.
  }
}

export function deposerAvantDepart(module: string, actionName: string, payload: unknown[]) {
  // Stockage indisponible : on tente quand même la file, sans garantie.
  if (!deposer(module, actionName, payload)) void enqueueAction(module, actionName, payload).catch(() => {});
}

/** Arguments des actions `module.actionName` pas encore envoyées (dépôts et file). */
export async function lireEnAttente(module: string, actionName: string): Promise<unknown[][]> {
  let depots: Depot[] = [];
  try {
    depots = lireDepots();
  } catch {
    // Stockage indisponible ou illisible : seule la file compte.
  }
  const enDepot = depots.filter((d) => d.module === module && d.actionName === actionName);
  const db = await preloadOfflineDb();
  const enFile = (await db.pending_actions.toArray()).filter((a) => a.module === module && a.action_name === actionName);
  return [...enFile, ...enDepot].map((a) => a.payload);
}

let recuperation: Promise<void> | null = null;

/** Verse les dépôts dans la file. Appels simultanés : un seul versement, attendu par tous. */
export function recupererDepots(): Promise<void> {
  recuperation ??= verserDepots().finally(() => {
    recuperation = null;
  });
  return recuperation;
}

async function verserDepots() {
  try {
    if (!localStorage.getItem(CLE_DEPOTS)) return;
  } catch {
    return;
  }
  // Base locale prête AVANT de vider localStorage : si son code n'est pas
  // téléchargeable (hors ligne), les dépôts restent où ils sont.
  await preloadOfflineDb();
  let depots: Depot[];
  try {
    depots = lireDepots();
    localStorage.removeItem(CLE_DEPOTS);
  } catch {
    return;
  }
  for (const [i, d] of depots.entries()) {
    try {
      await enqueueAction(d.module, d.actionName, d.payload);
    } catch (err) {
      // Écriture refusée (stockage plein…) : le reste attend le prochain essai.
      for (const reste of depots.slice(i)) deposer(reste.module, reste.actionName, reste.payload);
      throw err;
    }
  }
}

// Nombre d'actions encore en file (pour l'indicateur de connexion).
export async function compterFileAttente(): Promise<number> {
  const db = await preloadOfflineDb();
  return db.pending_actions.count();
}

let flushing = false;

export type ResultatFlush = { synced: number; abandoned: number; restantes: number };

// Rejoue les actions en attente dans l'ordre d'ajout, en vidant la file au
// fur et à mesure. La décision après chaque échec vient de `flush-policy.ts`
// (fonctions pures, testées séparément) :
//   - erreur réseau ou panne passagère -> on s'arrête (`break`), on retentera au
//     prochain appel ;
//   - erreur du serveur sous le seuil -> le compteur de tentatives de CETTE
//     action est persisté, son module attend, les autres modules continuent ;
//   - erreur non réseau au seuil, ou action `courses` ciblant un id
//     temporaire jamais confirmé par le serveur -> l'action est retirée de
//     la file et on CONTINUE avec les suivantes (peuvent appartenir à
//     n'importe quel autre module : ne pas les laisser bloquées indéfiniment
//     par une action irrécupérable qui les précède).
// Voir reports/2026-09-19-audit-module-courses.md (#13/#14/#15) pour le
// diagnostic complet à l'origine de ce comportement.
//
// Renvoie le nombre d'actions rejouées avec succès et le nombre d'actions
// abandonnées : l'appelant s'en sert pour rafraîchir les données affichées
// dans les deux cas (un abandon peut laisser un article optimiste fantôme à
// l'écran, tout comme un refetch parti à la reconnexion peut avoir lu l'état
// serveur AVANT le rejeu).
export async function flushQueue(): Promise<ResultatFlush> {
  // Un rejeu est déjà en cours : on ne sait pas encore ce qu'il restera, on
  // suppose qu'il reste des actions pour que l'appelant retente plus tard.
  if (flushing) return { synced: 0, abandoned: 0, restantes: 1 };
  flushing = true;
  try {
    // `flushing` ne protège qu'un onglet : la file IndexedDB est partagée par
    // tous les onglets, qui rejoueraient sinon les mêmes actions en double
    // (ex. toggleCourseItem exécuté deux fois = coche annulée). Verrou Web
    // Locks inter-onglets ; `ifAvailable` : si un autre onglet rejoue, on ne
    // l'attend pas (même réponse que ci-dessus). Sans l'API : repli sans verrou.
    const locks = typeof navigator !== "undefined" ? navigator.locks : undefined;
    if (!locks?.request) return await rejouerFile();
    const resultat = await locks.request(VERROU_REJEU, { ifAvailable: true }, async (verrou) =>
      verrou ? rejouerFile() : null
    );
    return resultat ?? { synced: 0, abandoned: 0, restantes: 1 };
  } finally {
    flushing = false;
  }
}

const VERROU_REJEU = "kilio-offline-flush";

async function rejouerFile(): Promise<ResultatFlush> {
  {
    await recupererDepots();
    const db = await preloadOfflineDb();
    // Par `id` (auto-incrémenté) et non par `created_at` : l'ordre des gestes
    // reste juste même si l'horloge du téléphone a été reculée entre-temps.
    const pending = await db.pending_actions.orderBy("id").toArray();
    if (pending.length === 0) return { synced: 0, abandoned: 0, restantes: 0 };

    let synced = 0;
    let abandoned = 0;
    // Modules dont une action vient d'échouer côté serveur : leurs actions
    // suivantes attendent (ordre préservé), celles des autres modules passent.
    const modulesBloques = new Set<string>();

    for (const action of pending) {
      if (modulesBloques.has(action.module)) continue;
      // `pending` est un instantané : une action a pu être remplacée ou annulée
      // depuis (coche puis décoche pendant l'envoi des précédentes).
      if (action.id !== undefined && !(await db.pending_actions.get(action.id))) continue;

      if (decisionAvantExecution(action).type === "purger_immediat") {
        if (action.id !== undefined) await db.pending_actions.delete(action.id);
        abandoned++;
        console.warn(
          `[offline] action abandonnée (id temporaire jamais synchronisé) : ${action.module}.${action.action_name}`
        );
        continue;
      }

      const fn = ACTIONS[action.module]?.[action.action_name];
      if (!fn) {
        // Action inconnue de cette version de l'app (renommée ou retirée après un
        // déploiement) : on la GARDE au lieu de la supprimer sans trace, une
        // version qui la connaît pourra la rejouer ; on continue avec les suivantes.
        console.warn(`[offline] action inconnue conservée en file : ${action.module}.${action.action_name}`);
        continue;
      }

      const args = argumentsAExecuter(action);
      if (args === null) {
        // Lot composé uniquement d'articles temporaires : rien à envoyer.
        if (action.id !== undefined) await db.pending_actions.delete(action.id);
        abandoned++;
        console.warn(
          `[offline] action abandonnée (ids temporaires jamais synchronisés) : ${action.module}.${action.action_name}`
        );
        continue;
      }

      try {
        await fn(...args);
        if (action.id !== undefined) await db.pending_actions.delete(action.id);
        synced++;
      } catch (err) {
        const pannePassagere = estPannePassagere(err);
        const decision = decisionApresEchec(action, pannePassagere);

        if (decision.type === "abandonner_et_continuer") {
          if (action.id !== undefined) await db.pending_actions.delete(action.id);
          abandoned++;
          console.warn(
            `[offline] action abandonnée après ${action.tentatives ?? 0} échec(s) supplémentaire(s) : ${action.module}.${action.action_name}`
          );
          continue;
        }

        if (action.id !== undefined && decision.tentatives !== (action.tentatives ?? 0)) {
          await db.pending_actions.update(action.id, {
            tentatives: decision.tentatives,
            premier_echec_le: decision.premier_echec_le,
          });
        }
        if (pannePassagere) break;
        modulesBloques.add(action.module);
      }
    }

    if (synced > 0) {
      showToast(`${synced} action${synced > 1 ? "s" : ""} synchronisée${synced > 1 ? "s" : ""}`);
    }
    if (abandoned > 0) {
      showToast(
        abandoned > 1
          ? `${abandoned} actions hors ligne n'ont pas pu être synchronisées et ont été abandonnées.`
          : `1 action hors ligne n'a pas pu être synchronisée et a été abandonnée.`,
        5000
      );
    }

    return { synced, abandoned, restantes: await db.pending_actions.count() };
  }
}
