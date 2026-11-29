import { Skeleton } from "@/components/skeletons/Skeleton";

export default function PartieLoading() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      <Skeleton className="h-16 w-full rounded-card" />
      <Skeleton className="h-11 w-full rounded-2xl" />
      <Skeleton className="h-48 w-full rounded-card" />
    </div>
  );
}
