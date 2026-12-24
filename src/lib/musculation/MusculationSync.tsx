"use client";

import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { showErrorToast, showToast } from "@/components/toast/toast-store";
import { EVENEMENT_SEANCE_EN_ATTENTE, rearmerSeancesEnErreurTechnique, synchroniserSeances } from "./brouillon";
import { invaliderSeances } from "./invalidation";

// Rejeux automatiques tant qu'une séance reste en attente (une erreur réseau
// peut survenir alors que le navigateur se croit en ligne, auquel cas aucun
// évènement `online` ne viendra) : mêmes délais que lib/offline/useOnlineSync.
const DELAIS_REJEU_MS = [5_000, 20_000, 60_000];

/**
 * Envoie les séances de musculation terminées hors ligne dès que possible : au
 * lancement de l'app, au retour du réseau, au retour au premier plan et après
 * chaque fin de séance. Monté une fois dans providers.tsx : une séance
 * terminée en salle part même si l'on n'ouvre plus jamais l'écran Musculation.
 * Ne rend rien.
 */
export function MusculationSync() {
  const queryClient = useQueryClient();

  useEffect(() => {
    let actif = true;
    let minuteur: number | undefined;
    let tentative = 0;
    let dernierRefus: string | null = null;

    async function envoyer(annoncer: boolean) {
      const resultat = await synchroniserSeances().catch(() => null);
      // Stockage local indisponible : rien à envoyer pour l'instant.
      if (!resultat) return;
      if (!actif) return;
      if (resultat.envoyees > 0) {
        // Historique, statistiques, semaine d'Aujourd'hui et cible kcal du jour.
        invaliderSeances(queryClient);
        if (annoncer) showToast(resultat.envoyees > 1 ? "Séances synchronisées" : "Séance synchronisée");
      }
      // Séance refusée par le serveur (ex. exercice retiré du catalogue) : elle
      // reste sur le téléphone, on le dit une fois au lieu de retenter en silence.
      // Le rejeu a lieu à chaque retour dans l'app : le même refus n'est annoncé qu'une
      // fois, le bandeau de Musculation (SeancesBloquees) prend le relais.
      const refus = resultat.refus[0] ?? null;
      if (annoncer && refus !== null && refus !== dernierRefus) {
        showErrorToast(`${refus} La séance reste sur ton téléphone.`);
      }
      dernierRefus = refus;
      if (resultat.restantes > 0 && resultat.refus.length === 0 && tentative < DELAIS_REJEU_MS.length) {
        window.clearTimeout(minuteur);
        minuteur = window.setTimeout(() => {
          tentative += 1;
          if (actif && navigator.onLine) void envoyer(true);
        }, DELAIS_REJEU_MS[tentative]);
      }
    }

    function relancer(annoncer: boolean) {
      tentative = 0;
      void envoyer(annoncer);
    }

    const auRetourReseau = () => relancer(true);
    const auRetourPremierPlan = () => {
      if (document.visibilityState === "visible") relancer(true);
    };
    // Après « Terminer » l'écran de séance annonce lui-même le résultat.
    const apresFinDeSeance = () => relancer(false);

    void rearmerSeancesEnErreurTechnique().then(() => {
      if (actif) relancer(true);
    });
    window.addEventListener("online", auRetourReseau);
    document.addEventListener("visibilitychange", auRetourPremierPlan);
    window.addEventListener(EVENEMENT_SEANCE_EN_ATTENTE, apresFinDeSeance);
    return () => {
      actif = false;
      window.clearTimeout(minuteur);
      window.removeEventListener("online", auRetourReseau);
      document.removeEventListener("visibilitychange", auRetourPremierPlan);
      window.removeEventListener(EVENEMENT_SEANCE_EN_ATTENTE, apresFinDeSeance);
    };
  }, [queryClient]);

  return null;
}
