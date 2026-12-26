"use client";

import type { ReactNode } from "react";
import { ErrorInline } from "@/components/ErrorInline";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { dateDeCopie } from "@/lib/memo/format";
import type { MemoSnapshot } from "@/lib/memo/types";
import { useMemoSnapshot } from "@/lib/memo/useMemoSnapshot";
import { errorText, textButton } from "@/lib/ui";

export function MemoSkeleton() {
  return (
    <div className="flex flex-col gap-3">
      <span className="sr-only" role="status">
        Chargement…
      </span>
      <Skeleton className="h-12 w-full rounded-2xl" />
      <Skeleton className="h-20 w-full rounded-row" />
      <Skeleton className="h-20 w-full rounded-row" />
    </div>
  );
}

/** Coquille commune aux écrans du module : chargement, erreur, puis contenu. */
export function AvecMemo({ children }: { children: (snapshot: MemoSnapshot) => ReactNode }) {
  const { data, isLoading, isError, refetch } = useMemoSnapshot();

  if (isLoading) return <MemoSkeleton />;
  if (isError || !data) {
    return <ErrorInline message="Impossible de charger les mémos. Vérifie ta connexion." retry={() => refetch()} />;
  }
  const date = data.copieLocale ? dateDeCopie(data.genereLe) : null;
  return (
    <>
      {data.copieLocale && (
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <p role="status" className={`memo-message ${errorText}`}>
            Actualisation impossible : {date ? `données du ${date}` : "dernières données affichées"}.
          </p>
          <button type="button" onClick={() => void refetch()} className={`memo-message ${textButton}`}>
            Réessayer
          </button>
        </div>
      )}
      {children(data)}
    </>
  );
}
