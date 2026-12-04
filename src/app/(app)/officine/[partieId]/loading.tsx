import { BackLink } from "@/components/BackLink";
import { Skeleton } from "@/components/skeletons/Skeleton";

export default function PartieLoading() {
  return (
    <div className="flex flex-col gap-3">
      {/* Le lien de retour est là dès le chargement, comme sur l'écran de la partie. */}
      <BackLink href="/officine">Officine</BackLink>
      <div className="flex flex-col gap-3" aria-hidden="true">
        <Skeleton className="h-16 w-full rounded-card" />
        <Skeleton className="h-11 w-full rounded-2xl" />
        <Skeleton className="h-48 w-full rounded-card" />
      </div>
    </div>
  );
}
