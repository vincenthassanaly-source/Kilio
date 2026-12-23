import type { HuilesSnapshot } from "./huiles";
import { noteDepuisFile, type NoteLocale } from "./notesLocales";
import type { PharmaRefSnapshot } from "./referentiel";
import type { PharmaSnapshot } from "./types";

const CLE = "pharmacie-snapshot";
const CLE_REFERENTIEL = "pharmacie-referentiel-snapshot";
const CLE_HUILES = "pharmacie-huiles-snapshot";

// Copie locale (Dexie, chargé à la demande comme pour la file hors ligne) :
// toute erreur est avalée, le cache n'est qu'un repli de confort.
export async function enregistrerSnapshotLocal(snapshot: PharmaSnapshot): Promise<void> {
  try {
    const { preloadOfflineDb } = await import("@/lib/offline/queue");
    const db = await preloadOfflineDb();
    await db.cache_lecture.put({ cle: CLE, valeur: snapshot, enregistre_le: new Date().toISOString() });
  } catch {
    // stockage indisponible (navigation privée, quota) : on continue sans copie
  }
}

export async function lireSnapshotLocal(): Promise<PharmaSnapshot | null> {
  try {
    const { preloadOfflineDb } = await import("@/lib/offline/queue");
    const db = await preloadOfflineDb();
    const ligne = await db.cache_lecture.get(CLE);
    return (ligne?.valeur as PharmaSnapshot | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function enregistrerReferentielLocal(snapshot: PharmaRefSnapshot): Promise<void> {
  try {
    const { preloadOfflineDb } = await import("@/lib/offline/queue");
    const db = await preloadOfflineDb();
    await db.cache_lecture.put({ cle: CLE_REFERENTIEL, valeur: snapshot, enregistre_le: new Date().toISOString() });
  } catch {
    // stockage indisponible : le cache n'est qu'un repli de confort
  }
}

export async function lireReferentielLocal(): Promise<PharmaRefSnapshot | null> {
  try {
    const { preloadOfflineDb } = await import("@/lib/offline/queue");
    const db = await preloadOfflineDb();
    const ligne = await db.cache_lecture.get(CLE_REFERENTIEL);
    return (ligne?.valeur as PharmaRefSnapshot | undefined) ?? null;
  } catch {
    return null;
  }
}

export async function enregistrerHuilesLocal(snapshot: HuilesSnapshot): Promise<void> {
  try {
    const { preloadOfflineDb } = await import("@/lib/offline/queue");
    const db = await preloadOfflineDb();
    await db.cache_lecture.put({ cle: CLE_HUILES, valeur: snapshot, enregistre_le: new Date().toISOString() });
  } catch {
    // stockage indisponible : le cache n'est qu'un repli de confort
  }
}

export async function lireHuilesLocal(): Promise<HuilesSnapshot | null> {
  try {
    const { preloadOfflineDb } = await import("@/lib/offline/queue");
    const db = await preloadOfflineDb();
    const ligne = await db.cache_lecture.get(CLE_HUILES);
    return (ligne?.valeur as HuilesSnapshot | undefined) ?? null;
  } catch {
    return null;
  }
}

/** Notes de révision encore dans la file hors ligne (elle survit à un rechargement). */
export async function lireNotesEnFile(): Promise<NoteLocale[]> {
  try {
    const { preloadOfflineDb, recupererDepots } = await import("@/lib/offline/queue");
    await recupererDepots();
    const db = await preloadOfflineDb();
    const actions = await db.pending_actions.toArray();
    return actions.flatMap((a) => {
      const note = a.module === "pharmacie" && a.action_name === "noterCarte" ? noteDepuisFile(a.payload) : null;
      return note ? [note] : [];
    });
  } catch {
    return [];
  }
}
