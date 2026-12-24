import type { Tables } from "@/lib/supabase/types";
import { pillTag } from "@/lib/ui";

// Petits éléments communs à la tuile et à la feuille de lecture.

function couleurTagStyle(couleur: string | null) {
  if (!couleur) return undefined;
  // `oklab` et non `oklch`, comme dans Tâches : l'encre étant verte, un mélange
  // en teinte rendait brune une étiquette rouge.
  return { backgroundColor: `${couleur}1a`, color: `color-mix(in oklab, ${couleur} 55%, var(--ink))` };
}

export function TagsDeNote({ tags }: { tags: Tables<"tags">[] }) {
  if (tags.length === 0) return null;
  return (
    <div className="flex flex-wrap gap-1.5">
      {tags.map((tag) => (
        <span key={tag.id} className={`${pillTag} max-w-full truncate`} style={couleurTagStyle(tag.couleur)}>
          #{tag.nom}
        </span>
      ))}
    </div>
  );
}

// Barre de progression d'une checklist : annoncée « n sur total » aux lecteurs
// d'écran, piste en mélange --ink (visible sur une note teintée), largeur animée.
export function Progression({ coches, total }: { coches: number; total: number }) {
  const pourcent = total > 0 ? Math.round((coches / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <div
        role="progressbar"
        aria-label="Progression"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={coches}
        aria-valuetext={`${coches} sur ${total}`}
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/10"
      >
        <div
          className="h-full rounded-full bg-kcal transition-[width] duration-200 ease-[var(--ease-out)]"
          style={{ width: `${pourcent}%` }}
        />
      </div>
      <span className="text-micro tabular-nums text-ink-2" aria-hidden="true">
        {coches}/{total}
      </span>
    </div>
  );
}
