import type { ExplicationProposition as Explication } from "@/lib/opinions/partis";
import { metaText } from "@/lib/ui";
import { Chevron } from "./Chevron";
import { anneau } from "./styles";

const BLOCS: { cle: keyof Explication; titre: string }[] = [
  { cle: "concret", titre: "Ce que ça change" },
  { cle: "pour", titre: "Le meilleur argument pour" },
  { cle: "contre", titre: "Le meilleur argument contre" },
];

// Les deux arguments ont le même rang visuel (même titre, même corps) : aucun
// camp n'est mis en avant. Si un seul des deux est écrit, l'absence de l'autre
// est dite, pour ne pas laisser croire qu'il n'existe pas. Et la couleur ne porte jamais seule le sens.
export function ExplicationProposition({ explication }: { explication: Explication | null }) {
  if (explication === null) {
    return <p className={metaText}>Pas encore expliquée.</p>;
  }

  const unSeulArgument = Boolean(explication.pour) !== Boolean(explication.contre);

  return (
    <details className="group rounded-xl border border-line bg-surface-alt">
      <summary
        className={`flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded-xl px-3 text-label font-semibold text-ink transition-colors duration-150 ease-[var(--ease-out)] hover:bg-surface active:bg-surface [&::-webkit-details-marker]:hidden ${anneau}`}
      >
        Comprendre cette proposition
        <Chevron taille={16} />
      </summary>
      <div className="flex flex-col gap-3 border-t border-line px-3 py-3">
        {BLOCS.flatMap(({ cle, titre }) =>
          explication[cle] || (unSeulArgument && cle !== "concret") ? (
            <section key={cle} className="flex flex-col gap-1">
              <h4 className="text-caption font-semibold text-ink-3">{titre}</h4>
              {explication[cle] ? (
                <p className="text-label leading-relaxed text-ink">{explication[cle]}</p>
              ) : (
                <p className="text-label leading-relaxed text-ink-2">Pas encore rédigé.</p>
              )}
            </section>
          ) : (
            []
          )
        )}
        <p className="text-caption text-ink-3">Une aide pour réfléchir, pas une source : le texte du programme fait foi.</p>
      </div>
    </details>
  );
}
