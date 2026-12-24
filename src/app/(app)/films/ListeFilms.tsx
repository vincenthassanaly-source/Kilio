"use client";

import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getGenres, getWatchlist } from "@/app/actions/films";
import { CheckToggle } from "@/components/CheckToggle";
import { ErrorInline } from "@/components/ErrorInline";
import { SegmentedControl } from "@/components/SegmentedControl";
import { TransitionLink } from "@/components/TransitionLink";
import { filtrerParGenres, genresDisponibles, grouperParGenre } from "@/lib/films/categories";
import { lireAffichable } from "@/lib/films/lireAffichable";
import { basculerTri, CRITERES_TRI, estInversible, trierFilms, type ReglageTri } from "@/lib/films/tri";
import { CHEMIN_MEDIA, LIBELLE_MEDIA, LIBELLE_STATUT, type FilmWatchlist, type Genre, type Media, type StatutFilm } from "@/lib/films/types";
import { queryKeys } from "@/lib/query/keys";
import { actionTuile, emptyState, metaText, pillTag, sectionTitle, textButton, zoneTapPillRangee } from "@/lib/ui";
import { AfficheFilm } from "./AfficheFilm";
import { AttenteReseau } from "./AttenteReseau";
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

function TriListe({ reglage, onChoisir }: { reglage: ReglageTri; onChoisir: (critere: ReglageTri["critere"]) => void }) {
  return (
    <div role="group" aria-label="Trier la liste" className="-mx-4 flex items-center gap-2 overflow-x-auto px-4 -mt-2.5 -mb-1.5 py-2.5 [scrollbar-width:none]">
      <span className="shrink-0 text-small font-medium text-ink-3">Trier</span>
      {CRITERES_TRI.map(({ value, label }) => {
        const actif = reglage.critere === value;
        const fleche = actif && estInversible(value) ? (reglage.inverse === (value === "titre") ? "↓" : "↑") : "";
        return (
          <button
            key={value}
            type="button"
            onClick={() => onChoisir(value)}
            aria-pressed={actif}
            className={`${chipBase} ${zoneTapPillRangee} ${actif ? CHIP_ACTIF : CHIP_INACTIF}`}
          >
            {label}
            {fleche && <span aria-hidden="true"> {fleche}</span>}
            {fleche && <span className="sr-only">{fleche === "↓" ? ", ordre décroissant" : ", ordre croissant"}</span>}
          </button>
        );
      })}
    </div>
  );
}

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
    <div role="group" aria-label="Filtrer par catégorie" className="-mx-4 flex gap-2 overflow-x-auto px-4 -mt-2.5 -mb-1.5 py-2.5 [scrollbar-width:none]">
      {genres.map((g) => {
        const actif = choisis.includes(g.id);
        return (
          <button
            key={g.id}
            type="button"
            onClick={() => onBasculer(g.id)}
            aria-pressed={actif}
            className={`${chipBase} ${zoneTapPillRangee} ${actif ? CHIP_ACTIF : CHIP_INACTIF}`}
          >
            {g.nom} · {g.effectif}
          </button>
        );
      })}
      {choisis.length > 0 && (
        <button type="button" onClick={onEffacer} className={`${chipBase} ${zoneTapPillRangee} bg-transparent text-ink-2 underline`}>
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
  const liste = useQuery({ queryKey: queryKeys.filmsListe(media), queryFn: () => lireAffichable(getWatchlist(media)) });
  const catalogue = useQuery({ queryKey: queryKeys.filmsGenres(media), queryFn: () => lireAffichable(getGenres(media)), staleTime: 24 * 3600_000 });
  const libelle = LIBELLE_MEDIA[media];

  const mesIds = useMemo(() => new Set(liste.data?.mesPlateformes ?? []), [liste.data]);

  const [tris, setTris] = useState<Record<StatutFilm, ReglageTri>>(() => lireEtatFilms(media).tris);

  // Le tri « Recommandé » met d'abord, dans « À voir », ce qu'on peut regarder tout de suite (abonnement chez
  // soi), puis les ajouts récents ; les autres tris s'appliquent à toute la liste de l'onglet.
  const { aVoir, vus } = useMemo(() => {
    const tous = liste.data?.films ?? [];
    return {
      aVoir: trierFilms(
        tous.filter((f) => f.statut === "a_voir"),
        tris.a_voir,
        mesIds
      ),
      vus: trierFilms(
        tous.filter((f) => f.statut === "vu"),
        tris.vu,
        mesIds
      ),
    };
  }, [liste.data, mesIds, tris]);

  function changerTri(critere: ReglageTri["critere"]) {
    const suivant = { ...tris, [sousOnglet]: basculerTri(tris[sousOnglet], critere) };
    setTris(suivant);
    memoriserEtatFilms(media, { tris: suivant });
  }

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
  // Sans le nom des genres, tout tomberait dans « Sans catégorie » : la liste plate reste affichée en attendant.
  const parCategorie = vue === "categories" && !!catalogue.data;
  const effectif = (n: number) => (liste.data ? ` · ${n}` : "");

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
          { value: "a_voir", label: `${LIBELLE_STATUT.a_voir}${effectif(aVoir.length)}` },
          { value: "vu", label: `${LIBELLE_STATUT.vu}${effectif(vus.length)}` },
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
      {dansOnglet.length > 1 && <TriListe reglage={tris[sousOnglet]} onChoisir={changerTri} />}
      {genres.length > 0 && (
        <PucesGenres
          genres={genres}
          choisis={actifs}
          onBasculer={(id) => changerGenres(genresChoisis.includes(id) ? genresChoisis.filter((g) => g !== id) : [...genresChoisis, id])}
          onEffacer={() => changerGenres([])}
        />
      )}

      {vue === "categories" && catalogue.isError && !catalogue.data && dansOnglet.length > 0 && (
        <p className="text-small text-ink-2">
          Catégories indisponibles.{" "}
          <button type="button" onClick={() => void catalogue.refetch()} className={textButton}>
            Réessayer
          </button>
        </p>
      )}

      {/* Une relecture en échec ne masque pas la liste déjà chargée. */}
      {liste.isError && !liste.data ? (
        <ErrorInline niveau={2} message={liste.error.message} retry={() => void liste.refetch()} />
      ) : liste.isPaused && !liste.data ? (
        <AttenteReseau />
      ) : liste.isPending ? (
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
        parCategorie ? (
          <div className="flex flex-col gap-5">
            {sections.map((section) => (
              <section key={section.id} aria-labelledby={`categorie-${section.id}`} className="flex flex-col gap-2.5">
                <h2 id={`categorie-${section.id}`} className={sectionTitle}>
                  {section.titre} <span className={metaText}>· {section.films.length}</span>
                </h2>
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
