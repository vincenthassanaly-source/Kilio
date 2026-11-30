import { dateCourte, dateLongue, eurosEntiers } from "@/lib/officine/format";
import { metaText } from "@/lib/ui";

const INITIALES_JOURS = ["L", "M", "M", "J", "V", "S", "D"];

/**
 * Courbe d'une série de valeurs, sur une échelle HONNÊTE : le zéro est toujours dans le cadre (une hausse de 1 %
 * ne ressemble plus à une envolée, et une trésorerie basse n'est plus dessinée comme une caisse vide). Une ligne
 * pointillée marque le zéro quand la série passe sous zéro. Les valeurs (début, fin, plus bas, plus haut) sont
 * écrites sous la courbe et reprises dans son nom accessible : la courbe n'est plus la seule source d'information.
 */
export function Sparkline({
  valeurs,
  ariaLabel,
  formater = String,
  dates,
}: {
  valeurs: readonly number[];
  ariaLabel: string;
  /** Mise en forme des valeurs écrites (par défaut le nombre brut). */
  formater?: (valeur: number) => string;
  /** Date de début de chaque valeur (ISO), pour dire de quand à quand va la courbe. */
  dates?: readonly string[];
}) {
  if (valeurs.length < 2) return <p className={metaText}>Pas encore assez de semaines jouées.</p>;
  const min = Math.min(0, ...valeurs);
  const max = Math.max(0, ...valeurs);
  const ecart = max - min || 1;
  const y = (v: number) => 27 - ((v - min) / ecart) * 26;
  const points = valeurs.map((v, i) => `${((i / (valeurs.length - 1)) * 100).toFixed(2)},${y(v).toFixed(2)}`).join(" ");

  const debut = valeurs[0];
  const fin = valeurs[valeurs.length - 1];
  const plusBas = Math.min(...valeurs);
  const plusHaut = Math.max(...valeurs);
  const quand = (indice: number, defaut: string) => (dates?.[indice] ? `semaine du ${dateCourte(dates[indice])}` : defaut);
  const resume = `${quand(0, "Début")} : ${formater(debut)} → ${quand(valeurs.length - 1, "fin")} : ${formater(fin)} · plus bas ${formater(plusBas)} · plus haut ${formater(plusHaut)}`;

  return (
    <>
      <svg role="img" aria-label={`${ariaLabel}. ${resume}`} viewBox="0 0 100 28" preserveAspectRatio="none" className="h-14 w-full text-[var(--accent-officine)]">
        {min < 0 ? <line x1="0" x2="100" y1={y(0)} y2={y(0)} stroke="currentColor" strokeOpacity="0.45" strokeWidth="1" strokeDasharray="3 3" vectorEffect="non-scaling-stroke" /> : null}
        <polyline points={points} fill="none" stroke="currentColor" strokeWidth="1.8" vectorEffect="non-scaling-stroke" strokeLinejoin="round" strokeLinecap="round" />
      </svg>
      <p className={`${metaText} tabular-nums`} aria-hidden="true">
        {resume}
      </p>
    </>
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
