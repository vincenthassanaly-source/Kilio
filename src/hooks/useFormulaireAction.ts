"use client";

import { useActionState, useRef, useTransition, type FormEvent } from "react";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { MESSAGE_HORS_LIGNE, estErreurReseau } from "@/lib/actions/runAction";

/**
 * `useActionState` pour un formulaire aux champs non contrôlés, à brancher sur `<form onSubmit>` :
 *  - la saisie survit à une erreur (avec `<form action>`, React 19 vide les champs avant l'action,
 *    même quand elle échoue) ;
 *  - une exception (réseau coupé) devient un message sous le formulaire au lieu de l'écran d'erreur ;
 *  - un double tap n'envoie qu'une fois.
 * En cas de succès, c'est à l'appelant de vider ou de fermer le formulaire.
 */
export function useFormulaireAction<S extends { error: string | null }>(
  action: (precedent: S, formData: FormData) => Promise<S>,
  initial: S
) {
  const verrou = useRef(false);
  const [state, formAction, pending] = useActionState<S, FormData>(async (precedent, formData) => {
    try {
      return await action(precedent as S, formData);
    } catch (erreur) {
      // `redirect()` côté serveur : la navigation doit avoir lieu.
      if (isRedirectError(erreur)) throw erreur;
      return {
        ...(precedent as S),
        error: estErreurReseau(erreur) ? MESSAGE_HORS_LIGNE : "L'enregistrement a échoué. Réessaie.",
      };
    } finally {
      verrou.current = false;
    }
  }, initial as Awaited<S>);
  const [, startTransition] = useTransition();

  function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (verrou.current) return;
    verrou.current = true;
    const formData = new FormData(e.currentTarget);
    startTransition(() => formAction(formData));
  }

  return { state, pending, onSubmit };
}
