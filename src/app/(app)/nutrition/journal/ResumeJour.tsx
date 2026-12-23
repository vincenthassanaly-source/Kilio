import type { Nutrition } from "@/lib/nutrition/compute";
import { severiteDepassement, type SeveriteDepassement } from "@/lib/nutrition/bilan";
import type { JourType } from "@/lib/nutrition/planning";
import { card } from "@/lib/ui";
import { AlerteIcon } from "@/components/icons";

const RADIUS = 56;
const CIRCUMFERENCE = 2 * Math.PI * RADIUS;

// Un seul gramme au-delà de l'objectif n'a pas la même gravité que 500 kcal
// en trop : un dépassement léger (≤10 %, SEUIL_DEPASSEMENT_LEGER, partagé
// avec le Bilan) reste ambre/informatif plutôt que de basculer
// immédiatement dans le rouge d'alerte — la même teinte que le bouton
// "Supprimer" — pour un outil de perte de poids utilisé plusieurs fois par
// jour, où un cadrage binaire réussi/échec entretient l'anxiété plus qu'il
// n'aide. Seul un dépassement net (>10 %) mérite l'alerte forte.

function couleurSeverite(sev: SeveriteDepassement, couleurBase: string): string {
  if (sev === "marque") return "var(--accent-alert)";
  if (sev === "leger") return "var(--accent-warning)";
  return couleurBase;
}

function MacroBar({
  label,
  consomme,
  cible,
  color,
  sansAlerte = false,
}: {
  label: string;
  consomme: number;
  cible: number;
  color: string;
  /** Jour libre, ou protéines (en manger plus n'est jamais un écart). */
  sansAlerte?: boolean;
}) {
  const pct = cible > 0 ? Math.min(100, Math.round((consomme / cible) * 100)) : 0;
  const sev = sansAlerte ? "ok" : severiteDepassement(consomme, cible);
  const barColor = couleurSeverite(sev, color);
  const texteClass =
    sev === "marque" ? "font-bold text-alert" : sev === "leger" ? "font-semibold text-warning" : "text-ink-3";

  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-baseline justify-between gap-2">
        <span className="text-caption font-semibold text-ink">{label}</span>
        <span className={`flex items-center gap-1 whitespace-nowrap text-caption tabular-nums ${texteClass}`}>
          {sev !== "ok" && (
            // Marqueur non-couleur du dépassement (en plus de la teinte) : un
            // lecteur daltonien ou en faible luminosité doit pouvoir repérer
            // le dépassement sans dépendre de la couleur seule.
            <AlerteIcon size={12} />
          )}
          {Math.round(consomme)} / {Math.round(cible)} g
        </span>
      </div>
      <div className="h-1.5 overflow-hidden rounded-full bg-surface-alt">
        <div className="h-full rounded-full transition-[width] duration-300 ease-[var(--ease-out)]" style={{ width: `${pct}%`, background: barColor }} />
      </div>
    </div>
  );
}

export function ResumeJour({
  consomme,
  cible,
  estAujourdhui = true,
  jourType,
  jourLibre = false,
}: {
  consomme: Nutrition;
  cible: Nutrition | null;
  /** Faux pour un autre jour que le jour courant : « aujourd'hui » serait faux. */
  estAujourdhui?: boolean;
  /** Type du jour affiché, pour nommer l'objectif manquant. */
  jourType?: JourType;
  /** Limite kcal suspendue : ni alerte ni « restantes », comme dans Menus et le Bilan. */
  jourLibre?: boolean;
}) {
  if (!cible) {
    const manquant =
      jourType === "entrainement" ? " d'entraînement" : jourType === "repos" ? " de repos" : "";
    return (
      <p className="text-small text-ink-2">
        Définis l&apos;objectif{manquant} (« Modifier les objectifs ») pour voir ton résumé du jour.
      </p>
    );
  }

  const reste = cible.kcal - consomme.kcal;
  const kcalSeverite = jourLibre ? "ok" : severiteDepassement(consomme.kcal, cible.kcal);
  const kcalPct = cible.kcal > 0 ? Math.min(100, Math.round((consomme.kcal / cible.kcal) * 100)) : 0;
  const kcalOffset = CIRCUMFERENCE * (1 - kcalPct / 100);
  const resteLabel = jourLibre
    ? "Jour libre : limite kcal suspendue"
    : reste >= 0
      ? `${Math.round(reste).toLocaleString("fr-FR")} kcal restantes ${estAujourdhui ? "aujourd'hui" : "sur la journée"}`
      : `${Math.round(-reste).toLocaleString("fr-FR")} kcal au-dessus de l'objectif`;
  const resteTexteClass =
    kcalSeverite === "marque" ? "text-alert" : kcalSeverite === "leger" ? "text-warning" : "text-ink-2";

  return (
    <div className={`${card} flex flex-col gap-1`}>
      {/* Sous 360 px, l'anneau se resserre : sinon les libellés des macros et
          leurs valeurs se touchent. */}
      <div className="flex items-center gap-4.5 max-[359px]:gap-3">
        <div className="relative h-[132px] w-[132px] shrink-0 max-[359px]:h-26 max-[359px]:w-26">
          <svg viewBox="0 0 132 132" aria-hidden="true" className="h-full w-full">
            <circle cx="66" cy="66" r={RADIUS} stroke="var(--surface-alt)" strokeWidth="11" fill="none" />
            <circle
              cx="66"
              cy="66"
              r={RADIUS}
              stroke={couleurSeverite(kcalSeverite, "var(--accent-kcal)")}
              strokeWidth="11"
              fill="none"
              strokeLinecap="round"
              transform="rotate(-90 66 66)"
              strokeDasharray={CIRCUMFERENCE}
              strokeDashoffset={kcalOffset}
              className="transition-[stroke-dashoffset] duration-300 ease-[var(--ease-out)]"
            />
          </svg>
          <div className="absolute inset-0 flex flex-col items-center justify-center gap-0.5">
            <div className="font-display text-display font-semibold tabular-nums text-ink">
              {Math.round(consomme.kcal).toLocaleString("fr-FR")}
            </div>
            <div className="text-micro tabular-nums text-ink-3">/ {Math.round(cible.kcal).toLocaleString("fr-FR")} kcal</div>
          </div>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-2.5">
          <p className={`mb-0.5 text-small font-semibold tabular-nums ${resteTexteClass}`}>{resteLabel}</p>
          <MacroBar label="Protéines" consomme={consomme.proteines} cible={cible.proteines} color="var(--accent-protein)" sansAlerte />
          <MacroBar label="Glucides" consomme={consomme.glucides} cible={cible.glucides} color="var(--accent-carbs)" sansAlerte={jourLibre} />
          <MacroBar label="Lipides" consomme={consomme.lipides} cible={cible.lipides} color="var(--accent-fat)" sansAlerte={jourLibre} />
        </div>
      </div>
    </div>
  );
}
