import { BackLink } from "@/components/BackLink";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { CHEMIN_MEDIA, LIBELLE_MEDIA } from "@/lib/films/types";

// TMDB peut mettre plusieurs secondes à répondre : le retour reste utilisable pendant l'attente
// (même silhouette que l'état de chargement de FicheFilmView, donc aucun saut).
export default function FicheSerieLoading() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true">
      <BackLink href={CHEMIN_MEDIA.serie}>{LIBELLE_MEDIA.serie.pluriel}</BackLink>
      <div className="flex gap-4">
        <Skeleton className="h-[168px] w-28 shrink-0 rounded-xl" />
        <div className="flex flex-1 flex-col gap-2">
          <Skeleton className="h-6 w-4/5" />
          <Skeleton className="h-3.5 w-2/5" />
        </div>
      </div>
      <Skeleton className="h-11 w-full rounded-2xl" />
      <Skeleton className="h-40 w-full rounded-card" />
    </div>
  );
}
