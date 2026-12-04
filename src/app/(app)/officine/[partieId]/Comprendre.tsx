"use client";

import { useEffect, useId, useMemo, useRef, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import type { PartieDetail } from "@/lib/officine/dto";
import { GLOSSAIRE, LIBELLES_CONFIANCE, NIVEAUX_CONFIANCE, rechercherNotions, trouverTerme } from "@/lib/officine/pedagogie/glossaire";
import {
  debriefHebdomadaire,
  expliquerIndicateurs,
  JOURS_MIN_EBE,
  LIBELLES_INDICATEURS,
  type Explication,
  type RegleCitee,
  type Verdict,
} from "@/lib/officine/pedagogie/indicateurs";
import type { Confiance, Source } from "@/lib/officine/regles/types";
import { requeteCompta } from "./requeteCompta";
import { card, emptyState, eyebrow, input, label, metaText, pillTag, sectionTitle, textButton } from "@/lib/ui";

const LIBELLES_VERDICT: Record<Verdict, string> = {
  au_dessus: "Au-dessus",
  proche: "Proche",
  en_dessous: "En dessous",
};

const FOCUS = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";
const BOUTON_DEPLIANT = `relative flex min-h-11 w-full items-center justify-between gap-3 text-left text-label font-semibold text-ink rounded-xl ${FOCUS}`;
const LIEN_NOTION = `relative self-start rounded text-left text-label font-semibold text-[var(--accent-officine)] hover:underline after:absolute after:-inset-x-2 after:-inset-y-3 ${FOCUS}`;
/** Marge laissée au-dessus d'une cible de saut (notion, carte d'indicateur), sous la zone d'encoche. */
const MARGE_SAUT = "scroll-mt-[calc(env(safe-area-inset-top)+1rem)]";

/** Après un saut, le focus suit la cible : le bouton de la notion, ou l'élément lui-même (champ, ou carte en `tabIndex=-1`). */
function focaliser(cible: HTMLElement) {
  const focusable = cible.tagName === "LI" ? cible.querySelector("button") : cible;
  focusable?.focus({ preventScroll: true });
}

/** Chevron des dépliants ; sans `ouvert`, il suit l'état d'un `<details>` parent (classe `group`). */
function Chevron({ ouvert }: { ouvert?: boolean }) {
  const rotation = ouvert === undefined ? "group-open:rotate-180" : ouvert ? "rotate-180" : "";
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 20 20"
      className={`h-4 w-4 shrink-0 text-ink-3 transition-transform duration-150 ease-[var(--ease-out)] ${rotation}`}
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
      {NIVEAUX_CONFIANCE[confiance]}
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
    <article
      id={`indicateur-${explication.cle}`}
      tabIndex={-1}
      aria-labelledby={idTitre}
      // Zone délimitée par un filet, sans fond ni ombre : pas de carte dans la carte « Indicateurs clés » (comme au Bord).
      className={`${MARGE_SAUT} ${FOCUS} flex flex-col gap-2 rounded-row border border-line p-3.5`}
    >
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
  indicateurLie,
  chiffreAbsent,
}: {
  terme: (typeof GLOSSAIRE)[number];
  ouvert: boolean;
  basculer: () => void;
  voirChiffre: (cle: string) => void;
  /** Libellé de l'indicateur lié quand il n'est pas le chiffre de la notion elle-même (BFR → Trésorerie). */
  indicateurLie?: string;
  /** Pourquoi le chiffre lié n'est pas (encore) affiché dans le jeu : remplace le lien « Voir le chiffre dans le jeu », qui ne mènerait nulle part. */
  chiffreAbsent?: string;
}) {
  const idDetail = useId();
  return (
    <li id={`terme-${terme.id}`} className={`${MARGE_SAUT} border-t border-line first:border-t-0`}>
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
        <div id={idDetail} className="flex flex-col gap-3 pt-1 pb-3">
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
          {terme.indicateur && chiffreAbsent ? (
            <p className={metaText}>{chiffreAbsent}</p>
          ) : terme.indicateur ? (
            <button type="button" className={LIEN_NOTION} onClick={() => voirChiffre(terme.indicateur ?? "")}>
              {indicateurLie ? `Voir l'indicateur lié : ${indicateurLie}` : "Voir le chiffre dans le jeu"}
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

  // L'EBE vient de la comptabilité ; on réutilise la requête de l'onglet Compta (exercice en cours : même clé, même cache).
  const compta = useQuery({ ...requeteCompta(partie.id, partie.semaine), enabled: rapport !== null });

  const explications = useMemo(
    () => (rapport ? expliquerIndicateurs({ rapport, etat, historique, compta: compta.data }) : []),
    [rapport, etat, historique, compta.data],
  );
  const debrief = useMemo(
    () => (rapport ? debriefHebdomadaire({ rapport, etat, historique, compta: compta.data }) : null),
    [rapport, etat, historique, compta.data],
  );

  // Fait défiler jusqu'à l'élément visé (notion, carte d'indicateur, recherche) une fois affiché, et y place le focus.
  const racine = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const element = cible ? document.getElementById(cible.id) : null;
    if (!element) return;
    const placer = () => element.scrollIntoView?.({ block: "start" });
    placer();
    focaliser(element);
    // Les chiffres comptables (EBE) arrivent parfois après le saut et agrandissent la page au-dessus de la cible :
    // on la garde en place quelques secondes, tant que la personne ne fait pas défiler et ne touche pas l'écran.
    const zone = racine.current;
    if (!zone || typeof ResizeObserver === "undefined") return;
    const observateur = new ResizeObserver(placer);
    observateur.observe(zone);
    const gestes = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    const arreter = () => {
      observateur.disconnect();
      for (const geste of gestes) window.removeEventListener(geste, arreter);
    };
    for (const geste of gestes) window.addEventListener(geste, arreter, { passive: true });
    const minuteur = setTimeout(arreter, 3000);
    return () => {
      clearTimeout(minuteur);
      arreter();
    };
  }, [cible]);

  const { termes, parContexte } = rechercherNotions(recherche);
  // Notion propre de chaque indicateur affiché : les autres notions qui y renvoient le disent (« indicateur lié »).
  const notionDe = new Map(explications.map((e) => [e.cle, e.termeId]));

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
  const raisonEbeAbsent = compta.isError
    ? "L'EBE n'a pas pu être calculé."
    : compta.isPending
      ? "Calcul de l'EBE en cours."
      : `L'EBE apparaît après ${JOURS_MIN_EBE / 7} semaines d'exercice, quand son cumul devient comparable aux moyennes annuelles du secteur.`;

  return (
    <div ref={racine} className="flex flex-col gap-4">
      {/* Le glossaire vient après le débrief et les indicateurs : ce raccourci mène droit à sa recherche. */}
      <button type="button" className={`${textButton} self-start`} onClick={() => aller(idRecherche)}>
        Chercher une notion
      </button>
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
        <section id="comprendre-debut-carte" tabIndex={-1} className={`${card} ${MARGE_SAUT} ${FOCUS} flex flex-col gap-2`} aria-labelledby="comprendre-debut">
          <h2 id="comprendre-debut" className={sectionTitle}>
            Rien à expliquer pour l&apos;instant
          </h2>
          <p className="text-body text-ink-2">
            Joue ta première semaine : le débrief et l&apos;explication de chaque indicateur (règle, source, comparaison au secteur) apparaîtront ici. Le glossaire est déjà disponible plus bas.
          </p>
        </section>
      )}

      {/* Même dépliant que les autres (chevron à droite, 44 px de haut) ; la zone touchable est tout le `summary`. */}
      <details className="group rounded-card border border-line bg-surface shadow-card">
        <summary className={`${BOUTON_DEPLIANT} cursor-pointer list-none px-4 py-2 [&::-webkit-details-marker]:hidden`}>
          <span>D&apos;où viennent les chiffres et les règles ?</span>
          <Chevron />
        </summary>
        <ul className="flex flex-col gap-1 px-4 pb-4 text-small">
          {Object.entries(LIBELLES_CONFIANCE).map(([niveau, texte]) => (
            <li key={niveau} className="text-ink-2">
              <strong className="text-ink">{NIVEAUX_CONFIANCE[niveau as keyof typeof NIVEAUX_CONFIANCE]}</strong> ({niveau}) : {texte}
            </li>
          ))}
        </ul>
      </details>

      {rapport ? (
        <section className={`${card} flex flex-col gap-3`} aria-labelledby="comprendre-indicateurs">
          <h2 id="comprendre-indicateurs" className={sectionTitle}>
            Indicateurs clés
          </h2>
          <p className={metaText}>Chaque chiffre vient d&apos;une règle datée et sourcée. La fiabilité affichée est celle de la règle la moins sûre.</p>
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
              <p className={metaText}>{raisonEbeAbsent}</p>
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
          <input id={idRecherche} type="search" className={`${input} scroll-mt-[calc(env(safe-area-inset-top)+4rem)]`} value={recherche} onChange={(e) => setRecherche(e.target.value)} placeholder="TFR, marge, stock…" autoComplete="off" />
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
                voirChiffre={(cle) => aller(`indicateur-${cle}`)}
                indicateurLie={
                  terme.indicateur && notionDe.has(terme.indicateur) && notionDe.get(terme.indicateur) !== terme.id
                    ? LIBELLES_INDICATEURS[terme.indicateur]
                    : undefined
                }
                chiffreAbsent={
                  !rapport
                    ? "Le chiffre apparaîtra après ta première semaine jouée."
                    : terme.indicateur === "ebe" && ebeAbsent
                      ? raisonEbeAbsent
                      : undefined
                }
              />
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
