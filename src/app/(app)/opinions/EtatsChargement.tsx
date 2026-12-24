import { emptyState, errorText, textButton } from "@/lib/ui";

/** Lecture en attente du réseau, rien en mémoire : ce n'est ni vide, ni une erreur. */
export function AttenteReseau({ quoi }: { quoi: string }) {
  return (
    <p role="status" className={emptyState}>
      Pas de connexion. {quoi} dès ton retour en ligne.
    </p>
  );
}

/** Relecture en échec alors que des données sont affichées : on les garde (même bandeau que Tâches et Courses). */
export function ActualisationKo({ onReessayer }: { onReessayer: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3">
      <p role="status" className={errorText}>
        Actualisation impossible : dernières données affichées.
      </p>
      <button type="button" onClick={onReessayer} className={textButton}>
        Réessayer
      </button>
    </div>
  );
}
