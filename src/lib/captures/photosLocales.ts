"use client";

import { useSyncExternalStore } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { supprimerCapture } from "@/app/actions/captures";
import { compresserImages, TAILLE_MAX_REQUETE_OCTETS } from "@/lib/images/compression";
import { poserCapture } from "./cache";
import type { Capture } from "./compute";

// Photos prises depuis l'accueil et pas encore reçues par le serveur. Même contrat
// que `locales.ts` pour les phrases, sans passer par la file hors ligne, qui n'est pas
// faite pour des fichiers. La base locale est la source de vérité : une photo y
// est écrite AVANT tout envoi et n'en sort qu'une fois confirmée par le serveur, ou
// supprimée à la main. Le petit store en mémoire est la copie affichée.

export type PhotoLocale = {
  id: string;
  creeLe: string;
  url: string;
  enEnvoi: boolean;
  /** Refus définitif du serveur : la photo reste ici, sans nouvel essai. */
  erreur: string | null;
};

/** Émis quand une photo attend l'envoi : voir PhotosSync. */
export const EVENEMENT_PHOTO_EN_ATTENTE = "kilio:photo-en-attente";

const ENVOI_TIMEOUT_MS = 90_000;
/** Le serveur a jugé la photo : réessayer n'y changera rien. */
const REFUS_DEFINITIFS = [400, 413, 415];
const ILLISIBLE = "Cette photo est illisible. Essaie avec une autre.";

const VIDE: readonly PhotoLocale[] = [];
let photos: readonly PhotoLocale[] = VIDE;
const ecouteurs = new Set<() => void>();
/** Supprimées pendant leur envoi : le serveur a pu les recevoir quand même. */
const oubliees = new Set<string>();

type Ligne = { id: string; contenu: ArrayBuffer; type: string; cree_le: string; erreur?: string };

// Dexie est chargé à la demande (comme lib/vidage/local.ts).
async function base() {
  return (await import("@/lib/offline/db")).db.captures_photos;
}

function poser(suivantes: readonly PhotoLocale[]) {
  photos = suivantes.length > 0 ? suivantes : VIDE;
  for (const ecouteur of ecouteurs) ecouteur();
}

const modifier = (id: string, patch: Partial<PhotoLocale>) => poser(photos.map((p) => (p.id === id ? { ...p, ...patch } : p)));

function retirer(id: string) {
  const photo = photos.find((p) => p.id === id);
  if (!photo) return;
  URL.revokeObjectURL(photo.url);
  poser(photos.filter((p) => p.id !== id));
}

const versPhoto = (l: Ligne): PhotoLocale => ({
  id: l.id,
  creeLe: l.cree_le,
  url: URL.createObjectURL(new Blob([l.contenu], { type: l.type })),
  enEnvoi: false,
  erreur: l.erreur ?? null,
});

export function usePhotosLocales(): readonly PhotoLocale[] {
  return useSyncExternalStore(
    (ecouteur) => {
      ecouteurs.add(ecouteur);
      return () => {
        ecouteurs.delete(ecouteur);
      };
    },
    () => photos,
    () => VIDE
  );
}

/** Recale le store sur la base locale : photos d'une session précédente, ou envoyées par un autre onglet. */
export async function relirePhotosLocales() {
  // Une photo ajoutée pendant la lecture n'y figure pas : ne pas la retirer.
  const avant = photos;
  try {
    const lignes = (await (await base()).toArray()).filter((l) => !oubliees.has(l.id));
    const enBase = new Set(lignes.map((l) => l.id));
    for (const { id } of avant) if (!enBase.has(id) && !photos.some((p) => p.id === id && p.enEnvoi)) retirer(id);
    const affichees = new Set(photos.map((p) => p.id));
    const nouvelles = lignes.filter((l) => !affichees.has(l.id)).map(versPhoto);
    if (nouvelles.length > 0) poser([...photos, ...nouvelles]);
  } catch {
    // Base locale indisponible : on garde ce qui est affiché.
  }
}

/** Photo réduite, prête à garder, ou le message à afficher. */
async function preparer(fichier: File): Promise<File | string> {
  let prete: File;
  try {
    [prete] = await compresserImages([fichier]);
    // Un navigateur qui ne sait pas l'ouvrir ne l'afficherait pas non plus (HEIC sur Android).
    if (typeof createImageBitmap !== "undefined") (await createImageBitmap(prete)).close();
  } catch {
    return ILLISIBLE;
  }
  if (prete.size === 0) return ILLISIBLE;
  return prete.size > TAILLE_MAX_REQUETE_OCTETS ? "Cette photo est trop lourde. Essaie avec une autre." : prete;
}

/**
 * Garde une photo sur le téléphone, puis laisse PhotosSync l'envoyer. Renvoie le
 * message d'erreur si elle n'a pas pu être gardée, sinon `null`.
 */
export async function capturerPhoto(queryClient: QueryClient, fichier: File): Promise<string | null> {
  const prete = await preparer(fichier);
  if (typeof prete === "string") return prete;
  let ligne: Ligne;
  try {
    ligne = { id: crypto.randomUUID(), contenu: await prete.arrayBuffer(), type: prete.type, cree_le: new Date().toISOString() };
  } catch {
    return ILLISIBLE;
  }

  try {
    await (await base()).put(ligne);
  } catch {
    // Stockage refusé ou plein : dernière chance, l'envoyer tout de suite.
    const envoi = navigator.onLine ? await envoyer(ligne) : null;
    if (typeof envoi === "string") return envoi;
    if (!envoi) return "Impossible de garder ta photo sur ce téléphone. Réessaie une fois en ligne.";
    await poserCapture(queryClient, envoi);
    return null;
  }
  if (!photos.some((p) => p.id === ligne.id)) poser([versPhoto(ligne), ...photos]);
  // Demande au navigateur de ne pas vider la base locale s'il manque de place.
  void navigator.storage?.persist?.().catch(() => {});
  window.dispatchEvent(new Event(EVENEMENT_PHOTO_EN_ATTENTE));
  return null;
}

/** La capture confirmée par le serveur, le motif d'un refus définitif, ou `null` : à réessayer. */
async function envoyer(ligne: Ligne): Promise<Capture | string | null> {
  const corps = new FormData();
  corps.append("id", ligne.id);
  corps.append("creeLe", ligne.cree_le);
  corps.append("photo", new File([ligne.contenu], "photo.jpg", { type: ligne.type }));
  try {
    const reponse = await fetch("/api/captures/photo", { method: "POST", body: corps, signal: AbortSignal.timeout(ENVOI_TIMEOUT_MS) });
    const recu = (await reponse.json().catch(() => null)) as { capture?: Capture; error?: string } | null;
    // Seule la capture renvoyée fait foi (un portail Wi-Fi répond aussi « 200 »).
    if (reponse.ok) return recu?.capture?.id === ligne.id ? recu.capture : null;
    return REFUS_DEFINITIFS.includes(reponse.status) ? (recu?.error ?? "Photo refusée.") : null;
  } catch {
    return null;
  }
}

async function envoyerTout(queryClient: QueryClient): Promise<number> {
  const table = await base();
  await relirePhotosLocales();
  let restantes = 0;
  // Une à la fois, relue juste avant : elle a pu être supprimée entre-temps.
  for (const { id } of [...photos].reverse()) {
    if (!navigator.onLine) return restantes + 1;
    const ligne = await table.get(id);
    if (!ligne || ligne.erreur || oubliees.has(id)) continue;
    modifier(id, { enEnvoi: true });
    const resultat = await envoyer(ligne);
    if (oubliees.has(id)) {
      // Supprimée pendant l'envoi : elle ne doit pas réapparaître.
      if (resultat && typeof resultat !== "string") await supprimerCapture(id);
      continue;
    }
    if (resultat === null) {
      modifier(id, { enEnvoi: false });
      restantes += 1;
    } else if (typeof resultat === "string") {
      await table.update(id, { erreur: resultat });
      modifier(id, { enEnvoi: false, erreur: resultat });
    } else {
      await poserCapture(queryClient, resultat);
      await table.delete(id);
      retirer(id);
    }
  }
  return restantes;
}

let enCours: Promise<number> | null = null;
let encore = false;

/** Envoie les photos en attente, un seul envoi à la fois, onglets compris. Renvoie combien restent à envoyer. */
export function envoyerPhotos(queryClient: QueryClient): Promise<number> {
  if (enCours) {
    // Une photo prise pendant un envoi : un second passage la prendra.
    encore = true;
    return enCours;
  }
  const passe = () => envoyerTout(queryClient).catch(() => 1);
  enCours = (async () => {
    let restantes: number;
    do {
      encore = false;
      // Un autre onglet envoie déjà : on repassera voir.
      restantes = navigator.locks
        ? await navigator.locks.request("kilio-photos", { ifAvailable: true }, (verrou) => (verrou ? passe() : 1))
        : await passe();
    } while (encore);
    return restantes;
  })().finally(() => {
    enCours = null;
  });
  return enCours;
}

/** Suppression : la photo ne doit plus être envoyée. */
export async function oublierPhotoLocale(id: string) {
  if (!photos.some((p) => p.id === id)) return;
  oubliees.add(id);
  retirer(id);
  await (await base()).delete(id);
}
