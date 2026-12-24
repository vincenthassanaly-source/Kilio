"use client";

import { useCallback, useEffect, useLayoutEffect, useRef } from "react";
import type { ButtonHTMLAttributes, CSSProperties, KeyboardEventHandler, MouseEvent } from "react";
import { motion, useReducedMotion } from "framer-motion";
import {
  SortableContext,
  rectSortingStrategy,
  useSortable,
} from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { findNavItem } from "@/lib/navigation/registry";
import { useNavigationEdit } from "@/lib/navigation/NavigationEditContext";
import { TransitionLink } from "@/components/TransitionLink";
import { card } from "@/lib/ui";

// Poignée du mode édition. En sortant du mode édition au clavier (Échap), elle
// disparaît avec le focus : elle le rend d'abord au lien de sa tuile, sinon il
// repartirait du haut de la page.
function PoigneeReorganiser({
  setActivatorNodeRef,
  attributs,
  label,
}: {
  setActivatorNodeRef: (noeud: HTMLElement | null) => void;
  attributs: ButtonHTMLAttributes<HTMLButtonElement>;
  label: string;
}) {
  const bouton = useRef<HTMLButtonElement | null>(null);
  const poserRef = useCallback(
    (noeud: HTMLButtonElement | null) => {
      bouton.current = noeud;
      setActivatorNodeRef(noeud);
    },
    [setActivatorNodeRef]
  );
  useLayoutEffect(() => {
    const noeud = bouton.current;
    const lien = noeud?.parentElement?.querySelector("a");
    return () => {
      if (noeud && document.activeElement === noeud) lien?.focus({ preventScroll: true });
    };
  }, []);

  return (
    <button
      ref={poserRef}
      type="button"
      {...attributs}
      aria-label={`Réorganiser « ${label} »`}
      className="absolute right-0 top-0 flex h-11 w-11 items-center justify-center rounded-card text-ink-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal"
    >
      <svg
        aria-hidden="true"
        viewBox="0 0 24 24"
        width="20"
        height="20"
        fill="currentColor"
      >
        <circle cx="9" cy="6" r="1.6" />
        <circle cx="15" cy="6" r="1.6" />
        <circle cx="9" cy="12" r="1.6" />
        <circle cx="15" cy="12" r="1.6" />
        <circle cx="9" cy="18" r="1.6" />
        <circle cx="15" cy="18" r="1.6" />
      </svg>
    </button>
  );
}

function ModuleTile({ href, isEditing }: { href: string; isEditing: boolean }) {
  const mod = findNavItem(href);
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
    isDragging,
  } = useSortable({ id: href });

  if (!mod) return null;

  const style: CSSProperties = {
    transform: CSS.Transform.toString(transform),
    transition,
    opacity: isDragging ? 0 : 1,
    // "none" bloquerait tout scroll vertical dès qu'un doigt touche une
    // tuile ; "manipulation" laisse le navigateur récupérer la main sur un
    // geste tenu mais quasi immobile (le cas exact d'un appui long) avant
    // que l'activation à 400ms n'ait eu la main, ce qui casse le drag une
    // fois le tremblement démarré. "pan-y" interdit tout geste horizontal
    // natif (le navigateur doit donc laisser passer ces mouvements à
    // dnd-kit) tout en laissant le scroll vertical fonctionner pour un
    // simple swipe — meilleur compromis pour un drag 2D dans une grille.
    // Une fois le déplacement commencé, c'est ModulesGrid qui retient le
    // défilement (voir son écouteur touchmove).
    touchAction: "pan-y",
  };

  function handleClick(e: MouseEvent<HTMLAnchorElement>) {
    // En mode édition, un tap sur une tuile ne doit pas naviguer (comme
    // l'écran d'accueil iOS en mode jiggle) : seuls le drag et la sortie du
    // mode édition (bouton "Terminé" ou tap en dehors) restent actifs.
    // Le <Link> reste toujours monté (jamais remplacé par un <div>) pour ne
    // pas démonter l'élément sous le doigt en plein geste quand le
    // tremblement démarre : dnd-kit tolère un nœud qui change de props,
    // pas un qui disparaît en cours de pointerdown.
    if (isEditing) e.preventDefault();
  }

  // Le lien porte le transform de dnd-kit (déplacement pendant le tri) : le
  // tremblement du mode édition anime donc la carte intérieure, jamais cet
  // élément, sinon l'animation CSS écraserait le transform inline à chaque
  // image et la tuile sauterait entre sa place et celle du doigt.
  // Le conteneur porte la ref et les écouteurs pointeur de dnd-kit (appui
  // long) ; le lien garde son rôle natif, sans role/tabIndex/aria-* de dnd-kit.
  // En édition, la poignée est un vrai <button> frère du lien (pas imbriqué) :
  // un seul arrêt de tabulation par tuile en mode normal, deux en édition
  // (lien + poignée), chacun avec un rôle correct.
  return (
    <div
      ref={setNodeRef}
      data-nav-edit-tile
      style={style}
      className="relative flex w-full"
      {...listeners}
      // Au clavier, seule la poignée déplace (dnd-kit vérifie qu'elle a le focus) ;
      // sans poignée, hors édition, Entrée sur la tuile doit rester un clic.
      onKeyDown={isEditing ? (listeners?.onKeyDown as KeyboardEventHandler<HTMLDivElement>) : undefined}
    >
      <TransitionLink
        href={mod.href}
        onClick={handleClick}
        data-nav-edit-tile
        className={`flex w-full rounded-card focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2${isEditing ? " select-none" : ""}`}
      >
        <span
          className={`${card} flex w-full flex-col gap-2.5${isEditing ? " plus-tuile-edition" : " transition-transform active:scale-[0.96] motion-reduce:active:scale-100"}`}
        >
          <span
            className="relative flex h-10 w-10 items-center justify-center rounded-xl"
            style={{
              background: `color-mix(in oklch, ${mod.accentVar} 12%, transparent)`,
            }}
          >
            {mod.icon(mod.accentVar)}
          </span>
          <span className="flex flex-col">
            <span className="text-body font-semibold text-ink">
              {mod.label}
            </span>
            {mod.description && (
              <span className="text-small text-ink-2 text-pretty">
                {mod.description}
              </span>
            )}
          </span>
        </span>
      </TransitionLink>
      {isEditing && (
        <PoigneeReorganiser setActivatorNodeRef={setActivatorNodeRef} attributs={attributes} label={mod.label} />
      )}
    </div>
  );
}

export function ModulesGrid() {
  const { ordreGrillePlus, isEditing, activeHref } = useNavigationEdit();
  const reduceMotion = useReducedMotion() ?? false;
  const grille = useRef<HTMLDivElement>(null);
  const deplacementEnCours = useRef(false);

  useEffect(() => {
    deplacementEnCours.current = activeHref !== null;
  }, [activeHref]);

  // Au doigt, `touch-action: pan-y` laisse le navigateur prendre tout geste
  // vertical pour un défilement : il envoyait `pointercancel` et le déplacement
  // s'annulait dès qu'on montait, ou descendait vers la barre du bas. Tant
  // qu'une tuile est saisie, on refuse ce défilement. Écouteur posé d'avance
  // (le navigateur décide au premier contact) et non passif (React les pose
  // passifs, `preventDefault` y serait sans effet) ; hors déplacement, il ne
  // fait rien et la page défile normalement.
  useEffect(() => {
    const noeud = grille.current;
    if (!noeud) return;
    function retenirDefilement(e: TouchEvent) {
      if (deplacementEnCours.current && e.cancelable) e.preventDefault();
    }
    noeud.addEventListener("touchmove", retenirDefilement, { passive: false });
    return () => noeud.removeEventListener("touchmove", retenirDefilement);
  }, []);

  return (
    <SortableContext items={ordreGrillePlus} strategy={rectSortingStrategy}>
      <div ref={grille} className="plus-grille grid grid-cols-2 gap-3">
        {ordreGrillePlus.map((href, index) => (
          <motion.div
            key={href}
            className="flex"
            initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={
              reduceMotion
                ? { duration: 0 }
                : { duration: 0.2, delay: index * 0.03 }
            }
          >
            <ModuleTile href={href} isEditing={isEditing} />
          </motion.div>
        ))}
      </div>
    </SortableContext>
  );
}
