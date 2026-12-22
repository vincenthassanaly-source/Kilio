"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { compresserImages, TAILLE_MAX_REQUETE_OCTETS } from "@/lib/images/compression";
import type { Tables } from "@/lib/supabase/types";

// Le serveur ramène de toute façon les images à cette taille (voir
// TACHE_IMAGE_MAX_DIMENSION) : la réduire avant l'envoi permet de joindre
// plusieurs photos de téléphone sans dépasser la limite d'une requête.
const COMPRESSION = { dimensionMax: 1600, seuil: 400 * 1024 };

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
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const [imagesError, setImagesError] = useState<string | null>(null);
  // Photos en cours de réduction : l'envoi attend, sinon elles manqueraient.
  const [enPreparation, setEnPreparation] = useState(false);

  // Un FileList ne se modifie pas : on repasse à l'input (c'est lui que lit le
  // FormData) la sélection affichée, via DataTransfer.
  function fixerSelection(fichiers: File[]) {
    const dataTransfer = new DataTransfer();
    fichiers.forEach((file) => dataTransfer.items.add(file));
    if (fileInputRef.current) fileInputRef.current.files = dataTransfer.files;
    setSelectedFiles(fichiers);
  }

  async function ajouter(dejaLa: File[], nouveaux: File[]) {
    setImagesError(null);
    setEnPreparation(true);
    // L'input ne contient que la dernière sélection : on y remet la précédente
    // le temps de réduire les nouvelles photos, qui s'y ajoutent ensuite.
    fixerSelection(dejaLa);
    const reduites = await compresserImages(nouveaux, COMPRESSION);
    const total = [...dejaLa, ...reduites].reduce((somme, file) => somme + file.size, 0);
    // Au-delà, la requête serait refusée avant d'atteindre le serveur.
    if (total > TAILLE_MAX_REQUETE_OCTETS) {
      setImagesError(
        dejaLa.length + reduites.length > 1
          ? "Trop de photos d'un coup. Enregistre la tâche, puis rouvre-la pour ajouter les suivantes."
          : "Image trop volumineuse, réessaie avec une photo plus légère."
      );
    } else {
      fixerSelection([...dejaLa, ...reduites]);
    }
    setEnPreparation(false);
  }

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- images de départ, une seule fois
    if (initialFiles?.length && !enEdition) void ajouter([], initialFiles);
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
    const nouveaux = Array.from(e.target.files ?? []);
    if (nouveaux.length === 0) {
      // Sélecteur refermé sans rien choisir : certains navigateurs vident l'input.
      fixerSelection(selectedFiles);
      return;
    }
    void ajouter(selectedFiles, nouveaux);
  }

  function removeSelectedFile(index: number) {
    setImagesError(null);
    fixerSelection(selectedFiles.filter((_, i) => i !== index));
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
    enPreparation,
    previews,
    existingImages,
    imagesASupprimer,
    handleFilesChange,
    removeSelectedFile,
    removeExistingImage,
  };
}
