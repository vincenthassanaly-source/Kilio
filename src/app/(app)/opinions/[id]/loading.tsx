import { Skeleton } from "@/components/skeletons/Skeleton";

export default function IdeeLoading() {
  return (
    <div className="flex flex-col gap-4">
      {/* Annoncé une fois aux lecteurs d'écran (les blocs gris sont muets). */}
      <span className="sr-only" role="status">
        Chargement…
      </span>
      <Skeleton className="mt-1 h-6 w-2/5" />
      <Skeleton className="h-52 w-full rounded-card" />
      <Skeleton className="h-72 w-full rounded-card" />
    </div>
  );
}
