import { eurosEntiers } from "@/lib/officine/format";

/** Un écart en euros : sa barre part à droite du trait s'il monte, à gauche s'il baisse. `echelle` : l'écart qui remplit une moitié. */
export function BarreEcart({ nom, montant, echelle }: { nom: string; montant: number; echelle: number }) {
  return (
    <div className="grid grid-cols-[3.75rem_1fr_6.25rem] items-center gap-2">
      <span className="text-small text-ink">{nom}</span>
      <span className="relative h-2 rounded-full bg-surface-alt">
        <span className="absolute inset-y-[-3px] left-1/2 w-px bg-ink-3" />
        <span
          className={`absolute inset-y-0 w-1/2 bg-[var(--accent-officine)] transition-transform duration-150 ease-[var(--ease-out)] ${
            montant > 0 ? "left-1/2 origin-left rounded-r-full" : "right-1/2 origin-right rounded-l-full"
          }`}
          style={{ transform: `scaleX(${Math.min(1, Math.abs(montant) / echelle)})` }}
        />
      </span>
      <span className="whitespace-nowrap text-right text-label font-semibold tabular-nums text-ink">
        {montant > 0 ? "+" : montant < 0 ? "−" : ""}
        {eurosEntiers(Math.abs(montant))}
      </span>
    </div>
  );
}
