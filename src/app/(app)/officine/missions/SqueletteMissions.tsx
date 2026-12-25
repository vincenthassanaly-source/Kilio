import { Skeleton } from "@/components/skeletons/Skeleton";

/** Place de la mission du moment et de la liste des missions (hauteurs mesurées à 390 px) : pas de saut à l'arrivée des données. */
export function SqueletteMissions() {
  return (
    <div className="flex flex-col gap-6" aria-hidden="true">
      <Skeleton className="h-[328px] w-full rounded-card" />
      <Skeleton className="h-[482px] w-full rounded-card" />
    </div>
  );
}
