import { Skeleton } from "@/components/skeletons/Skeleton";
import { screenTitle } from "@/lib/ui";
import { SqueletteFilms } from "../films/SqueletteFilms";

export default function SeriesLoading() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={screenTitle}>Films et séries</h1>
      <Skeleton className="h-11 w-full rounded-2xl" />
      <Skeleton className="h-[52px] w-full rounded-2xl" />
      <Skeleton className="h-11 w-full rounded-2xl" />
      <SqueletteFilms />
    </div>
  );
}
