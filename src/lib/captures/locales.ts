"use client";

import { useSyncExternalStore } from "react";
import type { QueryClient } from "@tanstack/react-query";
import { creerCapture } from "@/app/actions/captures";
import { oublierActionsPerimees } from "@/lib/offline/perimees";
import { deposer, enqueueAction, lireEnAttente, recupererDepots, retirerDepots } from "@/lib/offline/queue";
import { poserCapture } from "./cache";
import type { NouvelleCapture } from "./compute";

// Captures que le serveur n'a pas encore confirmées. La file hors ligne est la
// source de vérité (elle survit à la fermeture de l'app) ; ce petit store en
// mémoire en est la copie affichée dans « À classer ».

/** `enEnvoi` : envoi direct en cours, à garder affiché même si la file ne la connaît pas. */
export type CaptureLocale = NouvelleCapture & { enEnvoi: boolean };

const VIDE: readonly CaptureLocale[] = [];
let locales: readonly CaptureLocale[] = VIDE;
const ecouteurs = new Set<() => void>();

function poser(suivantes: readonly CaptureLocale[]) {
  locales = suivantes.length > 0 ? suivantes : VIDE;
  for (const ecouteur of ecouteurs) ecouteur();
}

function retirer(id: string) {
  poser(locales.filter((c) => c.id !== id));
}

export function useCapturesLocales(): readonly CaptureLocale[] {
  return useSyncExternalStore(
    (ecouteur) => {
      ecouteurs.add(ecouteur);
      return () => {
        ecouteurs.delete(ecouteur);
      };
    },
    () => locales,
    () => VIDE
  );
}

function estCapture(v: unknown): v is NouvelleCapture {
  const c = v as Partial<NouvelleCapture> | null;
  return typeof c?.id === "string" && typeof c.texte === "string" && typeof c.creeLe === "string";
}

/** Recale le store sur la file : captures d'une session précédente, ou envoyées depuis. */
export async function relireLocales() {
  try {
    const lues = (await lireEnAttente("captures", "creerCapture")).map(([c]) => c).filter(estCapture);
    const envois = locales.filter((c) => c.enEnvoi);
    const dejaLa = new Set(envois.map((c) => c.id));
    const suivantes = [...envois, ...lues.filter((c) => !dejaLa.has(c.id)).map((c) => ({ ...c, enEnvoi: false }))];
    suivantes.sort((a, b) => Date.parse(b.creeLe) - Date.parse(a.creeLe));
    const signature = (liste: readonly CaptureLocale[]) => liste.map((c) => `${c.id}:${c.enEnvoi}`).join();
    if (signature(suivantes) !== signature(locales)) poser(suivantes);
  } catch {
    // Base locale indisponible : on garde ce qui est affiché.
  }
}

async function oublierEnvoi(id: string) {
  retirerDepots((d) => d.module === "captures" && (d.payload[0] as Partial<NouvelleCapture> | undefined)?.id === id);
  await oublierActionsPerimees("captures", "creerCapture", [{ id }]);
}

/**
 * Garde une phrase : d'abord sur le téléphone (écriture synchrone, elle survit à une
 * fermeture immédiate), puis sur le serveur. Sans réseau, la file l'enverra plus
 * tard ; l'id, généré ici ou avec le partage, évite tout doublon. Faux si rien n'a
 * pu la garder. `queryClient` : `null` hors des écrans de l'app (partage Android).
 */
export async function capturer(queryClient: QueryClient | null, texte: string, id: string = crypto.randomUUID()): Promise<boolean> {
  const capture: NouvelleCapture = { id, texte, creeLe: new Date().toISOString() };
  poser([{ ...capture, enEnvoi: navigator.onLine }, ...locales.filter((c) => c.id !== id)]);
  let gardee = deposer("captures", "creerCapture", [capture]);

  try {
    if (!navigator.onLine) throw new Error("hors ligne");
    const recue = await creerCapture(capture);
    await oublierEnvoi(capture.id);
    if (queryClient) await poserCapture(queryClient, recue);
    retirer(capture.id);
    return true;
  } catch {
    // Pas encore envoyée : la file prend le relais (rejeux automatiques).
    try {
      if (gardee) await recupererDepots();
      else await enqueueAction("captures", "creerCapture", [capture]);
      gardee = true;
    } catch {
      // Base locale indisponible : le dépôt, s'il existe, attend la prochaine ouverture.
    }
    if (gardee) poser(locales.map((c) => (c.id === capture.id ? { ...c, enEnvoi: false } : c)));
    else retirer(capture.id);
    return gardee;
  }
}

/** Suppression : la file ne doit plus l'envoyer. */
export async function oublierCaptureLocale(id: string) {
  await oublierEnvoi(id);
  retirer(id);
}
