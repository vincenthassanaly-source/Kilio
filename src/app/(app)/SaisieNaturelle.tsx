"use client";

import { useId, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { capturer } from "@/lib/captures/locales";
import { LONGUEUR_MAX_SAISIE } from "@/lib/saisie/compute";
import { errorText, inputAvecIcone, primaryButton } from "@/lib/ui";

/**
 * Barre « Ajoute… » de l'accueil : une phrase libre, gardée tout de suite comme
 * capture. Le champ se vide aussitôt pour enchaîner ; la suggestion et le
 * classement se passent dessous, dans « À classer » (BlocAClasser).
 */
export function SaisieNaturelle({
  valeur,
  onValeur,
  prefixe,
}: {
  // Texte partagé avec la recherche dans le champ unique de l'accueil.
  valeur: string;
  onValeur: (texte: string) => void;
  /** Sélecteur de mode du champ unique. */
  prefixe: ReactNode;
}) {
  const uid = useId();
  const queryClient = useQueryClient();
  const [erreur, setErreur] = useState<string | null>(null);

  async function envoyer(e: React.FormEvent) {
    e.preventDefault();
    const phrase = valeur.trim();
    if (!phrase) return;
    setErreur(null);
    onValeur("");
    if (await capturer(queryClient, phrase)) return;
    // Ni envoyée ni gardée sur le téléphone (stockage refusé) : on rend la phrase.
    onValeur(phrase);
    setErreur("Impossible de garder ta phrase. Réessaie une fois en ligne.");
  }

  return (
    <form onSubmit={envoyer} className="flex flex-col gap-1.5" aria-label="Ajouter en langage naturel">
      <div className="flex items-center gap-2">
        <label htmlFor={`${uid}-texte`} className="sr-only">
          Ajouter une idée, une note, une tâche ou un achat en une phrase
        </label>
        <div className="relative min-w-0 flex-1">
          {prefixe}
          <input
            id={`${uid}-texte`}
            type="text"
            value={valeur}
            onChange={(e) => {
              onValeur(e.target.value);
              // L'erreur portait sur la phrase précédente.
              if (erreur) setErreur(null);
            }}
            placeholder="Ajoute… ex. dentiste"
            enterKeyHint="send"
            autoComplete="off"
            maxLength={LONGUEUR_MAX_SAISIE}
            aria-describedby={erreur ? `${uid}-erreur` : undefined}
            className={`${inputAvecIcone} min-h-11 w-full pl-[5.5rem] text-ellipsis placeholder:text-ink-2`}
          />
        </div>
        <button
          type="submit"
          disabled={valeur.trim() === ""}
          className={`${primaryButton} min-h-11 min-w-[5.5rem] shrink-0 py-0 text-label`}
        >
          Ajouter
        </button>
      </div>
      {erreur && (
        <p id={`${uid}-erreur`} role="alert" className={errorText}>
          {erreur}
        </p>
      )}
    </form>
  );
}
