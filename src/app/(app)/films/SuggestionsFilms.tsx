"use client";

import { useQuery } from "@tanstack/react-query";
import { getStatutsFilms, getSuggestions } from "@/app/actions/films";
import { lireAffichable } from "@/lib/films/lireAffichable";
import type { Media } from "@/lib/films/types";
import { queryKeys } from "@/lib/query/keys";
import { sectionTitle, textButton } from "@/lib/ui";
import { RANGEE_FILMS, SqueletteRangee, TuileFilm } from "./TuileFilm";
import { useActionsFilms } from "./useActionsFilms";

/** Suggestions du moment : ce que l'utilisateur peut regarder tout de suite chez lui, en rangées d'affiches.
 * Les films déjà vus n'y figurent pas ; l'ajout à la liste se fait d'un tap sur l'affiche. */
export function SuggestionsFilms({ media, mesIds }: { media: Media; mesIds: ReadonlySet<number> }) {
  const { ajouter, retirer } = useActionsFilms(media);
  const suggestions = useQuery({
    queryKey: queryKeys.filmsSuggestions(media),
    queryFn: () => lireAffichable(getSuggestions(media)),
    staleTime: 10 * 60_000,
  });
  const statuts = useQuery({ queryKey: queryKeys.filmsStatuts(media), queryFn: () => lireAffichable(getStatutsFilms(media)) });

  if (suggestions.isLoading) return <SqueletteRangee />;

  if (suggestions.isError) {
    // La liste complète juste dessous porte déjà l'erreur bloquante ; ici, une ligne discrète suffit.
    return (
      <p className="text-small text-ink-2">
        Suggestions indisponibles.{" "}
        <button type="button" onClick={() => void suggestions.refetch()} className={textButton}>
          Réessayer
        </button>
      </p>
    );
  }

  // Un titre marqué « vu » depuis le chargement quitte la rangée sans attendre la prochaine lecture.
  const sections = (suggestions.data?.sections ?? [])
    .map((s) => ({ ...s, films: s.films.filter((f) => statuts.data?.[f.id] !== "vu") }))
    .filter((s) => s.films.length > 0);
  if (sections.length === 0) return null;

  return (
    <div className="flex flex-col gap-5">
      {sections.map((section) => (
        <section key={section.id} aria-label={section.titre} className="flex flex-col gap-3">
          <h2 className={sectionTitle}>{section.titre}</h2>
          <ul className={RANGEE_FILMS} data-swipe-ignore>
            {section.films.map((film) => {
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
      ))}
    </div>
  );
}
