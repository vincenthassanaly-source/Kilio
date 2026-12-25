"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { envoyerPhotos, EVENEMENT_PHOTO_EN_ATTENTE } from "./photosLocales";

// Rejeux tant qu'une photo reste en attente (voir VidageSync).
const DELAIS_REJEU_MS = [5_000, 20_000, 60_000];

/**
 * Envoie les photos gardées sur le téléphone : dès qu'il y en a une, à l'ouverture
 * de l'app, au retour du réseau et au retour au premier plan. Monté une fois dans
 * providers.tsx : elles partent même si l'accueil n'est pas ouvert. Ne rend rien.
 */
export function PhotosSync() {
  const queryClient = useQueryClient();

  useEffect(() => {
    let actif = true;
    let rejeu: number | undefined;

    async function envoyer(tentative: number) {
      window.clearTimeout(rejeu);
      if (!navigator.onLine) return;
      const restantes = await envoyerPhotos(queryClient);
      window.clearTimeout(rejeu);
      if (actif && restantes > 0 && tentative < DELAIS_REJEU_MS.length) {
        rejeu = window.setTimeout(() => void envoyer(tentative + 1), DELAIS_REJEU_MS[tentative]);
      }
    }
    const relancer = () => void envoyer(0);
    const auPremierPlan = () => {
      if (document.visibilityState === "visible") relancer();
    };

    relancer();
    window.addEventListener(EVENEMENT_PHOTO_EN_ATTENTE, relancer);
    window.addEventListener("online", relancer);
    document.addEventListener("visibilitychange", auPremierPlan);
    return () => {
      actif = false;
      window.clearTimeout(rejeu);
      window.removeEventListener(EVENEMENT_PHOTO_EN_ATTENTE, relancer);
      window.removeEventListener("online", relancer);
      document.removeEventListener("visibilitychange", auPremierPlan);
    };
  }, [queryClient]);

  return null;
}
