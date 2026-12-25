import type { DefinitionMission } from "@/lib/officine/missions/definitions";
import { ecrireSeuil } from "@/lib/officine/missions/textes";
import { insecables } from "@/lib/officine/format";

/** Où en est l'objectif : une barre, et un trait au seuil à atteindre. Décorative : la valeur et le but sont écrits à côté. */
export function JaugeObjectif({ definition, valeur }: { definition: DefinitionMission; valeur: number | null }) {
  const { min, max } = definition.jauge;
  const part = (v: number) => Math.min(1, Math.max(0, (v - min) / (max - min)));
  const seuil = part(definition.objectif.seuil) * 100;
  return (
    <div aria-hidden="true" className="flex flex-col gap-1.5">
      <div className="relative">
        <div className="h-3 overflow-hidden rounded-full bg-surface-alt">
          <div
            className="h-full rounded-full bg-[var(--accent-officine)] transition-transform duration-500 ease-[var(--ease-out)]"
            style={{ transform: `translateX(${((valeur === null ? 0 : part(valeur)) - 1) * 100}%)` }}
          />
        </div>
        <span className="absolute -inset-y-1 w-0.5 -translate-x-1/2 rounded-full bg-ink" style={{ left: `${seuil}%` }} />
      </div>
      {/* Le libellé finit au trait : les seuils sont dans la moitié droite de la jauge. */}
      <p className="text-right text-caption tabular-nums text-ink-2" style={{ width: `${seuil}%` }}>
        objectif {insecables(ecrireSeuil(definition))}
      </p>
    </div>
  );
}
