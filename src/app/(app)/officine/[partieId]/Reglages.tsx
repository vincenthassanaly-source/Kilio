"use client";

import { useEffect, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { changerDecisions } from "@/app/actions/officine";
import { CheckIcon, InfoIcon } from "@/components/icons";
import { runAction } from "@/lib/actions/runAction";
import type { Centimes } from "@/lib/officine/argent";
import type { PartieDetail } from "@/lib/officine/dto";
import { effetDUnReglage, HORIZON_EFFET_SEMAINES, type Bilan, type PositionPartie } from "@/lib/officine/effets";
import { eurosEntiers, pourcentage } from "@/lib/officine/format";
import { LIMITES_DECISIONS, type Decisions, type EtatOfficine } from "@/lib/officine/moteur/etat";
import { engagementTenu, LABORATOIRES, remiseApresSanction, TOLERANCE_ENGAGEMENT } from "@/lib/officine/moteur/fournisseurs";
import { HYPOTHESES_MOTEUR } from "@/lib/officine/pedagogie/glossaire";
import { REFERENCE_CGP } from "@/lib/officine/scenarios/cgp";
import { queryKeys } from "@/lib/query/keys";
import { Curseur } from "../Curseur";
import { metaText, textButton } from "@/lib/ui";
import { Panneau } from "../editorial";
import { BarreEcart } from "./BarreEcart";
import type { Expliquer } from "./FeuilleExplication";

// La remise sur les génériques se négocie avec les laboratoires, plus bas : elle n'est pas réglable ici.
type Cle = Exclude<keyof Decisions, "remiseGeneriques">;

/** Repère sous la piste d'un curseur (borne, moyenne du secteur, valeur de départ, engagement). */
type Repere = { valeur: number; libelle: string };

/** Un effet estimé : son nom sur l'écran, la fin de sa phrase, et son montant. */
type Effet = { nom: string; quoi: string; montant: Centimes };

type Reglage = {
  cle: Cle;
  titre: string;
  /** Une ligne sous le titre : ce que règle ce curseur. */
  sousTitre: string;
  /** Explication complète, lue dans la feuille. */
  aide: string;
  /** Notion du glossaire à laquelle rattacher la feuille, et notions voisines. */
  termeId?: string;
  notions: readonly string[];
  pas: number;
  /** Valeur affichée à côté du titre (courte). */
  affichage: (valeur: number) => string;
  /** Valeur lue par un lecteur d'écran (`aria-valuetext`). */
  lu: (valeur: number) => string;
  /** Libellé court d'une valeur sur la graduation. */
  graduation: (valeur: number) => string;
  /** Point de comparaison de l'effet estimé (marqué sur la piste quand il a un libellé). */
  reference: Repere;
  /** Repère du secteur, marqué sur la piste quand une mission compare au réglage de départ. */
  secteur?: Repere;
  /** Effets estimés par rapport à la référence. */
  effets: (e: Bilan) => Effet[];
  auNiveauDeLaReference: string;
  parRapportA: string;
};

const MOINS = "−";
const INSECABLE = "\u00a0";
const ecartPrix = (v: number) => Math.round((v - 1) * 100);
const signe = (n: number) => (n > 0 ? "+" : n < 0 ? MOINS : "");
const SEUIL_RUPTURE = HYPOTHESES_MOTEUR.tauxDeService.seuilJours;
const points = (part: number) => Math.round(part * 100);

/** À la centaine d'euros près : l'estimation n'a pas plus de précision. */
const arrondir = (centimes: Centimes): Centimes => Math.round(centimes / 10000) * 10000;

const REGLAGES: Reglage[] = [
  {
    cle: "joursStockCible",
    titre: "Stock visé",
    sousTitre: "Plus de stock : moins de ventes perdues, mais moins d'argent en banque.",
    aide: `Le stock que tu veux garder, en jours d'achats (le coût d'achat des ventes). Plus de stock, c'est moins de ruptures (sous ${SEUIL_RUPTURE} jours, des ventes se perdent) mais de la trésorerie immobilisée. Moyenne du secteur (CGP) : ${REFERENCE_CGP.joursDeStock} jours d'achats.`,
    termeId: "rotation-jours-de-stock",
    notions: ["taux-de-service", "bfr"],
    pas: 1,
    affichage: (v) => `${Math.round(v)} jours`,
    lu: (v) => `${Math.round(v)} jours`,
    graduation: (v) => `${Math.round(v)} j`,
    reference: { valeur: REFERENCE_CGP.joursDeStock, libelle: `secteur ${REFERENCE_CGP.joursDeStock} j` },
    effets: (e) => [
      { nom: "Stock", quoi: "de stock", montant: e.stock },
      { nom: "Banque", quoi: "de trésorerie", montant: e.tresorerie },
      { nom: "Ventes", quoi: "de ventes", montant: e.chiffreAffaires },
    ],
    auNiveauDeLaReference: "Au niveau de la moyenne du secteur.",
    parRapportA: "par rapport à la moyenne du secteur",
  },
  {
    cle: "coefficientPrixNonRemboursable",
    titre: "Prix de la vente libre",
    sousTitre: "Plus cher : plus de marge par boîte, mais moins de boîtes vendues.",
    aide: "Les médicaments non remboursables et la parapharmacie sont à prix libre. Monter rapporte plus par boîte, mais des clients partent. Au-delà d'un certain prix, ceux qui partent coûtent plus que ce que rapporte la hausse : c'est une hypothèse du jeu. Les prix des médicaments remboursables, eux, sont fixés par l'État.",
    notions: ["mbg", "mdl"],
    pas: 0.01,
    affichage: (v) => (ecartPrix(v) === 0 ? "prix de référence" : `${signe(ecartPrix(v))}${Math.abs(ecartPrix(v))}${INSECABLE}%`),
    lu: (v) => (ecartPrix(v) === 0 ? "prix de référence" : `${signe(ecartPrix(v))}${Math.abs(ecartPrix(v))} % par rapport au prix de référence`),
    graduation: (v) => `${signe(ecartPrix(v))}${Math.abs(ecartPrix(v))}${INSECABLE}%`,
    reference: { valeur: 1, libelle: "référence" },
    effets: (e) => [
      { nom: "Marge", quoi: "de marge", montant: e.marge },
      { nom: "Ventes", quoi: "de chiffre d'affaires", montant: e.chiffreAffaires },
    ],
    auNiveauDeLaReference: "Au prix de référence.",
    parRapportA: "par rapport au prix de référence",
  },
  {
    cle: "partDirectGeneriques",
    titre: "Génériques achetés en direct",
    sousTitre: "Au laboratoire plutôt qu'au grossiste : tu gardes sa marge.",
    aide: "L'achat direct au laboratoire garde la marge du grossiste, mais exige des engagements de volume.",
    termeId: "achat-direct",
    notions: ["grossiste-repartiteur", "engagement-volume", "remise-generiques"],
    pas: 0.05,
    affichage: (v) => pourcentage(v, 0),
    lu: (v) => pourcentage(v, 0),
    graduation: (v) => pourcentage(v, 0),
    reference: { valeur: 0, libelle: "" },
    effets: (e) => [{ nom: "Marge", quoi: "de marge", montant: e.marge }],
    auNiveauDeLaReference: "Tout passe par le grossiste, qui garde sa marge.",
    parRapportA: "par rapport à tout acheter au grossiste",
  },
];

/** En mission, on compare au réglage trouvé en arrivant : la question est « qu'est-ce que je change ? », pas « où est le secteur ? ». */
const compareAuDepart = (reglage: Reglage, depart: Decisions): Reglage => ({
  ...reglage,
  secteur: reglage.reference,
  reference: { valeur: depart[reglage.cle], libelle: "" },
  auNiveauDeLaReference: "Comme au départ de la mission.",
  parRapportA: "par rapport au départ",
});

const effetsDe = (reglage: Reglage, position: PositionPartie, etat: EtatOfficine, decisions: Decisions): Effet[] =>
  Math.abs(decisions[reglage.cle] - reglage.reference.valeur) < 1e-9
    ? []
    : reglage
        .effets(effetDUnReglage(position, etat, decisions, reglage.cle, reglage.reference.valeur))
        .map((e) => ({ ...e, montant: arrondir(e.montant) }))
        .filter((e) => e.montant !== 0);

/** Plus gros effet possible aux deux bouts du curseur : l'échelle des barres reste fixe, elles grandissent avec le geste. */
const echelleDe = (reglage: Reglage, position: PositionPartie, etat: EtatOfficine): number => {
  const { min, max } = LIMITES_DECISIONS[reglage.cle];
  const montants = [min, max].flatMap((v) => effetsDe(reglage, position, etat, { ...etat.decisions, [reglage.cle]: v }).map((e) => Math.abs(e.montant)));
  return Math.max(...montants, 1);
};

/**
 * Effet estimé d'un choix, calculé par le moteur et mis à jour pendant le geste : une barre par grandeur, à droite du trait
 * si elle monte, à gauche si elle baisse. Un lecteur d'écran lit la phrase, rattachée au curseur.
 */
function EffetEstime({ id, reglage, valeur, effets, echelle }: { id: string; reglage: Reglage; valeur: number; effets: readonly Effet[]; echelle: number }) {
  const auRepere = Math.abs(valeur - reglage.reference.valeur) < 1e-9;
  if (auRepere || effets.length === 0) {
    return (
      <p id={id} className={metaText}>
        {auRepere ? reglage.auNiveauDeLaReference : `Effet négligeable sur ${HORIZON_EFFET_SEMAINES} semaines.`}
      </p>
    );
  }
  const titre = `Sur ${HORIZON_EFFET_SEMAINES} semaines, ${reglage.parRapportA}`;
  return (
    <div className="flex flex-col gap-1.5">
      <p id={id} className="sr-only">
        {titre} : {effets.map((e) => `≈${INSECABLE}${eurosEntiers(Math.abs(e.montant))} ${e.quoi} en ${e.montant > 0 ? "plus" : "moins"}`).join(", ")}.
      </p>
      <div aria-hidden="true" className="flex flex-col gap-1.5" data-effet={reglage.cle}>
        <p className={metaText}>{titre}</p>
        {effets.map((e) => (
          <BarreEcart key={e.nom} nom={e.nom} montant={e.montant} echelle={echelle} />
        ))}
      </div>
    </div>
  );
}

// Largeur estimée d'un libellé de graduation, en % de la piste (≈ 6,5 px par caractère sur ≈ 280 px, la piste à 360 px d'écran).
const largeurLibelle = (texte: string) => (texte.length * 6.5 * 100) / 280;

/** Graduation sous la piste : un trait par repère, son libellé sur la première des deux lignes où il ne chevauche rien.
 * Décorative (`aria-hidden`) : la moyenne et les engagements sont redits dans l'aide, l'effet et l'avertissement. */
function Graduation({ min, max, reperes }: { min: number; max: number; reperes: Repere[] }) {
  const lignes: [number, number][][] = [[], []];
  const places = reperes.map((r) => {
    const p = ((r.valeur - min) / (max - min)) * 100;
    const l = largeurLibelle(r.libelle);
    // Bornes alignées sur les bords de la piste, autres repères centrés sur leur trait sans en déborder.
    const debut = p <= 0 ? 0 : p >= 100 ? 100 - l : Math.min(Math.max(p - l / 2, 0), 100 - l);
    const ligne = lignes.findIndex((occupes) => occupes.every(([a, b]) => debut + l + 1 < a || debut > b + 1));
    if (ligne >= 0) lignes[ligne].push([debut, debut + l]);
    return { ...r, p, debut, ligne };
  });
  return (
    // mx-2 : le pouce natif (16 px) ne va pas jusqu'aux bords de la piste.
    <div aria-hidden className="relative mx-2 -mt-2 h-10">
      {places.map((r) => (
        <span key={`trait-${r.valeur}`} className="absolute top-0 h-1.5 w-px bg-ink-3" style={{ left: `${r.p}%` }} />
      ))}
      {places.map((r) =>
        r.ligne < 0 ? null : (
          <span
            key={`libelle-${r.valeur}`}
            className="absolute whitespace-nowrap text-caption leading-4 text-ink-2"
            style={{ left: `${r.debut}%`, top: r.ligne === 0 ? 8 : 24 }}
          >
            {r.libelle}
          </span>
        ),
      )}
    </div>
  );
}

/** Une valeur courte (« 45 jours ») s'écrit en grand ; « prix de référence » reste à la taille d'un libellé. */
const ecrit = (valeur: string) => (valeur.length > 10 ? "text-label" : "text-heading");

/** Pause après le dernier geste sur un curseur avant d'enregistrer. */
export const DELAI_ENREGISTREMENT_MS = 500;

/** Les réglages remettent à l'écran de la partie une fonction (ou `null` au démontage) qui enregistre sur-le-champ un réglage en attente : elle est appelée avant de jouer une semaine. */
export type AvantJeu = (vider: (() => Promise<void>) | null) => void;

type Statut = "" | "enregistrement" | "enregistre" | "echec";

// File des écritures de réglages, partagée par toutes les montées de l'onglet : une écriture partie au démontage
// (changement d'onglet) passe toujours avant celle d'un geste fait au retour, jamais après.
let fileEcritures: Promise<unknown> = Promise.resolve();
let ecrituresEnFile = 0;
function ecrireDansLOrdre<T>(ecrire: () => Promise<T>): Promise<T> {
  ecrituresEnFile++;
  const ecriture = fileEcritures.then(ecrire, ecrire).finally(() => ecrituresEnFile--);
  fileEcritures = ecriture.catch(() => undefined);
  return ecriture;
}

/** Se résout quand toutes les écritures de réglages déjà parties sont terminées. L'écran de la partie l'attend avant de
 * jouer (même si « Décider » vient d'être quitté) et avant de relire la partie (une relecture faite pendant une
 * écriture rendrait les anciennes valeurs). */
export function attendreEcritures(): Promise<unknown> {
  return fileEcritures;
}

/** Les trois choix de gestion, enregistrés automatiquement, avec leur effet estimé sous chaque curseur. */
export function Reglages({
  detail,
  enCours = false,
  avantJeu,
  leviers,
  departMission,
  onOuvrirLabos,
  onExpliquer,
}: {
  detail: PartieDetail;
  /** Réglages ouverts par la mission en cours ; tous sans elle. */
  leviers?: readonly string[];
  /** Réglages trouvés au début de la mission : les effets se comparent à eux. */
  departMission?: Decisions;
  enCours?: boolean;
  avantJeu?: AvantJeu;
  /** Fait défiler jusqu'aux laboratoires, plus bas sur le même écran. */
  onOuvrirLabos: () => void;
  onExpliquer: Expliquer;
}) {
  const { partie, etat } = detail;
  const ouverts = leviers ? REGLAGES.filter((r) => leviers.includes(r.cle)) : REGLAGES;
  const reglages = departMission ? ouverts.map((r) => compareAuDepart(r, departMission)) : ouverts;
  const queryClient = useQueryClient();
  const [valeurs, setValeurs] = useState<Decisions>(etat.decisions);
  // Valeurs à l'ouverture de l'onglet (repère « départ »), et valeurs au dernier relâchement : l'avertissement d'engagement,
  // annoncé, suit celles-ci et pas chaque cran du glissement. Les barres d'effet, elles, suivent le doigt.
  const [depart] = useState<Decisions>(etat.decisions);
  const [relachees, setRelachees] = useState<Decisions>(etat.decisions);
  const position: PositionPartie = { id: partie.id, semaine: partie.semaine, majLe: partie.majLe };
  const [effets, setEffets] = useState<Record<Cle, Effet[]>>(
    () => Object.fromEntries(reglages.map((r) => [r.cle, effetsDe(r, position, etat, etat.decisions)])) as Record<Cle, Effet[]>,
  );
  const [echelles] = useState<Record<Cle, number>>(
    () => Object.fromEntries(reglages.map((r) => [r.cle, echelleDe(r, position, etat)])) as Record<Cle, number>,
  );
  const [statuts, setStatuts] = useState<Partial<Record<Cle, Statut>>>({});

  // Effet en direct : un calcul au plus par image, pour le seul curseur touché, avec les valeurs du moment.
  const image = useRef<number | undefined>(undefined);
  useEffect(() => () => cancelAnimationFrame(image.current ?? 0), []);
  function estimerBientot(cle: Cle, decisions: Decisions) {
    cancelAnimationFrame(image.current ?? 0);
    image.current = requestAnimationFrame(() => {
      const reglage = reglages.find((r) => r.cle === cle)!;
      setEffets((e) => ({ ...e, [cle]: effetsDe(reglage, position, etat, decisions) }));
    });
  }

  // Enregistrement automatique : les valeurs les plus récentes vivent dans une ref (lue par le minuteur et le démontage).
  const dernieres = useRef<Decisions>(etat.decisions);
  const enAttente = useRef(false);
  // Curseurs touchés depuis le dernier enregistrement réussi : leur statut s'affiche à côté d'eux.
  const clesTouchees = useRef(new Set<Cle>());
  const minuteur = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const invalider = () => queryClient.invalidateQueries({ queryKey: queryKeys.officine });
  const marquer = (cles: Cle[], statut: Statut) => {
    if (cles.length > 0) setStatuts((s) => ({ ...s, ...Object.fromEntries(cles.map((c) => [c, statut])) }));
  };

  /** Envoie des réglages : le cache les reçoit tout de suite (un retour sur l'onglet les affiche, le geste suivant ne réécrit
   * pas les anciens), puis l'écriture passe dans la file. La dernière de la file lance une relecture de la partie, sans
   * l'attendre (jouer ne la paie pas) : cette relecture attend elle-même la file vide (`attendreEcritures`). */
  function envoyer(decisions: Decisions) {
    const cle = queryKeys.officinePartie(partie.id);
    void queryClient.cancelQueries({ queryKey: cle });
    queryClient.setQueryData<PartieDetail>(cle, (d) => d && { ...d, etat: { ...d.etat, decisions } });
    return ecrireDansLOrdre(async () => {
      const resultat = await runAction(() => changerDecisions(partie.id, decisions));
      if (ecrituresEnFile === 1) void invalider();
      return resultat;
    });
  }

  async function enregistrer() {
    clearTimeout(minuteur.current);
    if (!enAttente.current) return;
    enAttente.current = false;
    const cles = [...clesTouchees.current];
    const envoyees = dernieres.current;
    // Relâché ou au repos : avertissement d'engagement.
    setRelachees(envoyees);
    marquer(cles, "enregistrement");
    const resultat = await envoyer(envoyees);
    // Un geste fait depuis est parti (ou partira) avec toutes les valeurs : c'est son résultat qui compte.
    if (dernieres.current !== envoyees) return;
    if (resultat.ok) {
      if (ecrituresEnFile === 0) {
        clesTouchees.current.clear();
        marquer(cles, "enregistre");
      }
    } else {
      // Renvoyé au prochain geste, au démontage, avant de jouer, ou par « Réessayer » ; l'échec reste affiché d'ici là.
      enAttente.current = true;
      marquer(cles, "echec");
    }
  }
  const enregistrerRef = useRef(enregistrer);
  useEffect(() => {
    enregistrerRef.current = enregistrer;
  });

  function changer(cle: Cle, valeur: number) {
    const suivantes = { ...dernieres.current, [cle]: valeur };
    dernieres.current = suivantes;
    setValeurs(suivantes);
    enAttente.current = true;
    clesTouchees.current.add(cle);
    setStatuts((s) => ({ ...s, [cle]: "" }));
    estimerBientot(cle, suivantes);
    clearTimeout(minuteur.current);
    minuteur.current = setTimeout(() => void enregistrerRef.current(), DELAI_ENREGISTREMENT_MS);
  }

  // État au moment où le doigt se pose sur un curseur : ce qu'un défilement doit laisser intact.
  const avantGeste = useRef({ enAttente: false, touchee: false });

  /** Le geste sur un curseur était un défilement : la valeur d'avant revient, sans enregistrement s'il n'y en avait aucun à faire. */
  function annuler(cle: Cle, avant: number) {
    if (dernieres.current[cle] === avant) return;
    // Doigt resté posé plus longtemps que la pause : la valeur du toucher est déjà partie, on renvoie celle d'avant.
    if (!enAttente.current) return changer(cle, avant);
    const suivantes = { ...dernieres.current, [cle]: avant };
    dernieres.current = suivantes;
    setValeurs(suivantes);
    estimerBientot(cle, suivantes);
    if (!avantGeste.current.touchee) clesTouchees.current.delete(cle);
    if (!avantGeste.current.enAttente) {
      clearTimeout(minuteur.current);
      enAttente.current = false;
    }
  }

  // L'écran de la partie nous appelle avant de jouer : la semaine ne part jamais avec d'anciennes valeurs.
  useEffect(() => {
    if (!avantJeu) return;
    avantJeu(() => enregistrerRef.current());
    return () => avantJeu(null);
  }, [avantJeu]);

  // Démontage (changement d'onglet ou de semaine) : un réglage en attente n'est jamais perdu.
  // Page masquée ou quittée (rechargement, fermeture, autre application) : on n'attend pas la fin de la pause.
  // Limite connue : une action serveur est un `fetch` sans `keepalive`. Lancée pendant `pagehide` (rechargement, fermeture),
  // le navigateur peut l'annuler avant qu'elle parte, et le réglage est alors perdu. Le cas courant est couvert en amont :
  // le réglage part dès que le curseur est relâché (doigt, souris, touche) ; seul un geste de moins d'un instant suivi
  // d'un rechargement immédiat reste exposé. `visibilitychange` (passage à une autre application) n'a pas cette limite.
  useEffect(() => {
    const vider = () => void enregistrerRef.current();
    const siMasquee = () => {
      if (document.visibilityState === "hidden") vider();
    };
    document.addEventListener("visibilitychange", siMasquee);
    window.addEventListener("pagehide", vider);
    return () => {
      document.removeEventListener("visibilitychange", siMasquee);
      window.removeEventListener("pagehide", vider);
      vider();
    };
  }, []);

  // Engagements de volume pris chez les laboratoires (plus bas) : même test que le bilan annuel (`engagementTenu`).
  const engagements = LABORATOIRES.map((labo) => ({ labo, f: etat.fournisseurs[labo.id] })).filter((e) => (e.f?.engagement ?? 0) > 0);
  const partRelachee = relachees.partDirectGeneriques;
  const intenables = engagements.filter((e) => !engagementTenu(partRelachee, e.f.engagement));
  const sousEngagement = engagements.filter((e) => partRelachee < e.f.engagement && engagementTenu(partRelachee, e.f.engagement));

  function reperesDe(reglage: Reglage): Repere[] {
    const { min, max } = LIMITES_DECISIONS[reglage.cle];
    const reperes: Repere[] = [];
    const ajouter = (r: Repere) => {
      if (r.libelle && !reperes.some((x) => Math.abs(x.valeur - r.valeur) < 1e-9)) reperes.push(r);
    };
    // Par ordre d'importance : la ligne de libellés va au premier servi.
    ajouter(reglage.secteur ?? reglage.reference);
    if (reglage.cle === "partDirectGeneriques") for (const e of engagements) ajouter({ valeur: e.f.engagement, libelle: `engagé : ${pourcentage(e.f.engagement, 0)}` });
    const initial = (departMission ?? depart)[reglage.cle];
    ajouter({ valeur: initial, libelle: `départ ${reglage.graduation(initial)}` });
    ajouter({ valeur: min, libelle: reglage.graduation(min) });
    ajouter({ valeur: max, libelle: reglage.graduation(max) });
    return reperes;
  }

  return (
    <Panneau titre="Tes choix" className="gap-6">
      {reglages.map((reglage) => {
        const { min, max } = LIMITES_DECISIONS[reglage.cle];
        const id = `reglage-${reglage.cle}`;
        const statut = statuts[reglage.cle] ?? "";
        const direct = reglage.cle === "partDirectGeneriques";
        const avertir = direct && intenables.length > 0;
        return (
          <div key={reglage.cle} role="group" aria-labelledby={`${id}-titre`} className="flex scroll-mt-[calc(env(safe-area-inset-top)+5rem)] flex-col gap-1.5">
            <div className="flex items-center justify-between gap-2">
              <div className="flex min-w-0 items-center">
                <label id={`${id}-titre`} htmlFor={id} className="min-w-0 text-body font-semibold text-ink">
                  {reglage.titre}
                </label>
                <button
                  type="button"
                  aria-label={`Expliquer : ${reglage.titre}`}
                  className="-my-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-full text-ink-3 transition-colors hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal"
                  onClick={() =>
                    onExpliquer({
                      termeId: reglage.termeId,
                      libelle: reglage.titre,
                      valeur: reglage.affichage(valeurs[reglage.cle]),
                      texte: reglage.aide,
                      notions: reglage.notions,
                    })
                  }
                >
                  <InfoIcon size={18} />
                </button>
              </div>
              <span className="flex shrink-0 items-baseline gap-2">
                {/* Statut propre au curseur, à côté de sa valeur : visible là où l'on vient d'agir. */}
                <span role="status" className={`text-caption ${statut === "echec" ? "font-medium text-alert" : "text-ink-2"}`}>
                  {statut === "enregistrement" ? (
                    // Trois points à l'écran : le mot entier écrasait le titre à côté de « prix de référence ».
                    <>
                      <span aria-hidden="true">…</span>
                      <span className="sr-only">Enregistrement…</span>
                    </>
                  ) : statut === "enregistre" ? (
                    <>
                      <CheckIcon size={14} className="self-center" />
                      <span className="sr-only">Enregistré.</span>
                    </>
                  ) : statut === "echec" ? (
                    "Non enregistré"
                  ) : null}
                </span>
                <span className={`whitespace-nowrap font-display font-semibold tabular-nums text-ink ${ecrit(reglage.affichage(valeurs[reglage.cle]))}`}>
                  {reglage.affichage(valeurs[reglage.cle])}
                </span>
              </span>
            </div>
            <p id={`${id}-aide`} className={metaText}>
              {reglage.sousTitre}
            </p>
            <Curseur
              id={id}
              min={min}
              max={max}
              step={reglage.pas}
              value={valeurs[reglage.cle]}
              disabled={enCours}
              aria-valuetext={reglage.lu(valeurs[reglage.cle])}
              aria-describedby={`${id}-effet${avertir ? ` ${id}-alerte` : ""} ${id}-aide`}
              onValeur={(v) => changer(reglage.cle, v)}
              onDebut={() => (avantGeste.current = { enAttente: enAttente.current, touchee: clesTouchees.current.has(reglage.cle) })}
              onAnnule={(avant) => annuler(reglage.cle, avant)}
              // Curseur relâché (doigt, souris ou touche) : enregistré aussitôt, sans attendre la pause.
              onPointerUp={() => void enregistrer()}
              onKeyUp={() => void enregistrer()}
              onBlur={() => void enregistrer()}
              className="rounded-xl"
            />
            <Graduation min={min} max={max} reperes={reperesDe(reglage)} />
            {statut === "echec" ? (
              <div className="flex flex-col items-start">
                <p className="text-small text-alert">Ce réglage n&apos;est pas enregistré : il sera renvoyé à ton prochain geste ou avant de jouer.</p>
                <button type="button" className={textButton} onClick={() => void enregistrer()}>
                  Réessayer
                </button>
              </div>
            ) : null}
            <EffetEstime id={`${id}-effet`} reglage={reglage} valeur={valeurs[reglage.cle]} effets={effets[reglage.cle]} echelle={echelles[reglage.cle]} />
            {avertir ? (
              // Texte calculé au relâchement : il ne change pas à chaque cran, le lecteur d'écran ne l'annonce qu'une fois.
              <div id={`${id}-alerte`} role="alert" className="flex flex-col items-start text-small text-warning">
                {intenables.map(({ labo, f }) => (
                  <p key={labo.id}>
                    Tu as promis {pourcentage(f.engagement, 0)} en direct chez {labo.nom} : à {pourcentage(partRelachee, 0)}, tu es{" "}
                    {points(f.engagement - partRelachee)} points en dessous, au-delà de la tolérance de {points(TOLERANCE_ENGAGEMENT)} points. Au bilan
                    annuel, tu perdras le palier : remise ramenée à{" "}
                    {pourcentage(remiseApresSanction(labo.id, f.relation, f.remise, partRelachee, partie.dateJeu))} (−
                    {points(f.remise - remiseApresSanction(labo.id, f.relation, f.remise, partRelachee, partie.dateJeu))} points), relation −15, pas de
                    renégociation pendant 13 semaines. Chaque semaine jouée ainsi, la remise perçue en trop s&apos;ajoute à ce que le laboratoire te
                    refacturera.
                  </p>
                ))}
                <button type="button" className={textButton} onClick={onOuvrirLabos}>
                  Voir mes promesses aux labos
                </button>
              </div>
            ) : direct && sousEngagement.length > 0 ? (
              <p className={metaText}>
                Sous ton engagement chez {sousEngagement.map((e) => `${e.labo.nom} (${pourcentage(e.f.engagement, 0)})`).join(", ")}, mais dans la
                tolérance de {points(TOLERANCE_ENGAGEMENT)} points.
              </p>
            ) : null}
          </div>
        );
      })}
      <p className={metaText}>
        Enregistré tout seul, appliqué dès la prochaine semaine jouée. Effets estimés par le moteur du jeu, toutes choses égales par ailleurs.
      </p>
    </Panneau>
  );
}
