"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import { desarchiverHabitude, getHabitudesArchivees } from "@/app/actions/habitudes";
import { queryKeys } from "@/lib/query/keys";
import { parseISODate } from "@/lib/date/iso";
import { reafficherElement } from "@/lib/actions/elementsMasques";
import { TYPE_MASQUE_HABITUDE } from "@/lib/habitudes/compute";
import { runAction } from "@/lib/actions/runAction";
import type { Tables } from "@/lib/supabase/types";
import { ErrorInline } from "@/components/ErrorInline";
import { showToast } from "@/components/toast/toast-store";
import { cardTight, ghostButton, metaText } from "@/lib/ui";
import { AttenteReseau } from "./AttenteReseau";
import { ArchivesSkeleton } from "./HabitudesSkeleton";

/**
 * Habitudes archivées, avec « Désarchiver » pour les remettre dans Aujourd'hui. « Archiver » retire une habitude
 * d'Aujourd'hui sans rien effacer : son historique reste en base, et c'est ici
 * qu'on la retrouve. Relue à chaque ouverture : une habitude qui vient d'être
 * archivée doit y figurer tout de suite.
 */
export function ArchivesView() {
  const queryClient = useQueryClient();
  // Un ensemble, pas un seul id : deux « Désarchiver » rapprochés réactivaient
  // le premier bouton pendant que son appel courait encore.
  const [enCours, setEnCours] = useState<ReadonlySet<string>>(() => new Set());
  const { data, isLoading, isPaused, isError: echecLecture, refetch } = useQuery({
    queryKey: queryKeys.habitudesArchivees,
    queryFn: getHabitudesArchivees,
    staleTime: 0,
    refetchOnMount: "always",
  });
  const archivees = data ?? [];

  async function desarchiver(habitude: Tables<"habitudes">) {
    setEnCours((ids) => new Set(ids).add(habitude.id));
    const resultat = await runAction(() => desarchiverHabitude(habitude.id), {
      erreur: "Impossible de désarchiver l'habitude. Réessaie.",
    });
    setEnCours((ids) => new Set([...ids].filter((id) => id !== habitude.id)));
    if (!resultat.ok) return;
    // Retirée tout de suite : le temps de la relecture, la ligne restait là
    // avec un bouton « Désarchiver » de nouveau actif.
    queryClient.setQueryData<Tables<"habitudes">[]>(queryKeys.habitudesArchivees, (old) =>
      old?.filter((h) => h.id !== habitude.id)
    );
    showToast(`Habitude « ${habitude.nom} » désarchivée`);
    // Masquée depuis son archivage dans cette session : à réafficher.
    reafficherElement(TYPE_MASQUE_HABITUDE, habitude.id);
    // Elle quitte les archives et revient dans Aujourd'hui (toutes dates confondues).
    void queryClient.invalidateQueries({ queryKey: queryKeys.habitudesArchivees });
    void queryClient.invalidateQueries({ queryKey: ["habitudes"] });
  }

  // Relecture en échec : la liste déjà affichée reste à l'écran.
  const isError = echecLecture && !data;

  if (isPaused && !data) return <AttenteReseau />;
  if (isLoading) return <ArchivesSkeleton />;
  if (isError) {
    return <ErrorInline message="Impossible de charger les archives." retry={() => void refetch()} />;
  }

  return (
    <div className="flex flex-col gap-3">
      <p className="text-label text-ink-2">
        Une habitude archivée n&apos;apparaît plus dans Aujourd&apos;hui ; son historique est conservé.
      </p>
      {archivees.length === 0 ? (
        <p className="py-6 text-center text-label text-ink-2">Aucune habitude archivée.</p>
      ) : (
        <ul className="flex flex-col gap-2.5">
          {archivees.map((habitude) => (
            <li key={habitude.id} className={`${cardTight} flex items-center justify-between gap-3`}>
              <div className="flex min-w-0 flex-col gap-0.5">
                <span className="min-w-0 break-words text-body font-semibold text-ink">{habitude.nom}</span>
                <span className={metaText}>
                  {habitude.archivee_le
                    ? `Archivée le ${format(parseISODate(habitude.archivee_le), "d MMMM yyyy", { locale: fr })}`
                    : "Archivée"}
                </span>
              </div>
              <button
                type="button"
                disabled={enCours.has(habitude.id)}
                aria-busy={enCours.has(habitude.id)}
                aria-label={enCours.has(habitude.id) ? undefined : `Désarchiver « ${habitude.nom} »`}
                onClick={() => desarchiver(habitude)}
                className={`${ghostButton} shrink-0 disabled:opacity-60 disabled:hover:bg-transparent disabled:active:scale-100`}
              >
                {enCours.has(habitude.id) ? "Désarchivage…" : "Désarchiver"}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
