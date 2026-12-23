import { emptyState } from "@/lib/ui";

/** Lecture mise en pause faute de réseau (TanStack Query la relance seul au
 * retour en ligne) : sans ce message, l'écran affirmait à tort qu'il n'y a
 * aucune habitude, aucune archive, ou que chaque jour est « non fait ». */
export function AttenteReseau() {
  return (
    <p role="status" className={emptyState}>
      Pas de connexion. Le contenu se chargera dès ton retour en ligne.
    </p>
  );
}
