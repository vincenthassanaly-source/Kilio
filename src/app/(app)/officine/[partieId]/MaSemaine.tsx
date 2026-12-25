"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQuery } from "@tanstack/react-query";
import { AlerteIcon, InfoIcon } from "@/components/icons";
import type { PartieDetail } from "@/lib/officine/dto";
import { dateCourte, eurosEntiers, insecables, periodeDeJeu, pourcentage, retourVers } from "@/lib/officine/format";
import { amenerAuDessusDeLaBarre } from "../amenerAuDessusDeLaBarre";
import type { CleIndicateur } from "@/lib/officine/pedagogie/glossaire";
import type { ChiffreMission } from "@/lib/officine/missions/definitions";
import { resumerPeriode } from "@/lib/officine/resume";
import { variationTresorerie, type FluxTresorerie } from "@/lib/officine/tresorerie";
import { tiersPayantBloque } from "@/lib/officine/moteur/etat";
import { EN_CLAIR } from "@/lib/officine/pedagogie/enClair";
import { debriefHebdomadaire } from "@/lib/officine/pedagogie/indicateurs";
import { alerteDejaDite, prioriteDeLaSemaine, type CibleDecision } from "@/lib/officine/pedagogie/priorite";
import { dangerPleinButton, metaText, secondaryButton, textButton } from "@/lib/ui";
import { LIGNE, Lignes, Panneau, RYTHME_ONGLET, Section, TITRE_SECTION } from "../editorial";
import type { CibleExplication, Expliquer } from "./FeuilleExplication";
import { Sparkline, VentesParJour } from "./Graphiques";
import { Repli } from "./Repli";
import { requeteCompta } from "./requeteCompta";

/**
 * Un chiffre du carnet : libellé en mots simples, terme exact du métier en petit, montant en Sora. Toute la ligne se touche
 * et ouvre son explication. `grand` : les trois chiffres de tête (28 px, sous leur libellé) ; les autres à droite, 17 px.
 */
function Chiffre({
  cible,
  libelle,
  exact,
  valeur,
  aide,
  alerte = false,
  grand = false,
  onExpliquer,
}: {
  cible: CibleExplication;
  libelle: string;
  exact: string;
  valeur: string;
  aide?: string;
  alerte?: boolean;
  grand?: boolean;
  onExpliquer: Expliquer;
}) {
  const nombre = `font-display shrink-0 whitespace-nowrap font-semibold tabular-nums ${alerte ? "text-alert" : "text-ink"}`;
  return (
    <li className="py-1 first:pt-0 last:pb-0">
      <button
        type="button"
        onClick={() => onExpliquer(cible)}
        className="-mx-2 flex min-h-11 w-[calc(100%+1rem)] flex-col gap-1 rounded-xl px-2 py-2 text-left transition-colors hover:bg-surface-alt active:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kcal"
      >
        <span className="flex w-full items-start justify-between gap-4">
          <span className="flex min-w-0 flex-col">
            <span className="text-label font-medium text-ink">{libelle}</span>
            <span className="text-caption text-ink-2">
              <span className="sr-only">(</span>
              {exact}
              <span className="sr-only">) : </span>
            </span>
          </span>
          {grand ? <InfoIcon size={18} className="mt-0.5 shrink-0 text-ink-3" /> : <span className={`${nombre} text-heading-sm`}>{valeur}</span>}
        </span>
        {grand ? (
          <span className="flex w-full flex-wrap items-baseline justify-between gap-x-3">
            <span className={`${nombre} text-display leading-[1.15]`}>{valeur}</span>
            {aide ? <span className={metaText}>{aide}</span> : null}
          </span>
        ) : aide ? (
          <span className={metaText}>{aide}</span>
        ) : null}
        <span className="sr-only">Voir l&apos;explication</span>
      </button>
    </li>
  );
}

/** Chiffre du jeu : libellés et cible d'explication viennent de sa clé. */
function ChiffreDuJeu({ cle, ...reste }: { cle: CleIndicateur; valeur: string; aide?: string; alerte?: boolean; grand?: boolean; onExpliquer: Expliquer }) {
  return <Chiffre cible={{ cle }} libelle={EN_CLAIR[cle].clair} exact={EN_CLAIR[cle].exact} {...reste} />;
}

/** Ventes au tiers payant que les caisses et les complémentaires n'ont pas encore réglées. */
function ChiffreAEncaisser({ montant, bloque = 0, onExpliquer }: { montant: number; /** Part retardée par un rejet. */ bloque?: number; onExpliquer: Expliquer }) {
  const textes = { libelle: "Ce qu'on te doit encore", exact: "à encaisser, tiers payant", valeur: eurosEntiers(montant) };
  const aide = bloque > 0 ? `Dont ${eurosEntiers(bloque)} bloqués par des factures rejetées` : undefined;
  return <Chiffre {...textes} aide={aide} cible={{ termeId: "tiers-payant", ...textes, notions: ["bfr"] }} onExpliquer={onExpliquer} />;
}

/** Une seule chose à regarder ou à faire cette semaine, et le bouton qui mène à l'endroit où agir. */
function CeQuiCompte({ detail, onDecider }: { detail: PartieDetail; onDecider: (vers: CibleDecision) => void }) {
  const priorite = prioriteDeLaSemaine(detail);
  return (
    <section aria-label="Ce qui compte cette semaine" className="flex flex-col items-start gap-1">
      <h2 className={`${TITRE_SECTION} flex items-center gap-2`}>
        {priorite.ton === "calme" ? null : (
          <AlerteIcon size={18} className={`shrink-0 ${priorite.ton === "alerte" ? "text-alert" : "text-warning"}`} />
        )}
        {priorite.titre}
      </h2>
      <p className="text-body text-ink-2 text-pretty">{insecables(priorite.phrase)}</p>
      <button type="button" className={`${secondaryButton} mt-2 min-h-11 text-label`} onClick={() => onDecider(priorite.action.vers)}>
        {priorite.action.libelle}
      </button>
    </section>
  );
}

/** Situation de départ, avant la première semaine jouée. */
function Depart({ detail, onExpliquer, onDecider }: { detail: PartieDetail; onExpliquer: Expliquer; onDecider: (vers: CibleDecision) => void }) {
  const { etat } = detail;
  const reprise = "Le jour de la reprise";
  const banque = eurosEntiers(etat.soldes["512"] ?? 0);
  const ca = eurosEntiers(etat.chiffreAffaires);
  const ebe = eurosEntiers(etat.profil.ebe);
  const partEbe = `${pourcentage(etat.profil.ebe / etat.chiffreAffaires)} des ventes`;
  const stock = eurosEntiers(etat.stockCout);
  return (
    <>
      <CeQuiCompte detail={detail} onDecider={onDecider} />
      <Panneau titre="Ton officine à la reprise">
        <Lignes className="mt-1">
          <Chiffre
            grand
            libelle="Ce que l'officine vend en un an"
            exact="chiffre d'affaires annuel hors taxes"
            valeur={ca}
            cible={{ cle: "chiffreAffaires", libelle: "Ce que l'officine vend en un an", exact: "chiffre d'affaires annuel hors taxes", valeur: ca, precision: reprise }}
            onExpliquer={onExpliquer}
          />
          <Chiffre
            grand
            libelle={EN_CLAIR.ebe.clair}
            exact="excédent brut d'exploitation (EBE) de référence, sur un an"
            valeur={ebe}
            aide={partEbe}
            cible={{ cle: "ebe", exact: "excédent brut d'exploitation (EBE) de référence, sur un an", valeur: ebe, precision: partEbe }}
            onExpliquer={onExpliquer}
          />
          <Chiffre
            grand
            libelle={EN_CLAIR.tresorerie.clair}
            exact={EN_CLAIR.tresorerie.exact}
            valeur={banque}
            cible={{ cle: "tresorerie", valeur: banque, precision: reprise }}
            onExpliquer={onExpliquer}
          />
        </Lignes>
      </Panneau>
      <Repli titre="Emprunt et stock" resume={insecables(`${eurosEntiers(etat.pret.mensualite)} à rembourser chaque mois`)}>
        <Lignes>
          <li className={LIGNE}>
            <LigneSimple libelle="Ce que tu as emprunté" exact="prêt de reprise" valeur={eurosEntiers(etat.pret.capital)} aide={`${pourcentage(etat.pret.tauxAnnuel)} sur ${etat.pret.dureeMois / 12} ans`} />
          </li>
          <li className={LIGNE}>
            <LigneSimple libelle="Ce que tu rembourses chaque mois" exact="mensualité" valeur={eurosEntiers(etat.pret.mensualite)} aide="Prélevée chaque fin de mois" />
          </li>
          <Chiffre
            libelle="Ce que vaut ton stock"
            exact="stock, au prix d'achat"
            valeur={stock}
            aide={`Visé : ${etat.decisions.joursStockCible} jours de ventes`}
            cible={{ cle: "joursDeStock", libelle: "Ce que vaut ton stock", exact: "stock, au prix d'achat", valeur: stock, precision: reprise }}
            onExpliquer={onExpliquer}
          />
        </Lignes>
      </Repli>
    </>
  );
}

/** Montant sans explication à ouvrir (emprunt, mensualité) : même mise en forme, sans bouton. */
function LigneSimple({ libelle, exact, valeur, aide }: { libelle: string; exact: string; valeur: string; aide: string }) {
  return (
    <div className="flex flex-col gap-1">
      <div className="flex items-start justify-between gap-4">
        <p className="flex min-w-0 flex-col text-label font-medium text-ink">
          {libelle}
          <span className="text-caption font-normal text-ink-2">{exact}</span>
        </p>
        <p className="font-display shrink-0 whitespace-nowrap text-heading-sm font-semibold tabular-nums text-ink">{valeur}</p>
      </div>
      <p className={metaText}>{aide}</p>
    </div>
  );
}

/** « +44 055 € » / « −1 200 € » : écart signé entre deux montants en centimes. */
function ecart(avant: number, apres: number): string {
  const d = apres - avant;
  return `${d > 0 ? "+" : d < 0 ? "−" : ""}${eurosEntiers(Math.abs(d))}`;
}

/** Ce que l'écran, qui montre la dernière semaine, ferait disparaître après une série de semaines jouées d'un coup : évolution et alertes des semaines sautées. */
function ResumePeriode({ detail, periode, onAnnuler, occupe }: { detail: PartieDetail; periode: PeriodeJouee } & Annulation) {
  const { profil } = detail.etat;
  const [confirmer, setConfirmer] = useState(false);
  const confirmation = useRef<HTMLDivElement>(null);
  const garder = useRef<HTMLButtonElement>(null);
  const declencheur = useRef<HTMLButtonElement>(null);
  // Le bouton touché disparaît à l'ouverture comme à la fermeture : le focus va sur « Garder ces semaines », puis revient
  // au lien (il tombait sur la page). Rien au premier rendu.
  const ouverte = useRef(false);
  useEffect(() => {
    if (confirmer) {
      ouverte.current = true;
      garder.current?.focus({ preventScroll: true });
      // La confirmation s'ouvre près de la barre de jeu : on l'amène entière à l'écran.
      amenerAuDessusDeLaBarre(confirmation.current);
    } else if (ouverte.current) {
      declencheur.current?.focus();
    }
  }, [confirmer]);
  // Série jouée depuis la reprise : on compare à la situation de départ (trésorerie d'ouverture, CA et marge de référence ÷ 52).
  const resume = resumerPeriode(detail.historique, periode.depuis, detail.partie.semaine, {
    tresorerie: detail.tresorerieOuverture ?? null,
    chiffreAffairesHebdo: Math.round(profil.chiffreAffaires / 52),
    margeHebdo: Math.round(profil.margeBruteGlobale / 52),
  });
  if (!resume) return null;
  const jouees = detail.partie.semaine - periode.depuis;
  const incompletes = resume.semainesIncompletes;
  return (
    <Section titre={`Pendant ces ${resume.semaines} semaines`} filet={false}>
      <p className="text-body text-ink-2">
        Ventes cumulées : <strong className="text-ink">{eurosEntiers(resume.chiffreAffaires)}</strong>
      </p>
      <dl className="flex flex-col divide-y divide-line border-y border-line">
        {resume.evolutions.map((e) => (
          <div key={e.libelle} className="flex flex-col py-2.5">
            <dt className={metaText}>{e.libelle}</dt>
            <dd className="text-body tabular-nums text-ink">
              {e.avant === null ? eurosEntiers(e.apres) : `${eurosEntiers(e.avant)} → ${eurosEntiers(e.apres)} (${ecart(e.avant, e.apres)})`}
            </dd>
          </div>
        ))}
      </dl>
      {resume.reference ? (
        <p className={metaText}>
          Comparé{" "}
          {resume.reference.type === "reprise"
            ? "à la situation de reprise (chiffres annuels de référence ÷ 52)"
            : resume.reference.nombre === 1
              ? "à la semaine précédant la série"
              : `aux ${resume.reference.nombre} semaines précédant la série`}
          .
        </p>
      ) : null}
      {incompletes.length > 0 ? (
        <p className={metaText}>
          {incompletes.length === 1 ? "1 semaine incomplète" : `${incompletes.length} semaines incomplètes`} :{" "}
          {incompletes.map((s) => `semaine du ${dateCourte(s.debut)} (${s.joursOuvres} jours d'ouverture)`).join(", ")}. Un jour férié baisse
          mécaniquement les ventes de la semaine.
        </p>
      ) : null}
      {resume.alertes.length > 0 ? (
        <>
          <h3 className="pt-1 text-label font-semibold text-ink">À retenir sur la période</h3>
          <ul className="flex flex-col gap-2">
            {resume.alertes.map((a) => (
              <li key={a.texte} className="text-body text-ink">
                <span className="text-ink-2">{dureeAlerte(a)} · </span>
                {a.texte}
              </li>
            ))}
          </ul>
        </>
      ) : null}
      {!onAnnuler ? null : confirmer ? (
        <div ref={confirmation} role="alert" className="flex scroll-mb-28 flex-col gap-2">
          <p className="text-body text-ink">
            Revenir {retourVers(periode.depuis, true)} efface définitivement ces {jouees} semaines : leurs rapports, leurs écritures comptables et les réglages
            enregistrés depuis. Cette action ne peut pas être annulée.
          </p>
          <div className="flex flex-wrap gap-2">
            <button ref={garder} type="button" className={secondaryButton} onClick={() => setConfirmer(false)}>
              Garder ces semaines
            </button>
            <button type="button" className={dangerPleinButton} aria-disabled={occupe} onClick={() => onAnnuler(periode.depuis)}>
              Revenir {retourVers(periode.depuis)}
            </button>
          </div>
        </div>
      ) : (
        <button ref={declencheur} type="button" className={`${textButton} self-start`} onClick={() => setConfirmer(true)}>
          Annuler ces {jouees} semaines…
        </button>
      )}
    </Section>
  );
}

type PeriodeJouee = { depuis: number };
type Annulation = { onAnnuler?: (semaine: number) => unknown; occupe?: boolean };

/** « Année 1 · semaine 14 », ou « Année 1 · semaines 14 à 21 (8 semaines) » pour une alerte qui revient. */
function dureeAlerte(a: { semaine: number; derniere: number; nombre: number }): string {
  if (a.nombre <= 1) return periodeDeJeu(a.semaine);
  const annee = (s: number) => Math.floor(s / 52);
  const plage =
    annee(a.semaine) === annee(a.derniere)
      ? `Année ${annee(a.semaine) + 1} · semaines ${a.semaine % 52} à ${a.derniere % 52}`
      : `${periodeDeJeu(a.semaine)} à ${periodeDeJeu(a.derniere)}`;
  return `${plage} (${a.nombre} semaines)`;
}

/**
 * Écart de trésorerie à expliquer : au moins la moitié d'une semaine de CA de référence. Simulé sur 4 typologies × 5 graines
 * × 104 semaines : 3,5 % des semaines ordinaires le dépassent (écarts habituels de 0,1 à 0,6 semaine de CA), contre 89 %
 * des fins de mois (salaires, loyer, emprunt : 0,5 à 0,85) et toutes les premières semaines (≈ 1).
 */
const SEUIL_ECART_TRESORERIE = 0.5;

const POSTES: readonly { cle: keyof FluxTresorerie; libelle: string; signe: 1 | -1 }[] = [
  { cle: "encaissements", libelle: "Encaissé (comptoir et tiers payant)", signe: 1 },
  { cle: "fournisseurs", libelle: "Fournisseurs réglés", signe: -1 },
  { cle: "emprunt", libelle: "Mensualité d'emprunt", signe: -1 },
  { cle: "charges", libelle: "Personnel, loyer, charges, TVA et impôts", signe: -1 },
];

/** Écart de trésorerie de la semaine, décomposé : chaque poste a sa barre, à l'échelle du plus gros (écritures de la semaine). */
function EcartTresorerie({ flux }: { flux: FluxTresorerie }) {
  const max = Math.max(...POSTES.map((p) => Math.abs(flux[p.cle])), 1);
  return (
    <div className="flex flex-col gap-3">
      <p className="text-body text-ink">
        Ta banque : {ecart(0, variationTresorerie(flux))} cette semaine. D&apos;où vient l&apos;écart :
      </p>
      <dl className="flex flex-col gap-3">
        {POSTES.filter((p) => flux[p.cle] !== 0).map((p) => (
          <div key={p.cle} className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <dt className={metaText}>{p.libelle}</dt>
              <dd className="shrink-0 whitespace-nowrap text-body tabular-nums text-ink">{ecart(0, p.signe * flux[p.cle])}</dd>
            </div>
            <div
              aria-hidden="true"
              className={`h-1.5 rounded-full ${p.signe > 0 ? "bg-[var(--accent-officine)]" : "bg-[var(--control-border)]"}`}
              style={{ width: `${Math.max(1, (Math.abs(flux[p.cle]) / max) * 100)}%` }}
            />
          </div>
        ))}
      </dl>
    </div>
  );
}

/** Mouvements de trésorerie de la semaine quand leur écart mérite une explication ; null sinon. */
function grosEcart({ fluxTresorerie: flux, etat }: PartieDetail): FluxTresorerie | null {
  return flux && Math.abs(variationTresorerie(flux)) >= (SEUIL_ECART_TRESORERIE * etat.profil.chiffreAffaires) / 52 ? flux : null;
}

/**
 * Sous l'objectif d'une mission : les seuls chiffres qui l'aident, d'où vient un gros écart en banque, et une courbe.
 * Avant la première semaine, les niveaux de départ (stock et banque) quand la mission les suit.
 */
function SemaineDeMission({ detail, chiffres, onExpliquer }: { detail: PartieDetail; chiffres: readonly ChiffreMission[]; onExpliquer: Expliquer }) {
  const { dernierRapport: rapport, etat, historique } = detail;
  const suitLaBanque = chiffres.includes("tresorerie") || chiffres.includes("joursDeStock");
  if (!rapport) {
    const depart: Partial<Record<CleIndicateur, string>> = {
      joursDeStock: `${etat.decisions.joursStockCible} jours`,
      tresorerie: eurosEntiers(etat.soldes["512"] ?? 0),
      remiseGeneriques: pourcentage(etat.decisions.remiseGeneriques),
    };
    const connus: CleIndicateur[] = suitLaBanque ? ["joursDeStock", "tresorerie"] : chiffres.includes("remiseGeneriques") ? ["remiseGeneriques"] : [];
    if (connus.length === 0) return null;
    return (
      <Panneau titre="Au départ">
        <Lignes className="mt-1">
          {connus.map((cle) => (
            <Chiffre
              key={cle}
              libelle={EN_CLAIR[cle].clair}
              exact={EN_CLAIR[cle].exact}
              valeur={depart[cle]!}
              cible={{ cle, valeur: depart[cle], precision: "Au départ de la mission" }}
              onExpliquer={onExpliquer}
            />
          ))}
        </Lignes>
      </Panneau>
    );
  }
  const precedente = historique.find((p) => p.semaine === detail.partie.semaine - 1);
  const depuis = (cle: "chiffreAffaires" | "margeBruteGlobale" | "tresorerie") => (precedente ? `${ecart(precedente[cle], rapport[cle])} en une semaine` : undefined);
  const valeurs: Partial<Record<CleIndicateur, { valeur: string; aide?: string; alerte?: boolean }>> = {
    chiffreAffaires: { valeur: eurosEntiers(rapport.chiffreAffaires), aide: depuis("chiffreAffaires") },
    margeBruteGlobale: { valeur: eurosEntiers(rapport.margeBruteGlobale), aide: depuis("margeBruteGlobale") },
    tresorerie: { valeur: eurosEntiers(rapport.tresorerie), aide: depuis("tresorerie"), alerte: rapport.tresorerie < 0 },
    joursDeStock: { valeur: `${Math.round(rapport.joursDeStock)} jours`, aide: `Visé : ${etat.decisions.joursStockCible} jours` },
    tauxDeService: { valeur: pourcentage(rapport.tauxDeService) },
    remiseGeneriques: { valeur: pourcentage(etat.decisions.remiseGeneriques), aide: "Moyenne de tes trois laboratoires" },
  };
  // Le stock et le découvert se lisent déjà dans les chiffres et l'objectif : seules les autres alertes sont dites.
  const alertes = rapport.alertes.filter((a) => !/^(Stock|Découvert)/.test(a));
  const flux = suitLaBanque ? grosEcart(detail) : null;
  return (
    <>
      <Panneau titre={`Semaine ${detail.partie.semaine}`}>
        <Lignes className="mt-1">
          {chiffres.map((cle) =>
            cle === "creancesTiersPayant" ? (
              <ChiffreAEncaisser key={cle} montant={rapport.creancesTiersPayant} bloque={tiersPayantBloque(etat)} onExpliquer={onExpliquer} />
            ) : valeurs[cle] ? (
              <ChiffreDuJeu key={cle} cle={cle} {...valeurs[cle]} onExpliquer={onExpliquer} />
            ) : null,
          )}
        </Lignes>
      </Panneau>
      {flux || alertes.length > 0 ? (
        <Section titre="Ce qui a changé" filet={false}>
          {flux ? <EcartTresorerie flux={flux} /> : null}
          {alertes.map((alerte) => (
            <p key={alerte} className="text-body text-ink">
              {alerte}
            </p>
          ))}
        </Section>
      ) : null}
      {historique.length >= 2 ? (
        <Section titre={suitLaBanque ? "Argent en banque" : "Marge par semaine"}>
          <Sparkline
            valeurs={historique.map((p) => (suitLaBanque ? p.tresorerie : p.margeBruteGlobale))}
            dates={historique.map((p) => p.debut)}
            formater={eurosEntiers}
            ariaLabel={suitLaBanque ? "Évolution de la trésorerie" : "Évolution de la marge brute globale"}
          />
        </Section>
      ) : null}
    </>
  );
}

/** EBE de l'exercice, lu dans la comptabilité : la requête ne part qu'à l'ouverture de la section. */
function ChiffreEbe({ detail, onExpliquer }: { detail: PartieDetail; onExpliquer: Expliquer }) {
  const compta = useQuery(requeteCompta(detail.partie.id, detail.partie.semaine));
  const valeur = compta.data ? eurosEntiers(compta.data.compteDeResultat.ebe) : compta.isError ? "Indisponible" : "Calcul…";
  return <ChiffreDuJeu cle="ebe" valeur={valeur} aide="Depuis le début de l'exercice" onExpliquer={onExpliquer} />;
}

/**
 * « Ma semaine » : ce qui compte (une phrase, un bouton), trois chiffres clés, ce qui a changé. Le reste est replié.
 * Chaque chiffre se touche pour ouvrir son explication.
 */
export function MaSemaine({
  detail,
  onExpliquer,
  onDecider,
  objectif,
  chiffres,
  periodeJouee,
  onAnnulerPeriode,
  occupe,
}: {
  detail: PartieDetail;
  onExpliquer: Expliquer;
  /** Mène à l'endroit de « Décider » où agir. */
  onDecider: (vers: CibleDecision) => void;
  /** Objectif d'une mission guidée, en tête d'écran. Rien n'est affiché sans lui. */
  objectif?: ReactNode;
  /** Mission guidée : ces chiffres seulement. L'objectif remplace « Ce qui compte », le secondaire disparaît. */
  chiffres?: readonly ChiffreMission[];
  periodeJouee?: PeriodeJouee;
  onAnnulerPeriode?: (semaine: number) => unknown;
  occupe?: boolean;
}) {
  const rapport = detail.dernierRapport;
  if (chiffres) {
    return (
      <div className={RYTHME_ONGLET}>
        {objectif}
        <SemaineDeMission detail={detail} chiffres={chiffres} onExpliquer={onExpliquer} />
      </div>
    );
  }
  if (!rapport) {
    return (
      <div className={RYTHME_ONGLET}>
        {objectif}
        <Depart detail={detail} onExpliquer={onExpliquer} onDecider={onDecider} />
      </div>
    );
  }

  // Semaine précédente : de quoi dire si les chiffres ont bougé.
  const precedente = detail.historique.find((p) => p.semaine === detail.partie.semaine - 1);
  // Première semaine : pas de semaine précédente, mais la trésorerie de la reprise est connue.
  const ouverture = detail.partie.semaine === 1 && detail.tresorerieOuverture != null ? detail.tresorerieOuverture : null;
  const partMarge = rapport.chiffreAffaires > 0 ? rapport.margeBruteGlobale / rapport.chiffreAffaires : 0;

  // Une réforme a son propre paragraphe, et la priorité dit déjà son alerte : « Ce qui a changé » ne les répète pas.
  const titresReformes = new Set(rapport.reformes.map((r) => r.titre));
  const alertes = rapport.alertes.filter((a) => {
    const reforme = /^Réforme en vigueur : (.*)\.$/.exec(a);
    return !(reforme && titresReformes.has(reforme[1])) && !alerteDejaDite(detail, a);
  });
  const ecartAExpliquer = grosEcart(detail);
  const debrief = debriefHebdomadaire({ rapport, etat: detail.etat, historique: detail.historique });
  // Le plus gros mouvement, sauf quand c'est la trésorerie et que son détail est déjà affiché.
  const mouvement = debrief.mouvement && !(ecartAExpliquer && debrief.mouvement.cle === "tresorerie") ? debrief.phrases[1] : null;
  const rien = !ecartAExpliquer && !mouvement && alertes.length === 0 && rapport.reformes.length === 0;
  const jours = Math.round(rapport.joursDeStock);

  return (
    <div className={RYTHME_ONGLET}>
      {objectif}
      {periodeJouee ? (
        <ResumePeriode key={periodeJouee.depuis} detail={detail} periode={periodeJouee} onAnnuler={onAnnulerPeriode} occupe={occupe} />
      ) : null}
      <CeQuiCompte detail={detail} onDecider={onDecider} />

      <Panneau titre={`Semaine du ${dateCourte(rapport.debut)} au ${dateCourte(rapport.fin)}`}>
        <p className={metaText}>
          {rapport.joursOuvres} jours d&apos;ouverture{precedente ? " · écarts avec la semaine précédente" : ""}
        </p>
        <Lignes className="mt-1">
          <ChiffreDuJeu
            grand
            cle="chiffreAffaires"
            valeur={eurosEntiers(rapport.chiffreAffaires)}
            aide={precedente ? ecart(precedente.chiffreAffaires, rapport.chiffreAffaires) : undefined}
            onExpliquer={onExpliquer}
          />
          <ChiffreDuJeu
            grand
            cle="margeBruteGlobale"
            valeur={eurosEntiers(rapport.margeBruteGlobale)}
            aide={`${pourcentage(partMarge)} des ventes${precedente ? ` · ${ecart(precedente.margeBruteGlobale, rapport.margeBruteGlobale)}` : ""}`}
            onExpliquer={onExpliquer}
          />
          <ChiffreDuJeu
            grand
            cle="tresorerie"
            valeur={eurosEntiers(rapport.tresorerie)}
            alerte={rapport.tresorerie < 0}
            aide={precedente ? ecart(precedente.tresorerie, rapport.tresorerie) : ouverture !== null ? `${ecart(ouverture, rapport.tresorerie)} depuis la reprise` : undefined}
            onExpliquer={onExpliquer}
          />
        </Lignes>
      </Panneau>

      <Section titre="Ce qui a changé" filet={false}>
        {ecartAExpliquer ? <EcartTresorerie flux={ecartAExpliquer} /> : null}
        {alertes.map((alerte) => (
          <p key={alerte} className="text-body text-ink">
            {alerte}
          </p>
        ))}
        {rapport.reformes.map((reforme) => (
          <div key={reforme.id} className="flex flex-col gap-1">
            <h3 className="text-label font-semibold text-ink">{reforme.titre}</h3>
            <p className="text-body text-ink-2">{reforme.resume}</p>
          </div>
        ))}
        {mouvement ? <p className="text-body text-ink-2">{insecables(mouvement)}</p> : null}
        {detail.fluxTresorerieIndisponible ? (
          <p className={metaText}>Le détail de la trésorerie n&apos;a pas pu être chargé : recharge la page pour savoir d&apos;où vient son écart.</p>
        ) : rien ? (
          <p className={metaText}>Rien à signaler cette semaine.</p>
        ) : null}
      </Section>

      <div className="flex flex-col border-b border-line">
        <Repli titre={detail.historique.length >= 2 ? `Sur les ${detail.historique.length} dernières semaines` : "Évolution"} ouvertAuDepart>
          <div className="flex flex-col gap-1.5">
            <h3 className="text-label font-semibold text-ink">Ventes par semaine</h3>
            <Sparkline
              valeurs={detail.historique.map((p) => p.chiffreAffaires)}
              dates={detail.historique.map((p) => p.debut)}
              formater={eurosEntiers}
              ariaLabel="Évolution du chiffre d'affaires hebdomadaire"
            />
          </div>
          <div className="flex flex-col gap-1.5 pt-2">
            <h3 className="text-label font-semibold text-ink">Argent en banque</h3>
            <Sparkline
              valeurs={detail.historique.map((p) => p.tresorerie)}
              dates={detail.historique.map((p) => p.debut)}
              formater={eurosEntiers}
              ariaLabel="Évolution de la trésorerie"
            />
          </div>
        </Repli>

        <Repli titre="Les autres chiffres" resume={`Stock ${jours} jours · ${insecables(pourcentage(rapport.tauxDeService))} des demandes servies`}>
          <Lignes>
            <ChiffreDuJeu cle="joursDeStock" valeur={`${jours} jours`} aide={`Visé : ${detail.etat.decisions.joursStockCible} jours`} onExpliquer={onExpliquer} />
            <ChiffreDuJeu cle="tauxDeService" valeur={pourcentage(rapport.tauxDeService)} onExpliquer={onExpliquer} />
            <ChiffreAEncaisser montant={rapport.creancesTiersPayant} onExpliquer={onExpliquer} />
            <Chiffre
              libelle="Ce que tu dois encore"
              exact="à payer aux fournisseurs"
              valeur={eurosEntiers(rapport.dettesFournisseurs)}
              cible={{
                termeId: "bfr",
                libelle: "Ce que tu dois encore",
                exact: "à payer aux fournisseurs",
                valeur: eurosEntiers(rapport.dettesFournisseurs),
                texte: "Les livraisons déjà reçues et pas encore réglées. Ce délai allège le besoin en fonds de roulement.",
                notions: ["tiers-payant", "fonds-de-roulement"],
              }}
              onExpliquer={onExpliquer}
            />
            <ChiffreDuJeu cle="remiseGeneriques" valeur={pourcentage(detail.etat.decisions.remiseGeneriques)} onExpliquer={onExpliquer} />
            <ChiffreEbe detail={detail} onExpliquer={onExpliquer} />
          </Lignes>
        </Repli>

        <Repli titre="Ventes de la semaine" resume={`${Math.round(rapport.boites).toLocaleString("fr-FR")} boîtes · ${Math.round(rapport.ordonnances).toLocaleString("fr-FR")} ordonnances`}>
          {/* Profil fixe par jour dans le moteur : une phrase les semaines ordinaires, des barres seulement quand la semaine s'en écarte. */}
          <VentesParJour jours={rapport.parJour} />
          <p className={metaText}>
            {Math.round(rapport.boites).toLocaleString("fr-FR")} boîtes remboursables dispensées, environ {Math.round(rapport.ordonnances).toLocaleString("fr-FR")} ordonnances.
          </p>
        </Repli>

        <Repli titre="Le débrief complet" resume="La semaine racontée, avec un conseil">
          {debrief.phrases.map((phrase) => (
            <p key={phrase} className="text-body text-ink-2">
              {insecables(phrase)}
            </p>
          ))}
        </Repli>
      </div>
    </div>
  );
}
