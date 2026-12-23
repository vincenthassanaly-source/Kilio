"use client";

import { useMemo, useRef, useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { definirPlateforme, getFournisseursFr, getMesPlateformes } from "@/app/actions/films";
import { ErrorInline } from "@/components/ErrorInline";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { Switch } from "@/components/Switch";
import { runAction } from "@/lib/actions/runAction";
import { lireAffichable } from "@/lib/films/lireAffichable";
import { urlLogo, type Fournisseur } from "@/lib/films/types";
import { queryKeys } from "@/lib/query/keys";
import { emptyState, input, secondaryButton } from "@/lib/ui";
import { AttenteReseau } from "../AttenteReseau";
import { AttributionTmdb } from "../AttributionTmdb";

// Au-delà, la liste TMDB de la France se noie dans des chaînes marginales : on affiche les plus
// populaires et les choisies, le reste se trouve par la recherche ou « Tout afficher ».
const POPULAIRES = 24;

const sansAccent = (s: string) => s.toLowerCase().normalize("NFD").replace(/\p{M}/gu, "");

export function PlateformesView() {
  const queryClient = useQueryClient();
  const [recherche, setRecherche] = useState("");
  const [toutAfficher, setToutAfficher] = useState(false);
  const enVol = useRef(0);

  const fournisseurs = useQuery({
    queryKey: queryKeys.filmsFournisseurs,
    queryFn: () => lireAffichable(getFournisseursFr()),
    staleTime: 24 * 3600_000,
  });
  const choisies = useQuery({ queryKey: queryKeys.filmsPlateformes, queryFn: () => lireAffichable(getMesPlateformes()) });

  const mesIds = useMemo(() => new Set((choisies.data ?? []).map((p) => p.id)), [choisies.data]);

  const visibles = useMemo(() => {
    const tous = fournisseurs.data ?? [];
    const q = sansAccent(recherche.trim());
    if (q) return tous.filter((f) => sansAccent(f.nom).includes(q));
    if (toutAfficher) return tous;
    return tous.filter((f, i) => i < POPULAIRES || mesIds.has(f.id));
  }, [fournisseurs.data, recherche, toutAfficher, mesIds]);

  function poser(f: Fournisseur, actif: boolean) {
    queryClient.setQueryData<Fournisseur[]>(queryKeys.filmsPlateformes, (avant = []) =>
      actif ? [...avant.filter((x) => x.id !== f.id), f] : avant.filter((x) => x.id !== f.id)
    );
  }

  async function basculer(f: Fournisseur, actif: boolean) {
    enVol.current += 1;
    try {
      // Une relecture déjà partie rapporterait l'état d'avant le tap.
      await queryClient.cancelQueries({ queryKey: queryKeys.filmsPlateformes });
      poser(f, actif);
      // Retour arrière sur cette seule plateforme : les autres taps en cours gardent leur effet, même hors ligne.
      await runAction(() => definirPlateforme(f, actif), { onError: () => poser(f, !actif) });
    } finally {
      enVol.current -= 1;
      // Recherches, liste et fiches dépendent des plateformes choisies : relues une fois le dernier tap enregistré.
      // Le catalogue des fournisseurs et les genres, eux, n'en dépendent pas.
      if (enVol.current === 0) {
        void queryClient.invalidateQueries({
          queryKey: queryKeys.films,
          predicate: (q) => q.queryKey[1] !== queryKeys.filmsFournisseurs[1] && q.queryKey[1] !== queryKeys.filmsGenres("film")[1],
        });
      }
    }
  }

  // Une relecture en échec ne masque pas une liste déjà chargée.
  const erreur = (fournisseurs.data ? null : fournisseurs.error) ?? (choisies.data ? null : choisies.error);
  const total = fournisseurs.data?.length ?? 0;

  return (
    <div className="flex flex-col gap-4">
      <p className="max-w-prose text-body text-ink-2 text-pretty">
        Coche tes abonnements. « Sur mes plateformes » ne garde alors que les films et séries que tu peux regarder sans payer en plus.
      </p>

      {erreur ? (
        <ErrorInline
          niveau={2}
          message={erreur.message}
          retry={() => {
            void fournisseurs.refetch();
            void choisies.refetch();
          }}
        />
      ) : (fournisseurs.isPaused && !fournisseurs.data) || (choisies.isPaused && !choisies.data) ? (
        <AttenteReseau />
      ) : !fournisseurs.data || !choisies.data ? (
        <div className="flex flex-col gap-2.5" aria-hidden="true">
          {Array.from({ length: 6 }).map((_, i) => (
            <Skeleton key={i} className="h-16 w-full rounded-row" />
          ))}
        </div>
      ) : (
        <>
          <input
            type="search"
            value={recherche}
            onChange={(e) => setRecherche(e.target.value)}
            placeholder="Chercher une plateforme…"
            aria-label="Chercher une plateforme"
            autoComplete="off"
            enterKeyHint="search"
            className={`${input} w-full`}
          />

          {visibles.length === 0 ? (
            <p className={emptyState}>Aucune plateforme ne porte ce nom.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {visibles.map((f) => (
                <li key={f.id} className="flex min-h-16 items-center gap-3 rounded-row border border-line bg-surface px-3 py-2.5 shadow-card">
                  {urlLogo(f.logo) ? (
                    // eslint-disable-next-line @next/next/no-img-element -- source CDN/blob hors remotePatterns
                    <img src={urlLogo(f.logo) ?? undefined} alt="" width={40} height={40} loading="lazy" decoding="async" className="h-10 w-10 shrink-0 rounded-xl object-cover ring-1 ring-ink/10" />
                  ) : (
                    <span aria-hidden="true" className="h-10 w-10 shrink-0 rounded-xl bg-surface-alt" />
                  )}
                  <span className="min-w-0 flex-1 truncate text-body font-medium text-ink">{f.nom}</span>
                  <Switch checked={mesIds.has(f.id)} onToggle={() => void basculer(f, !mesIds.has(f.id))} label={f.nom} />
                </li>
              ))}
            </ul>
          )}

          {!recherche.trim() && !toutAfficher && total > visibles.length && (
            <button type="button" onClick={() => setToutAfficher(true)} className={`${secondaryButton} w-full`}>
              Tout afficher ({total})
            </button>
          )}
        </>
      )}

      <AttributionTmdb />
    </div>
  );
}
