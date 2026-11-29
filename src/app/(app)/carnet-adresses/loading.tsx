import { Skeleton } from "@/components/skeletons/Skeleton";
import { screenTitle } from "@/lib/ui";

export default function CarnetAdressesLoading() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={screenTitle}>Carnet d&apos;adresses</h1>
      <div className="flex flex-col gap-3" aria-hidden="true">
        <Skeleton className="h-[70px] w-full rounded-card" />
        <Skeleton className="h-12 w-full rounded-2xl" />
        {Array.from({ length: 4 }).map((_, i) => (
          <Skeleton key={i} className="h-24 w-full rounded-row" />
        ))}
      </div>
    </div>
  );
}
