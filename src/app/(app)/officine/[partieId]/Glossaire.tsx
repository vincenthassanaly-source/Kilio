"use client";

import { useId, useState } from "react";
import { ChevronIcon } from "@/components/icons";
import { EN_CLAIR } from "@/lib/officine/pedagogie/enClair";
import { GLOSSAIRE, rechercherNotions } from "@/lib/officine/pedagogie/glossaire";
import { emptyState, input, label, metaText, textButton } from "@/lib/ui";
import { Section } from "../editorial";
import type { Expliquer } from "./FeuilleExplication";
import { BadgeConfiance, LegendeFiabilite, LigneSource } from "./Fiabilite";
import { Repli } from "./Repli";

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";
const BOUTON_DEPLIANT = `relative flex min-h-11 w-full items-center justify-between gap-3 py-2 text-left text-label font-semibold text-ink rounded-xl ${FOCUS}`;
function ItemGlossaire({
  terme,
  ouvert,
  basculer,
  aDejaJoue,
  onExpliquer,
}: {
  terme: (typeof GLOSSAIRE)[number];
  ouvert: boolean;
  basculer: () => void;
  /** Avant la première semaine, il n'y a pas encore de chiffre à montrer. */
  aDejaJoue: boolean;
  onExpliquer: Expliquer;
}) {
  const cle = terme.indicateur;
  const idDetail = useId();
  return (
    <li id={`terme-${terme.id}`} className="border-t border-line first:border-t-0">
      <button type="button" className={BOUTON_DEPLIANT} aria-expanded={ouvert} aria-controls={idDetail} onClick={basculer}>
        <span>
          {terme.terme}
          {terme.sigle ? (
            <>
              {" "}
              <span className="ml-1 text-small font-medium text-ink-3">{terme.sigle}</span>
            </>
          ) : null}
        </span>
        <ChevronIcon sens="bas" size={18} className={`shrink-0 text-ink-3 transition-transform duration-150 ease-[var(--ease-out)] ${ouvert ? "rotate-180" : ""}`} />
      </button>
      {ouvert ? (
        <div id={idDetail} className="flex flex-col gap-3 pt-1 pb-3">
          <p className="text-body text-ink">{terme.definition}</p>
          <div className="flex flex-col gap-1">
            <p className="text-small font-semibold text-ink-2">Pourquoi c&apos;est important</p>
            <p className="text-body text-ink-2">{terme.pourquoi}</p>
          </div>
          <p className="flex flex-wrap items-center gap-2">
            <BadgeConfiance confiance={terme.confiance} />
            <LigneSource source={terme.source} />
          </p>
          {terme.note ? <p className={metaText}>{terme.note}</p> : null}
          {cle ? (
            aDejaJoue ? (
              // Le chiffre s'ouvre dans sa feuille, sans quitter le glossaire. Un indicateur seulement voisin est nommé (BFR → banque).
              <button type="button" className={`${textButton} self-start`} onClick={() => onExpliquer({ cle })}>
                {EN_CLAIR[cle].termeId === terme.id ? "Voir le chiffre de ta semaine" : `Voir le chiffre lié : ${EN_CLAIR[cle].clair.toLowerCase()}`}
              </button>
            ) : (
              <p className={metaText}>Le chiffre apparaîtra après ta première semaine jouée.</p>
            )
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/** Les notions du métier, à chercher ou à parcourir, avec leur source et leur fiabilité une fois ouvertes. */
export function Glossaire({ aDejaJoue, onExpliquer }: { aDejaJoue: boolean; onExpliquer: Expliquer }) {
  const [recherche, setRecherche] = useState("");
  const [ouverts, setOuverts] = useState<ReadonlySet<string>>(new Set());
  const idRecherche = useId();
  const { termes, parContexte } = rechercherNotions(recherche);

  function basculer(id: string) {
    setOuverts((courants) => {
      const suivants = new Set(courants);
      if (!suivants.delete(id)) suivants.add(id);
      return suivants;
    });
  }

  return (
    <div className="flex flex-col gap-5">
        <Section titre="Glossaire" filet={false}>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={idRecherche} className={label}>
              Rechercher une notion
            </label>
            <input id={idRecherche} type="search" className={input} value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="TFR, marge, stock…" autoComplete="off" />
          </div>
          {/* Le repli (notions voisines) est dit dans la région annoncée, avec le compte. */}
          <div role="status" className={`${metaText} flex flex-col gap-0.5`}>
            <p>
              {termes.length} notion{termes.length > 1 ? "s" : ""} sur {GLOSSAIRE.length}
            </p>
            {parContexte && termes.length > 0 ? <p>Aucune notion ne porte ce nom. Celles qui en parlent :</p> : null}
          </div>
          {termes.length === 0 ? (
            <div className="flex flex-col items-center gap-1">
              <p className={`${emptyState} self-stretch`}>Aucune notion ne correspond à cette recherche.</p>
              <button
                type="button"
                className={textButton}
                onClick={() => {
                  setRecherche("");
                  // Le bouton disparaît avec le message : le focus revient au champ plutôt que de tomber sur la page.
                  document.getElementById(idRecherche)?.focus();
                }}
              >
                Tout afficher
              </button>
            </div>
          ) : (
            <ul className="flex flex-col">
              {termes.map((terme) => (
                <ItemGlossaire
                  key={terme.id}
                  terme={terme}
                  ouvert={ouverts.has(terme.id)}
                  basculer={() => basculer(terme.id)}
                  aDejaJoue={aDejaJoue}
                  onExpliquer={onExpliquer}
                />
              ))}
            </ul>
          )}
        </Section>
      <div className="border-b border-line">
        <Repli titre="D'où viennent les chiffres et les règles ?" resume="Les niveaux de fiabilité">
          <p className="text-body text-ink-2">
            Chaque chiffre vient d&apos;une règle datée et sourcée. La fiabilité affichée est celle de la règle la moins sûre.
          </p>
          <LegendeFiabilite />
        </Repli>
      </div>
    </div>
  );
}
