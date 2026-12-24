"use client";

import { useQuery, type QueryClient } from "@tanstack/react-query";
import { getPharmacieSnapshot } from "@/app/actions/pharmacie";
import { queryKeys } from "@/lib/query/keys";
import { enregistrerSnapshotLocal, lireNotesEnFile, lireSnapshotLocal } from "./cache";
import { appliquerNotes, notesRetenues } from "./notesLocales";
import { OPTIONS_LECTURE } from "./optionsLecture";
import type { PharmaSnapshot } from "./types";

export async function chargerSnapshot(): Promise<PharmaSnapshot> {
  try {
    // La file est lue AVANT le serveur : une note rejouée entre les deux est soit
    // dans l'une, soit dans l'autre, jamais perdue.
    const enFile = await lireNotesEnFile();
    const lu = await getPharmacieSnapshot();
    const snapshot = appliquerNotes(lu, [...enFile, ...notesRetenues()]);
    void enregistrerSnapshotLocal(snapshot);
    return snapshot;
  } catch (err) {
    // Hors ligne (ou serveur injoignable) : on retombe sur la dernière copie
    // locale plutôt que d'afficher une erreur au comptoir.
    const local = await lireSnapshotLocal();
    if (local) return { ...local, copieLocale: true };
    throw err;
  }
}

export function useSnapshotPharmacie() {
  return useQuery({ queryKey: queryKeys.pharmacie, queryFn: chargerSnapshot, ...OPTIONS_LECTURE });
}

/** Met à jour le cache TanStack Query ET la copie locale (révision optimiste). */
export function modifierSnapshot(queryClient: QueryClient, transformer: (s: PharmaSnapshot) => PharmaSnapshot) {
  const actuel = queryClient.getQueryData<PharmaSnapshot>(queryKeys.pharmacie);
  if (!actuel) return;
  const suivant = transformer(actuel);
  queryClient.setQueryData(queryKeys.pharmacie, suivant);
  void enregistrerSnapshotLocal(suivant);
}
