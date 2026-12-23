"use client";

import { useCallback } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  ajouterALaListe,
  changerStatutFilm,
  restaurerDansLaListe,
  retirerDeLaListe,
  type FicheEtStatut,
  type FilmAAjouter,
} from "@/app/actions/films";
import { showActionToast, dismissInfoToasts } from "@/components/toast/toast-store";
import { runAction } from "@/lib/actions/runAction";
import type { ActionResult } from "@/lib/actions/result";
import type { FilmWatchlist, Media, StatutFilm } from "@/lib/films/types";
import { queryKeys } from "@/lib/query/keys";

type Statuts = Record<number, StatutFilm>;
type DonneesListe = { films: FilmWatchlist[]; mesPlateformes: number[] };
/** État d'un titre avant une écriture, avec sa ligne de « Ma liste » pour pouvoir la remettre à sa place. */
type Instantane = { statut: StatutFilm | null; ligne: FilmWatchlist | null; rang: number };

// Écritures en vol par type, tous composants confondus : relire le serveur alors qu'une autre écriture attend
// encore ramènerait un instant l'ancien état à l'écran (deux taps rapprochés).
const enVol: Record<Media, number> = { film: 0, serie: 0 };

/**
 * Écritures de la liste « à voir / vus », avec mise à jour immédiate du cache
 * (le tap se voit tout de suite) et retour arrière si le serveur refuse.
 * Retirer un film est annulable par un toast, comme partout dans l'app.
 */
export function useActionsFilms(media: Media) {
  const queryClient = useQueryClient();

  const photographier = useCallback(
    (id: number): Instantane => {
      const films = queryClient.getQueryData<DonneesListe>(queryKeys.filmsListe(media))?.films ?? [];
      const rang = films.findIndex((f) => f.id === id);
      const ligne = rang >= 0 ? films[rang] : null;
      const statuts = queryClient.getQueryData<Statuts>(queryKeys.filmsStatuts(media));
      // Statuts pas encore chargés : la liste ou la fiche connaissent peut-être déjà celui-ci.
      const statut = statuts
        ? (statuts[id] ?? null)
        : (ligne?.statut ?? queryClient.getQueryData<FicheEtStatut>(queryKeys.filmsFiche(media, id))?.statut ?? null);
      return { statut, ligne, rang };
    },
    [queryClient, media]
  );

  /** Pose un statut dans tous les caches. `origine` remet dans la liste une ligne qui en avait été retirée. */
  const fixerStatut = useCallback(
    (id: number, statut: StatutFilm | null, origine?: Instantane) => {
      // Un cache pas encore chargé n'est jamais créé ici : il ne contiendrait que ce titre.
      queryClient.setQueryData<Statuts>(queryKeys.filmsStatuts(media), (avant) => {
        if (!avant) return avant;
        const suivant = { ...avant };
        if (statut === null) delete suivant[id];
        else suivant[id] = statut;
        return suivant;
      });
      queryClient.setQueryData<FicheEtStatut>(queryKeys.filmsFiche(media, id), (avant) => (avant ? { ...avant, statut } : avant));
      queryClient.setQueryData<DonneesListe>(queryKeys.filmsListe(media), (avant) => {
        if (!avant) return avant;
        if (statut === null) return { ...avant, films: avant.films.filter((f) => f.id !== id) };
        if (origine?.ligne && !avant.films.some((f) => f.id === id)) {
          const films = [...avant.films];
          films.splice(Math.min(origine.rang, films.length), 0, { ...origine.ligne, statut });
          return { ...avant, films };
        }
        return { ...avant, films: avant.films.map((f) => (f.id === id ? { ...f, statut } : f)) };
      });
    },
    [queryClient, media]
  );

  /** Écriture optimiste : pose le statut, appelle le serveur, revient en arrière s'il refuse, puis relit. */
  const ecrire = useCallback(
    async <T,>(id: number, statut: StatutFilm | null, avant: Instantane, action: () => Promise<ActionResult<T>>, ligne?: Instantane) => {
      enVol[media] += 1;
      try {
        // Une lecture déjà partie rapporterait l'état d'avant le tap. Un premier chargement, lui, continue.
        await Promise.all(
          [queryKeys.filmsStatuts(media), queryKeys.filmsListe(media), queryKeys.filmsFiche(media, id)]
            .filter((queryKey) => queryClient.getQueryData(queryKey) !== undefined)
            .map((queryKey) => queryClient.cancelQueries({ queryKey, exact: true }))
        );
        fixerStatut(id, statut, ligne);
        return await runAction(action, { onError: () => fixerStatut(id, avant.statut, avant) });
      } finally {
        enVol[media] -= 1;
        void queryClient.invalidateQueries({ queryKey: queryKeys.filmsFiche(media, id), refetchType: enVol[media] === 0 ? "active" : "none" });
        if (enVol[media] === 0) {
          void queryClient.invalidateQueries({ queryKey: queryKeys.filmsStatuts(media) });
          void queryClient.invalidateQueries({ queryKey: queryKeys.filmsListe(media) });
        }
      }
    },
    [queryClient, fixerStatut, media]
  );

  const ajouter = useCallback(
    async (film: FilmAAjouter) => {
      const avant = photographier(film.id);
      return (await ecrire(film.id, avant.statut ?? "a_voir", avant, () => ajouterALaListe(film))).ok;
    },
    [ecrire, photographier]
  );

  const marquer = useCallback(
    async (id: number, statut: StatutFilm) => {
      const avant = photographier(id);
      if (avant.statut === statut) return true;
      return (await ecrire(id, statut, avant, () => changerStatutFilm(media, id, statut))).ok;
    },
    [ecrire, photographier, media]
  );

  const retirer = useCallback(
    async (film: FilmAAjouter) => {
      const avant = photographier(film.id);
      const r = await ecrire(film.id, null, avant, () => retirerDeLaListe(film.media, film.id));
      if (!r.ok) return false;
      const statut = avant.statut ?? "a_voir";
      dismissInfoToasts();
      showActionToast(`« ${film.titre} » retiré de ta liste`, {
        ariaLabel: `Annuler le retrait de « ${film.titre} »`,
        onAction: () => void ecrire(film.id, statut, { ...avant, statut: null }, () => restaurerDansLaListe(film, statut, r.data), avant),
      });
      return true;
    },
    [ecrire, photographier]
  );

  return { ajouter, marquer, retirer };
}
