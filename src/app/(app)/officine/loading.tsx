import { Skeleton } from "@/components/skeletons/Skeleton";
import { screenTitle } from "@/lib/ui";

export default function OfficineLoading() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={screenTitle}>Officine</h1>
      <div className="flex flex-col gap-3" aria-hidden="true">
        <Skeleton className="h-[70px] w-full rounded-card" />
        {Array.from({ length: 2 }).map((_, i) => (
          <Skeleton key={i} className="h-[84px] w-full rounded-row" />
        ))}
      </div>
    </div>
  );
}
