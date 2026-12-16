import { Skeleton } from "@/components/skeletons/Skeleton";
import { card, screenTitle } from "@/lib/ui";

// Même ossature que la page : carte « Séance libre » (même hauteur que le squelette de DemarrerSeance),
// puis la section Routines. Rien ne saute quand la page arrive.
export default function MusculationLoading() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={screenTitle}>Musculation</h1>
      <Skeleton className="h-40 w-full rounded-card" />
      <Skeleton className="h-8 w-1/3" />
      <div className={`${card} flex flex-col gap-2`}>
        <Skeleton className="h-4 w-1/3" />
        <Skeleton className="h-10 w-full" />
      </div>
    </div>
  );
}
