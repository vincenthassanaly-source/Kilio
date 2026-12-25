"use client";

import { useEffect, useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getContacts } from "@/app/actions/carnet-adresses";
import { chercherFilms } from "@/app/actions/films";
import { AfficheFilm } from "@/app/(app)/films/AfficheFilm";
import { AttenteReseau } from "@/app/(app)/films/AttenteReseau";
import { AttributionTmdb } from "@/app/(app)/films/AttributionTmdb";
import { chargerEnvies } from "@/app/(app)/wishlist/chargerEnvies";
import { EtiquettesChamp } from "@/app/(app)/wishlist/EtiquettesChamp";
import { ErrorInline } from "@/components/ErrorInline";
import { LigneChoix } from "@/components/ListeChoix";
import { SegmentedControl } from "@/components/SegmentedControl";
import { CHAMPS_CONTACT } from "@/lib/carnet-adresses/champs";
import { LONGUEURS_MAX, rolesConnus } from "@/lib/carnet-adresses/contacts";
import { lireAffichable } from "@/lib/films/lireAffichable";
import { classerResultats, lireRequeteFilm, titreCite } from "@/lib/films/trouver";
import { FILTRES_VIDES, LIBELLE_MEDIA, type FilmChoisi, type Media } from "@/lib/films/types";
import { queryKeys } from "@/lib/query/keys";
import type { ElementSaisie } from "@/lib/saisie/compute";
import { ghostButton, input, label as labelClass, metaText } from "@/lib/ui";
import { LONGUEUR_MAX_NOM, LONGUEUR_MAX_POUR, destinatairesConnus, estCadeau, etiquettesConnues } from "@/lib/wishlist/envies";

// Champs de la feuille « Classer » pour la Wishlist, les Films et séries et le
// Carnet d'adresses. Mêmes champs et mêmes limites que le formulaire du module.

type Props = { e: ElementSaisie; onChange: (patch: Partial<ElementSaisie>) => void };

const Facultatif = () => <span className="font-normal text-ink-2">(facultatif)</span>;

export function ChampsWishlist({
  e,
  onChange,
  brouillon,
  onBrouillon,
}: Props & {
  /** Étiquette en cours de frappe, que « Valider » ajoute aussi. */
  brouillon: string;
  onBrouillon: (texte: string) => void;
}) {
  const uid = useId();
  // Un confort de saisie : sans la liste, les étiquettes se tapent.
  const { data: envies = [] } = useQuery({ queryKey: queryKeys.wishlist, queryFn: chargerEnvies });

  return (
    <>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-nom`} className={labelClass}>
          Nom
        </label>
        <input
          id={`${uid}-nom`}
          value={e.titre}
          maxLength={LONGUEUR_MAX_NOM}
          autoComplete="off"
          onChange={(ev) => onChange({ titre: ev.target.value })}
          className={input}
        />
      </div>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-prix`} className={labelClass}>
          Prix estimé en euros <Facultatif />
        </label>
        <input
          id={`${uid}-prix`}
          value={e.prix}
          inputMode="decimal"
          autoComplete="off"
          placeholder="49,90"
          onChange={(ev) => onChange({ prix: ev.target.value })}
          className={`${input} tabular-nums`}
        />
      </div>
      <EtiquettesChamp
        etiquettes={e.etiquettes}
        connues={etiquettesConnues(envies)}
        brouillon={brouillon}
        onBrouillon={onBrouillon}
        onChange={(etiquettes) => onChange({ etiquettes })}
      />
      {estCadeau(e.etiquettes) && (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${uid}-pour`} className={labelClass}>
            Pour qui est ce cadeau ? <Facultatif />
          </label>
          <input
            id={`${uid}-pour`}
            value={e.pour}
            maxLength={LONGUEUR_MAX_POUR}
            list={`${uid}-destinataires`}
            autoComplete="off"
            autoCapitalize="words"
            onChange={(ev) => onChange({ pour: ev.target.value })}
            className={input}
          />
          <datalist id={`${uid}-destinataires`}>
            {destinatairesConnus(envies).map((d) => (
              <option key={d} value={d} />
            ))}
          </datalist>
        </div>
      )}
    </>
  );
}

const DELAI_SAISIE_MS = 350;
/** Résultats visibles avant « Voir plus de résultats ». */
const RESULTATS_VISIBLES = 5;
const memeFilm = (a: FilmChoisi | null, b: FilmChoisi) => a?.id === b.id && a.media === b.media;

export function ChampsFilm({ e, onChange }: Props) {
  const uid = useId();
  // Sans suggestion, le titre est la phrase tapée : « voir Dune » cherche « Dune ».
  const [recherche, setRecherche] = useState(() => titreCite(e.titre));
  const [demande, setDemande] = useState(recherche);
  const [toutVoir, setToutVoir] = useState(false);
  useEffect(() => {
    const minuteur = window.setTimeout(() => setDemande(recherche), DELAI_SAISIE_MS);
    return () => window.clearTimeout(minuteur);
  }, [recherche]);

  const { requete, annee } = lireRequeteFilm(demande);
  const { media } = e;
  const { data, error, isPending, fetchStatus, refetch } = useQuery({
    queryKey: queryKeys.filmsTitre(media, requete),
    queryFn: () => lireAffichable(chercherFilms(media, { ...FILTRES_VIDES, requete }, 1)),
    enabled: requete !== "",
    staleTime: 5 * 60_000,
  });

  const trouves = classerResultats(data?.films ?? [], requete, annee).map(
    ({ id, titre, annee: sortie, affiche }): FilmChoisi => ({ id, media, titre, annee: sortie, affiche })
  );
  const montres = toutVoir ? trouves : trouves.slice(0, RESULTATS_VISIBLES);
  // Le titre retenu reste affiché, même absent de cette recherche ou replié.
  const visibles = e.film && !montres.some((f) => memeFilm(e.film, f)) ? [e.film, ...montres] : montres;

  return (
    <>
      <SegmentedControl<Media>
        ariaLabel="Type"
        taille="sm"
        options={[
          { value: "film", label: "Film" },
          { value: "serie", label: "Série" },
        ]}
        value={media}
        onChange={(m) => {
          if (m !== media) onChange({ media: m, film: null });
        }}
      />
      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-recherche`} className={labelClass}>
          Titre à chercher
        </label>
        <input
          id={`${uid}-recherche`}
          type="search"
          value={recherche}
          maxLength={100}
          autoComplete="off"
          enterKeyHint="search"
          onChange={(ev) => {
            setRecherche(ev.target.value);
            setToutVoir(false);
            onChange({ titre: ev.target.value, film: null });
          }}
          className={input}
        />
      </div>

      <div className="flex flex-col gap-2">
        <p id={`${uid}-resultats`} className={labelClass}>
          Résultats
        </p>
        {visibles.length > 0 && (
          <ul aria-labelledby={`${uid}-resultats`} className="flex flex-col gap-1.5">
            {visibles.map((f) => (
              <li key={`${f.media}-${f.id}`}>
                <LigneChoix selected={memeFilm(e.film, f)} onSelect={() => onChange({ film: f })}>
                  <AfficheFilm chemin={f.affiche} className="h-[60px] w-10" />
                  <span className="flex min-w-0 flex-col">
                    <span className="break-words text-body font-medium text-ink">{f.titre}</span>{" "}
                    {f.annee && <span className={metaText}>{f.annee}</span>}
                  </span>
                </LigneChoix>
              </li>
            ))}
          </ul>
        )}
        {trouves.length > montres.length && (
          <button type="button" onClick={() => setToutVoir(true)} className={`${ghostButton} self-center`}>
            Voir plus de résultats
          </button>
        )}
        {error ? (
          <ErrorInline message={error.message} retry={() => void refetch()} />
        ) : requete === "" ? (
          <p className={metaText}>Écris un titre à chercher.</p>
        ) : isPending && fetchStatus === "paused" ? (
          <AttenteReseau />
        ) : isPending ? (
          <p role="status" className={metaText}>
            Recherche…
          </p>
        ) : (
          trouves.length === 0 && (
            <p role="status" className={metaText}>
              {`Aucun${media === "serie" ? "e" : ""} ${LIBELLE_MEDIA[media].un} pour « ${requete} ». Essaie un autre titre.`}
            </p>
          )
        )}
        <AttributionTmdb />
      </div>
    </>
  );
}

export function ChampsContact({ e, onChange }: Props) {
  const uid = useId();
  // Un confort de saisie : sans la liste, le rôle se tape.
  const { data: contacts = [] } = useQuery({ queryKey: queryKeys.contacts, queryFn: () => lireAffichable(getContacts()) });

  return (
    <>
      {CHAMPS_CONTACT.map((c) => {
        // Le nom d'une fiche est le titre de l'élément.
        const cle = c.cle === "nom" ? "titre" : c.cle;
        return (
          <div key={c.cle} className="flex flex-col gap-1">
            <label htmlFor={`${uid}-${c.cle}`} className={labelClass}>
              {c.libelle} {c.cle !== "nom" && <Facultatif />}
            </label>
            <input
              id={`${uid}-${c.cle}`}
              type={c.type}
              inputMode={c.inputMode}
              autoComplete="off"
              autoCapitalize={c.autoCapitalize}
              value={e[cle]}
              maxLength={LONGUEURS_MAX[c.cle]}
              list={c.cle === "role" ? `${uid}-roles` : undefined}
              onChange={(ev) => onChange({ [cle]: ev.target.value })}
              className={input}
            />
          </div>
        );
      })}
      <datalist id={`${uid}-roles`}>
        {rolesConnus(contacts).map((r) => (
          <option key={r} value={r} />
        ))}
      </datalist>
      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-note`} className={labelClass}>
          Note <Facultatif />
        </label>
        <textarea
          id={`${uid}-note`}
          rows={3}
          maxLength={LONGUEURS_MAX.note}
          value={e.notes}
          onChange={(ev) => onChange({ notes: ev.target.value })}
          className={input}
        />
      </div>
    </>
  );
}
