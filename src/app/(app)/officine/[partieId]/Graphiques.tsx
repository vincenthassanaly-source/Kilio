import { dateLongue, eurosEntiers } from "@/lib/officine/format";
import { metaText } from "@/lib/ui";

const INITIALES_JOURS = ["L", "M", "M", "J", "V", "S", "D"];

/** Courbe simple d'une série de valeurs (la plus basse en bas du cadre, la plus haute en haut). */
export function Sparkline({ valeurs, ariaLabel }: { valeurs: readonly number[]; ariaLabel: string }) {
  if (valeurs.length < 2) return <p className={metaText}>Pas encore assez de semaines jouées.</p>;
  const min = Math.min(...valeurs);
  const ecart = Math.max(...valeurs) - min || 1;
  const points = valeurs.map((v, i) => `${((i / (valeurs.length - 1)) * 100).toFixed(2)},${(27 - ((v - min) / ecart) * 26).toFixed(2)}`).join(" ");
  return (
    <svg role="img" aria-label={ariaLabel} viewBox="0 0 100 28" preserveAspectRatio="none" className="h-14 w-full text-[var(--accent-officine)]">
      <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.8" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

/** Chiffre d'affaires de chaque jour de la semaine (lundi à dimanche). */
export function BarresJours({ jours }: { jours: readonly { date: string; chiffreAffaires: number }[] }) {
  const max = Math.max(...jours.map((j) => j.chiffreAffaires), 1);
  return (
    <ul aria-label="Chiffre d'affaires par jour" className="flex h-28 items-end gap-2">
      {jours.map((jour, i) => (
        <li key={jour.date} className="flex h-full flex-1 flex-col items-center gap-1">
          {/* La barre se mesure en % de CE conteneur (hauteur définie par flex-1), pas de la colonne qui contient aussi la lettre :
              sinon la colonne flex écrase toutes les barres à la même hauteur. */}
          <div className="flex min-h-0 w-full flex-1 items-end">
            <div
              role="img"
              aria-label={`${dateLongue(jour.date)} : ${jour.chiffreAffaires === 0 ? "fermé" : eurosEntiers(jour.chiffreAffaires)}`}
              className="w-full rounded-t-md bg-[var(--accent-officine)]"
              style={{ height: `${jour.chiffreAffaires === 0 ? 2 : Math.max(6, (jour.chiffreAffaires / max) * 100)}%`, opacity: jour.chiffreAffaires === 0 ? 0.25 : 1 }}
            />
          </div>
          <span className="text-caption text-ink-3" aria-hidden="true">
            {INITIALES_JOURS[i]}
          </span>
        </li>
      ))}
    </ul>
  );
}
