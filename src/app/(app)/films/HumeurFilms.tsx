"use client";

import { useEffect, useId, useState } from "react";
import { useMutation, useQuery } from "@tanstack/react-query";
import { getStatutsFilms, recommanderParHumeur } from "@/app/actions/films";
import { ErrorInline } from "@/components/ErrorInline";
import { lireAffichable } from "@/lib/films/lireAffichable";
import { HUMEUR_MAX } from "@/lib/films/humeur";
import { LIBELLE_MEDIA, type Media } from "@/lib/films/types";
import { queryKeys } from "@/lib/query/keys";
import { emptyState, input, label, metaText, pillTag, primaryButton, sectionTitle, textButton, zoneTapPill } from "@/lib/ui";
import { lireEtatFilms, memoriserEtatFilms } from "./etatFilms";
import { RANGEE_FILMS, TuileFilm } from "./TuileFilm";
import { useActionsFilms } from "./useActionsFilms";

const EXEMPLES: Record<Media, string[]> = {
  film: ["Réconfortant et pas trop long", "Un thriller qui tient en haleine", "À voir en famille", "Un classique des années 90"],
  serie: ["Réconfortante, épisodes courts", "Un thriller qui se dévore", "À voir en famille", "Une série culte des années 2000"],
};

function IconeEtincelle() {
  return (
    <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
      <path d="M12 3v4M12 17v4M3 12h4M17 12h4" />
      <path d="M8 8l2 2M14 14l2 2M16 8l-2 2M10 14l-2 2" />
    </svg>
  );
}

/** « Pas d'idée ? » : l'utilisateur décrit son envie, l'IA la traduit en filtres et TMDB répond avec de vrais films.
 * On montre ce qui a été compris (genres, époque, durée…) pour qu'un résultat surprenant s'explique. */
export function HumeurFilms({ media, mesIds }: { media: Media; mesIds: ReadonlySet<number> }) {
  const idPanneau = useId();
  const [initial] = useState(() => lireEtatFilms(media).humeur);
  const [ouvert, setOuvert] = useState(initial.ouvert);
  const [envie, setEnvie] = useState(initial.envie);
  const [resultat, setResultat] = useState(initial.resultat);
  const { ajouter, retirer } = useActionsFilms(media);
  const statuts = useQuery({ queryKey: queryKeys.filmsStatuts(media), queryFn: () => lireAffichable(getStatutsFilms(media)) });

  const proposition = useMutation({
    mutationFn: (vars: { texte: string; surMesPlateformes: boolean }) =>
      lireAffichable(recommanderParHumeur(media, vars.texte, vars.surMesPlateformes)),
    onSuccess: (recu) => {
      setResultat(recu);
      // Mémorisé ici et non dans un effet : la réponse peut arriver après avoir ouvert une fiche.
      memoriserEtatFilms(media, { humeur: { ...lireEtatFilms(media).humeur, resultat: recu } });
    },
  });
  const texte = envie.trim();

  useEffect(() => {
    memoriserEtatFilms(media, { humeur: { ...lireEtatFilms(media).humeur, ouvert, envie } });
  }, [media, ouvert, envie]);

  function proposer(surMesPlateformes: boolean) {
    if (texte && !proposition.isPending) proposition.mutate({ texte, surMesPlateformes });
  }

  return (
    <div className="flex flex-col gap-3">
      <button
        type="button"
        aria-expanded={ouvert}
        aria-controls={idPanneau}
        onClick={() => setOuvert((o) => !o)}
        className="flex min-h-11 w-full items-center gap-2 rounded-2xl border border-line bg-surface px-3.5 text-left text-small font-semibold text-ink transition-[color,background-color,transform] active:scale-[0.99] hover:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
      >
        <span className="text-kcal">
          <IconeEtincelle />
        </span>
        Pas d&apos;idée ? Décris ton envie
      </button>

      {ouvert && (
        <form
          id={idPanneau}
          onSubmit={(e) => {
            e.preventDefault();
            proposer(true);
          }}
          className="flex flex-col gap-3 rounded-card border border-line bg-surface p-4"
        >
          <label className="flex flex-col gap-1.5">
            <span className={label}>Ton envie</span>
            <textarea
              value={envie}
              onChange={(e) => setEnvie(e.target.value)}
              maxLength={HUMEUR_MAX}
              rows={2}
              placeholder={media === "serie" ? "Une série réconfortante, aux épisodes courts…" : "Un film réconfortant, pas trop long…"}
              className={`${input} resize-none`}
            />
          </label>
          <ul className="flex flex-wrap gap-x-2 gap-y-4">
            {EXEMPLES[media].map((exemple) => (
              <li key={exemple}>
                <button type="button" onClick={() => setEnvie(exemple)} className={`${pillTag} ${zoneTapPill} transition-colors hover:bg-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal`}>
                  {exemple}
                </button>
              </li>
            ))}
          </ul>
          <button type="submit" disabled={!texte || proposition.isPending} className={primaryButton}>
            {proposition.isPending ? "Je cherche…" : media === "serie" ? "Proposer des séries" : "Proposer des films"}
          </button>
        </form>
      )}

      {proposition.isError && (
        <ErrorInline niveau={2} message={proposition.error.message} retry={() => proposition.variables && proposition.mutate(proposition.variables)} />
      )}

      {resultat && !proposition.isError && (
        <section aria-label="Pour ton envie" className="flex flex-col gap-3">
          <h2 className={sectionTitle}>Pour ton envie</h2>
          {resultat.compris.length > 0 && <p className={metaText}>Compris : {resultat.compris.join(" · ")}</p>}
          {!resultat.plateformesAppliquees && mesIds.size > 0 && (
            <p className="text-small text-ink-2 text-pretty">Résultats hors de tes plateformes : la disponibilité est indiquée sous chaque {LIBELLE_MEDIA[media].un}.</p>
          )}

          {resultat.films.length === 0 ? (
            <div className={emptyState}>
              {media === "serie" ? "Aucune série ne correspond" : "Aucun film ne correspond"} à cette envie{resultat.plateformesAppliquees ? " sur tes plateformes" : ""}.
              {resultat.plateformesAppliquees && (
                <>
                  <br />
                  <button type="button" onClick={() => proposer(false)} disabled={proposition.isPending} className={textButton}>
                    Chercher aussi hors de mes plateformes
                  </button>
                </>
              )}
            </div>
          ) : (
            <ul className={RANGEE_FILMS} data-swipe-ignore>
              {resultat.films.map((film) => {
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
          )}
        </section>
      )}
    </div>
  );
}
