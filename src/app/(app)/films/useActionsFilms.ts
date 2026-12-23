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
import type { FilmWatchlist, Media, StatutFilm } from "@/lib/films/types";
import { queryKeys } from "@/lib/query/keys";

type Statuts = Record<number, StatutFilm>;
type DonneesListe = { films: FilmWatchlist[]; mesPlateformes: number[] };

/**
 * Écritures de la liste « à voir / vus », avec mise à jour immédiate du cache
 * (le tap se voit tout de suite) et retour arrière si le serveur refuse.
 * Retirer un film est annulable par un toast, comme partout dans l'app.
 */
export function useActionsFilms(media: Media) {
  const queryClient = useQueryClient();

  const resynchroniser = useCallback(
    (id: number) => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.filmsStatuts(media) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.filmsListe(media) });
      void queryClient.invalidateQueries({ queryKey: queryKeys.filmsFiche(media, id) });
    },
    [queryClient, media]
  );

  const fixerStatut = useCallback(
    (id: number, statut: StatutFilm | null) => {
      // Statuts pas encore chargés : ne rien créer, un cache partiel ferait passer tous les autres titres pour absents de la liste.
      queryClient.setQueryData<Statuts>(queryKeys.filmsStatuts(media), (avant) => {
        if (!avant) return avant;
        const suivant = { ...avant };
        if (statut === null) delete suivant[id];
        else suivant[id] = statut;
        return suivant;
      });
      queryClient.setQueryData<DonneesListe>(queryKeys.filmsListe(media), (avant) => {
        if (!avant) return avant;
        return {
          ...avant,
          films: statut === null ? avant.films.filter((f) => f.id !== id) : avant.films.map((f) => (f.id === id ? { ...f, statut } : f)),
        };
      });
      queryClient.setQueryData<FicheEtStatut>(queryKeys.filmsFiche(media, id), (avant) => avant && { ...avant, statut });
    },
    [queryClient, media]
  );

  /**
   * Applique le changement tout de suite et rend de quoi le défaire. L'état d'avant est lu dans le premier
   * cache disponible (statuts, liste ou fiche) : « Ma liste » s'affiche sans avoir chargé les statuts.
   */
  const appliquer = useCallback(
    (id: number, statut: StatutFilm | null) => {
      const liste = queryClient.getQueryData<DonneesListe>(queryKeys.filmsListe(media))?.films;
      const statuts = queryClient.getQueryData<Statuts>(queryKeys.filmsStatuts(media));
      const ligne = liste?.find((f) => f.id === id);
      const avant: StatutFilm | null = statuts
        ? (statuts[id] ?? null)
        : (ligne?.statut ?? queryClient.getQueryData<FicheEtStatut>(queryKeys.filmsFiche(media, id))?.statut ?? null);
      const rang = ligne && liste ? liste.indexOf(ligne) : -1;
      // Une relecture partie avant ce tap ne doit pas ramener l'ancien état.
      void queryClient.cancelQueries({ queryKey: queryKeys.filmsStatuts(media) });
      void queryClient.cancelQueries({ queryKey: queryKeys.filmsListe(media) });
      fixerStatut(id, statut);
      const revenir = () => {
        fixerStatut(id, avant);
        if (!ligne) return;
        // Une ligne retirée revient à sa place, même si la relecture échoue elle aussi.
        queryClient.setQueryData<DonneesListe>(queryKeys.filmsListe(media), (courant) => {
          if (!courant || courant.films.some((f) => f.id === id)) return courant;
          const films = [...courant.films];
          films.splice(Math.min(rang, films.length), 0, ligne);
          return { ...courant, films };
        });
      };
      return { avant, revenir };
    },
    [fixerStatut, queryClient, media]
  );

  const ajouter = useCallback(
    async (film: FilmAAjouter) => {
      const { revenir } = appliquer(film.id, "a_voir");
      const r = await runAction(() => ajouterALaListe(film), { onError: revenir });
      resynchroniser(film.id);
      return r.ok;
    },
    [appliquer, resynchroniser]
  );

  const marquer = useCallback(
    async (id: number, statut: StatutFilm) => {
      const { revenir } = appliquer(id, statut);
      const r = await runAction(() => changerStatutFilm(media, id, statut), { onError: revenir });
      resynchroniser(id);
      return r.ok;
    },
    [appliquer, resynchroniser, media]
  );

  const retirer = useCallback(
    async (film: FilmAAjouter) => {
      const { avant, revenir } = appliquer(film.id, null);
      const r = await runAction(() => retirerDeLaListe(film.media, film.id), { onError: revenir });
      resynchroniser(film.id);
      if (!r.ok) return false;
      // Le serveur rend la ligne retirée : « Annuler » la remet telle quelle (statut et dates compris).
      const origine = r.data ?? { statut: avant ?? "a_voir", ajouteLe: null, vuLe: null };
      dismissInfoToasts();
      showActionToast(`« ${film.titre} » retiré de ta liste`, {
        onAction: () => {
          revenir();
          void runAction(() => restaurerDansLaListe(film, origine), { onError: () => fixerStatut(film.id, null) }).then(() =>
            resynchroniser(film.id)
          );
        },
      });
      return true;
    },
    [appliquer, fixerStatut, resynchroniser]
  );

  return { ajouter, marquer, retirer };
}
