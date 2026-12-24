"use client";

import { useMutation, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { deleteNote, toggleNoteItem, type NoteAvecRelations } from "@/app/actions/notes";
import { showToast } from "@/components/toast/toast-store";
import { vibrate } from "@/lib/haptics";
import { oublierBrouillon } from "@/lib/notes/brouillon";
import { oublierActionsPerimees } from "@/lib/offline/perimees";
import { enqueueAction, isNetworkError } from "@/lib/offline/queue";
import { queryKeys } from "@/lib/query/keys";

/** Clé commune aux écritures optimistes des notes (épingle, coche). */
export const CLE_ECRITURE_NOTES = ["notes", "ecriture"] as const;

/**
 * Relit les notes, sauf si une autre écriture optimiste est encore en vol : le
 * serveur ne la connaît pas encore, sa réponse décocherait un instant l'item
 * suivant. La dernière écriture terminée relit pour toutes.
 */
export function relireApresEcriture(queryClient: QueryClient) {
  if (queryClient.isMutating({ mutationKey: CLE_ECRITURE_NOTES }) > 1) return;
  return queryClient.invalidateQueries({ queryKey: queryKeys.notes });
}

/** Coche ou décoche un item, tout de suite à l'écran ; hors ligne, part dans la file. */
export function useCocherItem(noteId: string) {
  const queryClient = useQueryClient();

  function ecrire(itemId: string, coche: boolean, seulementSi?: boolean) {
    queryClient.setQueryData<NoteAvecRelations[]>(queryKeys.notes, (old) =>
      old?.map((n) =>
        n.id === noteId
          ? {
              ...n,
              items: n.items.map((i) =>
                i.id === itemId && (seulementSi === undefined || i.coche === seulementSi) ? { ...i, coche } : i
              ),
            }
          : n
      )
    );
  }

  return useMutation({
    mutationKey: CLE_ECRITURE_NOTES,
    // Hors ligne, la mutation doit s'exécuter quand même pour atteindre la file
    // Dexie : sinon TanStack la met en pause et elle est perdue si l'app est fermée.
    networkMode: "always",
    mutationFn: async ({ itemId, coche }: { itemId: string; coche: boolean }) => {
      vibrate();
      try {
        await toggleNoteItem(itemId, coche);
        void oublierActionsPerimees("notes", "toggleNoteItem", [itemId, coche]);
        return { enfile: false };
      } catch (err) {
        if (!isNetworkError(err)) throw err;
        await enqueueAction("notes", "toggleNoteItem", [itemId, coche]);
        showToast("Enregistré, sera synchronisé à la reconnexion");
        return { enfile: true };
      }
    },
    onMutate: async ({ itemId, coche }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.notes });
      ecrire(itemId, coche);
    },
    // Retour arrière du seul item touché (CLICK-PATH-603), et seulement s'il porte
    // encore la valeur refusée : un tap plus récent l'emporte.
    onError: (_err, { itemId, coche }) => {
      ecrire(itemId, !coche, coche);
      showToast("Impossible de mettre à jour l'item.");
    },
    // Action en file : relire le serveur rendrait l'ancien état jusqu'au rejeu.
    onSettled: (resultat) => (resultat?.enfile ? undefined : relireApresEcriture(queryClient)),
  });
}

/**
 * Supprime une note (à la fin du délai d'annulation). Hors ligne, la
 * suppression part dans la file. La note reste masquée par `elementsMasques` :
 * une relecture ratée ou encore périmée ne la fait pas réapparaître.
 */
export async function supprimerNote(queryClient: QueryClient, noteId: string) {
  let enfile = false;
  try {
    await deleteNote(noteId);
  } catch (err) {
    if (!isNetworkError(err)) throw err;
    await enqueueAction("notes", "deleteNote", [noteId]);
    showToast("Enregistré, sera synchronisé à la reconnexion");
    enfile = true;
  }
  oublierBrouillon(noteId);
  await queryClient.cancelQueries({ queryKey: queryKeys.notes });
  queryClient.setQueryData<NoteAvecRelations[]>(queryKeys.notes, (old) => old?.filter((n) => n.id !== noteId));
  if (!enfile) void queryClient.invalidateQueries({ queryKey: queryKeys.notes });
}
