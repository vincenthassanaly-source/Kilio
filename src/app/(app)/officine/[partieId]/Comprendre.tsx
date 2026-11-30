"use client";

import { useEffect, useId, useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { lireComptabilite } from "@/app/actions/officine";
import { lireResultat } from "@/lib/films/lire";
import type { PartieDetail } from "@/lib/officine/dto";
import { GLOSSAIRE, LIBELLES_CONFIANCE, rechercherTermes, trouverTerme } from "@/lib/officine/pedagogie/glossaire";
import {
  debriefHebdomadaire,
  expliquerIndicateurs,
  JOURS_MIN_EBE,
  type Explication,
  type RegleCitee,
  type Verdict,
} from "@/lib/officine/pedagogie/indicateurs";
import type { Confiance, Source } from "@/lib/officine/regles/types";
import { queryKeys } from "@/lib/query/keys";
import { card, emptyState, eyebrow, input, label, metaText, pillTag, sectionTitle, textButton } from "@/lib/ui";

const LIBELLES_VERDICT: Record<Verdict, string> = {
  au_dessus: "Au-dessus",
  proche: "Proche",
  en_dessous: "En dessous",
};

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";
const BOUTON_DEPLIANT = `relative flex min-h-11 w-full items-center justify-between gap-3 text-left text-label font-semibold text-ink rounded-xl ${FOCUS}`;
const LIEN_NOTION = `relative self-start rounded text-label font-semibold text-[var(--accent-officine)] hover:underline after:absolute after:-inset-x-2 after:-inset-y-3 ${FOCUS}`;

function Chevron({ ouvert }: { ouvert: boolean }) {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className={`h-4 w-4 shrink-0 text-ink-3 transition-transform duration-150 ease-[var(--ease-out)] ${ouvert ? "rotate-180" : ""}`}
      fill="none"
      stroke="currentColor"
      strokeWidth="2"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d="m5 8 5 5 5-5" />
    </svg>
  );
}

function BadgeConfiance({ confiance }: { confiance: Confiance }) {
  return (
    <span className={pillTag} title={LIBELLES_CONFIANCE[confiance]}>
      Confiance {confiance}
      {/* Le sens du niveau, lu aussi au toucher et par un lecteur d'écran (l'infobulle `title` n'est ni l'un ni l'autre). */}
      <span className="sr-only"> : {LIBELLES_CONFIANCE[confiance]}</span>
    </span>
  );
}

function LigneSource({ source }: { source: Source }) {
  return source.url ? (
    <a href={source.url} target="_blank" rel="noreferrer" className={`rounded text-small text-ink-2 underline ${FOCUS}`}>
      {source.libelle}
      <span className="sr-only"> (s&apos;ouvre dans un nouvel onglet)</span>
    </a>
  ) : (
    <span className="text-small text-ink-2">{source.libelle}</span>
  );
}

function ListeRegles({ regles }: { regles: readonly RegleCitee[] }) {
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

function CarteIndicateur({ explication, ouvrirNotion }: { explication: Explication; ouvrirNotion: (id: string) => void }) {
  const [ouvert, setOuvert] = useState(false);
  const idTitre = useId();
  const idDetail = useId();
  const { comparaison } = explication;
  const notion = trouverTerme(explication.termeId);
  return (
    <article id={`indicateur-${explication.cle}`} aria-labelledby={idTitre} className="flex flex-col gap-2 rounded-row border border-line bg-surface p-3.5 shadow-card">
      <div className="flex items-start justify-between gap-2">
        <h3 id={idTitre} className={eyebrow}>
          {explication.libelle}
        </h3>
        <BadgeConfiance confiance={explication.confiance} />
      </div>
      <p className="font-display text-heading font-semibold tabular-nums text-ink [overflow-wrap:anywhere]">{explication.valeurTexte}</p>
      {explication.complement ? <p className={metaText}>{explication.complement}</p> : null}

      {comparaison ? (
        <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-body text-ink">
          <span className={pillTag}>{LIBELLES_VERDICT[comparaison.verdict]}</span>
          <span>{comparaison.texte}</span>
        </p>
      ) : null}
      {explication.contexte ? <p className={metaText}>{explication.contexte}</p> : null}

      <button type="button" className={BOUTON_DEPLIANT} aria-expanded={ouvert} aria-controls={idDetail} onClick={() => setOuvert((o) => !o)}>
        <span>Règle et source</span>
        <Chevron ouvert={ouvert} />
      </button>
      {ouvert ? (
        <div id={idDetail} className="flex flex-col gap-3 border-t border-line pt-3">
          <div className="flex flex-col gap-1">
            <p className={eyebrow}>Formule</p>
            <p className="text-body text-ink">{explication.formule}</p>
          </div>
          <div className="flex flex-col gap-1">
            <p className={eyebrow}>Règles appliquées</p>
            <ListeRegles regles={explication.regles} />
          </div>
          {comparaison ? (
            <div className="flex flex-col gap-1">
              <p className={eyebrow}>Référence du secteur</p>
              <p className="flex flex-wrap items-center gap-2">
                <BadgeConfiance confiance={comparaison.confiance} />
                <LigneSource source={comparaison.source} />
              </p>
            </div>
          ) : null}
          {notion ? (
            <button type="button" className={LIEN_NOTION} onClick={() => ouvrirNotion(notion.id)}>
              Voir la notion : {notion.terme}
            </button>
          ) : null}
        </div>
      ) : null}
    </article>
  );
}

function ItemGlossaire({
  terme,
  ouvert,
  basculer,
  voirChiffre,
}: {
  terme: (typeof GLOSSAIRE)[number];
  ouvert: boolean;
  basculer: () => void;
  voirChiffre: (cle: string) => void;
}) {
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
        <Chevron ouvert={ouvert} />
      </button>
      {ouvert ? (
        <div id={idDetail} className="flex flex-col gap-3 pb-3">
          <p className="text-body text-ink">{terme.definition}</p>
          <div className="flex flex-col gap-1">
            <p className={eyebrow}>Pourquoi c&apos;est important</p>
            <p className="text-body text-ink-2">{terme.pourquoi}</p>
          </div>
          <p className="flex flex-wrap items-center gap-2">
            <BadgeConfiance confiance={terme.confiance} />
            <LigneSource source={terme.source} />
          </p>
          {terme.note ? <p className={metaText}>{terme.note}</p> : null}
          {terme.indicateur ? (
            <button type="button" className={LIEN_NOTION} onClick={() => voirChiffre(terme.indicateur ?? "")}>
              Voir le chiffre dans le jeu
            </button>
          ) : null}
        </div>
      ) : null}
    </li>
  );
}

/**
 * Onglet « Comprendre » : débrief de la dernière semaine, indicateurs clés avec leur règle, leur source
 * et leur place par rapport au secteur, puis glossaire consultable.
 */
export function Comprendre({ detail, termeInitial }: { detail: PartieDetail; termeInitial?: string }) {
  const { partie, etat, dernierRapport: rapport, historique } = detail;
  const [recherche, setRecherche] = useState("");
  const [ouverts, setOuverts] = useState<ReadonlySet<string>>(() => new Set(termeInitial && trouverTerme(termeInitial) ? [termeInitial] : []));
  // `n` change à chaque demande : on peut revenir deux fois de suite à la même cible.
  const [cible, setCible] = useState<{ id: string; n: number } | null>(
    termeInitial && trouverTerme(termeInitial) ? { id: `terme-${termeInitial}`, n: 0 } : null,
  );
  const idRecherche = useId();

  // L'EBE vient de la comptabilité ; on réutilise la requête de l'onglet Compta (même clé, donc même cache).
  const compta = useQuery({
    queryKey: [...queryKeys.officineCompta(partie.id), partie.semaine],
    queryFn: () => lireResultat(lireComptabilite(partie.id)),
    enabled: rapport !== null,
  });

  const explications = useMemo(
    () => (rapport ? expliquerIndicateurs({ rapport, etat, historique, compta: compta.data }) : []),
    [rapport, etat, historique, compta.data],
  );
  const debrief = useMemo(
    () => (rapport ? debriefHebdomadaire({ rapport, etat, historique, compta: compta.data }) : null),
    [rapport, etat, historique, compta.data],
  );

  // Fait défiler jusqu'à l'élément visé (notion du glossaire ou carte d'indicateur) une fois affiché.
  useEffect(() => {
    if (cible) document.getElementById(cible.id)?.scrollIntoView?.({ block: "start" });
  }, [cible]);

  const termes = rechercherTermes(recherche);

  function ouvrirNotion(id: string) {
    setRecherche("");
    setOuverts((courants) => new Set(courants).add(id));
    aller(`terme-${id}`);
  }
  function aller(id: string) {
    setCible((c) => ({ id, n: (c?.n ?? 0) + 1 }));
  }
  function basculer(id: string) {
    setOuverts((courants) => {
      const suivants = new Set(courants);
      if (!suivants.delete(id)) suivants.add(id);
      return suivants;
    });
  }

  const ebeAbsent = rapport !== null && !explications.some((e) => e.cle === "ebe");

  return (
    <div className="flex flex-col gap-4">
      {rapport && debrief ? (
        <section className={`${card} flex flex-col gap-3`} aria-labelledby="comprendre-debrief">
          <h2 id="comprendre-debrief" className={sectionTitle}>
            {debrief.titre}
          </h2>
          <div className="flex flex-col gap-2">
            {debrief.phrases.map((phrase) => (
              <p key={phrase} className="text-body text-ink">
                {phrase}
              </p>
            ))}
          </div>
        </section>
      ) : (
        <section className={`${card} flex flex-col gap-2`} aria-labelledby="comprendre-debut">
          <h2 id="comprendre-debut" className={sectionTitle}>
            Rien à expliquer pour l&apos;instant
          </h2>
          <p className="text-body text-ink-2">
            Jouez votre première semaine : le débrief et l&apos;explication de chaque indicateur (règle, source, comparaison au secteur) apparaîtront ici. Le glossaire est déjà disponible plus bas.
          </p>
        </section>
      )}

      <details className={`${card} text-small`}>
        <summary className={`cursor-pointer rounded font-medium text-ink ${FOCUS}`}>Que veut dire « Confiance A, B, C ou N » ?</summary>
        <ul className="mt-2 flex flex-col gap-1">
          {Object.entries(LIBELLES_CONFIANCE).map(([niveau, texte]) => (
            <li key={niveau} className="text-ink-2">
              <strong className="text-ink">{niveau}</strong> : {texte}
            </li>
          ))}
        </ul>
      </details>

      {rapport ? (
        <section className={`${card} flex flex-col gap-3`} aria-labelledby="comprendre-indicateurs">
          <h2 id="comprendre-indicateurs" className={sectionTitle}>
            Indicateurs clés
          </h2>
          <p className={metaText}>Chaque chiffre vient d&apos;une règle datée et sourcée. La confiance affichée est celle de la règle la moins sûre.</p>
          <div className="grid grid-cols-1 gap-3 min-[26rem]:grid-cols-2">
            {explications.map((explication) => (
              <CarteIndicateur key={explication.cle} explication={explication} ouvrirNotion={ouvrirNotion} />
            ))}
          </div>
          {ebeAbsent ? (
            compta.isError ? (
              <p className={metaText}>
                L&apos;EBE n&apos;a pas pu être calculé.{" "}
                <button type="button" className={textButton} onClick={() => void compta.refetch()}>
                  Réessayer
                </button>
              </p>
            ) : (
              <p className={metaText}>
                {compta.isPending ? "Calcul de l'EBE en cours." : `L'EBE apparaît après ${JOURS_MIN_EBE / 7} semaines d'exercice, quand son cumul devient comparable aux moyennes annuelles du secteur.`}
              </p>
            )
          ) : null}
        </section>
      ) : null}

      <section className={`${card} flex flex-col gap-3`} aria-labelledby="comprendre-glossaire">
        <h2 id="comprendre-glossaire" className={sectionTitle}>
          Glossaire
        </h2>
        <div className="flex flex-col gap-1.5">
          <label htmlFor={idRecherche} className={label}>
            Rechercher une notion
          </label>
          <input id={idRecherche} type="search" className={input} value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="TFR, marge, stock…" autoComplete="off" />
        </div>
        <p role="status" className={metaText}>
          {termes.length} notion{termes.length > 1 ? "s" : ""} sur {GLOSSAIRE.length}
        </p>
        {termes.length === 0 ? (
          <p className={emptyState}>Aucune notion ne correspond à cette recherche.</p>
        ) : (
          <ul className="flex flex-col">
            {termes.map((terme) => (
              <ItemGlossaire
                key={terme.id}
                terme={terme}
                ouvert={ouverts.has(terme.id)}
                basculer={() => basculer(terme.id)}
                voirChiffre={(cle) => aller(rapport ? `indicateur-${cle}` : "comprendre-debut")}
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
