"use client";

import { useParams } from "next/navigation";
import { BackLink } from "@/components/BackLink";
import { Skeleton } from "@/components/skeletons/Skeleton";

// Même lien de retour que le formulaire (« Séance ») : l'écran n'est jamais sans issue pendant le chargement.
export default function ModifierEntrainementLoading() {
  const { id } = useParams<{ id: string }>();
  return (
    <div className="flex flex-col gap-4">
      <BackLink href={`/musculation/historique/${id}`}>Séance</BackLink>
      <Skeleton className="h-9 w-2/3" />
      <Skeleton className="h-60 w-full rounded-card" />
      <Skeleton className="h-48 w-full rounded-card" />
    </div>
  );
}
