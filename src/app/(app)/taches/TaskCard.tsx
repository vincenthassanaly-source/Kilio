"use client";

import { supprimerTachesOuEnFile } from "./suppressionHorsLigne";
import { IconeDescendre, IconeMonter, IconeSupprimer } from "./iconesOrdre";
import { memo, useCallback, useEffect, useRef, useState, useTransition, type CSSProperties } from "react";
import dynamic from "next/dynamic";
import Image from "next/image";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { motion, AnimatePresence, useReducedMotion } from "framer-motion";
import {
  annulerCochage,
  createSousTache,
  deleteSousTache,
  reordonnerSousTaches,
  toggleSousTache,
  setTacheFait,
  type TacheAvecRelations,
} from "@/app/actions/taches";
import { queryKeys } from "@/lib/query/keys";
import { restaurerElement } from "@/lib/query/rollback";
import { showActionToast, showToast } from "@/components/toast/toast-store";
import type { Enums, Tables } from "@/lib/supabase/types";
import { card, dangerButton, input, listCard, metaText, pillTag, textButton } from "@/lib/ui";
import { badgeEnRetard } from "@/lib/taches/badges";
import { runAction } from "@/lib/actions/runAction";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import type { ActionResult } from "@/lib/actions/result";
import { libelleDuree } from "@/lib/taches/compute";
import { aujourdhuiISO } from "@/lib/date/recurrence";
import { masquerTaches, reafficherTaches, useTachesMasquees } from "@/lib/taches/masquees";
import { CheckToggle } from "@/components/CheckToggle";
import { ImageLightbox } from "@/components/ImageLightbox";
import { useBackClose } from "@/hooks/useBackClose";
import { vibrate } from "@/lib/haptics";
import { enqueueAction, isNetworkError } from "@/lib/offline/queue";
import { oublierActionsPerimees } from "@/lib/offline/perimees";

const AddTaskForm = dynamic(() => import("./AddTaskForm").then((m) => m.AddTaskForm), { ssr: false });

// Échéance en langage courant : « Aujourd'hui », « Demain », « Hier », puis
// jour et mois (l'année n'apparaît que si elle diffère de l'année en cours).
export function formatEcheance(iso: string, aujourdhui: string = aujourdhuiISO()) {
  const jour = new Date(`${iso}T00:00:00`);
  const ref = new Date(`${aujourdhui}T00:00:00`);
  const ecart = Math.round((jour.getTime() - ref.getTime()) / 86_400_000);
  if (ecart === 0) return "Aujourd'hui";
  if (ecart === 1) return "Demain";
  if (ecart === -1) return "Hier";
  return jour.toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    ...(jour.getFullYear() !== ref.getFullYear() ? { year: "numeric" } : {}),
  });
}

const PRIORITE_LABELS: Record<Enums<"priorite_tache">, string> = {
  aucune: "Aucune",
  basse: "Basse",
  moyenne: "Moyenne",
  haute: "Haute",
};

// Réutilise les couleurs de module existantes (accent-agenda/carbs/alert)
// plutôt que d'en introduire de nouvelles : basse = bleu (calme), moyenne =
// orange, haute = rouge/alerte.
const PRIORITE_BADGE: Record<Enums<"priorite_tache">, string> = {
  aucune: "",
  basse: "bg-agenda/10 text-agenda",
  moyenne: "bg-carbs/10 text-carbs",
  haute: "bg-alert/10 text-alert",
};

function couleurStyle(couleur: string | null): React.CSSProperties | undefined {
  if (!couleur) return undefined;
  // `oklab` et non `oklch` : l'encre étant verte, un mélange en teinte ferait
  // virer le violet au bleu et le rouge au brun ; la pastille ne dirait plus la
  // couleur choisie.
  return { backgroundColor: `${couleur}1a`, color: `color-mix(in oklab, ${couleur} 55%, var(--ink))` };
}

// Accent de carte par couleur de liste (Agenda uniquement, cf. prop
// `colorByListe` de TaskCard) : fond très clair (même opacité que
// couleurStyle) + bordure plus marquée pour se distinguer du fond d'écran
// en thème sombre, sans écraser les classes `listCard` (forme/ombre).
// Pas de couleur de liste (ex. "Général") -> undefined, on garde le
// `bg-surface`/`border-line` par défaut de `listCard`.
function carteAccentStyle(couleur: string | null | undefined): React.CSSProperties | undefined {
  if (!couleur) return undefined;
  return { backgroundColor: `${couleur}1a`, borderColor: `${couleur}4d` };
}

// Poignée de drag dédiée (6 points), plutôt qu'une carte entière
// "appui long" comme les tuiles de la page d'accueil : sur une LISTE
// VERTICALE, le geste de drag (déplacer haut/bas) est sur le même axe que
// le scroll de la page, contrairement à une grille 2D où pan-y peut laisser
// le scroll vertical natif cohabiter avec le drag (cf. commentaire
// touchAction dans ModulesGrid.tsx). Poser `touchAction: "none"` sur la
// carte entière bloquerait tout scroll dès qu'un doigt touche une tâche ;
// le limiter à cette petite poignée laisse le reste de la carte
// scrollable normalement.
const GRIP_ICON = (
  <svg width="15" height="15" viewBox="0 0 16 16" fill="currentColor" aria-hidden="true">
    <circle cx="5" cy="3" r="1.3" />
    <circle cx="11" cy="3" r="1.3" />
    <circle cx="5" cy="8" r="1.3" />
    <circle cx="11" cy="8" r="1.3" />
    <circle cx="5" cy="13" r="1.3" />
    <circle cx="11" cy="13" r="1.3" />
  </svg>
);

// Repère de tâche récurrente : tracé du même jeu que les autres icônes (2 px,
// bouts ronds), plutôt que le glyphe ↻ dont le rendu dépend de la police.
const RECURRENCE_ICON = (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M20 12a8 8 0 1 1-2.34-5.66" />
    <path d="M20 4v4.5h-4.5" />
  </svg>
);

// Courbe `--ease-out` de globals.css (cubic-bezier(0.22, 1, 0.36, 1)), pour
// framer-motion qui ne lit pas les variables CSS : entrée, sortie et bascule
// en édition décélèrent comme le reste de l'app.
const EASE_OUT = [0.22, 1, 0.36, 1] as const;
const CARTE_TRANSITION = { duration: 0.18, ease: EASE_OUT };

// Boutons de ligne des sous-tâches : zone de tap de 44 px de haut (au lieu
// des glyphes nus d'environ 10×24 px relevés par l'audit), anneau de focus.
const sousTacheBouton =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-surface-alt disabled:opacity-30 disabled:hover:bg-transparent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";

function SousTachesList({ tache }: { tache: TacheAvecRelations }) {
  const [isPending, startTransition] = useTransition();
  const [titre, setTitre] = useState("");
  // Sous-tâches masquées le temps du toast « Annuler » (suppression différée).
  const [masquees, setMasquees] = useState<ReadonlySet<string>>(() => new Set());
  const queryClient = useQueryClient();
  const visibles = tache.sous_taches.filter((s) => !masquees.has(s.id));

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: queryKeys.taches });
  }

  // Contrat T1 : `runAction` ne laisse jamais une erreur remonter à
  // error.tsx ; l'échec s'affiche en toast `role="alert"`.
  function executer(action: () => Promise<ActionResult>) {
    startTransition(async () => {
      const resultat = await runAction(action);
      if (resultat.ok) invalidate();
    });
  }

  function handleAjouter(e: React.FormEvent) {
    e.preventDefault();
    const trimmed = titre.trim();
    if (!trimmed) return;
    // Le champ n'est vidé qu'après succès : un échec garde la saisie.
    startTransition(async () => {
      const resultat = await runAction(() => createSousTache(tache.id, trimmed));
      if (resultat.ok) {
        setTitre("");
        invalidate();
      }
    });
  }

  function handleSupprimer(sousTache: Tables<"sous_taches">) {
    supprimerAvecAnnulation({
      texte: `« ${sousTache.titre} » supprimée`,
      ariaLabel: `Annuler la suppression de « ${sousTache.titre} »`,
      masquer: () => setMasquees((m) => new Set(m).add(sousTache.id)),
      restaurer: () =>
        setMasquees((m) => {
          const suivant = new Set(m);
          suivant.delete(sousTache.id);
          return suivant;
        }),
      supprimer: () => deleteSousTache(sousTache.id),
      erreur: `Impossible de supprimer « ${sousTache.titre} ». Réessaie.`,
      onSupprime: invalidate,
    });
  }

  return (
    <div className="mt-1 flex flex-col gap-1.5 border-t border-line pt-2">
      {visibles.length > 0 && (
        <ul className="flex flex-col">
          {visibles.map((sousTache, index) => (
            <li key={sousTache.id} className="flex items-center gap-1">
              <CheckToggle
                checked={sousTache.fait}
                disabled={isPending}
                onToggle={() => executer(() => toggleSousTache(sousTache.id, !sousTache.fait))}
                size={17}
                label={`Marquer « ${sousTache.titre} » comme ${sousTache.fait ? "non fait" : "fait"}`}
                // Lignes de 44 px : la zone de tap du CheckToggle n'a plus
                // besoin d'être étendue au-delà (voir
                // reports/2026-09-16-fix-dashboard-audit-constats-1-2.md).
                hitSlop={1}
              />
              <span
                className={`ml-1 min-w-0 flex-1 break-words text-label ${
                  sousTache.fait ? "text-ink-2 line-through" : "text-ink"
                }`}
              >
                {sousTache.titre}
              </span>
              <button
                type="button"
                disabled={isPending || index === 0}
                onClick={() => executer(() => reordonnerSousTaches(tache.id, sousTache.id, "haut"))}
                className={`${sousTacheBouton} text-ink-2`}
                aria-label={`Monter « ${sousTache.titre} »`}
              >
                <IconeMonter />
              </button>
              <button
                type="button"
                disabled={isPending || index === visibles.length - 1}
                onClick={() => executer(() => reordonnerSousTaches(tache.id, sousTache.id, "bas"))}
                className={`${sousTacheBouton} text-ink-2`}
                aria-label={`Descendre « ${sousTache.titre} »`}
              >
                <IconeDescendre />
              </button>
              <button
                type="button"
                disabled={isPending}
                onClick={() => handleSupprimer(sousTache)}
                // Suppression de ligne : neutre au repos, rouge au survol, toujours annulable.
                className={`${sousTacheBouton} text-ink-2 hover:text-alert focus-visible:text-alert`}
                aria-label={`Supprimer « ${sousTache.titre} »`}
              >
                <IconeSupprimer />
              </button>
            </li>
          ))}
        </ul>
      )}
      <form onSubmit={handleAjouter} className="flex gap-2">
        <input
          value={titre}
          onChange={(e) => setTitre(e.target.value)}
          placeholder="+ Sous-tâche…"
          aria-label="Nouvelle sous-tâche"
          name="sous-tache"
          autoComplete="off"
          className={`${input} min-h-11 min-w-0 flex-1 py-2`}
        />
        <button
          type="submit"
          disabled={isPending || !titre.trim()}
          className="min-h-11 rounded-xl px-2 text-label font-semibold text-kcal disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
        >
          {isPending ? "Ajout…" : "Ajouter"}
        </button>
      </form>
    </div>
  );
}

function TacheImagesRow({ tache }: { tache: TacheAvecRelations }) {
  const [lightboxSrc, setLightboxSrc] = useState<string | null>(null);

  if (tache.images.length === 0) return null;

  return (
    <>
      <div className="flex flex-wrap gap-2 pt-0.5">
        {tache.images.map((image, i) => (
          <button
            key={image.id}
            type="button"
            onClick={() => setLightboxSrc(image.url)}
            className="h-14 w-14 shrink-0 overflow-hidden rounded-xl border border-line transition-opacity hover:opacity-90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
            aria-label={tache.images.length > 1 ? `Agrandir l'image ${i + 1} sur ${tache.images.length}` : "Agrandir l'image"}
          >
            <Image src={image.url} alt="" width={56} height={56} className="h-full w-full object-cover" />
          </button>
        ))}
      </div>
      {lightboxSrc && <ImageLightbox src={lightboxSrc} onClose={() => setLightboxSrc(null)} />}
    </>
  );
}

// Appui long (tactile/stylet) sur une carte : entre en mode sélection. Annulé
// par un défilement ou un glisser (> 8 px), par un relâchement ou par la poignée
// de réordonnancement. Le clic qui suit un appui long réussi est avalé
// (`consommeClic`) pour ne pas ouvrir l'édition de la tâche.
const DELAI_APPUI_LONG_MS = 450;
const TOLERANCE_APPUI_LONG_PX = 8;

function useAppuiLong(onAppuiLong: (() => void) | undefined) {
  const minuteur = useRef<number | null>(null);
  const depart = useRef<{ x: number; y: number } | null>(null);
  const declenche = useRef(false);

  const annuler = useCallback(() => {
    if (minuteur.current !== null) window.clearTimeout(minuteur.current);
    minuteur.current = null;
    depart.current = null;
  }, []);
  useEffect(() => annuler, [annuler]);

  // Les gestes restent branchés même sans `onAppuiLong` : l'appui long vient de
  // faire passer la carte en mode sélection, et le clic du relâchement, encore à
  // venir, décocherait aussitôt la tâche choisie.
  return {
    onPointerDown: (e: React.PointerEvent) => {
      declenche.current = false;
      if (!onAppuiLong || e.pointerType === "mouse" || !e.isPrimary) return;
      // Ni la poignée, ni un champ (ajout de sous-tâche) : un appui long y sert
      // à coller ou à placer le curseur.
      if ((e.target as HTMLElement).closest("[data-drag-handle], input, textarea")) return;
      depart.current = { x: e.clientX, y: e.clientY };
      minuteur.current = window.setTimeout(() => {
        minuteur.current = null;
        declenche.current = true;
        vibrate(20);
        onAppuiLong();
      }, DELAI_APPUI_LONG_MS);
    },
    onPointerMove: (e: React.PointerEvent) => {
      const d = depart.current;
      if (d && Math.hypot(e.clientX - d.x, e.clientY - d.y) > TOLERANCE_APPUI_LONG_PX) annuler();
    },
    onPointerUp: () => {
      annuler();
      // Pas toujours de clic après un appui long : n'avale pas le tap suivant.
      window.setTimeout(() => {
        declenche.current = false;
      }, 300);
    },
    onPointerCancel: annuler,
    onPointerLeave: annuler,
    // Évite le menu contextuel natif du navigateur après un appui long tactile.
    onContextMenu: (e: React.MouseEvent) => {
      if (declenche.current || minuteur.current !== null) e.preventDefault();
    },
    onClickCapture: (e: React.MouseEvent) => {
      if (!declenche.current) return;
      declenche.current = false;
      e.preventDefault();
      e.stopPropagation();
    },
  };
}

// Liaison dnd-kit fournie par SortableTaskCard (seul module à importer
// @dnd-kit) : TaskCard reste ainsi exempt de dnd-kit pour l'Agenda.
export type TaskCardSortable = {
  setNodeRef: (node: HTMLElement | null) => void;
  attributes: object;
  listeners: object | undefined;
  style: CSSProperties;
  isDragging: boolean;
};

export const TaskCardView = memo(function TaskCardView({
  tache,
  listes,
  tags,
  sortable,
  colorByListe = false,
  highlighted = false,
  selectionMode = false,
  selected = false,
  onToggleSelect,
  onEnterSelect,
  aujourdhui = aujourdhuiISO(),
}: {
  tache: TacheAvecRelations;
  listes: Tables<"listes_taches">[];
  tags: Tables<"tags">[];
  // Fourni uniquement par SortableTaskCard (liste active en vue non
  // filtrée, cf. TasksList) : les tâches archivées ne sont jamais
  // réordonnables (leur affichage suit updated_at, pas ordre). Absent :
  // carte statique (archivées, agenda), sans dnd-kit.
  sortable?: TaskCardSortable;
  // Teinte le fond/la bordure de la carte avec la couleur de la liste de la
  // tâche (cf. couleurStyle) : uniquement utilisé par les 3 vues Agenda
  // (DayView, ListView, ArchivedTasksSection), où le fond des cartes se
  // confondait avec celui de l'écran en thème sombre. La page /taches garde
  // son rendu neutre habituel (valeur par défaut `false`).
  colorByListe?: boolean;
  // Tâche ciblée par un deep-link de notification (cf. AgendaView/DayView) :
  // scrollée en vue et mise en surbrillance temporairement à l'apparition.
  highlighted?: boolean;
  // Mode « Sélectionner » de /taches : la carte devient une case à cocher
  // géante (tap = sélectionner), sans actions ni glisser-déposer.
  selectionMode?: boolean;
  selected?: boolean;
  onToggleSelect?: (id: string) => void;
  // Entrée dans le mode sélection depuis cette carte (appui long, ou bouton
  // visible au survol/focus sur desktop). Absent : pas de geste (Agenda…).
  onEnterSelect?: (id: string) => void;
  // Jour courant tenu par l'écran (voir TasksList) ; à défaut, celui du rendu.
  aujourdhui?: string;
}) {
  const [editing, setEditing] = useState(false);
  const appuiLong = useAppuiLong(onEnterSelect && !selectionMode ? () => onEnterSelect(tache.id) : undefined);
  useBackClose(editing, () => setEditing(false));
  // Rend le focus au titre quand l'édition se ferme (clavier, lecteur d'écran).
  const boutonTitreRef = useRef<HTMLButtonElement | null>(null);
  const editionDejaOuverte = useRef(false);
  // Ramène la carte ouverte (boutons du bas compris) dans la zone visible, au-
  // dessus de la barre du bas (voir scroll-mb sur le <li>). Posé au montage du
  // <li> : AnimatePresence mode="wait" ne le monte qu'après la sortie de la carte.
  const observeEdition = useRef<ResizeObserver | null>(null);
  const editRef = useCallback((el: HTMLLIElement | null) => {
    observeEdition.current?.disconnect();
    observeEdition.current = null;
    if (!el) return;
    const zone = el.closest("main");
    if (!zone) return;
    // Le formulaire est chargé à la demande (dynamic) et la carte grandit après
    // son montage : on recale à chaque changement de taille, pendant 1,5 s.
    const recaler = () => {
      const barre = document.querySelector("nav[aria-label]");
      if (!barre) return;
      // Dernier pixel visible : sommet de la barre du bas ou du « + » flottant
      // (le plus haut des deux), moins un peu d'air.
      const fab = document.querySelector('button[aria-label="Ajouter une tâche"]');
      const sommet = Math.min(barre.getBoundingClientRect().top, fab?.getBoundingClientRect().top ?? Infinity);
      const trop = el.getBoundingClientRect().bottom - (sommet - 16);
      // Doux, sauf si le mouvement réduit est demandé.
      const reduit = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      if (trop > 0) zone.scrollBy({ top: trop, behavior: reduit ? "auto" : "smooth" });
    };
    const observer = new ResizeObserver(recaler);
    observer.observe(el);
    observeEdition.current = observer;
    window.setTimeout(() => observer.disconnect(), 1500);
    requestAnimationFrame(recaler);
  }, []);
  useEffect(() => {
    if (editing) editionDejaOuverte.current = true;
    else if (editionDejaOuverte.current) {
      editionDejaOuverte.current = false;
      boutonTitreRef.current?.focus();
    }
  }, [editing]);
  const [expanded, setExpanded] = useState(false);
  const masquees = useTachesMasquees();
  const reduceMotion = useReducedMotion() ?? false;
  // Bascule carte compacte <-> formulaire d'édition : cross-fade (comme
  // AnimatedAddCard) plutôt que `layout`, qui interpolerait les dimensions
  // très différentes des deux états et produirait un effet d'étirement.
  // Arrivée 220 ms en décélération (--ease-out), sortie plus courte (120 ms).
  const editSwapTransition = reduceMotion ? { duration: 0 } : { duration: 0.22, ease: EASE_OUT };
  const editSwapInitial = reduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.98 };
  const editSwapAnimate = { opacity: 1, scale: 1 };
  const editSwapExit = reduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.98, transition: { duration: 0.12 } };
  const queryClient = useQueryClient();
  const setNodeRef = sortable?.setNodeRef;
  const isDragging = sortable?.isDragging ?? false;
  const highlightRef = useRef<HTMLLIElement | null>(null);
  // Variante `sortable` : le <li> porte déjà le ref de dnd-kit, on y
  // ajoute celui de la surbrillance (un même nœud, deux consommateurs).
  const setReorderableRef = useCallback(
    (node: HTMLLIElement | null) => {
      setNodeRef?.(node);
      highlightRef.current = node;
    },
    [setNodeRef]
  );
  useEffect(() => {
    if (highlighted) {
      // Scroll instantané pour qui a demandé de réduire les animations.
      highlightRef.current?.scrollIntoView({
        behavior: reduceMotion ? "auto" : "smooth",
        block: "center",
      });
    }
  }, [highlighted, reduceMotion]);

  function invalidateTaches() {
    queryClient.invalidateQueries({ queryKey: queryKeys.taches });
  }

  // Cocher/décocher est l'action la plus fréquente sur une tâche : mise à
  // jour optimiste du cache (le cercle bascule à l'instant du tap), rollback
  // silencieux + toast discret si le serveur échoue. La logique de
  // récurrence (échéance suivante) reste calculée côté serveur ; on ne
  // l'approxime pas ici, `onSettled` réconcilie avec l'état réel.
  // `networkMode: "always"` (ici) : par défaut,
  // TanStack Query met une mutation en pause tant qu'il se croit hors ligne
  // (onMutate s'exécute, mutationFn jamais) : le repli Dexie ci-dessous n'était
  // alors jamais atteint, la coche restait en mémoire et se perdait si l'app
  // était fermée avant le retour du réseau. Ici mutationFn doit s'exécuter :
  // hors ligne, toggleTache échoue en erreur réseau et l'action est mise en
  // file (enqueueAction), rejouée au retour du réseau par useOnlineSync.
  const toggleMutation = useMutation({
    networkMode: "always",
    // `enfile` : l'action est partie en file hors ligne au lieu du serveur. Dans
    // ce cas on NE réactualise PAS depuis le serveur (voir onSettled) : il
    // n'a pas encore l'écriture et rétablirait l'ancien état à l'écran.
    // L'échéance vue est transmise au serveur : cocher une récurrente avance
    // l'échéance, la garde évite qu'une coche rejouée en avance une seconde fois.
    mutationFn: async (): Promise<{ enfile: boolean }> => {
      vibrate();
      const nextFait = !tache.fait;
      try {
        await setTacheFait(tache.id, nextFait, tache.echeance);
        void oublierActionsPerimees("taches", "setTacheFait", [tache.id, nextFait]);
        return { enfile: false };
      } catch (err) {
        if (!isNetworkError(err)) throw err;
        await enqueueAction("taches", "setTacheFait", [tache.id, nextFait, tache.echeance]);
        showToast("Enregistré, sera synchronisé à la reconnexion");
        return { enfile: true };
      }
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: queryKeys.taches });
      const previous = queryClient.getQueryData<TacheAvecRelations[]>(queryKeys.taches);
      queryClient.setQueryData<TacheAvecRelations[]>(queryKeys.taches, (old) =>
        old?.map((t) => (t.id === tache.id ? { ...t, fait: !t.fait } : t))
      );
      // État d'avant la coche, pour « Annuler » (le rendu suivant voit déjà
      // l'état optimiste).
      return { previous, avaitFait: tache.fait, echeance: tache.echeance, sousTachesFaites: tache.sous_taches.filter((s) => s.fait).map((s) => s.id) };
    },
    onError: (_err, _vars, context) => {
      restaurerElement(queryClient, queryKeys.taches, context?.previous, tache.id);
      showToast("Impossible de mettre à jour la tâche.");
    },
    // Action en file : l'état optimiste reste affiché jusqu'au rejeu, qui
    // invalide tout (Providers, useOnlineSync).
    onSettled: (resultat) => {
      if (!resultat?.enfile) invalidateTaches();
    },
    // Cocher est le geste le plus fréquent (et le plus facile à rater au
    // pouce) : toast « Annuler » comme pour une suppression. Pas d'annulation
    // d'une action encore en file hors ligne : elle n'a pas atteint le serveur.
    onSuccess: (resultat, _vars, context) => {
      if (resultat.enfile || !context || context.avaitFait) return;
      showActionToast(`« ${tache.titre} » faite`, {
        ariaLabel: `Annuler : « ${tache.titre} » faite`,
        onAction: () => {
          queryClient.setQueryData<TacheAvecRelations[]>(queryKeys.taches, (old) =>
            old?.map((t) =>
              t.id === tache.id ? { ...t, fait: false, echeance: tache.recurrence_frequence ? context.echeance : t.echeance } : t
            )
          );
          void runAction(
            // Une récurrente avait avancé son échéance : on la restaure.
            // Ses sous-tâches cochées avaient été décochées : on les recoche.
            () =>
              tache.recurrence_frequence && (context.sousTachesFaites.length > 0 || tache.recurrence_jour)
                ? // Jour du mois retenu (31 calé sur un 28 février) : la coche l'a effacé.
                  annulerCochage(
                    tache.id,
                    false,
                    context.echeance,
                    context.sousTachesFaites,
                    ...(tache.recurrence_jour ? [tache.recurrence_jour] : [])
                  )
                : annulerCochage(tache.id, false, tache.recurrence_frequence ? context.echeance : undefined),
            { erreur: "Impossible d'annuler. Réessaie.", onError: invalidateTaches }
          ).then((r) => {
            if (r.ok) invalidateTaches();
          });
        },
      });
    },
  });

  // Suppression différée avec toast « Annuler » (plus de confirmation
  // bloquante) : la carte est masquée tout de suite, l'appel serveur part à
  // l'expiration du toast.
  function handleSupprimer() {
    supprimerAvecAnnulation({
      texte: `« ${tache.titre} » supprimée`,
      ariaLabel: `Annuler la suppression de « ${tache.titre} »`,
      masquer: () => masquerTaches([tache.id]),
      restaurer: () => reafficherTaches([tache.id]),
      supprimer: () => supprimerTachesOuEnFile([tache.id]),
      erreur: `Impossible de supprimer « ${tache.titre} ». Réessaie.`,
      onSupprime: (data) => {
        // La carte reste masquée pour de bon (un id ne resert jamais) : la
        // réafficher après l'actualisation la faisait revenir en fantôme quand
        // celle-ci échouait. En file hors ligne, le rejeu actualisera.
        if (!(data as { enfile?: boolean } | undefined)?.enfile) invalidateTaches();
      },
    });
  }

  // Masquée le temps du toast « Annuler » d'une suppression (aussi pour les
  // cartes de l'Agenda, qui ne passent pas par TasksList).
  if (masquees.has(tache.id)) return null;

  if (editing) {
    return (
      <AnimatePresence mode="wait" propagate>
        <motion.li
          ref={editRef}
          key="edit"
          initial={editSwapInitial}
          animate={editSwapAnimate}
          exit={editSwapExit}
          transition={editSwapTransition}
          className={`${card} mb-28 scroll-mb-[calc(env(safe-area-inset-bottom)+8rem)]`}
        >
          <AddTaskForm
            enLigne
            tache={tache}
            listes={listes}
            tags={tags}
            onDone={() => {
              setEditing(false);
              invalidateTaches();
            }}
          />
          {/* Sous-tâches modifiables dans la tâche ouverte : c'est ici qu'on en
              ajoute une première. */}
          <SousTachesList tache={tache} />
          <div className="mt-2 flex items-center justify-between gap-2">
            <button type="button" onClick={() => setEditing(false)} className={textButton}>
              Annuler
            </button>
            <button
              type="button"
              onClick={() => {
                setEditing(false);
                handleSupprimer();
              }}
              className={dangerButton}
            >
              Supprimer
            </button>
          </div>
        </motion.li>
      </AnimatePresence>
    );
  }

  const sousTachesFaites = tache.sous_taches.filter((s) => s.fait).length;
  const enRetard = !tache.fait && tache.echeance !== null && tache.echeance < aujourdhui;

  const content = (
    <>
      <div
        className={`flex items-start gap-3 ${selectionMode ? "cursor-pointer" : ""}`}
        {...appuiLong}
        onClick={
          selectionMode
            ? (e) => {
                // Le clic sur la pastille a déjà basculé via son propre
                // onToggle : sans ce garde, il remonte ici et re-bascule.
                if ((e.target as HTMLElement).closest("button")) return;
                onToggleSelect?.(tache.id);
              }
            : undefined
        }
      >
        {sortable && !selectionMode && (
          <button
            type="button"
            className="relative -ml-1 -mr-2 mt-[-2px] flex h-11 w-8 shrink-0 items-center justify-center rounded-xl text-ink-2 after:absolute after:-inset-x-1 after:inset-y-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
            style={{ touchAction: "none", WebkitTouchCallout: "none" }}
            data-drag-handle
            aria-label={`Réordonner « ${tache.titre} »`}
            {...sortable.attributes}
            {...sortable.listeners}
          >
            {GRIP_ICON}
          </button>
        )}
        {selectionMode ? (
          <CheckToggle
            checked={selected}
            onToggle={() => onToggleSelect?.(tache.id)}
            className="mt-0.5"
            label={`${selected ? "Désélectionner" : "Sélectionner"} « ${tache.titre} »`}
          />
        ) : (
          <CheckToggle
            checked={tache.fait}
            disabled={toggleMutation.isPending}
            onToggle={() => toggleMutation.mutate()}
            className="mt-0.5"
            label={`Marquer « ${tache.titre} » comme ${tache.fait ? "non fait" : "fait"}`}
          />
        )}
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex min-w-0 items-start justify-between gap-2">
            {selectionMode ? (
              <p
                id={`tache-titre-${tache.id}`}
                className={`min-w-0 flex-1 whitespace-normal break-words line-clamp-3 text-body font-semibold text-ink ${tache.fait ? "text-ink-2 line-through" : ""}`}
              >
                {tache.titre}
              </p>
            ) : (
              <button
                ref={boutonTitreRef}
                id={`tache-titre-${tache.id}`}
                type="button"
                onClick={() => setEditing(true)}
                className={`relative min-w-0 flex-1 whitespace-normal break-words line-clamp-3 rounded-md text-left text-body font-semibold text-ink after:absolute after:inset-x-0 after:-inset-y-[11px] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 ${tache.fait ? "text-ink-2 line-through" : ""}`}
              >
                {tache.titre}
                <span className="sr-only"> (modifier)</span>
              </button>
            )}
            {tache.recurrence_frequence && (
              <span className="mt-[3px] shrink-0 text-ink-2">
                {RECURRENCE_ICON}
                <span className="sr-only">Tâche récurrente</span>
              </span>
            )}
          </div>

          {(tache.echeance || tache.duree_minutes) && (
            <span className={`${metaText} flex flex-wrap items-center gap-x-1.5 gap-y-1`}>
              {enRetard && <span className={badgeEnRetard}>En retard</span>}
              {tache.echeance && formatEcheance(tache.echeance, aujourdhui)}
              {tache.heure &&
                (tache.heure_fin
                  ? ` de ${tache.heure.slice(0, 5)} à ${tache.heure_fin.slice(0, 5)}`
                  : ` à ${tache.heure.slice(0, 5)}`)}
              {tache.duree_minutes ? `${tache.echeance ? " · " : ""}${libelleDuree(tache.duree_minutes)}` : ""}
            </span>
          )}

          <div className="flex flex-wrap items-center gap-1.5">
            {tache.liste && (
              <span className={`${pillTag} max-w-full truncate`} style={couleurStyle(tache.liste.couleur)}>
                {tache.liste.nom}
              </span>
            )}
            {tache.priorite !== "aucune" && (
              <span
                className={`shrink-0 rounded-full px-2.5 py-1 text-micro font-semibold ${PRIORITE_BADGE[tache.priorite]}`}
              >
                <span className="sr-only">Priorité </span>
                {PRIORITE_LABELS[tache.priorite]}
              </span>
            )}
            {tache.programme_jour && (
              <span className={pillTag}>Éphémère</span>
            )}
            {tache.tags.map((tag) => (
              <span key={tag.id} className={`${pillTag} max-w-full truncate`} style={couleurStyle(tag.couleur)}>
                #{tag.nom}
              </span>
            ))}
            {/* Compteur seul (plus de « + sous-tâches » sur chaque carte) : on en
                ajoute en ouvrant la tâche par son titre. */}
            {tache.sous_taches.length > 0 &&
              (selectionMode ? (
                <span className={pillTag}>{`${sousTachesFaites}/${tache.sous_taches.length}`}</span>
              ) : (
                <button
                  type="button"
                  aria-expanded={expanded}
                  aria-label={`Sous-tâches : ${sousTachesFaites} sur ${tache.sous_taches.length} terminées`}
                  onClick={() => setExpanded((v) => !v)}
                  className={`${pillTag} relative inline-flex items-center gap-1 tabular-nums after:absolute after:inset-x-0 after:-inset-y-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2`}
                >
                  {`${sousTachesFaites}/${tache.sous_taches.length}`}
                  {/* Seule pastille qui s'ouvre : le chevron la distingue des étiquettes voisines. */}
                  <svg
                    width="11"
                    height="11"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2.6"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className={`transition-transform duration-150 ease-[var(--ease-out)] ${expanded ? "rotate-180" : ""}`}
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>
              ))}
          </div>

          {tache.notes && (
            <p className="line-clamp-2 whitespace-pre-wrap text-small text-ink-2">{tache.notes}</p>
          )}

          {!selectionMode && <TacheImagesRow tache={tache} />}

          {expanded && !selectionMode && <SousTachesList tache={tache} />}
        </div>
      </div>
      {onEnterSelect && !selectionMode && (
        // Desktop : l'appui long n'existe pas. Bouton visible au survol et au
        // focus clavier seulement (jamais sur écran tactile).
        <button
          type="button"
          onClick={() => onEnterSelect(tache.id)}
          aria-label={`Sélectionner « ${tache.titre} »`}
          className="absolute right-2 top-2 hidden h-8 w-8 items-center after:absolute after:-inset-1.5 justify-center rounded-xl bg-surface text-ink-3 opacity-0 transition-opacity hover:bg-surface-alt hover:text-ink focus-visible:opacity-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 group-hover/carte:opacity-100 [@media(hover:hover)]:flex"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <rect x="4" y="4" width="16" height="16" rx="4" />
            <path d="m8.5 12 2.5 2.5 4.5-5" />
          </svg>
        </button>
      )}
    </>
  );

  const accentStyle = colorByListe ? carteAccentStyle(tache.liste?.couleur) : undefined;

  // Sans `sortable` (tâches archivées, ou vue filtrée où le drag est
  // désactivé — voir TasksList) : carte statique, motion.li porte lui-même
  // l'animation d'entrée/sortie/layout.
  if (!sortable) {
    return (
      <AnimatePresence mode="wait" propagate>
        <motion.li
          key="view"
          ref={highlightRef}
          id={highlighted ? `tache-${tache.id}` : undefined}
          layout={!reduceMotion}
          initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -8 }}
          transition={reduceMotion ? { duration: 0 } : CARTE_TRANSITION}
          className={`${listCard} group/carte relative ${highlighted ? "tache-surbrillance" : ""} ${selected ? "ring-2 ring-kcal" : ""}`}
          style={accentStyle}
        >
          {content}
        </motion.li>
      </AnimatePresence>
    );
  }

  // Avec `sortable` : le <li> externe (non-motion) porte le transform
  // brut de dnd-kit pendant le drag ; un <motion.div> interne gère
  // l'animation d'entrée/sortie/layout des AUTRES tâches qui se décalent.
  // Superposer les deux systèmes de transform sur le même nœud les ferait
  // s'écraser l'un l'autre (framer-motion recalcule `style.transform` dès
  // qu'un `animate` avec `y` est actif) — d'où la séparation en deux nœuds.
  // `attributes`/`listeners` (déclencheurs du drag) sont posés sur la
  // poignée dans `content`, pas ici : voir GRIP_ICON plus haut.
  return (
    <AnimatePresence mode="wait" propagate>
      <li
        key="view"
        ref={setReorderableRef}
        id={highlighted ? `tache-${tache.id}` : undefined}
        style={sortable.style}
        className={isDragging ? "opacity-60" : undefined}
      >
        <motion.div
          layout={!isDragging && !reduceMotion}
          initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -8 }}
          transition={reduceMotion ? { duration: 0 } : CARTE_TRANSITION}
          className={`${listCard} group/carte relative ${highlighted ? "tache-surbrillance" : ""} ${selected ? "ring-2 ring-kcal" : ""}`}
          style={accentStyle}
        >
          {content}
        </motion.div>
      </li>
    </AnimatePresence>
  );
});

// Carte statique : mêmes props qu'avant l'extraction, sans glisser-déposer.
export const TaskCard = TaskCardView;
