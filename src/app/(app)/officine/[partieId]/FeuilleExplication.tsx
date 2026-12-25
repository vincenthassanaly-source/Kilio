"use client";

import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion, useReducedMotion } from "framer-motion";
import { ChevronIcon } from "@/components/icons";
import { Modal } from "@/components/Modal";
import type { PartieDetail } from "@/lib/officine/dto";
import { insecables } from "@/lib/officine/format";
import { EN_CLAIR } from "@/lib/officine/pedagogie/enClair";
import { trouverTerme, type CleIndicateur } from "@/lib/officine/pedagogie/glossaire";
import { expliquerIndicateurs, JOURS_MIN_EBE, type Comparaison } from "@/lib/officine/pedagogie/indicateurs";
import { metaText, pillTag, textButton } from "@/lib/ui";
import { BadgeConfiance, LegendeFiabilite, LigneSource, ListeRegles } from "./Fiabilite";
import { Repli } from "./Repli";
import { requeteCompta } from "./requeteCompta";

/** Ce qu'un tap demande d'expliquer : un chiffre du jeu (`cle`), une notion (`termeId`), ou un choix décrit par son texte. */
export type CibleExplication = {
  cle?: CleIndicateur;
  termeId?: string;
  /** Libellé en mots simples ; par défaut celui du chiffre, sinon le nom de la notion. */
  libelle?: string;
  /** Terme exact du métier, en petit sous le libellé. */
  exact?: string;
  /** Valeur affichée là où l'on a touché, quand ce n'est pas celle de la dernière semaine. */
  valeur?: string;
  /** Précision sous la valeur (période, part du chiffre d'affaires…). */
  precision?: string;
  /** Explication propre à l'endroit touché, avant la définition. */
  texte?: string;
  /** Notions à lire ensuite. */
  notions?: readonly string[];
};

export type Expliquer = (cible: CibleExplication) => void;

const VERDICTS = { au_dessus: "Au-dessus", proche: "Proche", en_dessous: "En dessous" } as const;
/** Chiffres pour lesquels « En dessous » du secteur est un point faible (ambre). Le stock, lui, n'a pas de bon côté. */
const PLUS_EST_MIEUX: ReadonlySet<string> = new Set<CleIndicateur>(["margeBruteGlobale", "ebe", "tresorerie", "remiseGeneriques"]);

function Partie({ titre, children }: { titre: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <h3 className="text-label font-semibold text-ink">{titre}</h3>
      {children}
    </div>
  );
}

/** Où se place le chiffre par rapport à la zone habituelle du secteur. Décorative : la phrase dessous dit la même chose. */
function JaugeSecteur({ comparaison: c }: { comparaison: Comparaison }) {
  const immobile = useReducedMotion() ?? false;
  const bas = Math.min(c.valeur, c.bas);
  const haut = Math.max(c.valeur, c.haut);
  const marge = (haut - bas) * 0.25 || 1;
  const place = (v: number) => ((v - bas + marge) / (haut - bas + 2 * marge)) * 100;
  return (
    <div aria-hidden="true" className="flex flex-col gap-2">
      <div className="relative h-6">
        <div className="absolute inset-x-0 top-2 h-2 rounded-full bg-surface-alt" />
        <div
          className="absolute top-2 h-2 rounded-full bg-[var(--accent-officine)] opacity-40"
          style={{ left: `${place(c.bas)}%`, width: `${place(c.haut) - place(c.bas)}%` }}
        />
        <motion.div
          initial={immobile ? false : { left: `${place(c.reference)}%` }}
          animate={{ left: `${place(c.valeur)}%` }}
          transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1], delay: 0.15 }}
          className="absolute top-0 -ml-[3px] h-6 w-1.5 rounded-full bg-[var(--accent-officine)] ring-2 ring-surface"
        />
      </div>
      <div className="flex flex-wrap gap-x-4 gap-y-1 text-small text-ink-2 tabular-nums">
        <span className="flex items-center gap-1.5">
          <span className="h-3.5 w-1.5 rounded-full bg-[var(--accent-officine)]" />
          Toi {insecables(c.valeurTexte)}
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-4 rounded-full bg-[var(--accent-officine)] opacity-40" />
          Secteur {insecables(c.referenceTexte)}
        </span>
      </div>
    </div>
  );
}

/** Nom d'une cible, tel que le titre de la feuille l'affiche. */
const nomDe = (c: CibleExplication) => c.libelle ?? (c.cle ? EN_CLAIR[c.cle].clair : (trouverTerme(c.termeId ?? "")?.terme ?? "Explication"));

/**
 * Feuille ouverte en touchant un chiffre : ce que c'est, comment c'est calculé, la place par rapport au secteur, puis la
 * règle, sa source et sa fiabilité repliées. Les notions voisines s'ouvrent dans la même feuille, sans changer d'onglet.
 */
export function FeuilleExplication({ cible: premiere, detail, onClose }: { cible: CibleExplication; detail: PartieDetail; onClose: () => void }) {
  const [pile, setPile] = useState<readonly CibleExplication[]>([premiere]);
  const cible = pile[pile.length - 1];
  const precedente = pile.at(-2);
  const { partie, etat, dernierRapport: rapport, historique } = detail;

  // L'EBE vient de la comptabilité : même requête que les Livres (même clé, même cache).
  const veutEbe = cible.cle === "ebe" && rapport !== null;
  const compta = useQuery({ ...requeteCompta(partie.id, partie.semaine), enabled: veutEbe });
  const explication = useMemo(
    () => (rapport && cible.cle ? expliquerIndicateurs({ rapport, etat, historique, compta: compta.data }).find((e) => e.cle === cible.cle) : undefined),
    [rapport, etat, historique, compta.data, cible.cle],
  );

  // Une notion voisine remplace le contenu : le focus et la lecture repartent du haut (le bouton touché a disparu).
  const haut = useRef<HTMLDivElement>(null);
  const premierRendu = useRef(true);
  useEffect(() => {
    if (premierRendu.current) {
      premierRendu.current = false;
      return;
    }
    haut.current?.focus({ preventScroll: true });
    const zone = haut.current?.parentElement;
    if (zone) zone.scrollTop = 0;
  }, [pile]);

  const clair = cible.cle ? EN_CLAIR[cible.cle] : undefined;
  const terme = trouverTerme(cible.termeId ?? clair?.termeId ?? "");
  const titre = nomDe(cible);
  const nomTerme = terme ? `${terme.terme}${terme.sigle ? ` (${terme.sigle})` : ""}` : undefined;
  const exact = cible.exact ?? clair?.exact ?? (terme && terme.terme !== titre ? nomTerme : terme?.sigle);
  // Valeur donnée par l'écran (exercice, reprise) : la comparaison au secteur, qui porte sur la semaine, ne s'y applique pas.
  const deLaSemaine = cible.valeur === undefined ? explication : undefined;
  const valeur = cible.valeur ?? explication?.valeurTexte;
  const precision = cible.precision ?? deLaSemaine?.complement;
  const comparaison = deLaSemaine?.comparaison;
  const definition = clair?.enBref ?? terme?.definition;
  const notions = (cible.notions ?? clair?.notions ?? []).flatMap((id) => trouverTerme(id) ?? []);
  // Depuis une notion, ou un montant qui n'est pas celui de la semaine : le chiffre du jeu qui s'y rattache.
  const cleLiee = cible.cle && cible.valeur !== undefined ? cible.cle : !cible.cle ? terme?.indicateur : undefined;
  const niveaux = [...new Set([...(explication?.regles.map((r) => r.confiance) ?? []), ...(comparaison ? [comparaison.confiance] : []), ...(terme ? [terme.confiance] : [])])];

  const ebeAbsent = veutEbe && !explication && cible.valeur === undefined;
  const ouvrir = (suivante: CibleExplication) => setPile((p) => [...p, suivante]);

  return (
    <Modal title={titre} onClose={onClose}>
      <div ref={haut} tabIndex={-1} aria-label={titre} role="group" className="flex flex-col gap-4 outline-none">
        {precedente ? (
          <button type="button" className={`${textButton} -mt-2 self-start`} onClick={() => setPile((p) => p.slice(0, -1))}>
            Revenir à : {nomDe(precedente)}
          </button>
        ) : null}

        {valeur || exact ? (
          <div className="flex flex-col gap-0.5">
            {exact ? <p className="text-label text-ink-2">{exact}</p> : null}
            {valeur ? <p className="font-display text-display font-semibold tabular-nums text-ink [overflow-wrap:anywhere]">{insecables(valeur)}</p> : null}
            {precision ? <p className={metaText}>{insecables(precision)}</p> : null}
          </div>
        ) : null}

        {ebeAbsent ? (
          compta.isError ? (
            <div className="flex flex-col items-start">
              <p className="text-body text-ink-2">L&apos;EBE n&apos;a pas pu être calculé.</p>
              <button type="button" className={textButton} onClick={() => void compta.refetch()}>
                Réessayer
              </button>
            </div>
          ) : (
            <p role="status" className="text-body text-ink-2">
              {compta.isPending
                ? "Calcul de l'EBE en cours."
                : `L'EBE apparaît après ${JOURS_MIN_EBE / 7} semaines d'exercice, quand son cumul devient comparable aux moyennes annuelles du secteur.`}
            </p>
          )
        ) : null}
        {!rapport && cible.cle && !valeur ? <p className="text-body text-ink-2">Le chiffre apparaîtra après ta première semaine jouée.</p> : null}

        {comparaison ? (
          <div className="flex flex-col gap-2">
            <JaugeSecteur comparaison={comparaison} />
            <p className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-body text-ink">
              <span className={`${pillTag} ${comparaison.verdict === "en_dessous" && PLUS_EST_MIEUX.has(cible.cle ?? "") ? "!text-warning" : ""}`}>
                {VERDICTS[comparaison.verdict]}
              </span>
              <span className="min-w-0">{insecables(comparaison.texte)}</span>
            </p>
          </div>
        ) : null}
        {deLaSemaine?.contexte ? <p className={metaText}>{insecables(deLaSemaine.contexte)}</p> : null}

        {cible.texte ? <p className="text-body text-ink">{insecables(cible.texte)}</p> : null}
        {definition ? (
          <Partie titre="Ce que c'est">
            <p className="text-body text-ink-2">{insecables(definition)}</p>
          </Partie>
        ) : null}
        {explication ? (
          <Partie titre="Comment c'est calculé">
            <p className="text-body text-ink-2">{insecables(explication.formule)}</p>
          </Partie>
        ) : null}
        {terme && !clair?.enBref ? (
          <Partie titre="Pourquoi c'est important">
            <p className="text-body text-ink-2">{insecables(terme.pourquoi)}</p>
          </Partie>
        ) : null}

        {cleLiee && rapport ? (
          <button type="button" className={`${textButton} -my-1 self-start`} onClick={() => ouvrir({ cle: cleLiee })}>
            {terme && EN_CLAIR[cleLiee].termeId === terme.id ? "Voir le chiffre de ta semaine" : `Voir le chiffre lié : ${EN_CLAIR[cleLiee].clair.toLowerCase()}`}
          </button>
        ) : null}

        {niveaux.length > 0 ? (
          <Repli key={`${cible.cle ?? ""}-${cible.termeId ?? ""}`} titre="Règles, sources et fiabilité" niveau={3}>
            {explication ? <ListeRegles regles={explication.regles} /> : null}
            {comparaison ? (
              <div className="flex flex-col gap-1">
                <p className="text-body text-ink">Moyennes du secteur</p>
                <p className="flex flex-wrap items-center gap-2">
                  <BadgeConfiance confiance={comparaison.confiance} />
                  <LigneSource source={comparaison.source} />
                </p>
              </div>
            ) : null}
            {terme ? (
              <div className="flex flex-col gap-1">
                <p className="text-body text-ink">Définition : {terme.terme.toLowerCase()}</p>
                <p className="flex flex-wrap items-center gap-2">
                  <BadgeConfiance confiance={terme.confiance} />
                  <LigneSource source={terme.source} />
                </p>
                {terme.note ? <p className={metaText}>{insecables(terme.note)}</p> : null}
              </div>
            ) : null}
            <LegendeFiabilite niveaux={niveaux} />
          </Repli>
        ) : null}

        {notions.length > 0 ? (
          <Partie titre="À lire ensuite">
            <ul className="flex flex-col divide-y divide-line">
              {notions.map((n) => (
                <li key={n.id}>
                  <button
                    type="button"
                    onClick={() => ouvrir({ termeId: n.id })}
                    className="flex min-h-11 w-full items-center justify-between gap-3 rounded-xl text-left text-body text-ink-2 hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal"
                  >
                    {n.terme}
                    <ChevronIcon sens="droite" size={16} className="shrink-0 text-ink-3" />
                  </button>
                </li>
              ))}
            </ul>
          </Partie>
        ) : null}
      </div>
    </Modal>
  );
}
