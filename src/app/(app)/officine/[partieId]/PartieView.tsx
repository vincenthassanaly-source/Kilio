"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { avancerPartie, chargerPartie, revenirSemaine } from "@/app/actions/officine";
import { BackLink } from "@/components/BackLink";
import { ErrorInline } from "@/components/ErrorInline";
import { SegmentedControl, type SegmentOption } from "@/components/SegmentedControl";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { TransitionLink } from "@/components/TransitionLink";
import { useBackClose } from "@/hooks/useBackClose";
import { fail } from "@/lib/actions/result";
import { MESSAGE_HORS_LIGNE, runAction } from "@/lib/actions/runAction";
import { showErrorToast } from "@/components/toast/toast-store";
import { lireResultat } from "@/lib/films/lire";
import type { PartieDetail } from "@/lib/officine/dto";
import { isNetworkError } from "@/lib/network";
import { avancementPartie, dateLongue, retourVers } from "@/lib/officine/format";
import { MISSIONS, missionJouable, trouverMission } from "@/lib/officine/missions/definitions";
import { evaluerMission, projeterMission } from "@/lib/officine/missions/evaluation";
import { preparerMission } from "@/lib/officine/missions/scenario";
import type { CibleDecision } from "@/lib/officine/pedagogie/priorite";
import { precharger, quandInactif } from "@/lib/prechargement";
import { queryKeys } from "@/lib/query/keys";
import { metaText, screenTitle, secondaryButton } from "@/lib/ui";
import { OPTIONS_LECTURE } from "@/lib/officine/optionsLecture";
import { MenuActions } from "@/components/MenuActions";
import { BandeauActualisation } from "../BandeauActualisation";
import { BilanMission } from "../missions/BilanMission";
import { ObjectifMission } from "../missions/ObjectifMission";
import { useDemarrerMission } from "../missions/useDemarrerMission";
import { adresseDe, lireAdresse, type Onglet } from "./adresse";
import { Decider } from "./Decider";
import { FeuilleExplication, type CibleExplication } from "./FeuilleExplication";
import { GestionPartie } from "./GestionPartie";
import { MaSemaine } from "./MaSemaine";
import { attendreEcritures, type AvantJeu } from "./Reglages";

// Livres (comptabilité et glossaire) : sortis du JS initial, puis préchargés dès que le navigateur est inactif.
const chargerLivres = () => import("./Livres");
const chargement = () => <Skeleton className="h-48 w-full rounded-card" />;
const Livres = dynamic(() => chargerLivres().then((m) => m.Livres), { ssr: false, loading: chargement });

/** Message renvoyé par le serveur pour une partie absente ou un identifiant invalide (`chargerPartie`). */
const PARTIE_INTROUVABLE = "Partie introuvable.";

const ONGLETS: readonly SegmentOption<Onglet>[] = [
  { value: "semaine", label: "Ma semaine" },
  { value: "decider", label: "Décider" },
  { value: "livres", label: "Livres", ariaLabel: "Livres : comptabilité et glossaire" },
];

// Une mission se joue sans les Livres : ils n'aident pas à atteindre l'objectif.
const ONGLETS_MISSION = ONGLETS.filter((o) => o.value !== "livres");

// Boutons de jeu compacts (13 px, marge étroite pour que « +13 semaines » tienne sur une ligne), hauteur tactile de 44 px gardée.
// Classes écrites en entier (pas de remplacement dans `primaryButton`, que changer casserait sans bruit).
const BOUTON_JEU_BASE =
  "min-h-11 rounded-2xl px-1 py-1.5 text-small leading-tight font-semibold text-balance transition-[color,background-color,border-color,opacity,transform] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";
const BOUTON_JEU_PRINCIPAL = `${BOUTON_JEU_BASE} bg-kcal text-on-kcal`;
const BOUTON_JEU = `${BOUTON_JEU_BASE} border border-line bg-surface text-ink`;

/** Écran d'une partie : en-tête, onglets collés en haut au défilement, et barre de jeu fixe sous le pouce. */
export function PartieView({ partieId }: { partieId: string }) {
  const queryClient = useQueryClient();
  const { ouvrir: ouvrirMission, occupe: ouverture } = useDemarrerMission();
  useEffect(() => quandInactif(() => precharger(chargerLivres)), []);
  // `<main>` est le seul conteneur qui défile : on le retrouve depuis la racine de l'écran.
  const racine = useRef<HTMLDivElement>(null);
  const repereOnglets = useRef<HTMLDivElement>(null);
  const depart = useRef<{ onglet: Onglet; y: number } | null>(null);
  const aReplacer = useRef<{ onglet: Onglet; y: number } | null>(null);
  const zone = () => racine.current?.closest("main") ?? null;
  // État initial lu dans l'adresse : sans risque d'écart d'hydratation, l'écran affiche un squelette tant que la partie n'est pas chargée.
  const [onglet, setOngletLocal] = useState<Onglet>(() => lireAdresse().onglet);
  /** Endroit de « Décider » à amener à l'écran ; un nouvel objet à chaque demande. */
  const [vise, setVise] = useState<{ vers: CibleDecision } | null>(() => {
    const { vers } = lireAdresse();
    return vers ? { vers } : null;
  });
  // Ancienne adresse (`?onglet=compta`…) : récrite à sa forme actuelle, une fois son contenu ouvert.
  useEffect(() => {
    const { onglet: lu, vue } = lireAdresse();
    const actuelle = adresseDe(lu, vue);
    if (actuelle.href !== window.location.href) window.history.replaceState(null, "", actuelle);
  }, []);
  /** `etape` : ajoute une étape à l'historique (le retour y ramène) ; sinon l'adresse est seulement mise à jour. */
  function setOnglet(suivant: Onglet, etape = false) {
    // Saut vers « Décider » : on retient d'où l'on part, pour y revenir au même endroit avec « retour ».
    if (etape) depart.current = { onglet, y: zone()?.scrollTop ?? 0 };
    // Un changement d'onglet demandé ici annule une position qui attendait encore d'être rétablie.
    aReplacer.current = null;
    setOngletLocal(suivant);
    const url = adresseDe(suivant);
    // État `null` et non `history.state` : Next ignore un état qui porte ses marqueurs internes, il ne connaîtrait pas
    // l'onglet et remettrait l'ancienne adresse à la revalidation suivante (après avoir joué ou renommé).
    if (etape) window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
  }
  // Explication ouverte par un tap sur un chiffre : une feuille par-dessus l'onglet, que le retour système referme.
  const [explication, setExplication] = useState<CibleExplication | null>(null);
  useBackClose(explication !== null, () => setExplication(null));
  // Retour système après un saut vers « Décider » : l'onglet suit l'adresse au lieu de quitter la partie. Une feuille qui se
  // ferme passe aussi par là, sans changer d'adresse : l'onglet reste le même.
  useEffect(() => {
    const suivreLAdresse = () => {
      aReplacer.current = depart.current;
      setOngletLocal(lireAdresse().onglet);
    };
    window.addEventListener("popstate", suivreLAdresse);
    return () => window.removeEventListener("popstate", suivreLAdresse);
  }, []);
  // Après un « retour », l'onglet d'origine retrouve sa position de défilement.
  useLayoutEffect(() => {
    const cible = aReplacer.current;
    if (!cible || cible.onglet !== onglet) return;
    aReplacer.current = null;
    const main = zone();
    if (main) main.scrollTop = cible.y;
  }, [onglet]);
  /** Changement d'onglet après avoir défilé : le nouveau commence sous les onglets, pas au milieu. */
  function remonterSousLesOnglets() {
    const main = zone();
    const repere = repereOnglets.current;
    if (!main || !repere) return;
    const ecart = repere.getBoundingClientRect().top - main.getBoundingClientRect().top;
    if (ecart < 0) main.scrollTop += ecart;
  }
  function allerA(suivant: Onglet) {
    setVise(null);
    remonterSousLesOnglets();
    setOnglet(suivant);
  }
  /** Bouton de « Ma semaine » : ouvre « Décider » à l'endroit où agir ; le retour système ramène où l'on était. */
  function decider(vers: CibleDecision) {
    setOnglet("decider", true);
    setVise({ vers });
    remonterSousLesOnglets();
  }
  /** Ce qui vient d'être joué se lit en haut : depuis « Décider », on revient à « Ma semaine ». */
  function montrerLeResultat() {
    if (onglet === "decider") setOnglet("semaine");
    const main = zone();
    if (main) main.scrollTop = 0;
  }
  const [enCours, setEnCours] = useState(false);
  const { data, isPending, error, refetch } = useQuery({
    queryKey: queryKeys.officinePartie(partieId),
    queryFn: async () => {
      // Jamais pendant une écriture de réglages : la base rendrait encore les anciennes valeurs, qui écraseraient le cache.
      await attendreEcritures();
      // Une erreur levée (réseau, réponse inattendue) devient un message français : seuls ceux de `fail()` s'affichent.
      const resultat = chargerPartie(partieId).catch((e: unknown) =>
        fail(isNetworkError(e) ? "Pas de connexion : la partie n'a pas pu être chargée." : "Impossible de charger la partie. Réessaie."),
      );
      return lireResultat(resultat);
    },
    ...OPTIONS_LECTURE,
    // Une partie introuvable le restera : pas de nouvelle tentative, l'écran le dit tout de suite.
    retry: (echecs, erreur) => erreur.message !== PARTIE_INTROUVABLE && echecs < 1,
  });

  // Pendant le calcul, quitter ou recharger la page interromprait la série à mi-chemin : le navigateur demande confirmation.
  useEffect(() => {
    if (!enCours) return;
    const retenir = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", retenir);
    return () => window.removeEventListener("beforeunload", retenir);
  }, [enCours]);

  // Région live permanente : « Calcul de 13 semaines… » pendant le jeu, puis le résultat. Visible aussi pour les voyants.
  const [annonce, setAnnonce] = useState("");
  useEffect(() => {
    if (enCours || !annonce) return;
    const minuteur = setTimeout(() => setAnnonce(""), 5000);
    return () => clearTimeout(minuteur);
  }, [enCours, annonce]);

  // Réglage en attente dans « Décider » : à enregistrer AVANT de jouer, pour que la semaine parte avec les valeurs affichées.
  const viderReglages = useRef<(() => Promise<void>) | null>(null);
  const avantJeu = useCallback<AvantJeu>((vider) => {
    viderReglages.current = vider;
  }, []);

  // Série de semaines jouée d'un coup : « Ma semaine » la résume (alertes et évolution des semaines sautées).
  const [periodeJouee, setPeriodeJouee] = useState<{ depuis: number } | null>(null);

  async function jouer(nombre: number) {
    // Boutons « aria-disabled » (et non `disabled`) : le focus reste sur le bouton touché, un second tap est ignoré ici.
    if (enCours || ouverture) return;
    const avant = data?.partie.semaine;
    setEnCours(true);
    setAnnonce(nombre === 1 ? "Calcul de la semaine…" : `Calcul de ${nombre} semaines…`);
    await viderReglages.current?.();
    // Aussi quand « Décider » vient d'être quitté : son écriture de démontage peut être encore en route.
    await attendreEcritures();
    const resultat = await runAction(() => avancerPartie(partieId, nombre, avant), { silencieux: true });
    // Relecture AVANT d'annoncer et de rendre la main : on ne rejoue jamais depuis un écran périmé.
    // Même après un échec : une série interrompue a pu jouer une partie de ses semaines.
    await queryClient.invalidateQueries({ queryKey: queryKeys.officine });
    setEnCours(false);
    const relue = queryClient.getQueryData<PartieDetail>(queryKeys.officinePartie(partieId));
    const apres = relue?.partie.semaine;
    // Mission terminée par cette série (parfois avant la fin prévue : passage à découvert).
    const issue = relue?.etat.mission?.issue;
    // Réponse perdue en route alors que tout a été joué : la relecture le montre, ce n'est pas un échec.
    const joueeMalgreTout = !resultat.ok && avant !== undefined && apres !== undefined && (apres === avant + nombre || (issue !== undefined && apres > avant));
    if (resultat.ok || joueeMalgreTout) {
      const semaine = resultat.ok ? resultat.data.semaine : (apres as number);
      if (issue) {
        // Le bilan a remplacé l'écran, et le bouton touché avec lui : le focus passe au verdict.
        setAnnonce(issue === "reussie" ? "Mission réussie." : "Mission ratée.");
        montrerLeResultat();
        requestAnimationFrame(() => document.getElementById("verdict-mission")?.focus({ preventScroll: true }));
        return;
      }
      setAnnonce(nombre === 1 ? "Semaine jouée." : `${nombre} semaines jouées.`);
      // Point de départ tiré du résultat, et non de l'écran affiché (qui pouvait être en retard d'une série).
      setPeriodeJouee(nombre >= 2 ? { depuis: semaine - nombre } : null);
      montrerLeResultat();
      return;
    }
    // Série interrompue en route : on dit ce qui a quand même été joué (le message d'erreur part en notification).
    // Sans réseau, on ne sait pas si le serveur a joué : ne pas affirmer que « rien n'a été enregistré ».
    showErrorToast(resultat.error === MESSAGE_HORS_LIGNE ? "Pas de connexion : la partie se remettra à jour à ton retour en ligne." : resultat.error);
    if (avant !== undefined && apres !== undefined && apres > avant) {
      const jouees = apres - avant;
      const s = jouees > 1 ? "s" : "";
      setAnnonce(`${jouees} semaine${s} jouée${s} sur ${nombre} : la suite n'a pas pu être calculée.`);
      setPeriodeJouee(jouees >= 2 ? { depuis: avant } : null);
    } else {
      setAnnonce("");
    }
  }

  /** Ramène la partie à cette semaine (« Annuler ces N semaines », ou « Revenir en arrière » du menu) ; vrai si c'est fait. */
  async function revenirA(cible: number): Promise<boolean> {
    if (enCours) return false;
    setEnCours(true);
    setAnnonce("Retour en arrière…");
    // Un réglage en attente s'écrit avant le retour, jamais sur la semaine rétablie.
    await viderReglages.current?.();
    await attendreEcritures();
    const resultat = await runAction(() => revenirSemaine(partieId, cible));
    await queryClient.invalidateQueries({ queryKey: queryKeys.officine });
    setEnCours(false);
    if (!resultat.ok) {
      setAnnonce("");
      return false;
    }
    setPeriodeJouee(null);
    setAnnonce(`Partie ramenée ${retourVers(cible, true)}.`);
    return true;
  }

  const missionId = data?.etat.mission?.id;
  const mission = trouverMission(missionId);
  const departMission = useMemo(() => {
    const m = trouverMission(missionId);
    return m ? preparerMission(m).etat.decisions : undefined;
  }, [missionId]);
  const projection = useMemo(() => {
    const m = trouverMission(data?.etat.mission?.id);
    return m && data ? projeterMission(m, data.historique, data.etat) : null;
  }, [data]);

  if (isPending) {
    return (
      <div className="flex flex-col gap-3">
        <BackLink href="/officine">Officine</BackLink>
        <div className="flex flex-col gap-3" aria-hidden="true">
          <Skeleton className="h-16 w-full rounded-card" />
          <Skeleton className="h-11 w-full rounded-2xl" />
          <Skeleton className="h-48 w-full rounded-card" />
        </div>
      </div>
    );
  }
  const introuvable = error?.message === PARTIE_INTROUVABLE;
  // Une relecture en échec garde la partie déjà chargée : la remplacer par une erreur démontait aussi un réglage en cours.
  if (error && (!data || introuvable)) {
    return (
      <div className="flex flex-col gap-3">
        <ErrorInline
          titre={introuvable ? "Partie introuvable" : "Partie indisponible"}
          message={introuvable ? "Elle a peut-être été supprimée, ou son lien est incomplet." : error.message}
          retry={introuvable ? undefined : () => void refetch()}
        />
        <TransitionLink href="/officine" className={`${secondaryButton} self-center`}>
          Voir mes parties
        </TransitionLink>
      </div>
    );
  }

  const { partie } = data;
  const avancement = mission && evaluerMission(mission, data.historique);
  const issue = mission ? data.etat.mission?.issue : undefined;
  const suivante = mission && issue === "reussie" ? MISSIONS.filter(missionJouable).find((m) => m.numero > mission.numero) : undefined;
  const restantes = mission ? mission.definition.duree - partie.semaine : Infinity;
  const occupe = enCours || ouverture;
  // Ancienne adresse d'un onglet que la mission n'a pas : « Ma semaine ».
  const ongletVu: Onglet = mission && onglet === "livres" ? "semaine" : onglet;
  const rejouer = () => mission && !occupe && void ouvrirMission(mission.id, { recommencer: true, remplacer: true });
  return (
    <div ref={racine} className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        {/* Retour vers la liste, comme sur les autres écrans de détail (aucun bouton retour en PWA plein écran). */}
        <BackLink href="/officine">Officine</BackLink>
        <div className="flex items-start justify-between gap-3">
          <h1 className={`${screenTitle} min-w-0 [overflow-wrap:anywhere]`}>{partie.nom}</h1>
          {!mission ? (
            <GestionPartie partie={partie} enCours={enCours} onRevenir={revenirA} onRevenue={montrerLeResultat} />
          ) : issue ? null : (
            <div className="shrink-0">
              <MenuActions
                libelle="Gérer la mission"
                libelleMenu="Gérer la mission"
                actions={[{ libelle: "Recommencer la mission", onSelect: rejouer, disabled: partie.semaine === 0 || occupe }]}
              />
            </div>
          )}
        </div>
        <p className={metaText}>
          {mission
            ? partie.semaine === 0
              ? `${mission.definition.duree} semaines à jouer`
              : `Semaine ${partie.semaine} sur ${mission.definition.duree}`
            : `${avancementPartie(partie.semaine)} · prochaine semaine : ${dateLongue(partie.dateJeu)}`}
        </p>
      </header>

      {/* `-top-4` : la marge haute de `<main>` compte dans le calage ; les onglets se collent tout en haut de l'écran. */}
      {issue ? null : (
        <>
          <div ref={repereOnglets} aria-hidden="true" className="-mb-4 h-0" />
          <div className="sticky -top-4 z-20 -mx-4 -my-2 bg-background px-4 py-2">
            <SegmentedControl options={mission ? ONGLETS_MISSION : ONGLETS} value={ongletVu} onChange={allerA} ariaLabel="Sections de la partie" glissant />
          </div>
        </>
      )}

      {error ? <BandeauActualisation reessayer={() => void refetch()} /> : null}

      {/* La barre du bas de l'app est masquée ici (voir `immersif.ts`) : jouer une semaine est à portée de pouce, quel que soit
          le défilement. Le message d'état s'ouvre au-dessus des boutons. */}
      <div data-masquer-saisie className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[calc(env(safe-area-inset-bottom)+14px)]">
        <div
          role="group"
          aria-label={issue ? "Suite de la mission" : "Jouer des semaines"}
          className="w-full max-w-md rounded-dock border border-line bg-nav p-[7px] shadow-float backdrop-blur-xl"
          style={{ viewTransitionName: "bottom-nav" }}
        >
          <p role="status" className={`${metaText} text-center ${annonce ? "px-2 pt-0.5 pb-1.5" : ""}`}>
            {annonce}
          </p>
          {mission && issue ? (
            <div className="grid grid-cols-[1.4fr_1fr] gap-1.5">
              {issue === "ratee" ? (
                <button type="button" className={`${BOUTON_JEU_PRINCIPAL} aria-disabled:opacity-60`} aria-disabled={occupe} onClick={rejouer}>
                  Rejouer
                </button>
              ) : suivante ? (
                <button type="button" className={`${BOUTON_JEU_PRINCIPAL} aria-disabled:opacity-60`} aria-disabled={occupe} onClick={() => !occupe && void ouvrirMission(suivante.id)}>
                  Mission suivante
                </button>
              ) : (
                <TransitionLink href="/officine" className={`${BOUTON_JEU_PRINCIPAL} flex items-center justify-center`}>
                  Voir les missions
                </TransitionLink>
              )}
              {issue === "ratee" ? (
                <TransitionLink href="/officine" className={`${BOUTON_JEU} flex items-center justify-center`}>
                  Voir les missions
                </TransitionLink>
              ) : (
                <button type="button" className={`${BOUTON_JEU} aria-disabled:opacity-60`} aria-disabled={occupe} onClick={rejouer}>
                  Rejouer
                </button>
              )}
            </div>
          ) : (
            <div className={`grid gap-1.5 ${!mission ? "grid-cols-[1.4fr_1fr_1fr]" : restantes > 1 ? "grid-cols-[1.4fr_1fr]" : ""}`}>
              <button type="button" className={`${BOUTON_JEU_PRINCIPAL} aria-disabled:opacity-60`} aria-disabled={occupe} onClick={() => jouer(1)}>
                Semaine suivante
              </button>
              {/* Mission : jamais plus de semaines qu'il n'en reste. */}
              {(mission ? (restantes > 1 ? [Math.min(4, restantes)] : []) : [4, 13]).map((n) => (
                <button key={n} type="button" className={`${BOUTON_JEU} aria-disabled:opacity-60`} aria-disabled={occupe} onClick={() => jouer(n)}>
                  +{n} semaines
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Pendant le calcul, le contenu affiché est celui de l'ancienne semaine : on l'atténue et on le déclare occupé. */}
      <div aria-busy={enCours} className={`flex flex-col gap-5 transition-opacity duration-150 ease-[var(--ease-out)] ${enCours ? "opacity-60" : ""}`}>
        {mission && avancement && issue ? (
          <BilanMission mission={mission} detail={data} avancement={avancement} reussie={issue === "reussie"} onExpliquer={setExplication} />
        ) : ongletVu === "semaine" ? (
          <MaSemaine
            detail={data}
            onExpliquer={setExplication}
            onDecider={decider}
            objectif={mission && avancement ? <ObjectifMission mission={mission} avancement={avancement} projection={projection} onDecider={() => allerA("decider")} /> : undefined}
            chiffres={mission?.definition.chiffres}
            periodeJouee={mission ? undefined : (periodeJouee ?? undefined)}
            onAnnulerPeriode={async (cible) => {
              if (await revenirA(cible)) montrerLeResultat();
            }}
            occupe={enCours}
          />
        ) : ongletVu === "decider" ? (
          <Decider
            key={`${partie.id}-${partie.semaine}`}
            detail={data}
            enCours={enCours}
            avantJeu={avantJeu}
            vise={vise}
            leviers={mission?.definition.leviers}
            departMission={departMission}
            onExpliquer={setExplication}
          />
        ) : (
          // Clé sans la semaine : jouer depuis les Livres garde la vue, la recherche et les notions ouvertes.
          <Livres key={partie.id} partieId={partie.id} semaine={partie.semaine} onExpliquer={setExplication} />
        )}
      </div>

      <AnimatePresence>
        {explication ? <FeuilleExplication key="explication" cible={explication} detail={data} onClose={() => setExplication(null)} /> : null}
      </AnimatePresence>
    </div>
  );
}
