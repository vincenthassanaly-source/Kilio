"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { avancerPartie, chargerPartie, revenirSemaine } from "@/app/actions/officine";
import { BackLink } from "@/components/BackLink";
import { ErrorInline } from "@/components/ErrorInline";
import { SegmentedControl, type SegmentOption } from "@/components/SegmentedControl";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { TransitionLink } from "@/components/TransitionLink";
import { fail } from "@/lib/actions/result";
import { MESSAGE_HORS_LIGNE, runAction } from "@/lib/actions/runAction";
import { showErrorToast } from "@/components/toast/toast-store";
import { lireResultat } from "@/lib/films/lire";
import type { PartieDetail } from "@/lib/officine/dto";
import { isNetworkError } from "@/lib/network";
import { avancementPartie, dateLongue, retourVers } from "@/lib/officine/format";
import { precharger, quandInactif } from "@/lib/prechargement";
import { queryKeys } from "@/lib/query/keys";
import { metaText, screenTitle, secondaryButton } from "@/lib/ui";
import { attendreEcritures, Reglages, type AvantJeu } from "./Reglages";
import { OPTIONS_LECTURE } from "@/lib/officine/optionsLecture";
import { BandeauActualisation } from "../BandeauActualisation";
import { TableauDeBord } from "./TableauDeBord";

// Onglets hors du premier écran : sortis du JS initial, puis préchargés dès que le navigateur est inactif.
const chargerComprendre = () => import("./Comprendre");
const chargerComptabilite = () => import("./Comptabilite");
const chargerFournisseurs = () => import("./Fournisseurs");
const chargement = () => <Skeleton className="h-48 w-full rounded-card" />;
const Comprendre = dynamic(() => chargerComprendre().then((m) => m.Comprendre), { ssr: false, loading: chargement });
const Comptabilite = dynamic(() => chargerComptabilite().then((m) => m.Comptabilite), { ssr: false, loading: chargement });
const Fournisseurs = dynamic(() => chargerFournisseurs().then((m) => m.Fournisseurs), { ssr: false, loading: chargement });

/** Message renvoyé par le serveur pour une partie absente ou un identifiant invalide (`chargerPartie`). */
const PARTIE_INTROUVABLE = "Partie introuvable.";

type Onglet = "tableau" | "reglages" | "fournisseurs" | "compta" | "comprendre";

// Le nom accessible commence par le mot affiché (WCAG 2.5.3 « étiquette dans le nom ») : « Savoir » et non « Comprendre ».
const ONGLETS: readonly SegmentOption<Onglet>[] = [
  { value: "tableau", label: "Bord", ariaLabel: "Bord : tableau de bord" },
  { value: "reglages", label: "Réglages" },
  { value: "fournisseurs", label: "Labos", ariaLabel: "Labos : laboratoires" },
  { value: "compta", label: "Compta" },
  { value: "comprendre", label: "Savoir", ariaLabel: "Savoir : explications et glossaire" },
];

// Boutons de jeu compacts (13 px, marge étroite pour que « +13 semaines » tienne sur une ligne), hauteur tactile de 44 px gardée.
// Classes écrites en entier (pas de remplacement dans `primaryButton`, que changer casserait sans bruit).
const BOUTON_JEU_BASE =
  "min-h-11 rounded-2xl px-1 py-1.5 text-small leading-tight font-semibold text-balance transition-[color,background-color,border-color,opacity,transform] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";
const BOUTON_JEU_PRINCIPAL = `${BOUTON_JEU_BASE} bg-kcal text-on-kcal`;
const BOUTON_JEU = `${BOUTON_JEU_BASE} border border-line bg-surface text-ink`;

/** Onglet demandé par l'adresse (`?onglet=compta`) : un rechargement ne ramène plus au Bord. */
function ongletDeLAdresse(): Onglet {
  if (typeof window === "undefined") return "tableau";
  const demande = new URLSearchParams(window.location.search).get("onglet");
  return ONGLETS.find((o) => o.value === demande)?.value ?? "tableau";
}

/** Écran d'une partie : en-tête, onglets collés en haut au défilement, et barre de jeu fixe sous le pouce. */
export function PartieView({ partieId }: { partieId: string }) {
  const queryClient = useQueryClient();
  useEffect(() => quandInactif(() => precharger(chargerFournisseurs, chargerComptabilite, chargerComprendre)), []);
  // `<main>` est le seul conteneur qui défile : on le retrouve depuis la racine de l'écran.
  const racine = useRef<HTMLDivElement>(null);
  const repereOnglets = useRef<HTMLDivElement>(null);
  const depart = useRef<{ onglet: Onglet; y: number } | null>(null);
  const aReplacer = useRef<{ onglet: Onglet; y: number } | null>(null);
  const zone = () => racine.current?.closest("main") ?? null;
  // État initial lu dans l'adresse : sans risque d'écart d'hydratation, l'écran affiche un squelette tant que la partie n'est pas chargée.
  const [onglet, setOngletLocal] = useState<Onglet>(ongletDeLAdresse);
  /** `etape` : ajoute une étape à l'historique (le retour y ramène) ; sinon l'adresse est seulement mise à jour. */
  function setOnglet(suivant: Onglet, etape = false) {
    // Saut vers le glossaire : on retient d'où l'on part, pour y revenir au même endroit avec « retour ».
    if (etape) depart.current = { onglet, y: zone()?.scrollTop ?? 0 };
    // Un changement d'onglet demandé ici annule une position qui attendait encore d'être rétablie.
    aReplacer.current = null;
    setOngletLocal(suivant);
    const url = new URL(window.location.href);
    if (suivant === "tableau") url.searchParams.delete("onglet");
    else url.searchParams.set("onglet", suivant);
    // Vue et exercice de la Compta : propres à cet onglet, ils ne suivent pas vers les autres.
    if (suivant !== "compta") {
      url.searchParams.delete("vue");
      url.searchParams.delete("exercice");
    }
    // État `null` et non `history.state` : Next ignore un état qui porte ses marqueurs internes, il ne connaîtrait pas
    // l'onglet et remettrait l'ancienne adresse à la revalidation suivante (après avoir joué ou renommé).
    if (etape) window.history.pushState(null, "", url);
    else window.history.replaceState(null, "", url);
  }
  // Notion du glossaire demandée depuis le tableau de bord (« Comprendre »), ouverte à l'arrivée sur l'onglet.
  const [notion, setNotion] = useState<string | undefined>(undefined);
  // Retour système après un « Comprendre » du Bord : l'onglet suit l'adresse au lieu de quitter la partie.
  useEffect(() => {
    const suivreLAdresse = () => {
      setNotion(undefined);
      aReplacer.current = depart.current;
      setOngletLocal(ongletDeLAdresse());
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
    setNotion(undefined);
    remonterSousLesOnglets();
    setOnglet(suivant);
  }
  /** Ce qui vient d'être joué se lit en haut : depuis les écrans de décision (Réglages, Labos), on revient au Bord. */
  function montrerLeResultat() {
    if (onglet === "reglages" || onglet === "fournisseurs") setOnglet("tableau");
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

  // Réglage en attente dans l'onglet Réglages : à enregistrer AVANT de jouer, pour que la semaine parte avec les valeurs affichées.
  const viderReglages = useRef<(() => Promise<void>) | null>(null);
  const avantJeu = useCallback<AvantJeu>((vider) => {
    viderReglages.current = vider;
  }, []);

  // Série de semaines jouée d'un coup : le Bord la résume (alertes et évolution des semaines sautées).
  const [periodeJouee, setPeriodeJouee] = useState<{ depuis: number } | null>(null);

  async function jouer(nombre: number) {
    // Boutons « aria-disabled » (et non `disabled`) : le focus reste sur le bouton touché, un second tap est ignoré ici.
    if (enCours) return;
    const avant = data?.partie.semaine;
    setEnCours(true);
    setAnnonce(nombre === 1 ? "Calcul de la semaine…" : `Calcul de ${nombre} semaines…`);
    await viderReglages.current?.();
    // Aussi quand l'onglet Réglages vient d'être quitté : son écriture de démontage peut être encore en route.
    await attendreEcritures();
    const resultat = await runAction(() => avancerPartie(partieId, nombre, avant), { silencieux: true });
    // Relecture AVANT d'annoncer et de rendre la main : on ne rejoue jamais depuis un écran périmé.
    // Même après un échec : une série interrompue a pu jouer une partie de ses semaines.
    await queryClient.invalidateQueries({ queryKey: queryKeys.officine });
    setEnCours(false);
    const apres = queryClient.getQueryData<PartieDetail>(queryKeys.officinePartie(partieId))?.partie.semaine;
    // Réponse perdue en route alors que tout a été joué : la relecture le montre, ce n'est pas un échec.
    const joueeMalgreTout = !resultat.ok && avant !== undefined && apres === avant + nombre;
    if (resultat.ok || joueeMalgreTout) {
      const semaine = resultat.ok ? resultat.data.semaine : (apres as number);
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

  /** « Annuler ces N semaines » : revient au point de départ de la série qui vient d'être jouée. */
  async function annulerPeriode(cible: number) {
    if (enCours) return;
    setEnCours(true);
    setAnnonce("Retour en arrière…");
    await attendreEcritures();
    const resultat = await runAction(() => revenirSemaine(partieId, cible));
    await queryClient.invalidateQueries({ queryKey: queryKeys.officine });
    setEnCours(false);
    if (!resultat.ok) return setAnnonce("");
    setPeriodeJouee(null);
    setAnnonce(`Partie ramenée ${retourVers(cible, true)}.`);
    const main = zone();
    if (main) main.scrollTop = 0;
  }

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
  return (
    <div ref={racine} className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        {/* Retour vers la liste, comme sur les autres écrans de détail (aucun bouton retour en PWA plein écran). */}
        <BackLink href="/officine">Officine</BackLink>
        <h1 className={screenTitle}>{partie.nom}</h1>
        <p className={metaText}>
          {avancementPartie(partie.semaine)} · prochaine semaine : {dateLongue(partie.dateJeu)}
        </p>
      </header>

      {/* `-top-4` : la marge haute de `<main>` compte dans le calage ; les onglets se collent tout en haut de l'écran. */}
      <div ref={repereOnglets} aria-hidden="true" className="-mb-4 h-0" />
      <div className="sticky -top-4 z-20 -mx-4 -my-2 bg-background px-4 py-2">
        <SegmentedControl options={ONGLETS} value={onglet} onChange={allerA} ariaLabel="Sections de la partie" taille="sm" glissant />
      </div>

      {error ? <BandeauActualisation reessayer={() => void refetch()} /> : null}

      {/* La barre du bas de l'app est masquée ici (voir `immersif.ts`) : jouer une semaine est à portée de pouce, quel que soit
          le défilement. Le message d'état s'ouvre au-dessus des boutons. */}
      <div data-masquer-saisie className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-3 pb-[calc(env(safe-area-inset-bottom)+14px)]">
        <div
          role="group"
          aria-label="Jouer des semaines"
          className="w-full max-w-md rounded-dock border border-line bg-nav p-[7px] shadow-float backdrop-blur-xl"
          style={{ viewTransitionName: "bottom-nav" }}
        >
          <p role="status" className={`${metaText} text-center ${annonce ? "px-2 pt-0.5 pb-1.5" : ""}`}>
            {annonce}
          </p>
          <div className="grid grid-cols-[1.4fr_1fr_1fr] gap-1.5">
            <button type="button" className={`${BOUTON_JEU_PRINCIPAL} aria-disabled:opacity-60`} aria-disabled={enCours} onClick={() => jouer(1)}>
              Semaine suivante
            </button>
            <button type="button" className={`${BOUTON_JEU} aria-disabled:opacity-60`} aria-disabled={enCours} onClick={() => jouer(4)}>
              +4 semaines
            </button>
            <button type="button" className={`${BOUTON_JEU} aria-disabled:opacity-60`} aria-disabled={enCours} onClick={() => jouer(13)}>
              +13 semaines
            </button>
          </div>
        </div>
      </div>

      {/* Pendant le calcul, le contenu affiché est celui de l'ancienne semaine : on l'atténue et on le déclare occupé. */}
      <div aria-busy={enCours} className={`flex flex-col gap-5 transition-opacity duration-150 ease-[var(--ease-out)] ${enCours ? "opacity-60" : ""}`}>
        {onglet === "tableau" ? (
          <TableauDeBord
            detail={data}
            periodeJouee={periodeJouee ?? undefined}
            onAnnulerPeriode={annulerPeriode}
            occupe={enCours}
            onComprendre={(id) => {
              setNotion(id);
              setOnglet("comprendre", true);
            }}
          />
        ) : onglet === "reglages" ? (
          <Reglages
            key={`${partie.id}-${partie.semaine}`}
            detail={data}
            enCours={enCours}
            avantJeu={avantJeu}
            onOuvrirLabos={() => allerA("fournisseurs")}
          />
        ) : onglet === "fournisseurs" ? (
          <Fournisseurs
            key={`${partie.id}-${partie.semaine}`}
            detail={data}
            onOuvrirReglages={() => allerA("reglages")}
            onComprendre={(id) => {
              setNotion(id);
              setOnglet("comprendre", true);
            }}
          />
        ) : onglet === "compta" ? (
          <Comptabilite
            partieId={partie.id}
            semaine={partie.semaine}
            onComprendre={(id) => {
              setNotion(id);
              setOnglet("comprendre", true);
            }}
          />
        ) : (
          // Clé sans la semaine : jouer depuis Savoir garde la recherche et les notions ouvertes.
          <Comprendre key={`${partie.id}-${notion ?? ""}`} detail={data} termeInitial={notion} />
        )}
      </div>
    </div>
  );
}
