import { Skeleton } from "@/components/skeletons/Skeleton";

// Silhouette de la liste telle qu'elle s'affiche : le compteur, puis un rayon
// (titre + une carte dont les lignes sont séparées par un filet). Les lignes
// isolées de `ListItemSkeletonGroup` (70 px, une carte par article) ne
// ressemblaient plus à la liste groupée par rayon et la faisaient sauter à
// l'arrivée des données.
const LARGEURS = ["w-2/5", "w-3/5", "w-1/3", "w-1/2"];

export function CoursesListSkeleton({ lignes = 4 }: { lignes?: number }) {
  return (
    <div aria-hidden className="flex flex-col gap-2.5">
      <Skeleton className="mx-1 h-3.5 w-32" />
      <div className="flex flex-col gap-2">
        <Skeleton className="mx-1 h-3.5 w-20" />
        <div className="flex flex-col divide-y divide-line rounded-card border border-line bg-surface py-1 shadow-card">
          {Array.from({ length: lignes }).map((_, i) => (
            <div key={i} className="flex min-h-[56px] items-center gap-3 px-3.5 py-1.5">
              <Skeleton className="h-[22px] w-[22px] shrink-0 rounded-full!" />
              <Skeleton className={`h-3.5 ${LARGEURS[i % LARGEURS.length]}`} />
              <Skeleton className="ml-auto h-3.5 w-16 shrink-0" />
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

// Corps de page (hors titre) : partagé entre loading.tsx et le fallback <Suspense>.
export function CoursesPageSkeleton() {
  return (
    <>
      <Skeleton className="h-[92px] w-full rounded-card" />
      <CoursesListSkeleton lignes={5} />
    </>
  );
}
