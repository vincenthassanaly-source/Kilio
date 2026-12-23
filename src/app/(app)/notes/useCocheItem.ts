"use client";

import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toggleNoteItem, type NoteAvecRelations } from "@/app/actions/notes";
import { showToast } from "@/components/toast/toast-store";
import { vibrate } from "@/lib/haptics";
import { oublierActionsPerimees } from "@/lib/offline/perimees";
import { enqueueAction, isNetworkError } from "@/lib/offline/queue";
import { queryKeys } from "@/lib/query/keys";

/**
 * Cocher un item de checklist : même geste depuis la tuile, la feuille de
 * lecture et l'éditeur. Cache mis à jour tout de suite, retour en arrière limité
 * à l'item, mise en file hors ligne.
 */
export function useCocheItem(note: NoteAvecRelations) {
  const queryClient = useQueryClient();
  return useMutation({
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
      // Snapshot du seul item touché, pas de la note (et
      // encore moins de tout le tableau) entière (CLICK-PATH-603).
      const previousCoche = note.items.find((i) => i.id === itemId)?.coche ?? !coche;
      queryClient.setQueryData<NoteAvecRelations[]>(queryKeys.notes, (old) =>
        old?.map((n) =>
          n.id === note.id
            ? { ...n, items: n.items.map((i) => (i.id === itemId ? { ...i, coche } : i)) }
            : n
        )
      );
      return { itemId, previousCoche };
    },
    onError: (_err, _vars, context) => {
      if (context) {
        queryClient.setQueryData<NoteAvecRelations[]>(queryKeys.notes, (old) =>
          old?.map((n) =>
            n.id === note.id
              ? {
                  ...n,
                  items: n.items.map((i) => (i.id === context.itemId ? { ...i, coche: context.previousCoche } : i)),
                }
              : n
          )
        );
      }
      showToast("Impossible de mettre à jour l'item.");
    },
    onSettled: (resultat) => (resultat?.enfile ? undefined : queryClient.invalidateQueries({ queryKey: queryKeys.notes })),
  });
}
