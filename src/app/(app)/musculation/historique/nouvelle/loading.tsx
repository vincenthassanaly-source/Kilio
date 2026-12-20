import { BackLink } from "@/components/BackLink";
import { Skeleton } from "@/components/skeletons/Skeleton";

// Même ossature que le formulaire : retour, titre, carte Nom / Date / Durée.
export default function NouvelleSeanceLoading() {
  return (
    <div className="flex flex-col gap-4">
      <BackLink href="/musculation/historique">Historique</BackLink>
      <Skeleton className="h-9 w-2/3" />
      <Skeleton className="h-60 w-full rounded-card" />
    </div>
  );
}
