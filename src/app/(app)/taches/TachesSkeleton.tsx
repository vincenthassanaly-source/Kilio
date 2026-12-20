import { Skeleton } from "@/components/skeletons/Skeleton";
import { ListItemSkeletonGroup } from "@/components/skeletons/ListItemSkeleton";

// Mêmes gabarits que le contrôle segmenté et la barre de recherche ; partagé
// entre loading.tsx et le fallback <Suspense> de page.tsx.
export function TachesSkeleton() {
  return (
    <>
      <Skeleton className="h-[52px] w-full rounded-2xl" />
      <Skeleton className="h-12 w-full rounded-2xl" />
      <ListItemSkeletonGroup count={5} />
    </>
  );
}
