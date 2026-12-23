"use client";

import { useEffect, useId, useRef } from "react";

type EtatHistorique = { backCloseToken?: string } | null;

function tokenCourant(): string | undefined {
  return (window.history.state as EtatHistorique)?.backCloseToken;
}

// Entrées poussées par toutes les instances du hook, de la plus ancienne à la
// plus récente. `fermee` : couche refermée par l'interface alors qu'une autre,
// ouverte après elle, est encore là. Son entrée est au milieu de l'historique :
// elle ne peut être retirée qu'une fois celles du dessus parties.
const pile: { token: string; fermee: boolean }[] = [];
// Un `history.back()` déclenché ici dont le popstate n'est pas encore arrivé.
let retourEnAttente = false;

function reculer() {
  retourEnAttente = true;
  history.back();
}

function depilerFermees() {
  while (pile.at(-1)?.fermee) {
    pile.pop();
    reculer();
  }
}

function retirer(token: string) {
  const i = pile.findIndex((e) => e.token === token);
  if (i !== -1) pile.splice(i, 1);
}

/** Couche refermée par l'interface, ou page quittée. */
function fermerCouche(token: string) {
  const couche = pile.find((e) => e.token === token);
  if (!couche) return;
  // L'app a navigué entre-temps (onglet de la barre du bas touché avec un
  // formulaire ouvert) : l'entrée courante est celle de la nouvelle page.
  // Reculer annulerait cette navigation.
  if (!tokenCourant()) {
    retirer(token);
    for (const e of pile.filter((e) => e.fermee)) retirer(e.token);
    return;
  }
  couche.fermee = true;
  depilerFermees();
}

/**
 * Keeps a UI layer (a sheet, a speed dial, ...) in sync with the browser
 * history so the hardware/OS back button closes it instead of leaving the
 * app. While `active` is true, pushes one history entry tagged with a
 * token unique to this hook instance. When that entry stops being the
 * current one (back button, or any `history.back()` call — including one
 * triggered by a sibling `useBackClose` instance reacting to the same
 * event), `onBack` runs. Multiple instances can be stacked (e.g. a menu,
 * then a form on top of it) — each only reacts once its own entry is left
 * behind. Only ever close through single-step `history.back()` calls (see
 * `goBackSteps` for closing more than one level at once) — a multi-step
 * `history.go(-n)` collapses several entries into one popstate event,
 * which can race with the host app's own router history handling.
 */
export function useBackClose(active: boolean, onBack: () => void) {
  const token = useId();
  const pushedRef = useRef(false);
  const onBackRef = useRef(onBack);

  useEffect(() => {
    onBackRef.current = onBack;
  });

  useEffect(() => {
    if (!active) return;

    // Page retrouvée par le bouton Retour, couche restée ouverte : l'entrée
    // est déjà là, en pousser une seconde demanderait un Retour de trop.
    if (retourEnAttente || tokenCourant() !== token) {
      history.pushState({ backCloseToken: token }, "");
    }
    retirer(token);
    pile.push({ token, fermee: false });
    pushedRef.current = true;

    return () => {
      if (pushedRef.current) {
        pushedRef.current = false;
        fermerCouche(token);
      }
    };
  }, [active, token]);

  // Registered for the component's whole lifetime (not toggled with
  // `active`): tearing it down and re-adding it on every `active` flip
  // would let one stacked instance's reaction to a popstate event
  // unregister a sibling instance's listener before that same event
  // reaches it, since DOM listeners removed mid-dispatch are skipped.
  useEffect(() => {
    function handlePopState() {
      if (!pushedRef.current) return;
      const courant = tokenCourant();
      if (courant === token) return;
      // Une couche ouverte par-dessus est toujours là : la nôtre reste ouverte.
      const rang = pile.findIndex((e) => e.token === token);
      if (rang !== -1 && pile.findIndex((e) => e.token === courant) > rang) return;
      pushedRef.current = false;
      retirer(token);
      onBackRef.current();
    }

    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, [token]);
}

// Un seul écouteur pour tout le module : saute les entrées des couches déjà refermées quand Retour ramène dessus.
// En capture : passe avant les écouteurs des instances.
if (typeof window !== "undefined") {
  window.addEventListener(
    "popstate",
    () => {
      retourEnAttente = false;
      const rang = pile.findIndex((e) => e.token === tokenCourant());
      if (rang !== -1 && pile[rang].fermee) {
        pile.splice(rang, 1);
        reculer();
      }
    },
    true
  );
}

/**
 * Closes `steps` back-pushed layers at once (e.g. a form opened on top of
 * a speed dial), one `history.back()` at a time — each waiting for the
 * previous step's popstate before firing the next — so every popstate
 * event stays single-step and lands in `useBackClose`'s well-tested path.
 */
export function goBackSteps(steps: number) {
  if (steps <= 0) return;
  const handlePopState = () => {
    window.removeEventListener("popstate", handlePopState);
    if (steps > 1) goBackSteps(steps - 1);
  };
  window.addEventListener("popstate", handlePopState);
  history.back();
}
