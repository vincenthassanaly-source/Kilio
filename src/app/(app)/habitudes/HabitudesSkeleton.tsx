import { Skeleton } from "@/components/skeletons/Skeleton";
import { listCard } from "@/lib/ui";

/** Silhouette d'une carte d'habitude : anneau de 34 px, nom et menu « … »,
 * à la hauteur réelle d'une carte à cocher (≈ 63 px) pour que le contenu ne
 * fasse pas sauter la page en arrivant. Les `!` passent devant le
 * `rounded-lg` par défaut du primitif. */
function HabitudeCardSkeleton() {
  return (
    <div className={listCard} aria-hidden="true">
      <div className="flex items-center gap-3">
        <Skeleton className="h-[34px] w-[34px] shrink-0 rounded-full!" />
        <Skeleton className="h-3.5 w-3/5" />
      </div>
    </div>
  );
}

/** Liste de cartes en attente : partagée entre la coquille de la page et le
 * chargement de la requête côté client. */
export function HabitudesListeSkeleton({ count = 3 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-2.5">
      {Array.from({ length: count }).map((_, i) => (
        <HabitudeCardSkeleton key={i} />
      ))}
    </div>
  );
}

/** Contenu de /habitudes en attente de la date du jour et des données :
 * partagé par loading.tsx et le <Suspense> de page.tsx. Contrôle segmenté
 * (52 px) puis la liste, comme l'écran réel. */
export function HabitudesSkeleton() {
  return (
    <>
      <Skeleton className="h-[52px] w-full rounded-2xl!" />
      <HabitudesListeSkeleton />
    </>
  );
}

/** Silhouette d'une habitude archivée : nom, date d'archivage et bouton
 * « Désarchiver », à la géométrie d'une ligne `cardTight`. */
export function ArchivesSkeleton({ count = 2 }: { count?: number }) {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      <Skeleton className="h-4 w-4/5" />
      <div className="flex flex-col gap-2.5">
        {Array.from({ length: count }).map((_, i) => (
          <div key={i} className="flex items-center justify-between gap-3 rounded-row border border-line bg-surface p-3.5 shadow-card">
            <div className="flex min-w-0 flex-1 flex-col gap-1.5">
              <Skeleton className="h-3.5 w-1/2" />
              <Skeleton className="h-3 w-2/5" />
            </div>
            <Skeleton className="h-8 w-24 shrink-0 rounded-xl!" />
          </div>
        ))}
      </div>
    </div>
  );
}

/** Silhouette de l'historique : sélecteur d'habitude, en-tête du mois, puis
 * la grille de 7 colonnes à cases carrées. */
export function HistoriqueSkeleton() {
  return (
    <div className="flex flex-col gap-4" aria-hidden="true">
      <Skeleton className="h-[46px] w-full rounded-2xl!" />
      <div className="flex items-center justify-between gap-2">
        <Skeleton className="h-11 w-11 rounded-xl!" />
        <Skeleton className="h-4 w-32" />
        <Skeleton className="h-11 w-11 rounded-xl!" />
      </div>
      <div className="grid grid-cols-7 gap-1">
        {Array.from({ length: 35 }).map((_, i) => (
          <Skeleton key={i} className="aspect-square w-full rounded-xl!" />
        ))}
      </div>
    </div>
  );
}
