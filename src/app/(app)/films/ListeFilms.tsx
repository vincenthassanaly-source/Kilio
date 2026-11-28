"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getGenres, getWatchlist } from "@/app/actions/films";
import { CheckToggle } from "@/components/CheckToggle";
import { ErrorInline } from "@/components/ErrorInline";
import { SegmentedControl } from "@/components/SegmentedControl";
import { TransitionLink } from "@/components/TransitionLink";
import { filtrerParGenres, genresDisponibles, grouperParGenre } from "@/lib/films/categories";
import { lireResultat } from "@/lib/films/lire";
import { CHEMIN_MEDIA, LIBELLE_MEDIA, LIBELLE_STATUT, surMesPlateformes, type FilmWatchlist, type Genre, type Media, type StatutFilm } from "@/lib/films/types";
import { queryKeys } from "@/lib/query/keys";
import { actionTuile, emptyState, metaText, pillTag, sectionTitle, zoneTapPill } from "@/lib/ui";
import { AfficheFilm } from "./AfficheFilm";
import { lireEtatFilms, memoriserEtatFilms, type VueListe } from "./etatFilms";
import { LigneDispo } from "./LigneDispo";
import { SqueletteFilms } from "./SqueletteFilms";
import { useActionsFilms } from "./useActionsFilms";

function LigneListe({
  film,
  mesIds,
  onBasculer,
  onRetirer,
}: {
  film: FilmWatchlist;
  mesIds: ReadonlySet<number>;
  onBasculer: () => void;
  onRetirer: () => void;
}) {
  const vu = film.statut === "vu";
  return (
    <li className="flex gap-3 rounded-row border border-line bg-surface p-3 shadow-card">
      <TransitionLink
        href={`${CHEMIN_MEDIA[film.media]}/${film.id}`}
        className="flex min-w-0 flex-1 gap-3 rounded-xl transition-colors active:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
      >
        <AfficheFilm chemin={film.affiche} className="h-24 w-16" />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="line-clamp-2 text-body font-semibold leading-snug text-ink text-balance">{film.titre}</p>
          {film.annee !== null && <p className={metaText}>{film.annee}</p>}
          {!vu && <LigneDispo dispo={film.dispo} mesIds={mesIds} className="mt-auto pt-1" />}
        </div>
      </TransitionLink>
      <div className="flex shrink-0 flex-col items-end justify-between gap-2 py-0.5">
        <CheckToggle
          checked={vu}
          onToggle={onBasculer}
          label={vu ? `Remettre « ${film.titre} » à voir` : `Marquer « ${film.titre} » comme vu`}
          hitSlop={11}
        />
        <button type="button" onClick={onRetirer} className={`${actionTuile} text-ink-2 hover:text-alert`}>
          Retirer
        </button>
      </div>
    </li>
  );
}

const chipBase = pillTag.replace("bg-surface-alt", "").replace("text-ink-2", "").replace("font-semibold", "");
const CHIP_ACTIF = "bg-kcal-soft text-kcal font-bold";
const CHIP_INACTIF = "bg-surface-alt text-ink-2 font-semibold";

function PucesGenres({
  genres,
  choisis,
  onBasculer,
  onEffacer,
}: {
  genres: readonly (Genre & { effectif: number })[];
  choisis: readonly number[];
  onBasculer: (id: number) => void;
  onEffacer: () => void;
}) {
  return (
    <div role="group" aria-label="Filtrer par catégorie" className="-mx-4 flex gap-2 overflow-x-auto px-4 pb-1 [scrollbar-width:none]">
      {genres.map((g) => {
        const actif = choisis.includes(g.id);
        return (
          <button
            key={g.id}
            type="button"
            onClick={() => onBasculer(g.id)}
            aria-pressed={actif}
            className={`${chipBase} ${zoneTapPill} ${actif ? CHIP_ACTIF : CHIP_INACTIF}`}
          >
            {g.nom} · {g.effectif}
          </button>
        );
      })}
      {choisis.length > 0 && (
        <button type="button" onClick={onEffacer} className={`${chipBase} ${zoneTapPill} bg-transparent text-ink-2 underline`}>
          Tout effacer
        </button>
      )}
    </div>
  );
}

export function ListeFilms({ media, onDecouvrir }: { media: Media; onDecouvrir: () => void }) {
  const [sousOnglet, setSousOnglet] = useState<StatutFilm>(() => lireEtatFilms(media).sousOnglet);
  const { marquer, retirer } = useActionsFilms(media);
  const [vue, setVue] = useState<VueListe>(() => lireEtatFilms(media).vueListe);
  const [genresChoisis, setGenresChoisis] = useState<number[]>(() => lireEtatFilms(media).genresListe);
  const liste = useQuery({ queryKey: queryKeys.filmsListe(media), queryFn: () => lireResultat(getWatchlist(media)) });
  const catalogue = useQuery({ queryKey: queryKeys.filmsGenres(media), queryFn: () => lireResultat(getGenres(media)), staleTime: 24 * 3600_000 });
  const libelle = LIBELLE_MEDIA[media];

  const mesIds = useMemo(() => new Set(liste.data?.mesPlateformes ?? []), [liste.data]);

  const { aVoir, vus } = useMemo(() => {
    const tous = liste.data?.films ?? [];
    // À voir : ce qu'on peut regarder tout de suite (abonnement chez soi) d'abord, puis les ajouts récents.
    const aVoir = tous
      .filter((f) => f.statut === "a_voir")
      .sort((a, b) => Number(surMesPlateformes(b.dispo, mesIds)) - Number(surMesPlateformes(a.dispo, mesIds)));
    return { aVoir, vus: tous.filter((f) => f.statut === "vu") };
  }, [liste.data, mesIds]);

  function choisir(valeur: StatutFilm) {
    setSousOnglet(valeur);
    memoriserEtatFilms(media, { sousOnglet: valeur });
  }

  function choisirVue(valeur: VueListe) {
    setVue(valeur);
    memoriserEtatFilms(media, { vueListe: valeur });
  }

  function changerGenres(suivants: number[]) {
    setGenresChoisis(suivants);
    memoriserEtatFilms(media, { genresListe: suivants });
  }

  const dansOnglet = sousOnglet === "a_voir" ? aVoir : vus;
  // Les puces proposent les genres de l'onglet courant ; un genre coché qui n'y figure plus est ignoré
  // (sans être décoché : il reprend effet en revenant sur l'autre onglet).
  const nomsGenres = useMemo(() => catalogue.data ?? [], [catalogue.data]);
  const genres = useMemo(() => genresDisponibles(dansOnglet, nomsGenres), [dansOnglet, nomsGenres]);
  const actifs = useMemo(() => genresChoisis.filter((id) => genres.some((g) => g.id === id)), [genresChoisis, genres]);
  const affiches = useMemo(() => filtrerParGenres(dansOnglet, actifs), [dansOnglet, actifs]);
  const sections = useMemo(() => (vue === "categories" ? grouperParGenre(affiches, nomsGenres) : []), [vue, affiches, nomsGenres]);

  function rendreLignes(films: FilmWatchlist[]) {
    return films.map((film) => {
      const aAjouter = { id: film.id, media, titre: film.titre, annee: film.annee, affiche: film.affiche };
      return (
        <LigneListe
          key={film.id}
          film={film}
          mesIds={mesIds}
          onBasculer={() => void marquer(film.id, film.statut === "vu" ? "a_voir" : "vu")}
          onRetirer={() => void retirer(aAjouter)}
        />
      );
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <SegmentedControl<StatutFilm>
        ariaLabel={`Filtrer ma liste de ${libelle.pluriel.toLowerCase()}`}
        value={sousOnglet}
        onChange={choisir}
        glissant
        options={[
          { value: "a_voir", label: `${LIBELLE_STATUT.a_voir} · ${aVoir.length}` },
          { value: "vu", label: `${LIBELLE_STATUT.vu} · ${vus.length}` },
        ]}
      />

      {dansOnglet.length > 0 && (
        <SegmentedControl<VueListe>
          ariaLabel="Présentation de la liste"
          value={vue}
          onChange={choisirVue}
          taille="sm"
          options={[
            { value: "liste", label: "Liste" },
            { value: "categories", label: "Par catégorie" },
          ]}
        />
      )}
      {genres.length > 0 && (
        <PucesGenres
          genres={genres}
          choisis={actifs}
          onBasculer={(id) => changerGenres(genresChoisis.includes(id) ? genresChoisis.filter((g) => g !== id) : [...genresChoisis, id])}
          onEffacer={() => changerGenres([])}
        />
      )}

      {liste.isError ? (
        <ErrorInline niveau={2} message={liste.error.message} retry={() => void liste.refetch()} />
      ) : liste.isLoading ? (
        <SqueletteFilms count={4} />
      ) : dansOnglet.length > 0 && affiches.length === 0 ? (
        <div className={emptyState}>
          Aucun titre ne cumule {actifs.length > 1 ? "ces catégories" : "cette catégorie"}.
          <br />
          <button type="button" onClick={() => changerGenres([])} className="relative inline-flex min-h-11 items-center text-label font-semibold text-kcal underline">
            Tout effacer
          </button>
        </div>
      ) : affiches.length === 0 ? (
        <div className={emptyState}>
          {sousOnglet === "a_voir" ? (
            <>
              Ta liste est vide. Ajoute des {libelle.pluriel.toLowerCase()} avec le bouton + dans « Découvrir ».
              <br />
              <button type="button" onClick={onDecouvrir} className="relative inline-flex min-h-11 items-center text-label font-semibold text-kcal underline">
                Découvrir des {libelle.pluriel.toLowerCase()}
              </button>
            </>
          ) : (
            `Aucun${media === "serie" ? "e série vue" : " film vu"} pour l'instant. Coche ${libelle.article} de ta liste une fois regardé${media === "serie" ? "e" : ""}.`
          )}
        </div>
      ) : (
        vue === "categories" ? (
          <div className="flex flex-col gap-5">
            {sections.map((section) => (
              <section key={section.id} aria-labelledby={`categorie-${section.id}`} className="flex flex-col gap-2.5">
                <h3 id={`categorie-${section.id}`} className={sectionTitle}>
                  {section.titre} <span className={metaText}>· {section.films.length}</span>
                </h3>
                <ul className="flex flex-col gap-2.5">{rendreLignes(section.films)}</ul>
              </section>
            ))}
          </div>
        ) : (
          <ul className="flex flex-col gap-2.5">{rendreLignes(affiches)}</ul>
        )
      )}
    </div>
  );
}
