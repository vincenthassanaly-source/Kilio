"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import type { Tables } from "@/lib/supabase/types";

// Marge sous next.config.ts (serverActions.bodySizeLimit: "4mb") : une
// requête refusée par cette limite plante toute la page (le fetch de
// Server Action échoue avant même que createTache/uploadTacheImages ne
// s'exécute, donc rien ne peut l'intercepter côté serveur). On bloque donc
// l'envoi en amont, côté client, avec un message clair plutôt que de
// laisser passer une requête vouée à échouer.
const MAX_IMAGES_TOTAL_BYTES = 3.8 * 1024 * 1024;

export function useTacheImages({
  editionImages,
  initialFiles,
  enEdition,
}: {
  editionImages: Tables<"tache_images">[] | undefined;
  initialFiles: File[] | undefined;
  enEdition: boolean;
}) {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>(() => (enEdition ? [] : (initialFiles ?? [])));
  const [imagesError, setImagesError] = useState<string | null>(null);
  // Un FileList ne se fixe que via l'input : on y recopie les images de départ
  // (le FormData lit l'input, pas l'état).
  useEffect(() => {
    if (!initialFiles?.length || !fileInputRef.current) return;
    const dataTransfer = new DataTransfer();
    initialFiles.forEach((file) => dataTransfer.items.add(file));
    fileInputRef.current.files = dataTransfer.files;
    // eslint-disable-next-line react-hooks/exhaustive-deps -- ne doit s'exécuter qu'au montage
  }, []);
  const previews = useMemo(() => selectedFiles.map((file) => URL.createObjectURL(file)), [selectedFiles]);
  const [existingImages, setExistingImages] = useState<Tables<"tache_images">[]>(editionImages ?? []);
  // Images retirées de l'affichage mais pas encore supprimées : le serveur
  // les supprime à « Enregistrer » (champs cachés `delete_image_ids`),
  // « Annuler » n'a donc rien à annuler. Conservé tel quel si l'envoi échoue.
  const [imagesASupprimer, setImagesASupprimer] = useState<string[]>([]);

  useEffect(() => {
    return () => previews.forEach((url) => URL.revokeObjectURL(url));
  }, [previews]);

  function handleFilesChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? []);
    const totalBytes = files.reduce((sum, file) => sum + file.size, 0);

    if (totalBytes > MAX_IMAGES_TOTAL_BYTES) {
      setImagesError("Image trop volumineuse, réessaie avec une photo plus légère.");
      // Restaure la sélection précédente dans l'input : sinon son FileList
      // (ce qui est réellement soumis) se viderait alors que les vignettes
      // affichées (selectedFiles, inchangé) montreraient encore l'ancienne
      // sélection — même technique DataTransfer que removeSelectedFile.
      const dataTransfer = new DataTransfer();
      selectedFiles.forEach((file) => dataTransfer.items.add(file));
      e.target.files = dataTransfer.files;
      return;
    }

    setImagesError(null);
    setSelectedFiles(files);
  }

  function removeSelectedFile(index: number) {
    const next = selectedFiles.filter((_, i) => i !== index);
    setSelectedFiles(next);
    // Reconstruit le FileList de l'input à partir du tableau filtré : un
    // FileList n'est pas modifiable directement, DataTransfer est le
    // mécanisme standard pour repasser une sélection modifiée à l'input.
    const dataTransfer = new DataTransfer();
    next.forEach((file) => dataTransfer.items.add(file));
    if (fileInputRef.current) fileInputRef.current.files = dataTransfer.files;
  }

  // Différé : ne fait que retirer la vignette et mémoriser l'id, rien n'est
  // supprimé côté serveur avant « Enregistrer ».
  function removeExistingImage(imageId: string) {
    setExistingImages((imgs) => imgs.filter((img) => img.id !== imageId));
    setImagesASupprimer((ids) => (ids.includes(imageId) ? ids : [...ids, imageId]));
  }

  return {
    fileInputRef,
    selectedFiles,
    imagesError,
    previews,
    existingImages,
    imagesASupprimer,
    handleFilesChange,
    removeSelectedFile,
    removeExistingImage,
  };
}
