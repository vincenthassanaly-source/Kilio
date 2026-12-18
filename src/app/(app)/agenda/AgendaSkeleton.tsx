import { Skeleton } from "@/components/skeletons/Skeleton";

// Même ossature que AgendaView : sélecteur de vue, en-tête de période, grille.
// Partagé entre loading.tsx et le fallback <Suspense> de page.tsx.
export function AgendaSkeleton() {
  return (
    <>
      <Skeleton className="h-[52px] w-full rounded-2xl" />
      <Skeleton className="h-11 w-full rounded-2xl" />
      <Skeleton className="h-[55vh] w-full rounded-card" />
    </>
  );
}
