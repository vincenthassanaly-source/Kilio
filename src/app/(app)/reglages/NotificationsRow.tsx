"use client";

import { useEffect, useRef, useState } from "react";
import {
  getExistingSubscription,
  isPushSupported,
  subscribeToPush,
  unsubscribeFromPush,
} from "@/lib/push/subscribe";
import { Switch } from "@/components/Switch";
import { isNetworkError } from "@/lib/network";
import { errorText } from "@/lib/ui";
import { useSetNotificationsActives } from "./NotificationsContext";
import { Pastille, ReglageDetail, ReglageEntete } from "./ReglageUi";

// Les erreurs de subscribeToPush sont techniques (clé VAPID, variables
// d'environnement…) : le détail reste en console, l'écran dit quoi faire.
function messageEchec(erreur: unknown, desactivation: boolean): string {
  if (isNetworkError(erreur)) return "Pas de connexion. Réessaie une fois en ligne.";
  if (desactivation) return "Impossible de désactiver les notifications pour le moment. Réessaie dans un instant.";
  if (typeof Notification !== "undefined" && Notification.permission === "denied") {
    return "Les notifications sont bloquées pour ce site. Autorise-les dans les réglages de ton navigateur, puis réessaie.";
  }
  return "Impossible d'activer les notifications pour le moment. Réessaie dans un instant.";
}

function NotificationsIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent-kcal)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 10a6 6 0 0 1 12 0c0 3.4 1 5 1.8 6H4.2C5 15 6 13.4 6 10z" />
      <path d="M9.5 19a2.5 2.5 0 0 0 5 0" />
    </svg>
  );
}

export function NotificationsRow() {
  // null tant que l'état de l'abonnement (async, dépend du service worker)
  // n'est pas connu, pour éviter d'afficher un toggle "off" trompeur le
  // temps du chargement.
  const [on, setOn] = useState<boolean | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [supported, setSupported] = useState(true);
  const setActives = useSetNotificationsActives();

  // Numéro de la dernière lecture ou bascule : une lecture dépassée est ignorée.
  const lecture = useRef(0);
  const bascule = useRef(false);

  // Les réglages qui dépendent des notifications (briefing, revue…) lisent cet état.
  useEffect(() => {
    if (on !== null) setActives(on);
  }, [on, setActives]);

  useEffect(() => {
    async function lireEtat(): Promise<boolean> {
      if (Notification.permission !== "granted") return false;
      try {
        return (await getExistingSubscription()) !== null;
      } catch {
        return false;
      }
    }

    async function verifier() {
      const numero = ++lecture.current;
      const supporte = isPushSupported();
      const abonne = supporte && (await lireEtat());
      if (numero !== lecture.current) return;
      setSupported(supporte);
      setOn(abonne);
    }

    // L'autorisation se change hors de l'app (réglages du téléphone) : relue au retour.
    const auRetour = () => {
      if (document.visibilityState === "visible" && !bascule.current) void verifier();
    };
    const ignorerLecture = () => {
      lecture.current++;
    };
    void verifier();
    document.addEventListener("visibilitychange", auRetour);

    return () => {
      ignorerLecture();
      document.removeEventListener("visibilitychange", auRetour);
    };
  }, []);

  async function toggle() {
    if (!supported) {
      setError("Ce navigateur ne permet pas les notifications. Sur iPhone ou iPad, ajoute d'abord Kilio à l'écran d'accueil et ouvre-le depuis son icône.");
      return;
    }

    lecture.current++;
    bascule.current = true;
    setError(null);
    setPending(true);

    try {
      if (on) {
        await unsubscribeFromPush();
        setOn(false);
      } else {
        await subscribeToPush();
        setOn(true);
      }
    } catch (err) {
      console.error("Notifications push : échec de l'activation ou de la désactivation", err);
      setError(messageEchec(err, on === true));
    } finally {
      bascule.current = false;
      setPending(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 py-3.5">
      <ReglageEntete
        icone={
          <Pastille>
            <NotificationsIcon />
          </Pastille>
        }
        titre="Notifications"
        action={
          <Switch
            checked={on ?? false}
            onToggle={toggle}
            disabled={pending || on === null}
            label="Activer les notifications"
          />
        }
      />
      {error && (
        <ReglageDetail>
          <p role="alert" className={errorText}>
            {error}
          </p>
        </ReglageDetail>
      )}
    </div>
  );
}
