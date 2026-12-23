import type { Metadata } from "next";
import { Suspense } from "react";
import { connection } from "next/server";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { makeServerQueryClient } from "@/lib/query/server-client";
import { queryKeys } from "@/lib/query/keys";
import { getListesEnCache, getTachesAvecRelationsEnCache, getTagsEnCache } from "@/lib/taches/cache";
import { TachesView } from "./TachesView";
import { TachesSkeleton } from "./TachesSkeleton";
import { screenTitle } from "@/lib/ui";

export const metadata: Metadata = { title: "Tâches" };

// Le titre reste dans la coquille statique ; les données (tâches/listes/tags)
// sont préchargées côté serveur (TanStack Query) dans un composant async sous
// <Suspense>, puis hydratées dans TachesView, qui lit le cache déjà chaud via
// ses useQuery — même patron que /habitudes et DashboardTachesCard.tsx.
async function TachesPrechargees() {
  await connection();
  const queryClient = makeServerQueryClient();
  await Promise.all([
    queryClient.prefetchQuery({ queryKey: queryKeys.taches, queryFn: getTachesAvecRelationsEnCache }),
    queryClient.prefetchQuery({ queryKey: queryKeys.listes, queryFn: getListesEnCache }),
    queryClient.prefetchQuery({ queryKey: queryKeys.tags, queryFn: getTagsEnCache }),
  ]);

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <TachesView />
    </HydrationBoundary>
  );
}

export default function TachesPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={screenTitle} style={{ viewTransitionName: "taches-titre-dashboard" }}>
        Tâches
      </h1>
      <Suspense fallback={<TachesSkeleton />}>
        <TachesPrechargees />
      </Suspense>
    </div>
  );
}
