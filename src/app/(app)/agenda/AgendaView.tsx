"use client";

import { useEffect, useRef, useState, useSyncExternalStore } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, useReducedMotion } from "framer-motion";
import { useRouter, useSearchParams } from "next/navigation";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  addDays,
  addMonths,
  addWeeks,
  endOfMonth,
  startOfMonth,
  startOfToday,
  startOfWeek,
} from "date-fns";
import { getListes, getTachesAvecRelations, getTags } from "@/app/actions/taches";
import { getPlanningTravail, getPlanningTravailExceptions } from "@/app/actions/planning-travail";
import { deleteEvenement, getEvenements, type Evenement } from "@/app/actions/evenements";
import { getJoursFeries } from "@/app/actions/jours-feries";
import { ferieParDate } from "@/lib/feries/compute";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { EvenementForm } from "../_accueil/EvenementForm";
import { queryKeys } from "@/lib/query/keys";
import { dismissInfoToasts, showToast } from "@/components/toast/toast-store";
import { DUREE_TOAST_AVERTISSEMENT_MS, actualisationEchouee, etatListeTaches } from "@/lib/taches/compute";
import { Modal } from "@/components/Modal";
import { ErrorInline } from "@/components/ErrorInline";
import { useBackClose } from "@/hooks/useBackClose";
import { DayView } from "./DayView";
import { WeekView } from "./WeekView";
import { MonthView } from "./MonthView";
import { ListView } from "./ListView";
import { abonnerVueMemorisee, lireVueMemorisee, memoriserVue } from "./vueMemorisee";
import { parseISODate, toISODate } from "@/lib/date/iso";
import { errorText, secondaryButton } from "@/lib/ui";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { SegmentedControl } from "@/components/SegmentedControl";

const AddTaskForm = dynamic(() => import("../taches/AddTaskForm").then((m) => m.AddTaskForm), {
  ssr: false,
});

// Fraîcheur du planning de travail (voir le commentaire de la requête).
const STALE_PLANNING_MS = 30_000;

type ViewKey = "jour" | "semaine" | "mois" | "liste";

const VIEWS: { key: ViewKey; label: string }[] = [
  { key: "jour", label: "Jour" },
  { key: "semaine", label: "Semaine" },
  { key: "mois", label: "Mois" },
  { key: "liste", label: "Liste" },
];
const CLES_VUES = VIEWS.map((v) => v.key);

// Choix du menu du FAB (Événement / Tâche) : même retour au tap que les autres boutons.
const CHOIX_AJOUT =
  "flex h-11 items-center rounded-full border border-line bg-surface px-4 text-small font-semibold text-ink shadow-float transition-[background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-surface-alt active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";

// Distance horizontale minimum pour qu'un geste soit considéré comme un
// swipe intentionnel (plutôt qu'un tap ou un léger tremblement du doigt).
const SEUIL_SWIPE_HORIZONTAL_PX = 50;
// Tolérance verticale : au-delà, le geste est un scroll de page, pas un
// swipe de période — on n'interfère pas (pas de preventDefault) et on
// annule la détection pour ce geste.
const TOLERANCE_SWIPE_VERTICAL_PX = 60;

// Clé remontée à chaque changement de période affichée (indépendante de la
// vue Jour/Semaine/Mois) : force React à démonter/remonter le conteneur
// pour rejouer l'animation `agenda-glisse-*` définie dans globals.css.
function periodKey(view: ViewKey, date: Date): string {
  if (view === "semaine") return toISODate(startOfWeek(date, { weekStartsOn: 1 }));
  if (view === "mois") return toISODate(date).slice(0, 7);
  return toISODate(date);
}

export function AgendaView() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const queryClient = useQueryClient();

  const {
    data: taches,
    isLoading: tachesLoading,
    isError: tachesError,
    refetch: refetchTaches,
  } = useQuery({
    queryKey: queryKeys.taches,
    queryFn: getTachesAvecRelations,
  });
  const { data: listes = [] } = useQuery({ queryKey: queryKeys.listes, queryFn: getListes });
  const { data: tags = [] } = useQuery({ queryKey: queryKeys.tags, queryFn: getTags });
  // Aucune mutation côté app sur ces deux tables (écrites uniquement hors
  // Server Action, via le skill kilio-planning-travail) : `staleTime` court
  // plutôt que 0. La page les précharge et les hydrate : avec 0, chaque visite
  // relançait aussitôt la même requête. 30 s (comme le défaut du dépôt) garde
  // le planning frais d'une visite à l'autre sans double lecture.
  const { data: creneaux = [] } = useQuery({
    queryKey: queryKeys.planningTravail,
    queryFn: getPlanningTravail,
    staleTime: STALE_PLANNING_MS,
  });
  const { data: exceptions = [] } = useQuery({
    queryKey: queryKeys.planningTravailExceptions,
    queryFn: getPlanningTravailExceptions,
    staleTime: STALE_PLANNING_MS,
  });

  // Une actualisation ratée laisse les données en cache : on garde l'agenda
  // et on prévient, plutôt que de le remplacer par un message d'erreur.
  const etatListe = etatListeTaches({
    isLoading: tachesLoading,
    isError: tachesError,
    aDesDonnees: taches !== undefined,
  });
  const actualisationKo = actualisationEchouee({ isError: tachesError, aDesDonnees: taches !== undefined });

  const reduceMotion = useReducedMotion() ?? false;
  // Vue affichée : le choix fait sur cet écran, sinon la dernière vue mémorisée
  // sur l'appareil, sinon Jour. `?date=` (lien depuis la recherche) ouvre
  // toujours en Jour. Côté serveur, rien n'est mémorisé : pas de décalage à
  // l'hydratation.
  const [vueChoisie, setVueChoisie] = useState<ViewKey | null>(() => (searchParams.get("date") ? "jour" : null));
  const vueMemorisee = useSyncExternalStore(
    abonnerVueMemorisee,
    () => lireVueMemorisee(CLES_VUES),
    () => null
  );
  const view: ViewKey = vueChoisie ?? vueMemorisee ?? "jour";
  // Changement ponctuel (tap sur un jour du Mois) : ne devient pas la vue habituelle.
  function setView(vue: ViewKey) {
    setVueChoisie(vue);
  }
  // Choix explicite de l'utilisateur (sélecteur, raccourcis) : mémorisé.
  function changerVue(vue: ViewKey) {
    setVueChoisie(vue);
    memoriserVue(vue);
  }
  // ?date=AAAA-MM-JJ : deep-link depuis la recherche globale (événements).
  const [selectedDate, setSelectedDate] = useState<Date>(() => {
    const dateParam = searchParams.get("date");
    const date = dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam) ? parseISODate(dateParam) : null;
    // Date impossible dans un lien (« 2026-13-45 ») : aujourd'hui, pas une page en erreur.
    return date && !Number.isNaN(date.getTime()) ? date : startOfToday();
  });
  // App laissée ouverte : à minuit (ou au retour au premier plan le lendemain),
  // l'agenda resté sur « aujourd'hui » suit le nouveau jour. Un autre jour choisi
  // ne bouge pas.
  const [aujourdhui, setAujourdhui] = useState(() => startOfToday().getTime());
  useEffect(() => {
    const majJour = () => {
      const nouveau = startOfToday();
      if (nouveau.getTime() === aujourdhui) return;
      setAujourdhui(nouveau.getTime());
      setSelectedDate((d) => (d.getTime() === aujourdhui ? nouveau : d));
    };
    const auRetour = () => {
      if (!document.hidden) majJour();
    };
    const minuteur = window.setInterval(majJour, 60_000);
    document.addEventListener("visibilitychange", auRetour);
    return () => {
      window.clearInterval(minuteur);
      document.removeEventListener("visibilitychange", auRetour);
    };
  }, [aujourdhui]);
  const [fabOpen, setFabOpen] = useState(false);
  // Menu du FAB unique (Tâche / Événement), fermé au tap extérieur et à Échap.
  const [menuAjoutOpen, setMenuAjoutOpen] = useState(false);
  // Événement léger en cours d'édition (`{}` = création), voir EvenementForm.
  const [evenementForm, setEvenementForm] = useState<{ evenement?: Evenement; heure?: string } | null>(null);
  const fabRef = useRef<HTMLButtonElement>(null);
  const premierChoixRef = useRef<HTMLButtonElement>(null);
  const [evenementsMasques, setEvenementsMasques] = useState<ReadonlySet<string>>(() => new Set());

  // Événements du mois affiché, plus une semaine de marge de chaque côté (une
  // semaine à cheval sur deux mois reste complète). Les événements précédents
  // restent affichés pendant le chargement d'un autre mois.
  // La Liste couvre une fenêtre propre (30 jours passés, 90 à venir) : sans
  // cela, les événements du mois suivant en seraient absents sans le dire.
  const fenetreDebut =
    view === "liste"
      ? toISODate(addDays(startOfToday(), -30))
      : toISODate(addDays(startOfMonth(selectedDate), -7));
  const fenetreFin =
    view === "liste" ? toISODate(addDays(startOfToday(), 90)) : toISODate(addDays(endOfMonth(selectedDate), 7));
  const {
    data: evenementsBruts = [],
    isError: evenementsError,
    isPending: evenementsPending,
    isPlaceholderData: evenementsPlaceholder,
    refetch: refetchEvenements,
  } = useQuery({
    queryKey: queryKeys.evenementsPlage(fenetreDebut, fenetreFin),
    queryFn: () => getEvenements(fenetreDebut, fenetreFin),
    placeholderData: keepPreviousData,
  });
  // Tant que les événements ne sont pas réellement chargés (ou ont échoué),
  // l'agenda ne doit pas affirmer « journée libre ».
  const evenementsFiables = !evenementsError && !evenementsPending && !evenementsPlaceholder;
  const evenementsEnChargement = !evenementsError && (evenementsPending || evenementsPlaceholder);
  const evenements = evenementsBruts.filter((e) => !evenementsMasques.has(e.id));
  // Jours fériés de la même fenêtre : informatifs, une panne de l'API ne bloque rien.
  const { data: joursFeries = [] } = useQuery({
    queryKey: queryKeys.joursFeries(fenetreDebut, fenetreFin),
    queryFn: () => getJoursFeries(fenetreDebut, fenetreFin),
    placeholderData: keepPreviousData,
    staleTime: 24 * 60 * 60 * 1000,
  });
  const feries = ferieParDate(joursFeries);
  // Tâche ciblée par un deep-link de notification (?tache=<id>, cf.
  // envoyer-rappels-taches). Contrairement à l'ancienne page Server
  // Component, `taches` n'est plus disponible dès le tout premier rendu
  // (chargement client via useQuery) : la date/mise en surbrillance sont
  // donc appliquées dans un effet une fois `taches` chargé, plutôt que dans
  // l'état initial. `deepLinkApplique` évite de ré-appliquer le deep-link
  // après un refetch ultérieur (ex. retour en arrière dans la session).
  const [tacheEnSurbrillanceId, setTacheEnSurbrillanceId] = useState<string | null>(null);
  const deepLinkAppliqueRef = useRef(false);

  useEffect(() => {
    if (deepLinkAppliqueRef.current || !taches) return;
    const tacheDeepLinkId = searchParams.get("tache");
    if (!tacheDeepLinkId) return;
    deepLinkAppliqueRef.current = true;
    const cible = taches.find((t) => t.id === tacheDeepLinkId && t.echeance);
    if (cible) {
      // Synchronisation ponctuelle depuis une donnée externe arrivée de
      // façon asynchrone (premier chargement de `taches`), gardée par
      // `deepLinkAppliqueRef` : ne s'exécute qu'une fois, pas un
      // enchaînement de re-rendus.
      // eslint-disable-next-line react-hooks/set-state-in-effect
      setSelectedDate(parseISODate(cible.echeance!));
      // La carte en surbrillance n'existe que dans la vue Jour.
      setVueChoisie("jour");
      setTacheEnSurbrillanceId(cible.id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [taches]);

  // Nettoie le paramètre ?tache= de l'URL une fois lu ci-dessus, pour éviter
  // que le comportement se répète à chaque re-render/navigation ultérieure
  // dans la session (ex. retour en arrière, refetch de `taches`).
  useEffect(() => {
    if (!searchParams.get("tache") && !searchParams.get("date")) return;
    const params = new URLSearchParams(searchParams.toString());
    params.delete("tache");
    params.delete("date");
    router.replace(params.toString() ? `/agenda?${params.toString()}` : "/agenda", { scroll: false });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // Sens du dernier changement de période (1 = vers la suivante, -1 = vers
  // la précédente), pilote le sens de la transition CSS ci-dessous. Mis à
  // jour aussi bien par le swipe que par les flèches ‹/› déjà existantes
  // dans chaque vue (et le bouton "Aujourd'hui"), en comparant la nouvelle
  // date à l'ancienne dans handleChangeDate.
  const [direction, setDirection] = useState<1 | -1>(1);
  // Point de départ du geste en cours (null si aucun geste).
  const toucheDebutRef = useRef<{ x: number; y: number } | null>(null);
  // true dès que le geste en cours s'est révélé vertical (scroll de page) :
  // on ne déclenche alors plus de changement de période à la fin, sans avoir
  // bloqué le scroll natif (aucun preventDefault n'est appelé ici).
  const swipeAnnulePourGesteRef = useRef(false);
  // Élément scrollable horizontalement le plus proche sous le doigt au
  // démarrage du geste (marqué `[data-swipe-ignore]`, ex. la grille Semaine
  // qui défile au doigt quand elle est zoomée), et son scrollLeft à cet
  // instant. Contrairement à Officio — où data-swipe-ignore ne couvre qu'un
  // petit strip annexe — cette zone occupe ici la quasi-totalité de la vue
  // Semaine : l'ignorer dès le touchstart désactiverait le swipe de semaine
  // presque partout. On laisse donc le geste démarrer normalement et on ne
  // l'annule qu'a posteriori, au touchend, si un défilement horizontal a
  // réellement eu lieu dans cet élément (cf. gererToucheFin) — ce qui laisse
  // le swipe de semaine fonctionner près des bords de la grille (déjà en
  // butée de scroll) et à chaque fois qu'elle n'a pas besoin de défiler.
  const swipeIgnoreElRef = useRef<HTMLElement | null>(null);
  const swipeIgnoreScrollLeftDebutRef = useRef(0);

  // Une seule entrée d'historique pour les deux fenêtres (jamais ouvertes en
  // même temps) : Retour ferme la fenêtre au lieu de quitter l'agenda.
  useBackClose(fabOpen || evenementForm !== null, () => {
    setFabOpen(false);
    setEvenementForm(null);
  });

  useEffect(() => {
    if (!menuAjoutOpen) return;
    premierChoixRef.current?.focus();
    const surEchap = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      setMenuAjoutOpen(false);
      fabRef.current?.focus();
    };
    window.addEventListener("keydown", surEchap);
    return () => window.removeEventListener("keydown", surEchap);
  }, [menuAjoutOpen]);

  function selectDay(date: Date) {
    setSelectedDate(date);
    setView("jour");
  }

  // Tap sur un bloc de la grille Jour (cf. DayView/TacheBlock) : surligne la
  // tâche et scrolle sa TaskCard en vue, en réutilisant le mécanisme déjà en
  // place pour le deep-link de notification. Un retap sur le même bloc doit
  // rejouer l'effet (scroll + anneau) alors que l'id sélectionné ne change
  // pas : `setTacheEnSurbrillanceId(id)` seul ne re-rendrait rien (React
  // bail out sur un state primitif identique), donc aucun effet keyé sur
  // `highlighted` (TaskCard) ne se redéclencherait. On repasse d'abord par
  // `null` (retire réellement la surbrillance le temps d'un repaint) puis on
  // refixe l'id à la frame suivante — un aller-retour false→true garanti,
  // que ce soit une nouvelle sélection ou la même qu'avant.
  function handleSelectTache(id: string) {
    setTacheEnSurbrillanceId(null);
    requestAnimationFrame(() => setTacheEnSurbrillanceId(id));
  }

  // Suppression d'un événement avec toast « Annuler » : masqué tout de suite,
  // supprimé côté serveur à l'expiration du toast.
  function supprimerEvenement(evenement: Evenement) {
    setEvenementForm(null);
    // La confirmation précédente (« Événement modifié ») serait périmée et
    // contradictoire sous « supprimé · Annuler » : on la retire.
    dismissInfoToasts();
    const retirer = () =>
      setEvenementsMasques((m) => {
        const suivant = new Set(m);
        suivant.delete(evenement.id);
        return suivant;
      });
    supprimerAvecAnnulation({
      texte: evenement.recurrence_frequence
        ? `« ${evenement.titre} » supprimé, avec toutes ses dates`
        : `« ${evenement.titre} » supprimé`,
      ariaLabel: `Annuler la suppression de « ${evenement.titre} »`,
      masquer: () => setEvenementsMasques((m) => new Set(m).add(evenement.id)),
      restaurer: retirer,
      supprimer: () => deleteEvenement(evenement.id),
      erreur: `Impossible de supprimer « ${evenement.titre} ». Réessaie.`,
      onSupprime: () => {
        void queryClient.invalidateQueries({ queryKey: queryKeys.evenements }).then(retirer);
      },
    });
  }

  function handleChangeDate(date: Date) {
    if (date.getTime() > selectedDate.getTime()) setDirection(1);
    else if (date.getTime() < selectedDate.getTime()) setDirection(-1);
    setSelectedDate(date);
  }

  // Vue Liste : pas de période à parcourir.
  function changerPeriode(sens: 1 | -1) {
    if (view === "jour") handleChangeDate(addDays(selectedDate, sens));
    else if (view === "semaine") handleChangeDate(addWeeks(selectedDate, sens));
    else if (view === "mois") handleChangeDate(addMonths(selectedDate, sens));
  }

  // Raccourcis clavier : ←/→ période, t aujourd'hui, n nouvelle tâche,
  // e nouvel événement. Inactifs pendant la saisie ou quand une fenêtre est ouverte.
  useEffect(() => {
    function surTouche(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const cible = e.target as HTMLElement | null;
      if (cible && (cible.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(cible.tagName))) return;
      if (fabOpen || evenementForm !== null || document.querySelector('[role="dialog"]')) return;
      // Dans la grille (focalisable, défilante), les flèches servent au défilement.
      if ((e.key === "ArrowLeft" || e.key === "ArrowRight") && cible?.closest('[role="region"], [data-swipe-ignore]')) return;
      if (e.key === "ArrowLeft") changerPeriode(-1);
      else if (e.key === "ArrowRight") changerPeriode(1);
      else if (e.key === "t") handleChangeDate(startOfToday());
      else if (e.key === "j") changerVue("jour");
      else if (e.key === "s") changerVue("semaine");
      else if (e.key === "m") changerVue("mois");
      else if (e.key === "l") changerVue("liste");
      else if (e.key === "n") {
        setMenuAjoutOpen(false);
        setFabOpen(true);
      } else if (e.key === "e") {
        setMenuAjoutOpen(false);
        setEvenementForm({});
      } else return;
      e.preventDefault();
    }
    window.addEventListener("keydown", surTouche);
    return () => window.removeEventListener("keydown", surTouche);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [view, selectedDate, fabOpen, evenementForm]);

  function gererToucheDebut(e: React.TouchEvent<HTMLDivElement>) {
    // Pinch-zoom (T13) : dès qu'un deuxième doigt se pose, le geste n'est
    // plus un swipe de période.
    if (e.touches.length > 1) {
      swipeAnnulePourGesteRef.current = true;
      return;
    }
    const cible = e.target as HTMLElement;
    const ignoreEl = cible.closest<HTMLElement>("[data-swipe-ignore]");
    swipeIgnoreElRef.current = ignoreEl;
    swipeIgnoreScrollLeftDebutRef.current = ignoreEl?.scrollLeft ?? 0;
    const touche = e.touches[0];
    toucheDebutRef.current = { x: touche.clientX, y: touche.clientY };
    swipeAnnulePourGesteRef.current = false;
  }

  function gererToucheMove(e: React.TouchEvent<HTMLDivElement>) {
    const debut = toucheDebutRef.current;
    if (!debut || swipeAnnulePourGesteRef.current) return;
    if (e.touches.length > 1) {
      swipeAnnulePourGesteRef.current = true;
      return;
    }
    const touche = e.touches[0];
    if (Math.abs(touche.clientY - debut.y) > TOLERANCE_SWIPE_VERTICAL_PX) {
      swipeAnnulePourGesteRef.current = true;
    }
  }

  function gererToucheFin(e: React.TouchEvent<HTMLDivElement>) {
    // Un doigt levé alors qu'un autre reste posé : fin de pinch, pas swipe.
    if (e.touches.length > 0) return;
    const debut = toucheDebutRef.current;
    const annule = swipeAnnulePourGesteRef.current;
    const ignoreEl = swipeIgnoreElRef.current;
    const aDefileHorizontalement =
      ignoreEl !== null && Math.abs(ignoreEl.scrollLeft - swipeIgnoreScrollLeftDebutRef.current) > 2;
    toucheDebutRef.current = null;
    swipeAnnulePourGesteRef.current = false;
    swipeIgnoreElRef.current = null;
    if (!debut) return;

    const touche = e.changedTouches[0];
    const deltaX = touche.clientX - debut.x;
    const deltaY = touche.clientY - debut.y;
    if (
      annule ||
      aDefileHorizontalement ||
      Math.abs(deltaX) < SEUIL_SWIPE_HORIZONTAL_PX ||
      Math.abs(deltaY) > TOLERANCE_SWIPE_VERTICAL_PX
    ) {
      return;
    }

    changerPeriode(deltaX < 0 ? 1 : -1);
  }

  return (
    // pb-12 : les dernières cartes se dégagent du « + » flottant (comme Tâches).
    <div className="flex flex-col gap-4 pb-12">
      {menuAjoutOpen && (
        <div
          aria-hidden
          data-masquer-saisie
          className="fixed inset-0 z-30"
          onClick={() => setMenuAjoutOpen(false)}
        />
      )}
      <div
        data-masquer-saisie
        className="fixed right-[max(1rem,calc(50%-20rem))] z-40 flex flex-col-reverse items-end gap-2"
        style={{ bottom: "calc(env(safe-area-inset-bottom) + 5.625rem + var(--decalage-seance, 0px))" }}
      >
        <button
          ref={fabRef}
          type="button"
          onClick={() => setMenuAjoutOpen((v) => !v)}
          aria-label="Ajouter une tâche ou un événement"
          title="Ajouter (n : tâche, e : événement). Raccourcis : ←/→ période, t aujourd'hui, j/s/m/l vue"
          aria-keyshortcuts="n e"
          aria-expanded={menuAjoutOpen}
          aria-controls="agenda-choix-ajout"
          className="flex h-14 w-14 items-center justify-center rounded-full bg-kcal text-on-kcal shadow-float transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
        >
          <svg
            width="24"
            height="24"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.2"
            strokeLinecap="round"
            aria-hidden="true"
            className={reduceMotion ? "" : "transition-transform duration-200 ease-[var(--ease-out)]"}
            style={{ transform: menuAjoutOpen ? "rotate(45deg)" : undefined }}
          >
            <path d="M12 5v14M5 12h14" />
          </svg>
        </button>
        {menuAjoutOpen && (
          <div id="agenda-choix-ajout" role="group" aria-label="Ajouter" className="flex flex-col items-end gap-2">
            <button
              ref={premierChoixRef}
              type="button"
              onClick={() => {
                setMenuAjoutOpen(false);
                setEvenementForm({});
              }}
              className={CHOIX_AJOUT}
            >
              Événement
            </button>
            <button
              type="button"
              onClick={() => {
                setMenuAjoutOpen(false);
                setFabOpen(true);
              }}
              className={CHOIX_AJOUT}
            >
              Tâche
            </button>
          </div>
        )}
      </div>

      <AnimatePresence>
        {fabOpen && (
          <Modal key="nouvelle-tache" title="Nouvelle tâche" onClose={() => setFabOpen(false)}>
            <AddTaskForm
              listes={listes}
              tags={tags}
              defaultEcheance={toISODate(selectedDate)}
              onDone={(_id, avertissement) => {
                setFabOpen(false);
                queryClient.invalidateQueries({ queryKey: queryKeys.taches });
                // Création réussie mais tags/image en échec : ne pas le taire.
                if (avertissement) showToast(avertissement, DUREE_TOAST_AVERTISSEMENT_MS);
                else showToast("Tâche ajoutée");
              }}
            />
          </Modal>
        )}
      </AnimatePresence>

      <AnimatePresence>
        {evenementForm && (
          <Modal
            key="evenement"
            title={evenementForm.evenement ? "Modifier l'événement" : "Nouvel événement"}
            onClose={() => setEvenementForm(null)}
          >
            <EvenementForm
              evenement={evenementForm.evenement}
              dateParDefaut={toISODate(selectedDate)}
              heureInitiale={evenementForm.heure}
              onSaved={() => {
                setEvenementForm(null);
                showToast(evenementForm.evenement ? "Événement modifié" : "Événement ajouté");
                queryClient.invalidateQueries({ queryKey: queryKeys.evenements });
              }}
              onSupprimer={
                evenementForm.evenement ? () => supprimerEvenement(evenementForm.evenement!) : undefined
              }
            />
          </Modal>
        )}
      </AnimatePresence>

      {/* Contrôle segmenté commun du système (segments de 44 px, pastille
          glissante, anneau de focus) : plus de variante locale. */}
      <SegmentedControl
        options={VIEWS.map((v) => ({ value: v.key, label: v.label }))}
        value={view}
        onChange={changerVue}
        ariaLabel="Vue de l'agenda"
        glissant
      />

      {evenementsError && (
        <ErrorInline
          message="Événements indisponibles : ceux affichés peuvent être incomplets."
          retry={() => refetchEvenements()}
          niveau={2}
        />
      )}
      {actualisationKo && (
        <p role="status" className={errorText}>
          Actualisation impossible : dernières données affichées.
        </p>
      )}
      {etatListe === "chargement" ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-11 w-full rounded-2xl" />
          <Skeleton className="h-[55vh] w-full rounded-card" />
        </div>
      ) : etatListe === "erreur" || !taches ? (
        <div className="flex flex-col items-center gap-3 py-4 text-center" role="alert">
          <p className={errorText}>Erreur de chargement de l&apos;agenda. Réessaie.</p>
          <button type="button" onClick={() => refetchTaches()} className={secondaryButton}>
            Réessayer
          </button>
        </div>
      ) : (
        <>
          {view !== "liste" && (
            <div onTouchStart={gererToucheDebut} onTouchMove={gererToucheMove} onTouchEnd={gererToucheFin}>
              <div
                key={periodKey(view, selectedDate)}
                className={direction === 1 ? "agenda-glisse-suivant" : "agenda-glisse-precedent"}
              >
                {view === "jour" && (
                  <DayView
                    taches={taches}
                    listes={listes}
                    tags={tags}
                    creneaux={creneaux}
                    exceptions={exceptions}
                    evenements={evenements}
                    feries={feries}
                    selectedDate={selectedDate}
                    onChangeDate={handleChangeDate}
                    tacheEnSurbrillanceId={tacheEnSurbrillanceId}
                    onSelectTache={handleSelectTache}
                    onSelectEvenement={(evenement) => setEvenementForm({ evenement })}
                    onCreerEvenement={(heure) => setEvenementForm({ heure })}
                    evenementsFiables={evenementsFiables}
                  />
                )}
                {view === "semaine" && (
                  <WeekView
                    taches={taches}
                    creneaux={creneaux}
                    exceptions={exceptions}
                    evenements={evenements}
                    feries={feries}
                    selectedDate={selectedDate}
                    onChangeDate={handleChangeDate}
                    onSelectDay={selectDay}
                    onSelectEvenement={(evenement) => setEvenementForm({ evenement })}
                    onSelectTache={(id, jour) => {
                      selectDay(jour);
                      handleSelectTache(id);
                    }}
                    evenementsFiables={evenementsFiables}
                    evenementsEnChargement={evenementsEnChargement}
                  />
                )}
                {view === "mois" && (
                  <MonthView
                    taches={taches}
                    evenements={evenements}
                    feries={feries}
                    creneaux={creneaux}
                    exceptions={exceptions}
                    selectedDate={selectedDate}
                    onChangeDate={handleChangeDate}
                    onSelectDay={selectDay}
                    evenementsFiables={evenementsFiables}
                    evenementsEnChargement={evenementsEnChargement}
                  />
                )}
              </div>
            </div>
          )}
          {view === "liste" && (
            <ListView
              taches={taches}
              evenements={evenements}
              feries={feries}
              listes={listes}
              tags={tags}
              onSelectEvenement={(evenement) => setEvenementForm({ evenement })}
              fenetreEvenements={{ debut: fenetreDebut, fin: fenetreFin }}
              evenementsEnChargement={evenementsEnChargement}
            />
          )}
        </>
      )}
    </div>
  );
}
