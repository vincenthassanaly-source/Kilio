import { metaText, textButton } from "@/lib/ui";

/** En tête d'une fiche rouverte avec une saisie jamais enregistrée (voir `useSaisieGardee`). */
export function SaisieReprise({ libelle, onRepartir }: { libelle: string; onRepartir: () => void }) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-x-3">
      <p role="status" className={metaText}>
        Ta saisie non enregistrée a été reprise.
      </p>
      <button type="button" onClick={onRepartir} className={textButton}>
        {libelle}
      </button>
    </div>
  );
}
