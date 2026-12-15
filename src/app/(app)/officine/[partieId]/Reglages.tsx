"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { changerDecisions, forkerPartie, renommerPartie, revenirSemaine, supprimerPartie } from "@/app/actions/officine";
import { CheckIcon } from "@/components/icons";
import { runAction } from "@/lib/actions/runAction";
import type { Centimes } from "@/lib/officine/argent";
import type { PartieDetail } from "@/lib/officine/dto";
import { effetDUnReglage, HORIZON_EFFET_SEMAINES, type Bilan, type PositionPartie } from "@/lib/officine/effets";
import { eurosEntiers, periodeDeJeu, pourcentage, retourVers } from "@/lib/officine/format";
import { amenerAuDessusDeLaBarre } from "../amenerAuDessusDeLaBarre";
import { LIMITES_DECISIONS, type Decisions, type EtatOfficine } from "@/lib/officine/moteur/etat";
import { engagementTenu, LABORATOIRES, remiseApresSanction, TOLERANCE_ENGAGEMENT } from "@/lib/officine/moteur/fournisseurs";
import { HYPOTHESES_MOTEUR } from "@/lib/officine/pedagogie/glossaire";
import { REFERENCE_CGP } from "@/lib/officine/scenarios/cgp";
import { queryKeys } from "@/lib/query/keys";
import { CompteurNom, compteurVisible, LONGUEUR_MAX_NOM } from "../CompteurNom";
import { Curseur } from "../Curseur";
import { dangerPleinButton, input, label, metaText, secondaryButton, textButton } from "@/lib/ui";
import { Panneau, RYTHME_ONGLET, Section } from "../editorial";

// La remise sur les génériques se négocie dans l'onglet Labos : elle n'est pas réglable ici.
type Cle = Exclude<keyof Decisions, "remiseGeneriques">;

/** Repère sous la piste d'un curseur (borne, moyenne du secteur, valeur de départ, engagement). */
type Repere = { valeur: number; libelle: string };

type Reglage = {
  cle: Cle;
  titre: string;
  aide: string;
  pas: number;
  /** Valeur affichée à côté du titre (courte). */
  affichage: (valeur: number) => string;
  /** Valeur lue par un lecteur d'écran (`aria-valuetext`). */
  lu: (valeur: number) => string;
  /** Libellé court d'une valeur sur la graduation. */
  graduation: (valeur: number) => string;
  /** Point de comparaison de l'effet estimé (marqué sur la piste quand il a un libellé). */
  reference: Repere;
  /** Effet estimé, en morceaux de phrase, par rapport à la référence. */
  effet: (e: Bilan) => string[];
  auNiveauDeLaReference: string;
  parRapportA: string;
};

const MOINS = "−";
const INSECABLE = " ";
const ecartPrix = (v: number) => Math.round((v - 1) * 100);
const signe = (n: number) => (n > 0 ? "+" : n < 0 ? MOINS : "");
const SEUIL_RUPTURE = HYPOTHESES_MOTEUR.tauxDeService.seuilJours;
const points = (part: number) => Math.round(part * 100);

/** « ≈ 6 400 € de stock en plus » ; rien sous 100 € (l'estimation n'a pas cette précision). */
function montant(centimes: Centimes, quoi: string): string[] {
  const arrondi = Math.round(centimes / 10000) * 10000;
  if (arrondi === 0) return [];
  return [`≈${INSECABLE}${eurosEntiers(Math.abs(arrondi))} ${quoi} en ${arrondi > 0 ? "plus" : "moins"}`];
}

const REGLAGES: Reglage[] = [
  {
    cle: "joursStockCible",
    titre: "Stock visé",
    aide: `En jours d'achats (le coût d'achat des ventes). Plus de stock, c'est moins de ruptures (sous ${SEUIL_RUPTURE} jours, des ventes se perdent) mais de la trésorerie immobilisée. Moyenne CGP : ${REFERENCE_CGP.joursDeStock} jours d'achats.`,
    pas: 1,
    affichage: (v) => `${Math.round(v)} jours`,
    lu: (v) => `${Math.round(v)} jours`,
    graduation: (v) => `${Math.round(v)} j`,
    reference: { valeur: REFERENCE_CGP.joursDeStock, libelle: `moyenne CGP ${REFERENCE_CGP.joursDeStock} j` },
    effet: (e) => [...montant(e.stock, "de stock"), ...montant(e.tresorerie, "de trésorerie"), ...montant(e.chiffreAffaires, "de ventes")],
    auNiveauDeLaReference: "Au niveau de la moyenne CGP.",
    parRapportA: "par rapport à la moyenne CGP",
  },
  {
    cle: "coefficientPrixNonRemboursable",
    titre: "Prix de la vente libre",
    aide: "Les médicaments non remboursables et la parapharmacie sont à prix libre : monter augmente la marge, mais fait baisser les volumes.",
    pas: 0.01,
    affichage: (v) => (ecartPrix(v) === 0 ? "prix de référence" : `${signe(ecartPrix(v))}${Math.abs(ecartPrix(v))}${INSECABLE}%`),
    lu: (v) => (ecartPrix(v) === 0 ? "prix de référence" : `${signe(ecartPrix(v))}${Math.abs(ecartPrix(v))} % par rapport au prix de référence`),
    graduation: (v) => `${signe(ecartPrix(v))}${Math.abs(ecartPrix(v))}${INSECABLE}%`,
    reference: { valeur: 1, libelle: "référence" },
    effet: (e) => [...montant(e.marge, "de marge"), ...montant(e.chiffreAffaires, "de chiffre d'affaires")],
    auNiveauDeLaReference: "Au prix de référence.",
    parRapportA: "par rapport au prix de référence",
  },
  {
    cle: "partDirectGeneriques",
    titre: "Génériques achetés en direct",
    aide: "L'achat direct au laboratoire garde la marge du grossiste, mais exige des engagements de volume.",
    pas: 0.05,
    affichage: (v) => pourcentage(v, 0),
    lu: (v) => pourcentage(v, 0),
    graduation: (v) => pourcentage(v, 0),
    reference: { valeur: 0, libelle: "" },
    effet: (e) => montant(e.marge, "de marge"),
    auNiveauDeLaReference: "Tout passe par le grossiste, qui garde sa marge.",
    parRapportA: "par rapport à tout acheter au grossiste",
  },
];

/** Phrase d'effet estimé, calculée par le moteur (voir `effetDUnReglage`). */
function phraseEffet(reglage: Reglage, position: PositionPartie, etat: EtatOfficine, decisions: Decisions): string {
  if (Math.abs(decisions[reglage.cle] - reglage.reference.valeur) < 1e-9) return reglage.auNiveauDeLaReference;
  const parties = reglage.effet(effetDUnReglage(position, etat, decisions, reglage.cle, reglage.reference.valeur));
  if (parties.length === 0) return `Effet négligeable sur ${HORIZON_EFFET_SEMAINES} semaines.`;
  return `Sur ${HORIZON_EFFET_SEMAINES} semaines, ${reglage.parRapportA} : ${parties.join(", ")}.`;
}

// Largeur estimée d'un libellé de graduation, en % de la piste (≈ 6,5 px par caractère sur ≈ 300 px).
const largeurLibelle = (texte: string) => (texte.length * 6.5 * 100) / 300;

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
 * jouer (même si l'onglet Réglages vient d'être quitté) et avant de relire la partie (une relecture faite pendant une
 * écriture rendrait les anciennes valeurs). */
export function attendreEcritures(): Promise<unknown> {
  return fileEcritures;
}

// Retour arrière réussi : l'onglet est remonté sur la semaine rétablie (clé de `PartieView`) ; la nouvelle montée l'annonce et y met le focus.
let retourEffectue: { partieId: string; semaine: number } | null = null;

type Focus = "annuler-retour" | "bouton-retour" | "annuler-suppression" | "bouton-suppression";

/** Bouton qui reste focalisable quand il est inactif (`aria-disabled`) : le clic est ignoré par son gestionnaire. */
const inactivable = "aria-disabled:opacity-60";

/** Réglages de gestion (enregistrés automatiquement) et gestion de la partie (nom, retour arrière, copie, suppression). */
export function Reglages({
  detail,
  enCours = false,
  avantJeu,
  onOuvrirLabos,
}: {
  detail: PartieDetail;
  enCours?: boolean;
  avantJeu?: AvantJeu;
  onOuvrirLabos?: () => void;
}) {
  const { partie, etat } = detail;
  const queryClient = useQueryClient();
  const router = useRouter();
  const [valeurs, setValeurs] = useState<Decisions>(etat.decisions);
  // Valeurs à l'ouverture de l'onglet (repère « départ »), et valeurs au dernier relâchement : l'effet chiffré et
  // l'avertissement d'engagement suivent celles-ci, pas chaque cran du glissement (calcul et annonces au repos).
  const [depart] = useState<Decisions>(etat.decisions);
  const [relachees, setRelachees] = useState<Decisions>(etat.decisions);
  const position: PositionPartie = { id: partie.id, semaine: partie.semaine, majLe: partie.majLe };
  const [effets, setEffets] = useState<Record<Cle, string>>(
    () => Object.fromEntries(REGLAGES.map((r) => [r.cle, phraseEffet(r, position, etat, etat.decisions)])) as Record<Cle, string>,
  );
  const [statuts, setStatuts] = useState<Partial<Record<Cle, Statut>>>({});
  const [occupe, setOccupe] = useState(false);
  const bloque = occupe || enCours;
  const [confirmerSuppression, setConfirmerSuppression] = useState(false);
  const [nom, setNom] = useState(partie.nom);
  const [cible, setCible] = useState(Math.max(0, partie.semaine - 4));
  const [confirmerRetour, setConfirmerRetour] = useState(false);
  const [annonceRetour] = useState(() =>
    retourEffectue?.partieId === partie.id && retourEffectue.semaine === partie.semaine ? `Partie ramenée ${retourVers(partie.semaine, true)}.` : "",
  );

  // Focus à poser après le prochain rendu (ouverture ou fermeture d'une confirmation).
  const focusApres = useRef<Focus | null>(null);
  const annulerRetour = useRef<HTMLButtonElement>(null);
  const boutonRetour = useRef<HTMLButtonElement>(null);
  const annulerSuppression = useRef<HTMLButtonElement>(null);
  const boutonSuppression = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!focusApres.current) return;
    const cibles = { "annuler-retour": annulerRetour, "bouton-retour": boutonRetour, "annuler-suppression": annulerSuppression, "bouton-suppression": boutonSuppression };
    const element = cibles[focusApres.current].current;
    element?.focus();
    // La confirmation s'ouvre sous la barre de jeu fixe : on l'amène entière à l'écran (sa marge basse vaut la barre).
    amenerAuDessusDeLaBarre(element?.closest("[data-confirmation]"));
    focusApres.current = null;
  });
  const annonceRef = useRef<HTMLParagraphElement>(null);
  useEffect(() => {
    if (!annonceRetour) return;
    retourEffectue = null;
    annonceRef.current?.focus();
  }, [annonceRetour]);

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
    // Relâché ou au repos : effet chiffré des seuls curseurs touchés, avertissement d'engagement.
    setRelachees(envoyees);
    setEffets((e) => ({ ...e, ...Object.fromEntries(cles.map((c) => [c, phraseEffet(REGLAGES.find((r) => r.cle === c)!, position, etat, envoyees)])) }));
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

  // Engagements de volume pris chez les laboratoires (onglet Labos) : même test que le bilan annuel (`engagementTenu`).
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
    ajouter(reglage.reference);
    if (reglage.cle === "partDirectGeneriques") for (const e of engagements) ajouter({ valeur: e.f.engagement, libelle: `engagé : ${pourcentage(e.f.engagement, 0)}` });
    ajouter({ valeur: depart[reglage.cle], libelle: `départ ${reglage.graduation(depart[reglage.cle])}` });
    ajouter({ valeur: min, libelle: reglage.graduation(min) });
    ajouter({ valeur: max, libelle: reglage.graduation(max) });
    return reperes;
  }

  const semainesEffacees = partie.semaine - cible;

  async function revenir() {
    if (bloque || cible < 0 || cible >= partie.semaine) return;
    // Ce réglage en attente porterait sur une semaine qui va être effacée.
    clearTimeout(minuteur.current);
    enAttente.current = false;
    setOccupe(true);
    // Dans la file : un réglage déjà parti s'écrit avant le retour arrière, jamais sur la semaine rétablie.
    const resultat = await ecrireDansLOrdre(() => runAction(() => revenirSemaine(partie.id, cible)));
    setOccupe(false);
    if (resultat.ok) {
      setConfirmerRetour(false);
      retourEffectue = { partieId: partie.id, semaine: cible };
      await invalider();
    }
  }

  const nomPropre = nom.trim();
  const nomModifiable = nomPropre.length > 0 && nomPropre.length <= LONGUEUR_MAX_NOM && nomPropre !== partie.nom;

  async function renommer(e: React.FormEvent) {
    e.preventDefault();
    if (!nomModifiable || bloque) return;
    setOccupe(true);
    const resultat = await runAction(() => renommerPartie(partie.id, nomPropre));
    setOccupe(false);
    if (resultat.ok) await invalider();
  }

  async function copier() {
    if (bloque) return;
    setOccupe(true);
    const resultat = await runAction(() => forkerPartie(partie.id, { nom: `${partie.nom} (copie)` }));
    setOccupe(false);
    if (resultat.ok) {
      await invalider();
      router.push(`/officine/${resultat.data.id}`);
    }
  }

  async function supprimer() {
    if (bloque) return;
    setOccupe(true);
    const resultat = await runAction(() => supprimerPartie(partie.id));
    setOccupe(false);
    if (resultat.ok) {
      // On quitte d'abord la partie, sans la relire : relue, elle afficherait « Partie introuvable » avant la liste.
      router.push("/officine");
      await queryClient.invalidateQueries({ queryKey: queryKeys.officineParties });
    }
  }

  /** Ouvre ou ferme une confirmation ; le focus va sur « Annuler » à l'ouverture et revient au bouton d'origine à la fermeture. */
  const basculer = (ouvrir: boolean, quoi: "retour" | "suppression") => {
    if (bloque) return; // ni ouverture pendant un calcul, ni « Annuler » pendant le retour arrière en cours
    focusApres.current = ouvrir ? `annuler-${quoi}` : `bouton-${quoi}`;
    (quoi === "retour" ? setConfirmerRetour : setConfirmerSuppression)(ouvrir);
  };

  return (
    <div className={RYTHME_ONGLET}>
      <Panneau titre="Tes choix de gestion" className="gap-5">
        {REGLAGES.map((reglage) => {
          const { min, max } = LIMITES_DECISIONS[reglage.cle];
          const id = `reglage-${reglage.cle}`;
          const statut = statuts[reglage.cle] ?? "";
          const direct = reglage.cle === "partDirectGeneriques";
          const avertir = direct && intenables.length > 0;
          return (
            <div key={reglage.cle} role="group" aria-labelledby={`${id}-titre`} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <label id={`${id}-titre`} htmlFor={id} className="min-w-0 text-label font-medium text-ink">
                  {reglage.titre}
                </label>
                <span className="flex shrink-0 items-baseline gap-2">
                  {/* Statut propre au curseur, à côté de sa valeur : visible là où l'on vient d'agir. */}
                  <span role="status" className={`text-caption ${statut === "echec" ? "font-medium text-alert" : "text-ink-2"}`}>
                    {statut === "enregistrement" ? (
                      "Enregistrement…"
                    ) : statut === "enregistre" ? (
                      <>
                        <CheckIcon size={13} className="inline-block align-[-2px]" />
                        <span className="sr-only">Enregistré.</span>
                      </>
                    ) : statut === "echec" ? (
                      "Non enregistré"
                    ) : null}
                  </span>
                  <span className="whitespace-nowrap text-label tabular-nums text-ink-2">{reglage.affichage(valeurs[reglage.cle])}</span>
                </span>
              </div>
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
              <p id={`${id}-effet`} className="text-small tabular-nums text-ink">
                {effets[reglage.cle]}
              </p>
              {avertir ? (
                // Texte calculé au relâchement : il ne change pas à chaque cran, le lecteur d'écran ne l'annonce qu'une fois.
                <div id={`${id}-alerte`} role="alert" className="flex flex-col items-start text-small text-alert">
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
                  {onOuvrirLabos ? (
                    <button type="button" className={textButton} onClick={onOuvrirLabos}>
                      Voir les engagements dans Labos
                    </button>
                  ) : null}
                </div>
              ) : direct && sousEngagement.length > 0 ? (
                <p className={metaText}>
                  Sous ton engagement chez {sousEngagement.map((e) => `${e.labo.nom} (${pourcentage(e.f.engagement, 0)})`).join(", ")}, mais dans la
                  tolérance de {points(TOLERANCE_ENGAGEMENT)} points.
                </p>
              ) : null}
              <p id={`${id}-aide`} className={metaText}>
                {reglage.aide}
              </p>
            </div>
          );
        })}
        <p className={metaText}>
          Tes choix s&apos;enregistrent automatiquement et s&apos;appliquent à partir de la prochaine semaine jouée. Effets estimés par le moteur du jeu,
          toutes choses égales par ailleurs.
        </p>
      </Panneau>

      <Section titre="Cette partie">
        {annonceRetour ? (
          <p ref={annonceRef} role="status" tabIndex={-1} className="text-body text-ink focus-visible:outline-none">
            {annonceRetour}
          </p>
        ) : null}

        <form onSubmit={renommer} className="flex flex-col gap-1.5">
          <label htmlFor="partie-nom" className={label}>
            Nom de la partie
          </label>
          <div className="flex gap-2">
            <input
              id="partie-nom"
              className={`${input} min-w-0 flex-1`}
              value={nom}
              onChange={(e) => setNom(e.target.value)}
              maxLength={LONGUEUR_MAX_NOM}
              aria-describedby={compteurVisible(nom.length) ? "partie-nom-compteur" : undefined}
            />
            <button type="submit" className={`${secondaryButton} ${inactivable}`} aria-disabled={!nomModifiable || bloque}>
              Renommer
            </button>
          </div>
          <CompteurNom id="partie-nom-compteur" longueur={nom.length} />
        </form>

        {partie.semaine === 0 ? (
          <p className={metaText}>Aucune semaine n&apos;a encore été jouée : il n&apos;y a rien à annuler.</p>
        ) : (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="retour-semaine" className={label}>
              Revenir à
            </label>
            {/* Les semaines au format de l'en-tête (« Année 1 · semaine 36 ») : aucun numéro à traduire de tête. */}
            <select
              id="retour-semaine"
              className={input}
              value={cible}
              aria-describedby="retour-semaine-aide"
              onChange={(e) => {
                setCible(Number(e.target.value));
                setConfirmerRetour(false);
              }}
            >
              {Array.from({ length: partie.semaine }, (_, i) => partie.semaine - 1 - i).map((s) => (
                <option key={s} value={s}>
                  {s === 0 ? "Début de la partie" : periodeDeJeu(s)}
                </option>
              ))}
            </select>
            <p id="retour-semaine-aide" className={metaText}>
              La partie est en {periodeDeJeu(partie.semaine)}.
            </p>
            {confirmerRetour ? (
              <div className="flex scroll-mb-28 flex-col gap-2" role="alert" data-confirmation>
                <p className="text-body text-ink">
                  Revenir {retourVers(cible, true)} efface définitivement {semainesEffacees} semaine{semainesEffacees > 1 ? "s" : ""} jouée
                  {semainesEffacees > 1 ? "s" : ""} : leurs rapports, leurs écritures comptables et les réglages enregistrés depuis. Cette action ne
                  peut pas être annulée.
                </p>
                <div className="flex flex-wrap gap-2">
                  <button ref={annulerRetour} type="button" className={`${secondaryButton} ${inactivable}`} aria-disabled={bloque} onClick={() => basculer(false, "retour")}>
                    Annuler
                  </button>
                  <button type="button" className={dangerPleinButton} aria-disabled={bloque} onClick={revenir}>
                    Revenir {retourVers(cible)}
                  </button>
                </div>
              </div>
            ) : (
              <button ref={boutonRetour} type="button" className={`${secondaryButton} ${inactivable}`} aria-disabled={bloque} onClick={() => basculer(true, "retour")}>
                Revenir en arrière…
              </button>
            )}
          </div>
        )}

        <button type="button" className={`${secondaryButton} ${inactivable}`} aria-disabled={bloque} onClick={copier}>
          Créer une copie pour tester une autre stratégie
        </button>
        {confirmerSuppression ? (
          <div className="flex scroll-mb-28 flex-col gap-2" role="alert" data-confirmation>
            <p className="text-body text-ink">Supprimer définitivement cette partie et tout son historique ?</p>
            <div className="flex gap-2">
              <button
                ref={annulerSuppression}
                type="button"
                className={`${secondaryButton} ${inactivable}`}
                aria-disabled={bloque}
                onClick={() => basculer(false, "suppression")}
              >
                Annuler
              </button>
              <button type="button" className={dangerPleinButton} aria-disabled={bloque} onClick={supprimer}>
                Supprimer
              </button>
            </div>
          </div>
        ) : (
          <button
            ref={boutonSuppression}
            type="button"
            // DESIGN.md « Suppression » : déclencheur neutre (ink-2) qui ne passe au rouge qu'au survol ou au focus ; il ne
            // copiait plus le style de « Créer une copie ». La confirmation garde le rouge plein.
            className={`relative inline-flex min-h-11 items-center self-start rounded-xl px-1 text-label font-semibold text-ink-2 transition-colors hover:text-alert focus-visible:text-alert focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 ${inactivable}`}
            aria-disabled={bloque}
            onClick={() => basculer(true, "suppression")}
          >
            Supprimer la partie
          </button>
        )}
      </Section>
    </div>
  );
}
