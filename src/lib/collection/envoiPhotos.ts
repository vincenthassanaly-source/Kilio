// Envoi des photos d'une collection, par lots, sans perte ni doublon : chaque
// photo garde le même identifiant d'un essai à l'autre (le serveur reconnaît
// celles qu'il a déjà), et ce qui n'est pas passé est rendu à l'écran, qui
// propose de le renvoyer.

import type { ActionResult } from "@/lib/actions/result";
import { MESSAGE_HORS_LIGNE, runAction } from "@/lib/actions/runAction";
import { compresserImages, fichiersTropLourds, repartirEnLots } from "@/lib/images/compression";

export type PhotoAEnvoyer = { id: string; fichier: File };

export type Preparation = { pretes: PhotoAEnvoyer[]; tropLourdes: number; illisibles: number };

/**
 * Compresse une sélection et la garde en mémoire : sur Android, un fichier
 * choisi n'est qu'une référence, qui peut ne plus être lisible au moment d'un
 * nouvel essai (accès expiré, photo restée dans le nuage).
 */
export async function preparerPhotos(selection: File[]): Promise<Preparation> {
  const compressees = await compresserImages(selection);
  const lourdes = fichiersTropLourds(compressees);
  const pretes: PhotoAEnvoyer[] = [];
  let illisibles = 0;
  for (const fichier of compressees) {
    if (lourdes.includes(fichier)) continue;
    try {
      const contenu = await fichier.arrayBuffer();
      pretes.push({ id: crypto.randomUUID(), fichier: new File([contenu], fichier.name, { type: fichier.type }) });
    } catch {
      illisibles += 1;
    }
  }
  return { pretes, tropLourdes: lourdes.length, illisibles };
}

export type BilanEnvoi = {
  envoyees: number;
  /** Photos à renvoyer (jamais parties, refusées, ou réponse perdue). */
  restantes: PhotoAEnvoyer[];
  /** Ce qui a interrompu l'envoi, ou null si tous les lots sont partis. */
  arret: { horsLigne: boolean; message: string } | null;
};

/** Envoie les lots l'un après l'autre et s'arrête au premier qui ne passe pas. */
export async function envoyerPhotos(
  photos: PhotoAEnvoyer[],
  envoyerLot: (formData: FormData) => Promise<ActionResult<string[]>>,
  surLot?: (rang: number, total: number) => void
): Promise<BilanEnvoi> {
  const parFichier = new Map(photos.map((p) => [p.fichier, p]));
  const lots = repartirEnLots(photos.map((p) => p.fichier)).map((lot) => lot.map((f) => parFichier.get(f)!));
  const refusees: PhotoAEnvoyer[] = [];

  for (const [i, lot] of lots.entries()) {
    surLot?.(i + 1, lots.length);
    const formData = new FormData();
    for (const { id, fichier } of lot) {
      formData.append("ids", id);
      formData.append("photos", fichier);
    }
    const resultat = await runAction(() => envoyerLot(formData), {
      silencieux: true,
      erreur: "L'envoi des photos a échoué. Réessaie.",
    });
    if (!resultat.ok) {
      const restantes = [...refusees, ...lots.slice(i).flat()];
      return {
        envoyees: photos.length - restantes.length,
        restantes,
        arret: { horsLigne: resultat.error === MESSAGE_HORS_LIGNE, message: resultat.error },
      };
    }
    const echecs = new Set(resultat.data);
    refusees.push(...lot.filter((p) => echecs.has(p.id)));
  }
  return { envoyees: photos.length - refusees.length, restantes: refusees, arret: null };
}

const s = (n: number) => (n > 1 ? "s" : "");

/** Message à afficher après un envoi, ou null si tout est passé. */
export function messageEnvoi(
  bilan: Pick<BilanEnvoi, "restantes" | "arret">,
  { tropLourdes = 0, illisibles = 0 }: { tropLourdes?: number; illisibles?: number } = {}
): string | null {
  const phrases: string[] = [];
  const n = bilan.restantes.length;
  if (n > 0) {
    const nonEnvoyees = `${n} photo${s(n)} ${n > 1 ? "n'ont" : "n'a"} pas été envoyée${s(n)}.`;
    if (bilan.arret?.horsLigne) phrases.push(`Pas de connexion : ${nonEnvoyees}`);
    else phrases.push(bilan.arret ? `${nonEnvoyees} ${bilan.arret.message}` : nonEnvoyees);
  }
  if (tropLourdes > 0) {
    phrases.push(`${tropLourdes} photo${s(tropLourdes)} trop lourde${s(tropLourdes)}, même compressée${s(tropLourdes)}.`);
  }
  if (illisibles > 0) {
    phrases.push(`${illisibles} photo${s(illisibles)} illisible${s(illisibles)} sur le téléphone : choisis-${illisibles > 1 ? "les" : "la"} de nouveau.`);
  }
  return phrases.length > 0 ? phrases.join(" ") : null;
}
