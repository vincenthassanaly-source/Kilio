"use client";

import { memo } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { annulerCochage, setTacheFait, type TacheAvecRelations } from "@/app/actions/taches";
import { queryKeys } from "@/lib/query/keys";
import { restaurerElement } from "@/lib/query/rollback";
import { showActionToast, showErrorToast, showToast } from "@/components/toast/toast-store";
import { runAction } from "@/lib/actions/runAction";
import { CheckToggle } from "@/components/CheckToggle";
import { vibrate } from "@/lib/haptics";
import { enqueueAction, isNetworkError } from "@/lib/offline/queue";
import { oublierActionsPerimees } from "@/lib/offline/perimees";

// Coches lancées depuis l'accueil : la dernière à finir relit la liste.
const CLE_COCHE = "accueil-coche-tache";

export const DashboardTaskItem = memo(function DashboardTaskItem({
  id,
  titre,
  heure,
  fait,
  echeance,
  detail,
  ligneHaute = false,
  onOuvrir,
}: {
  id: string;
  titre: string;
  heure: string | null;
  fait: boolean;
  // Échéance vue à l'écran, transmise à setTacheFait (garde d'idempotence
  // des tâches récurrentes, voir TasksList.tsx).
  echeance: string | null;
  // Texte discret sous le titre, à la place de l'heure (ex. « il y a 3 j » pour
  // une tâche en retard) : à droite, il écrasait les titres longs.
  detail?: string;
  // Ligne d'au moins 36 px (pastille « Planifier » ou « Reporter ») : la case a la
  // place d'une zone de tap de 44 px sans déborder sur sa voisine.
  ligneHaute?: boolean;
  // Fourni : le titre devient un bouton qui ouvre la tâche.
  onOuvrir?: () => void;
}) {
  const queryClient = useQueryClient();

  // Même mutation optimiste que TaskCard (src/app/(app)/taches/TasksList.tsx),
  // sur la même query key : cocher une tâche depuis le dashboard ou depuis
  // /taches met à jour le même cache, dans les deux sens.
  const toggleMutation = useMutation({
    // `networkMode: "always"` : sans quoi TanStack Query met la mutation en
    // pause tant qu'il se croit hors ligne (mutationFn jamais exécuté), et
    // le repli hors ligne ci-dessous n'est jamais atteint (voir TaskCard,
    // TasksList.tsx, pour le même correctif).
    networkMode: "always",
    mutationKey: [CLE_COCHE],
    mutationFn: async (): Promise<{ enfile: boolean }> => {
      vibrate();
      const nextFait = !fait;
      try {
        await setTacheFait(id, nextFait, echeance);
        void oublierActionsPerimees("taches", "setTacheFait", [id, nextFait]);
        return { enfile: false };
      } catch (err) {
        if (!isNetworkError(err)) throw err;
        await enqueueAction("taches", "setTacheFait", [id, nextFait, echeance]);
        showToast("Enregistré, sera synchronisé à la reconnexion");
        return { enfile: true };
      }
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: queryKeys.taches });
      const previous = queryClient.getQueryData<TacheAvecRelations[]>(queryKeys.taches);
      queryClient.setQueryData<TacheAvecRelations[]>(queryKeys.taches, (old) =>
        old?.map((t) => (t.id === id ? { ...t, fait: !t.fait } : t))
      );
      // État d'avant la coche, pour « Annuler ».
      return { previous, avaitFait: fait, avant: previous?.find((t) => t.id === id) };
    },
    onError: (_err, _vars, context) => {
      restaurerElement(queryClient, queryKeys.taches, context?.previous, id);
      showErrorToast(`« ${titre} » n'a pas pu être mise à jour. Réessaie.`);
    },
    // Action en file : on garde l'état optimiste jusqu'au rejeu (voir TaskCard).
    onSettled: (resultat) => {
      if (resultat?.enfile) return;
      // Relire pendant qu'une autre coche est en vol la décocherait un instant.
      if (queryClient.isMutating({ mutationKey: [CLE_COCHE] }) > 1) return;
      void queryClient.invalidateQueries({ queryKey: queryKeys.taches });
    },
    // Même toast « Annuler » que sur /taches : cocher est le geste le plus
    // fréquent et le plus facile à rater au pouce.
    onSuccess: (resultat, _vars, context) => {
      if (resultat.enfile || !context || context.avaitFait) return;
      showActionToast(`« ${titre} » faite`, {
        ariaLabel: `Annuler : « ${titre} » faite`,
        onAction: () => {
          // Cocher une récurrente avance son échéance, décoche ses sous-tâches et
          // oublie son jour du mois : tout est rétabli, comme dans Tâches. Pour une
          // tâche simple, l'échéance n'est pas envoyée (elle relancerait son rappel).
          const { avant } = context;
          const recurrente = Boolean(avant?.recurrence_frequence);
          queryClient.setQueryData<TacheAvecRelations[]>(queryKeys.taches, (old) =>
            old?.map((t) => (t.id === id ? { ...t, fait: false, echeance: recurrente ? avant!.echeance : t.echeance } : t))
          );
          const annuler = () =>
            recurrente
              ? annulerCochage(
                  id,
                  false,
                  avant!.echeance,
                  avant!.sous_taches.filter((s) => s.fait).map((s) => s.id),
                  avant!.recurrence_jour ?? undefined
                )
              : annulerCochage(id, false);
          void runAction(annuler, {
            erreur: "Impossible d'annuler. Réessaie.",
            onError: () => queryClient.invalidateQueries({ queryKey: queryKeys.taches }),
          }).then((r) => {
            if (r.ok) void queryClient.invalidateQueries({ queryKey: queryKeys.taches });
          });
        },
      });
    },
  });

  const classeTitre = `line-clamp-2 break-words text-body font-semibold ${fait ? "text-ink-2 line-through" : "text-ink"}`;

  return (
    <div className="flex items-start gap-2.5">
      <CheckToggle
        checked={fait}
        disabled={toggleMutation.isPending}
        onToggle={() => toggleMutation.mutate()}
        label={`Marquer « ${titre} » comme ${fait ? "non fait" : "fait"}`}
        // Lignes empilées avec `gap-2.5` (10px, TachesDuJour) : hitSlop
        // réduit pour que deux zones de tap voisines ne se chevauchent pas (voir
        // reports/2026-09-16-fix-dashboard-audit-constats-1-2.md).
        hitSlop={ligneHaute ? 11 : 4}
      />
      <div className="flex min-w-0 flex-1 items-start justify-between gap-2">
        <div className="flex min-w-0 flex-col items-start">
          {onOuvrir ? (
            // Toucher le titre ouvre la tâche ; cocher reste sur la case.
            <button
              type="button"
              onClick={onOuvrir}
              className={`${classeTitre} relative min-w-0 rounded-md text-left after:absolute after:inset-x-0 after:-inset-y-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2`}
            >
              {titre}
              <span className="sr-only"> (ouvrir)</span>
            </button>
          ) : (
            <span className={classeTitre}>
              {titre}
            </span>
          )}
          {detail && <span className="text-caption font-medium tabular-nums text-ink-3">{detail}</span>}
        </div>
        {!detail && heure && (
          <span className="shrink-0 pt-0.5 text-caption font-medium tabular-nums text-ink-3">{heure.slice(0, 5)}</span>
        )}
      </div>
    </div>
  );
});
