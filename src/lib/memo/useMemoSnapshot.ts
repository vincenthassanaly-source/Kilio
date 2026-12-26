"use client";

import { useQuery, type QueryClient } from "@tanstack/react-query";
import { getMemoSnapshot } from "@/app/actions/memo";
import { queryKeys } from "@/lib/query/keys";
import { avecRevision } from "./cartes";
import { prochainEtatCarte, estNoteRevision } from "./srs";
import type { MemoSnapshot } from "./types";

const CLE = "memo-snapshot";

// Copie locale (Dexie, chargé à la demande) : toute erreur est avalée, ce n'est
// qu'un repli pour consulter sans réseau.
async function enregistrerLocal(snapshot: MemoSnapshot): Promise<void> {
  try {
    const { preloadOfflineDb } = await import("@/lib/offline/queue");
    const db = await preloadOfflineDb();
    await db.cache_lecture.put({ cle: CLE, valeur: snapshot, enregistre_le: new Date().toISOString() });
  } catch {
    // stockage indisponible (navigation privée, quota)
  }
}

async function lireLocal(): Promise<MemoSnapshot | null> {
  try {
    const { preloadOfflineDb } = await import("@/lib/offline/queue");
    const db = await preloadOfflineDb();
    const ligne = await db.cache_lecture.get(CLE);
    return (ligne?.valeur as MemoSnapshot | undefined) ?? null;
  } catch {
    return null;
  }
}

/** Réapplique les notes de révision encore en file, que le serveur ne connaît pas. */
async function avecNotesEnFile(snapshot: MemoSnapshot): Promise<MemoSnapshot> {
  try {
    const { lireEnAttente, recupererDepots } = await import("@/lib/offline/queue");
    await recupererDepots();
    let resultat = snapshot;
    for (const [ficheId, cle, note, reponse, quand] of await lireEnAttente("memo", "noterCarte")) {
      if (typeof ficheId !== "string" || typeof cle !== "string" || typeof reponse !== "string") continue;
      if (typeof quand !== "string" || !estNoteRevision(note)) continue;
      const avant = resultat.revisions.find((r) => r.fiche_id === ficheId && r.cle === cle && r.reponse === reponse);
      const depart = avant ?? { intervalle_jours: 0, facilite: 2.5, repetitions: 0 };
      resultat = avecRevision(resultat, { fiche_id: ficheId, cle, reponse, ...prochainEtatCarte(depart, note, new Date(quand)) });
    }
    return resultat;
  } catch {
    return snapshot;
  }
}

async function chargerMemo(): Promise<MemoSnapshot> {
  try {
    const snapshot = await avecNotesEnFile(await getMemoSnapshot());
    void enregistrerLocal(snapshot);
    return snapshot;
  } catch (err) {
    // Hors ligne (ou serveur injoignable) : la dernière copie plutôt qu'une erreur au comptoir.
    const local = await lireLocal();
    if (local) return { ...local, copieLocale: true };
    throw err;
  }
}

export function useMemoSnapshot() {
  // `always` : sinon TanStack Query suspend la lecture hors ligne et la copie
  // locale n'est jamais relue.
  return useQuery({ queryKey: queryKeys.memo, queryFn: chargerMemo, networkMode: "always", refetchOnReconnect: "always" });
}

/** Met à jour le cache TanStack Query ET la copie locale. */
export function modifierMemo(queryClient: QueryClient, transformer: (s: MemoSnapshot) => MemoSnapshot) {
  const actuel = queryClient.getQueryData<MemoSnapshot>(queryKeys.memo);
  if (!actuel) return;
  const suivant = transformer(actuel);
  queryClient.setQueryData(queryKeys.memo, suivant);
  void enregistrerLocal(suivant);
}
