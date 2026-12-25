"use client";

import { useEffect, useState } from "react";
import { useQueryClient, type QueryClient } from "@tanstack/react-query";
import type { ResultatAnalyse } from "./analyser";
import { poserCapture, retirerCapture } from "./cache";
import type { Capture } from "./compute";

const SIMULTANEES = 3;
/** Plafond de débit, appel déjà en cours ailleurs, réseau instable. */
const ATTENTE_MS = 60_000;
/** Au-delà, on attend une demande (« Demander une suggestion ») ou la prochaine ouverture. */
const MAX_ESSAIS = 5;

// Hors composant : quitter puis rouvrir l'accueil ne relance pas un appel en cours.
const enCours = new Set<string>();
const essais = new Map<string, { nombre: number; pasAvant: number }>();

/** Demande la suggestion d'une capture. Faux si elle n'a pas abouti. */
export async function demanderSuggestion(queryClient: QueryClient, id: string, relancer = false): Promise<boolean> {
  if (enCours.has(id)) return true;
  enCours.add(id);
  try {
    const reponse = await fetch("/api/captures/analyser", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ id, relancer }),
    });
    const resultat = (await reponse.json()) as ResultatAnalyse;
    if (resultat.code === "ok") {
      await poserCapture(queryClient, resultat.capture);
      return true;
    }
    if (resultat.code === "absente") {
      await retirerCapture(queryClient, id);
      return true;
    }
    return false;
  } catch {
    return false;
  } finally {
    enCours.delete(id);
  }
}

/** Fait analyser, une seule fois chacune, les captures reçues par le serveur sans suggestion. */
export function useAnalyses(captures: Capture[]) {
  const queryClient = useQueryClient();
  const [, relancer] = useState(0);

  useEffect(() => {
    let actif = true;
    let minuteur: number | undefined;
    const suite = () => actif && relancer((n) => n + 1);

    if (navigator.onLine) {
      const maintenant = Date.now();
      const aFaire = captures.filter(
        (c) => c.etat === "a_analyser" && !enCours.has(c.id) && (essais.get(c.id)?.nombre ?? 0) < MAX_ESSAIS
      );
      const pretes = aFaire.filter((c) => (essais.get(c.id)?.pasAvant ?? 0) <= maintenant);
      for (const c of pretes.slice(0, Math.max(0, SIMULTANEES - enCours.size))) {
        essais.set(c.id, { nombre: (essais.get(c.id)?.nombre ?? 0) + 1, pasAvant: maintenant + ATTENTE_MS });
        void demanderSuggestion(queryClient, c.id).then(suite);
      }
      const prochaine = Math.min(...aFaire.map((c) => essais.get(c.id)?.pasAvant ?? Infinity));
      if (Number.isFinite(prochaine)) minuteur = window.setTimeout(suite, Math.max(1000, prochaine - maintenant));
    }
    window.addEventListener("online", suite);
    return () => {
      actif = false;
      window.clearTimeout(minuteur);
      window.removeEventListener("online", suite);
    };
  });
}
