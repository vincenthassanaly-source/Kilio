"use client";

import { aujourdhuiParis } from "@/lib/date/paris";
import { deleteSubscription, saveSubscription } from "@/app/actions/notifications";

// applicationServerKey attend un Uint8Array, pas la chaîne base64url brute
// exposée par la variable d'env — conversion standard documentée par le
// Push API (cf. MDN "urlBase64ToUint8Array").
function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; i++) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export function isPushSupported(): boolean {
  return typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window;
}

const DELAI_SERVICE_WORKER_MS = 10_000;

/**
 * `serviceWorker.ready` n'échoue jamais : si le service worker n'a pas pu
 * s'installer, il attend sans fin et l'interrupteur de Réglages restait grisé
 * sans explication.
 */
async function serviceWorkerPret(): Promise<ServiceWorkerRegistration> {
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  const delai = new Promise<never>((_, rejeter) => {
    minuteur = setTimeout(() => rejeter(new Error("Service worker indisponible.")), DELAI_SERVICE_WORKER_MS);
  });
  try {
    return await Promise.race([navigator.serviceWorker.ready, delai]);
  } finally {
    clearTimeout(minuteur);
  }
}

export async function getExistingSubscription(): Promise<PushSubscription | null> {
  if (!isPushSupported()) return null;
  const registration = await serviceWorkerPret();
  return registration.pushManager.getSubscription();
}

// Mémoire de l'appareil : notifications voulues ici, et dernier jour où le serveur
// a confirmé connaître l'abonnement (voir `resynchroniserAbonnement`).
const CLE_ABONNE = "kilio-push-confirme";

function memoriser(valeur: string | null) {
  try {
    if (valeur === null) localStorage.removeItem(CLE_ABONNE);
    else localStorage.setItem(CLE_ABONNE, valeur);
  } catch {
    // Stockage indisponible : la confirmation sera seulement refaite plus souvent.
  }
}

function lireMemoire(): string | null {
  try {
    return localStorage.getItem(CLE_ABONNE);
  } catch {
    return null;
  }
}

/**
 * Une fois par jour, redonne au serveur l'abonnement de cet appareil. Le
 * navigateur peut remplacer ou perdre un abonnement sans prévenir, et le serveur
 * oublie un abonnement expiré : l'interrupteur restait sur « activé » alors que
 * plus aucune notification n'arrivait. Silencieux ; un échec est retenté à la
 * prochaine ouverture.
 */
export async function resynchroniserAbonnement(): Promise<void> {
  if (!isPushSupported() || Notification.permission !== "granted" || !navigator.onLine) return;
  const confirme = lireMemoire();
  const aujourdhui = aujourdhuiParis();
  if (confirme === aujourdhui) return;
  try {
    const abonnement = await getExistingSubscription();
    if (abonnement) {
      await enregistrer(abonnement);
      memoriser(aujourdhui);
    } else if (confirme !== null) {
      // Abonné auparavant sur cet appareil et jamais désactivé ici : le navigateur l'a perdu.
      await subscribeToPush();
    }
  } catch (erreur) {
    console.error("Notifications push : abonnement non resynchronisé", erreur);
  }
}

async function enregistrer(abonnement: PushSubscription): Promise<void> {
  const { endpoint, keys } = abonnement.toJSON();
  if (!endpoint || !keys?.p256dh || !keys?.auth) throw new Error("Abonnement push invalide.");
  await saveSubscription({ endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } });
}

export async function subscribeToPush(): Promise<void> {
  if (!isPushSupported()) {
    throw new Error("Les notifications push ne sont pas supportées par ce navigateur.");
  }

  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;
  if (!vapidPublicKey) {
    throw new Error("Clé VAPID publique manquante (NEXT_PUBLIC_VAPID_PUBLIC_KEY).");
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    throw new Error("Permission de notification refusée.");
  }

  const registration = await serviceWorkerPret();
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(vapidPublicKey) as BufferSource,
  });

  try {
    await enregistrer(subscription);
    memoriser(aujourdhuiParis());
  } catch (erreur) {
    // Sans cela, le navigateur garde un abonnement inconnu du serveur :
    // l'interface croit les notifications actives alors qu'aucune n'arrivera.
    await subscription.unsubscribe().catch(() => undefined);
    throw erreur;
  }
}

export async function unsubscribeFromPush(): Promise<void> {
  const subscription = await getExistingSubscription();
  if (!subscription) {
    memoriser(null);
    return;
  }

  await deleteSubscription(subscription.endpoint);
  memoriser(null);
  await subscription.unsubscribe();
}
