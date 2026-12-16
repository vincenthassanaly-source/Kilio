import { Skeleton } from "@/components/skeletons/Skeleton";

// Hauteurs approchées des trois premières étapes (titre puis carte), pour que
// rien ne saute quand le contenu arrive. Partagé par loading.tsx et RevueView.
const ETAPES = ["h-28", "h-24", "h-96"];

export function RevueSquelette() {
  return (
    <div className="flex flex-col gap-5" aria-busy="true">
      {ETAPES.map((hauteur) => (
        <div key={hauteur} className="flex flex-col gap-2">
          <Skeleton className="h-4 w-40 rounded-full" />
          <Skeleton className={`${hauteur} w-full rounded-card`} />
        </div>
      ))}
    </div>
  );
}
