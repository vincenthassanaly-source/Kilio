/**
 * Pastille ronde de couleur : le point qui identifie une liste, un parti ou un
 * thème. Décorative (`aria-hidden`) : le nom est toujours affiché à côté.
 * `couleur` accepte toute valeur CSS (hex, `var(--…)`).
 */
export function PastilleCouleur({
  couleur,
  className = "h-3 w-3",
}: {
  couleur: string;
  /** Taille (et marges) Tailwind ; `shrink-0 rounded-full` sont déjà appliqués. */
  className?: string;
}) {
  return (
    <span
      aria-hidden="true"
      className={`inline-block shrink-0 rounded-full ${className}`}
      style={{ backgroundColor: couleur }}
    />
  );
}
