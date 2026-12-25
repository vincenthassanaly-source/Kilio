"use client";

import { useId, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { capturer } from "@/lib/captures/locales";
import { capturerPhoto } from "@/lib/captures/photosLocales";
import { LONGUEUR_MAX_SAISIE } from "@/lib/saisie/compute";
import { errorText, inputAvecIcone, metaText, primaryButton } from "@/lib/ui";
import { ChoixPhoto, IconePhoto } from "./BoutonPhoto";

/**
 * Barre « Ajoute… » de l'accueil : une phrase libre ou une photo, gardée tout de suite
 * comme capture. Le champ se vide aussitôt pour enchaîner ; la suggestion et le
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
  const [choixPhoto, setChoixPhoto] = useState(false);
  const [preparation, setPreparation] = useState(false);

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

  async function envoyerPhoto(fichier: File) {
    setChoixPhoto(false);
    setErreur(null);
    setPreparation(true);
    const echec = await capturerPhoto(queryClient, fichier);
    setPreparation(false);
    setErreur(echec);
  }

  const champVide = valeur === "";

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
              setChoixPhoto(false);
              // L'erreur portait sur la phrase précédente.
              if (erreur) setErreur(null);
            }}
            placeholder="Ajoute…"
            enterKeyHint="send"
            autoComplete="off"
            maxLength={LONGUEUR_MAX_SAISIE}
            aria-describedby={erreur ? `${uid}-erreur` : undefined}
            className={`${inputAvecIcone} min-h-11 w-full pl-[5.5rem] ${champVide ? "pr-12" : ""} text-ellipsis placeholder:text-ink-2`}
          />
          {/* Une phrase est commencée : toute la place est pour elle. */}
          {champVide && (
            <button
              type="button"
              onClick={() => setChoixPhoto((v) => !v)}
              disabled={preparation}
              aria-expanded={choixPhoto}
              aria-controls={choixPhoto ? `${uid}-photo` : undefined}
              aria-label="Ajouter une photo"
              title="Ajouter une photo"
              className="absolute right-0.5 top-1/2 flex h-11 w-11 -translate-y-1/2 items-center justify-center rounded-xl text-ink-2 transition-colors enabled:hover:text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal aria-expanded:text-kcal disabled:opacity-50"
            >
              <IconePhoto />
            </button>
          )}
        </div>
        <button
          type="submit"
          disabled={valeur.trim() === ""}
          className={`${primaryButton} min-h-11 min-w-[5.5rem] shrink-0 py-0 text-label`}
        >
          Ajouter
        </button>
      </div>
      {choixPhoto && champVide && <ChoixPhoto id={`${uid}-photo`} onPhoto={(fichier) => void envoyerPhoto(fichier)} />}
      <p role="status" className={preparation ? metaText : "sr-only"}>
        {preparation ? "Préparation de la photo…" : ""}
      </p>
      {erreur && (
        <p id={`${uid}-erreur`} role="alert" className={errorText}>
          {erreur}
        </p>
      )}
    </form>
  );
}
