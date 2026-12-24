"use client";

import { useQuery, useQueryClient } from "@tanstack/react-query";
import { definirPriorite, getPriorites } from "@/app/actions/opinions-partis";
import { SegmentedControl } from "@/components/SegmentedControl";
import { ErrorInline } from "@/components/ErrorInline";
import { LIBELLE_NIVEAU, NIVEAUX, type Niveau, type Priorites } from "@/lib/opinions/partis";
import { LIBELLE_THEME, THEMES, type Theme } from "@/lib/opinions/types";
import { queryKeys } from "@/lib/query/keys";
import { card, label, pillTag, sectionTitle } from "@/lib/ui";
import { Chevron } from "./Chevron";
import { AttenteReseau } from "./EtatsChargement";
import { resumeRepliable } from "./styles";
import { useEcritureOptimiste } from "./useEcritureOptimiste";

const OPTIONS = NIVEAUX.map((niveau) => ({ value: niveau, label: LIBELLE_NIVEAU[niveau] }));

// Importance de chaque thème pour moi : elle pondère la proximité avec les
// partis (secondaire ×0,5, normal ×1, prioritaire ×2). Optimiste : le choix
// s'affiche tout de suite, et revient à la valeur enregistrée en cas d'échec.
export function PrioritesEditor() {
  const queryClient = useQueryClient();
  const ecrire = useEcritureOptimiste(queryKeys.opinionsPriorites);
  const { data: priorites, isPaused, isError, refetch } = useQuery({ queryKey: queryKeys.opinionsPriorites, queryFn: getPriorites });
  const definies = Object.keys(priorites ?? {}).length;

  function changer(theme: Theme, niveau: Niveau) {
    void ecrire<Niveau | undefined>({
      cible: theme,
      avant: priorites?.[theme],
      valeur: niveau,
      appliquer: (valeur) =>
        queryClient.setQueryData<Priorites>(queryKeys.opinionsPriorites, (courantes) => {
          const suivantes = { ...courantes };
          if (valeur === undefined) delete suivantes[theme];
          else suivantes[theme] = valeur;
          return suivantes;
        }),
      action: () => definirPriorite(theme, niveau),
    });
  }

  return (
    <details className={`${card} group`}>
      <summary className={resumeRepliable}>
        <span className={`${sectionTitle} min-w-0 flex-1`}>Mes priorités par thème</span>
        {priorites && (
          <span className={`${pillTag} shrink-0 tabular-nums`}>{definies} définie{definies > 1 ? "s" : ""}</span>
        )}
        <Chevron />
      </summary>
      <div className="mt-3 flex flex-col gap-4">
        <p className="text-caption text-ink-3">
          Ce qui compte le plus pour toi pèse davantage dans la proximité avec les partis. Un thème non réglé vaut
          « Normal ».
        </p>
        {/* Tant que les réglages ne sont pas lus, « Normal » partout serait faux. */}
        {!priorites &&
          (isPaused ? (
            <AttenteReseau quoi="Tes priorités s'afficheront" />
          ) : isError ? (
            <ErrorInline message="Impossible de charger tes priorités." retry={() => refetch()} />
          ) : (
            <p role="status" className="text-small text-ink-2">
              Chargement…
            </p>
          ))}
        {priorites && THEMES.map((theme) => (
          <div key={theme} className="flex flex-col gap-1.5">
            <span className={label}>{LIBELLE_THEME[theme]}</span>
            <SegmentedControl
              options={OPTIONS}
              value={priorites[theme] ?? "normal"}
              onChange={(niveau) => changer(theme, niveau)}
              ariaLabel={`Importance du thème ${LIBELLE_THEME[theme]}`}
              taille="sm"
            />
          </div>
        ))}
      </div>
    </details>
  );
}
