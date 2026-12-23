import { Skeleton } from "@/components/skeletons/Skeleton";
import { screenTitle } from "@/lib/ui";
import { BasculeMedia } from "../films/BasculeMedia";
import { SqueletteFilms } from "../films/SqueletteFilms";

// Le titre et la bascule ne dépendent d'aucune donnée : ils sont rendus tels quels, pour
// pouvoir repasser aux films sans attendre et sans saut à l'arrivée du contenu.
export default function SeriesLoading() {
  return (
    <div className="flex flex-col gap-4" aria-busy="true">
      <h1 className={screenTitle}>Films et séries</h1>
      <BasculeMedia media="serie" />
      <Skeleton className="h-[52px] w-full rounded-2xl" />
      <Skeleton className="h-11 w-full rounded-2xl" />
      <SqueletteFilms />
    </div>
  );
}
