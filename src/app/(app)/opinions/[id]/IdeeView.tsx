"use client";

import { useQuery } from "@tanstack/react-query";
import { getIdee } from "@/app/actions/opinions";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { queryKeys } from "@/lib/query/keys";
import { ActualisationKo, AttenteReseau } from "../EtatsChargement";
import { IdeeEditor } from "./IdeeEditor";
import { ErrorInline } from "@/components/ErrorInline";
import { BackLink } from "@/components/BackLink";

export function IdeeView({ id }: { id: string }) {
  const idee = useQuery({ queryKey: queryKeys.opinionsIdee(id), queryFn: () => getIdee(id) });

  if (idee.isLoading) {
    return (
      <div className="flex flex-col gap-4">
        <span className="sr-only" role="status">
          Chargement…
        </span>
        <Skeleton className="mt-1 h-6 w-2/5" />
        <Skeleton className="h-52 w-full rounded-card" />
        <Skeleton className="h-72 w-full rounded-card" />
      </div>
    );
  }

  // Une relecture en échec garde l'éditeur ouvert : le remplacer par l'erreur
  // effaçait la saisie en cours. « Introuvable » : seulement si le serveur l'a dit.
  if (!idee.data) {
    return (
      <div className="flex flex-col gap-3">
        <BackLink href="/opinions">Opinions</BackLink>
        {idee.data === undefined && idee.isPaused ? (
          <AttenteReseau quoi="L'idée s'affichera" />
        ) : idee.isError ? (
          <ErrorInline titre="Chargement impossible" message="L'idée n'a pas pu être chargée." retry={() => idee.refetch()} />
        ) : (
          <ErrorInline titre="Idée introuvable" message="Elle a peut-être été supprimée." />
        )}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      {idee.isError && <ActualisationKo onReessayer={() => idee.refetch()} />}
      <IdeeEditor key={idee.data.id} idee={idee.data} />
    </div>
  );
}
