"use client";

import { useSyncExternalStore } from "react";
import Link from "next/link";
import { AlerteIcon } from "@/components/icons";
import { card, errorText, linkButton, primaryButton } from "@/lib/ui";

function subscribeConnexion(notifier: () => void) {
  window.addEventListener("online", notifier);
  window.addEventListener("offline", notifier);
  return () => {
    window.removeEventListener("online", notifier);
    window.removeEventListener("offline", notifier);
  };
}

/** Contenu visuel commun aux deux error.tsx (racine et groupe `(app)`) :
 * un fallback rassurant plutôt que l'écran blanc par défaut de Next.js.
 * `retry` relance le rendu du segment (y compris côté serveur, contrairement
 * à `reset`) ; le lien vers l'accueil sert de
 * secours si l'erreur persiste après le retry. */
export function ErrorState({ retry }: { retry: () => void }) {
  const enLigne = useSyncExternalStore(
    subscribeConnexion,
    () => navigator.onLine,
    () => true
  );
  return (
    <div className="flex flex-col items-center gap-4 py-10 text-center">
      <div className={`${card} flex w-full max-w-sm flex-col items-center gap-3`}>
        <span
          className="flex h-12 w-12 items-center justify-center rounded-full text-alert"
          style={{ background: "color-mix(in oklch, var(--accent-alert) 12%, transparent)" }}
        >
          <AlerteIcon size={24} />
        </span>
        <div className="flex flex-col gap-1">
          <h1 className="font-display text-heading-sm font-semibold text-ink">Une erreur est survenue</h1>
          <p className={errorText}>
            {enLigne
              ? "Quelque chose s'est mal passé de notre côté. Tu peux réessayer, ou revenir à l'accueil."
              : "Tu es hors ligne : cet écran a besoin du réseau. Réessaie dès que la connexion revient."}
          </p>
        </div>
        <div className="flex w-full flex-col items-center gap-2 pt-1">
          <button type="button" onClick={retry} className={`${primaryButton} w-full`}>
            Réessayer
          </button>
          <Link href="/" className={linkButton}>
            Retour à l&apos;accueil
          </Link>
        </div>
      </div>
    </div>
  );
}
