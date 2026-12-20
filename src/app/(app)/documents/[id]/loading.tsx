import { Skeleton } from "@/components/skeletons/Skeleton";

// Mêmes blocs que la fiche (DocumentDetail) : retour, titre, rangée d'actions,
// grille de fichiers en deux colonnes carrées, puis Partager / Télécharger.
// La fiche ne saute plus quand le contenu remplace le squelette.
export default function DocumentDetailLoading() {
  return (
    <div className="flex flex-col gap-4">
      <Skeleton className="h-4 w-24" />
      <div className="flex flex-col gap-3">
        <Skeleton className="mt-1 h-7 w-2/3" />
        <Skeleton className="h-9 w-56 self-end rounded-xl" />
      </div>
      <div className="grid grid-cols-2 gap-2">
        <Skeleton className="aspect-square w-full rounded-2xl" />
        <Skeleton className="aspect-square w-full rounded-2xl" />
      </div>
      <Skeleton className="h-11 w-full rounded-2xl" />
    </div>
  );
}
