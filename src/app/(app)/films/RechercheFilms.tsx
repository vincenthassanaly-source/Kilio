"use client";

import { useEffect, useId, useMemo, useState, type FormEvent } from "react";
import { useInfiniteQuery, useQuery } from "@tanstack/react-query";
import { chercherFilms, getGenres, getMesPlateformes, getStatutsFilms } from "@/app/actions/films";
import { ErrorInline } from "@/components/ErrorInline";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { TransitionLink } from "@/components/TransitionLink";
import { lireAffichable } from "@/lib/films/lireAffichable";
import { doitEnchainer } from "@/lib/films/recherche";
import {
  CHEMIN_MEDIA,
  DECENNIES,
  LIBELLE_MEDIA,
  NOTES_MIN,
  dureesMax,
  estDecennie,
  formaterDuree,
  metaFilm,
  nombreFiltresActifs,
  type FilmListe,
  type FiltresFilms,
  type Media,
} from "@/lib/films/types";
import { queryKeys } from "@/lib/query/keys";
import { emptyState, inputAvecIcone, input, label, metaText, secondaryButton, sectionTitle, textButton } from "@/lib/ui";
import { AfficheFilm } from "./AfficheFilm";
import { AttenteReseau } from "./AttenteReseau";
import { BoutonListe } from "./BoutonListe";
import { lireEtatFilms, memoriserEtatFilms } from "./etatFilms";
import { HumeurFilms } from "./HumeurFilms";
import { LigneDispo } from "./LigneDispo";
import { SqueletteFilms } from "./SqueletteFilms";
import { SuggestionsFilms } from "./SuggestionsFilms";
import { useActionsFilms } from "./useActionsFilms";

const DELAI_SAISIE_MS = 350;

const boutonFiltre = (actif: boolean) =>
  `inline-flex min-h-11 items-center gap-1.5 rounded-2xl border px-3.5 text-small font-semibold transition-[color,background-color,border-color,transform] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 ${
    actif ? "border-transparent bg-kcal-soft text-kcal" : "border-line bg-surface text-ink hover:bg-surface-alt"
  }`;

function IconeLoupe() {
  return (
    <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M20 20l-4.5-4.5" />
    </svg>
  );
}

function IconeFiltres() {
  return (
    <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
      <path d="M4 7h10M18 7h2M4 17h2M10 17h10" />
      <circle cx="16" cy="7" r="2" />
      <circle cx="8" cy="17" r="2" />
    </svg>
  );
}

function LigneResultat({
  media,
  film,
  mesIds,
  dansListe,
  onToggle,
}: {
  media: Media;
  film: FilmListe;
  mesIds: ReadonlySet<number>;
  dansListe: boolean;
  onToggle: () => void;
}) {
  const meta = metaFilm(film);
  return (
    <li className="flex gap-2 rounded-row border border-line bg-surface p-3 shadow-card">
      <TransitionLink
        href={`${CHEMIN_MEDIA[media]}/${film.id}`}
        className="flex min-w-0 flex-1 gap-3 rounded-xl transition-colors active:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
      >
        <AfficheFilm chemin={film.affiche} />
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <p className="line-clamp-2 text-body font-semibold leading-snug text-ink text-balance">{film.titre}</p>
          {meta && <p className={metaText}>{meta}</p>}
          <LigneDispo dispo={film.dispo} mesIds={mesIds} className="mt-auto pt-1" />
        </div>
      </TransitionLink>
      <BoutonListe titre={film.titre} dansListe={dansListe} onToggle={onToggle} />
    </li>
  );
}

export function RechercheFilms({ media }: { media: Media }) {
  const idPanneau = useId();
  const initial = lireEtatFilms(media);
  const libelle = LIBELLE_MEDIA[media];
  const [saisie, setSaisie] = useState(initial.saisie);
  const [filtres, setFiltres] = useState<FiltresFilms>(initial.filtres);
  const [panneauOuvert, setPanneauOuvert] = useState(() => nombreFiltresActifs(initial.filtres) > 0);
  const { ajouter, retirer } = useActionsFilms(media);

  // La requête suit la saisie avec un léger délai : une frappe ne déclenche pas un appel.
  useEffect(() => {
    const t = setTimeout(() => {
      const requete = saisie.trim();
      setFiltres((f) => (f.requete === requete ? f : { ...f, requete }));
    }, DELAI_SAISIE_MS);
    return () => clearTimeout(t);
  }, [saisie]);

  useEffect(() => {
    memoriserEtatFilms(media, { saisie, filtres });
  }, [media, saisie, filtres]);

  const plateformes = useQuery({ queryKey: queryKeys.filmsPlateformes, queryFn: () => lireAffichable(getMesPlateformes()) });
  const genres = useQuery({ queryKey: queryKeys.filmsGenres(media), queryFn: () => lireAffichable(getGenres(media)), staleTime: 24 * 3600_000 });
  const statuts = useQuery({ queryKey: queryKeys.filmsStatuts(media), queryFn: () => lireAffichable(getStatutsFilms(media)) });

  const mesIds = useMemo(() => new Set((plateformes.data ?? []).map((p) => p.id)), [plateformes.data]);
  const nbPlateformes = mesIds.size;

  const recherche = useInfiniteQuery({
    queryKey: queryKeys.filmsRecherche(media, filtres),
    queryFn: ({ pageParam }) => lireAffichable(chercherFilms(media, filtres, pageParam)),
    initialPageParam: 1,
    getNextPageParam: (derniere) => (derniere.page < derniere.totalPages ? derniere.page + 1 : undefined),
    staleTime: 5 * 60_000,
  });

  const films = useMemo(() => {
    const vus = new Map<number, FilmListe>();
    for (const page of recherche.data?.pages ?? []) for (const f of page.films) if (!vus.has(f.id)) vus.set(f.id, f);
    return [...vus.values()];
  }, [recherche.data]);

  const { hasNextPage, isFetching, isError, fetchNextPage } = recherche;
  const nbPages = recherche.data?.pages.length ?? 0;
  const enchainer = doitEnchainer({ enCours: isFetching, enErreur: isError, nbFilms: films.length, nbPages, resteDesPages: hasNextPage });
  useEffect(() => {
    if (enchainer) void fetchNextPage();
    // `nbPages` : si React regroupe deux rendus, `enchainer` peut rester vrai d'une page à l'autre.
  }, [enchainer, nbPages, fetchNextPage]);

  function majFiltres(partiel: Partial<FiltresFilms>) {
    setFiltres((f) => ({ ...f, ...partiel }));
  }

  function soumettre(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    majFiltres({ requete: saisie.trim() });
    // Referme le clavier : le résultat est visible dessous.
    (document.activeElement as HTMLElement | null)?.blur();
  }

  function reinitialiser() {
    majFiltres({ genre: null, decennie: null, noteMin: null, dureeMax: null });
  }

  const nbActifs = nombreFiltresActifs(filtres);
  const platformesActives = filtres.mesPlateformes && nbPlateformes > 0;
  const enRecherche = filtres.requete !== "";
  // Les suggestions n'ont de sens que sans recherche ni filtre : sinon l'utilisateur cherche quelque chose de précis.
  const montrerSuggestions = !enRecherche && nbActifs === 0 && !filtres.mesPlateformes && nbPlateformes > 0;
  const titreListe = enRecherche
    ? "Résultats"
    : nbActifs > 0 || platformesActives
      ? libelle.pluriel
      : montrerSuggestions
        ? "Tout explorer"
        : "Les plus populaires";

  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-3">
        <form role="search" onSubmit={soumettre} className="relative">
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3">
            <IconeLoupe />
          </span>
          <input
            type="search"
            value={saisie}
            onChange={(e) => setSaisie(e.target.value)}
            placeholder={`Titre d'${libelle.article}…`}
            aria-label={`Rechercher ${libelle.article} par titre`}
            autoComplete="off"
            enterKeyHint="search"
            className={`${inputAvecIcone} w-full`}
          />
        </form>

        <div className="flex flex-wrap items-center gap-2">
          {plateformes.isLoading ? (
            <Skeleton className="h-11 w-44 rounded-2xl" />
          ) : nbPlateformes === 0 ? (
            <TransitionLink href="/films/plateformes" className={boutonFiltre(false)}>
              Choisir mes plateformes
            </TransitionLink>
          ) : (
            <>
              <button
                type="button"
                aria-pressed={filtres.mesPlateformes}
                onClick={() => majFiltres({ mesPlateformes: !filtres.mesPlateformes })}
                className={boutonFiltre(filtres.mesPlateformes)}
              >
                Sur mes plateformes
              </button>
              <TransitionLink href="/films/plateformes" className={textButton}>
                Modifier
              </TransitionLink>
            </>
          )}
          <button
            type="button"
            aria-expanded={panneauOuvert}
            aria-controls={idPanneau}
            onClick={() => setPanneauOuvert((o) => !o)}
            className={`${boutonFiltre(nbActifs > 0)} ml-auto`}
          >
            <IconeFiltres />
            Filtres
            {nbActifs > 0 && <span className="tabular-nums">· {nbActifs}</span>}
          </button>
        </div>

        {panneauOuvert && (
          <div id={idPanneau} className="grid grid-cols-2 gap-x-3 gap-y-3 rounded-card border border-line bg-surface p-4">
            <label className="flex min-w-0 flex-col gap-1.5">
              <span className={label}>Genre</span>
              <select
                className={`${input} min-w-0`}
                value={filtres.genre ?? ""}
                onChange={(e) => majFiltres({ genre: e.target.value ? Number(e.target.value) : null })}
              >
                <option value="">Tous</option>
                {(genres.data ?? []).map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.nom}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1.5">
              <span className={label}>Époque</span>
              <select
                className={`${input} min-w-0`}
                value={filtres.decennie ?? ""}
                onChange={(e) => majFiltres({ decennie: estDecennie(e.target.value) ? e.target.value : null })}
              >
                <option value="">Toutes</option>
                {DECENNIES.map((d) => (
                  <option key={d.value} value={d.value}>
                    {d.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1.5">
              <span className={label}>Note minimale</span>
              <select
                className={`${input} min-w-0`}
                value={filtres.noteMin ?? ""}
                onChange={(e) => majFiltres({ noteMin: e.target.value ? Number(e.target.value) : null })}
              >
                <option value="">Toutes</option>
                {NOTES_MIN.map((n) => (
                  <option key={n} value={n}>
                    {n}/10 et plus
                  </option>
                ))}
              </select>
            </label>
            <label className="flex min-w-0 flex-col gap-1.5">
              <span className={label}>{media === "serie" ? "Durée d'un épisode" : "Durée maximale"}</span>
              <select
                className={`${input} min-w-0`}
                value={filtres.dureeMax ?? ""}
                onChange={(e) => majFiltres({ dureeMax: e.target.value ? Number(e.target.value) : null })}
              >
                <option value="">Toutes</option>
                {dureesMax(media).map((m) => (
                  <option key={m} value={m}>
                    {formaterDuree(m)} ou moins
                  </option>
                ))}
              </select>
            </label>
            {nbActifs > 0 && (
              <button type="button" onClick={reinitialiser} className={`${textButton} col-span-2 justify-self-start`}>
                Réinitialiser les filtres
              </button>
            )}
          </div>
        )}
      </div>

      {!enRecherche && nbActifs === 0 && <HumeurFilms media={media} mesIds={mesIds} />}

      {montrerSuggestions && <SuggestionsFilms media={media} mesIds={mesIds} />}

      <section aria-labelledby={`${idPanneau}-titre`} className="flex flex-col gap-3">
        <h2 id={`${idPanneau}-titre`} className={sectionTitle}>
          {titreListe}
        </h2>

        <p role="status" className="sr-only">
          {(enRecherche || nbActifs > 0) && !isFetching && films.length > 0 ? `${films.length} ${films.length > 1 ? "résultats affichés" : "résultat affiché"}` : ""}
        </p>

        {recherche.isError && films.length === 0 ? (
          <ErrorInline niveau={2} message={recherche.error.message} retry={() => void (nbPages > 0 ? recherche.fetchNextPage() : recherche.refetch())} />
        ) : recherche.isPaused && films.length === 0 ? (
          <AttenteReseau />
        ) : recherche.isPending ? (
          <SqueletteFilms />
        ) : films.length === 0 ? (
          <div className={emptyState}>
            {isFetching || enchainer ? (
              "Recherche en cours…"
            ) : hasNextPage ? (
              <>
                Rien dans les {nbPages} premières pages de résultats avec ces filtres.
                <br />
                <button type="button" onClick={() => void fetchNextPage()} className={textButton}>
                  Chercher plus loin
                </button>
              </>
            ) : platformesActives ? (
              <>
                Aucun résultat de cette recherche n&apos;est en abonnement sur tes plateformes.
                <br />
                <button type="button" onClick={() => majFiltres({ mesPlateformes: false })} className={textButton}>
                  Voir tous les {libelle.pluriel.toLowerCase()}
                </button>
              </>
            ) : (
              `Aucun${media === "serie" ? "e série ne correspond" : " film ne correspond"}. Essaie d'élargir la recherche ou les filtres.`
            )}
          </div>
        ) : (
          <>
            <ul className="flex flex-col gap-2.5">
              {films.map((film) => {
                const dansListe = statuts.data?.[film.id] !== undefined;
                const aAjouter = { id: film.id, media, titre: film.titre, annee: film.annee, affiche: film.affiche };
                return (
                  <LigneResultat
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
            {recherche.isFetchNextPageError && (
              <ErrorInline niveau={2} message={recherche.error?.message ?? "Chargement impossible."} retry={() => void recherche.fetchNextPage()} />
            )}
            {recherche.hasNextPage && (
              <button
                type="button"
                onClick={() => void recherche.fetchNextPage()}
                disabled={recherche.isFetchingNextPage}
                className={`${secondaryButton} w-full`}
              >
                {recherche.isFetchingNextPage ? "Chargement…" : `Voir plus de ${libelle.pluriel.toLowerCase()}`}
              </button>
            )}
          </>
        )}
      </section>
    </div>
  );
}
