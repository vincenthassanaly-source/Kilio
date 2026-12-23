"use client";

import { useQuery } from "@tanstack/react-query";
import { getSimilaires, getStatutsFilms } from "@/app/actions/films";
import { lireAffichable } from "@/lib/films/lireAffichable";
import type { Media } from "@/lib/films/types";
import { queryKeys } from "@/lib/query/keys";
import { sectionTitle, textButton } from "@/lib/ui";
import { RANGEE_FILMS, SqueletteRangee, TuileFilm } from "./TuileFilm";
import { useActionsFilms } from "./useActionsFilms";

const TITRE = "Dans le même esprit";

/** Titres proches de celui de la fiche (recommandations TMDB), ceux qu'on peut regarder chez soi d'abord.
 * Les titres déjà vus n'y figurent pas. Une rangée vide ne laisse aucune trace à l'écran. */
export function SimilairesFilms({ media, id, mesIds }: { media: Media; id: number; mesIds: ReadonlySet<number> }) {
  const { ajouter, retirer } = useActionsFilms(media);
  const similaires = useQuery({
    queryKey: queryKeys.filmsSimilaires(media, id),
    queryFn: () => lireAffichable(getSimilaires(media, id)),
    staleTime: 10 * 60_000,
  });
  const statuts = useQuery({ queryKey: queryKeys.filmsStatuts(media), queryFn: () => lireAffichable(getStatutsFilms(media)) });

  if (similaires.isLoading) return <SqueletteRangee />;

  if (similaires.isError) {
    return (
      <p className="text-small text-ink-2">
        {media === "serie" ? "Séries similaires" : "Films similaires"} indisponibles.{" "}
        <button type="button" onClick={() => void similaires.refetch()} className={textButton}>
          Réessayer
        </button>
      </p>
    );
  }

  // Un titre marqué « vu » depuis le chargement quitte la rangée sans attendre la prochaine lecture.
  const films = (similaires.data ?? []).filter((f) => statuts.data?.[f.id] !== "vu");
  if (films.length === 0) return null;

  return (
    <section aria-label={TITRE} className="flex flex-col gap-3">
      <h2 className={sectionTitle}>{TITRE}</h2>
      <ul className={RANGEE_FILMS} data-swipe-ignore>
        {films.map((film) => {
          const dansListe = statuts.data?.[film.id] !== undefined;
          const aAjouter = { id: film.id, media, titre: film.titre, annee: film.annee, affiche: film.affiche };
          return (
            <TuileFilm
              media={media}
              key={film.id}
              film={film}
              mesIds={mesIds}
              dansListe={dansListe}
              onToggle={() => void (dansListe ? retirer(aAjouter) : ajouter(aAjouter))}
            />
          );
        })}
      </ul>
    </section>
  );
}
