import { Skeleton } from "@/components/skeletons/Skeleton";
import { screenTitle } from "@/lib/ui";

export default function OfficineLoading() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={screenTitle}>Officine</h1>
      <div className="flex flex-col gap-3" aria-hidden="true">
        {/* Hauteurs mesurées à 390 px : carte d'ajout ≈ 94 px, carte de partie ≈ 100 px (pas de saut à l'arrivée des données). */}
        <Skeleton className="h-[94px] w-full rounded-card" />
        {Array.from({ length: 2 }).map((_, i) => (
          <Skeleton key={i} className="h-[100px] w-full rounded-card" />
        ))}
      </div>
    </div>
  );
}
