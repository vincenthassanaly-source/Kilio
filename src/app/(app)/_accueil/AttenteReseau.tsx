import { card } from "@/lib/ui";

/** Lecture mise en pause faute de réseau, sans rien en mémoire (TanStack Query
 * la relance seul au retour en ligne). Sans ce message, l'écran affirmait
 * « Rien de prévu » ou « 0 kcal », ou laissait un squelette sans fin.
 * `quoi` : sujet et verbe, ex. « Tes tâches se chargeront ». */
export function AttenteReseau({ quoi, enCarte = true }: { quoi: string; enCarte?: boolean }) {
  return (
    <p role="status" className={`${enCarte ? card : ""} text-label text-ink-2`}>
      Pas de connexion. {quoi} dès ton retour en ligne.
    </p>
  );
}
