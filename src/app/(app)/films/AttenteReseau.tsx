import { emptyState } from "@/lib/ui";

/** Lecture en attente faute de réseau : TanStack Query la met en pause et la relance seul au retour en ligne.
 * Sans ce message, l'écran affirmerait à tort que la liste est vide ou qu'aucun titre ne correspond. */
export function AttenteReseau() {
  return (
    <p role="status" className={emptyState}>
      Pas de connexion. Le contenu se chargera dès ton retour en ligne.
    </p>
  );
}
