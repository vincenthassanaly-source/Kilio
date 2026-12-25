import { insecables } from "@/lib/officine/format";
import { LIBELLES_CONFIANCE, NIVEAUX_CONFIANCE } from "@/lib/officine/pedagogie/glossaire";
import type { RegleCitee } from "@/lib/officine/pedagogie/indicateurs";
import type { Confiance, Source } from "@/lib/officine/regles/types";
import { pillTag } from "@/lib/ui";

// Fiabilité et sources des règles : montrées seulement dans les feuilles d'explication et dans le glossaire ouvert,
// jamais à côté d'un chiffre sur les écrans (DESIGN.md, exception Officine).

export function BadgeConfiance({ confiance }: { confiance: Confiance }) {
  return (
    <span className={pillTag} title={LIBELLES_CONFIANCE[confiance]}>
      {NIVEAUX_CONFIANCE[confiance]}
      {/* Le sens du niveau, lu aussi au toucher et par un lecteur d'écran (l'infobulle `title` n'est ni l'un ni l'autre). */}
      <span className="sr-only"> : {LIBELLES_CONFIANCE[confiance]}</span>
    </span>
  );
}

export function LigneSource({ source }: { source: Source }) {
  return source.url ? (
    <a
      href={source.url}
      target="_blank"
      rel="noreferrer"
      className="rounded text-small text-ink-2 underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
    >
      {insecables(source.libelle)}
      <span className="sr-only"> (s&apos;ouvre dans un nouvel onglet)</span>
    </a>
  ) : (
    <span className="text-small text-ink-2">{insecables(source.libelle)}</span>
  );
}

export function ListeRegles({ regles }: { regles: readonly RegleCitee[] }) {
  return (
    <ul className="flex flex-col gap-3">
      {regles.map((r) => (
        <li key={r.libelle} className="flex flex-col gap-1">
          <p className="text-body text-ink">{r.libelle}</p>
          <p className="flex flex-wrap items-center gap-2">
            <BadgeConfiance confiance={r.confiance} />
            <LigneSource source={r.source} />
          </p>
        </li>
      ))}
    </ul>
  );
}

/** Ce que veut dire chaque niveau de fiabilité (tous, ou seulement ceux qui sont affichés au-dessus). */
export function LegendeFiabilite({ niveaux }: { niveaux?: readonly Confiance[] }) {
  return (
    <ul className="flex flex-col gap-1 text-small">
      {(Object.keys(LIBELLES_CONFIANCE) as Confiance[])
        .filter((n) => !niveaux || niveaux.includes(n))
        .map((n) => (
          <li key={n} className="text-ink-2">
            <strong className="font-semibold text-ink">{NIVEAUX_CONFIANCE[n]}</strong> ({n}) : {LIBELLES_CONFIANCE[n]}
          </li>
        ))}
    </ul>
  );
}
