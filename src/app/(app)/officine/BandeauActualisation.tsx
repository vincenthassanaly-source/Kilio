import { errorText, textButton } from "@/lib/ui";

/** Relecture en échec alors que des données sont déjà à l'écran : même bandeau que Tâches et Courses. */
export function BandeauActualisation({ reessayer }: { reessayer: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3">
      <p role="status" className={errorText}>
        Actualisation impossible : dernières données affichées.
      </p>
      <button type="button" onClick={reessayer} className={textButton}>
        Réessayer
      </button>
    </div>
  );
}
