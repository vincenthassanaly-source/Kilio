"use client";

import { AnimatePresence, motion, useIsPresent, useReducedMotion } from "framer-motion";
import { useEffect, useRef, type KeyboardEvent, type ReactNode } from "react";

// Formulaire en train de se refermer : un tap de plus sur « Ajouter » pendant
// l'animation l'envoyait une seconde fois (note en double).
function Contenu({ children, onEchap }: { children: ReactNode; onEchap?: () => void }) {
  const present = useIsPresent();

  function auClavier(e: KeyboardEvent<HTMLDivElement>) {
    if (e.key !== "Escape" || !onEchap) return;
    // Déjà traité par un menu ou une liste de suggestions du formulaire, ou simple
    // annulation d'une saisie en cours de composition (accents, IME).
    if (e.defaultPrevented || e.nativeEvent.isComposing) return;
    // Un dialogue ouvert depuis le formulaire vit dans un portal, mais ses événements
    // React remontent jusqu'ici : son Échap ne ferme que lui.
    if (!e.currentTarget.contains(e.target as Node)) return;
    e.preventDefault();
    onEchap();
  }

  return (
    <div inert={!present} onKeyDown={auClavier}>
      {children}
    </div>
  );
}

// Au retour du bouton « + Ajouter » après un Échap, le focus clavier y revient
// (il retomberait sinon en haut de la page).
function Declencheur({ children, focusARendre }: { children: ReactNode; focusARendre: { current: boolean } }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!focusARendre.current) return;
    focusARendre.current = false;
    ref.current?.querySelector("button")?.focus({ preventScroll: true });
  }, [focusARendre]);
  return <div ref={ref}>{children}</div>;
}

// Anime la bascule entre le bouton "+ Ajouter" fermé (`trigger`) et le
// formulaire ouvert (`children`) des 14 écrans qui partagent ce pattern
// présentationnel. `mode="wait"` évite que les deux états se chevauchent
// (hauteurs différentes) pendant la transition. `initial={false}` empêche
// l'animation d'entrée au tout premier montage (pas de saut de layout au
// chargement de la page). `onEchap` : referme le formulaire à la touche Échap.
export function AnimatedAddCard({
  open,
  trigger,
  onEchap,
  children,
}: {
  open: boolean;
  trigger: ReactNode;
  onEchap?: () => void;
  children: ReactNode;
}) {
  const reduceMotion = useReducedMotion() ?? false;
  const focusARendre = useRef(false);
  const transition = reduceMotion ? { duration: 0 } : { duration: 0.18 };
  const initial = reduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.98 };
  const animate = { opacity: 1, scale: 1 };
  const exit = reduceMotion ? { opacity: 1 } : { opacity: 0, scale: 0.98 };

  return (
    <AnimatePresence mode="wait" initial={false}>
      {open ? (
        <motion.div key="content" initial={initial} animate={animate} exit={exit} transition={transition}>
          <Contenu
            onEchap={
              onEchap &&
              (() => {
                focusARendre.current = true;
                onEchap();
              })
            }
          >
            {children}
          </Contenu>
        </motion.div>
      ) : (
        <motion.div key="trigger" initial={initial} animate={animate} exit={exit} transition={transition}>
          <Declencheur focusARendre={focusARendre}>{trigger}</Declencheur>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
