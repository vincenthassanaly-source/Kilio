"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence } from "framer-motion";
import { annulerClassement, annulerPhotoGardee, classerCapture, garderPhoto, getCaptures, supprimerCapture } from "@/app/actions/captures";
import { getListes } from "@/app/actions/taches";
import { AfficheFilm } from "@/app/(app)/films/AfficheFilm";
import { CrossIcon } from "@/components/icons";
import { Modal } from "@/components/Modal";
import { showActionToast, showErrorToast, showToast } from "@/components/toast/toast-store";
import { useBackClose } from "@/hooks/useBackClose";
import { masquerElement, reafficherElement, useMasques } from "@/lib/actions/elementsMasques";
import { runAction } from "@/lib/actions/runAction";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { poserCapture, retirerCapture } from "@/lib/captures/cache";
import { aClasser, elementDeDepart, texteSource, type Capture, type PhotoGardee } from "@/lib/captures/compute";
import { DESTINATIONS } from "@/lib/captures/destinations";
import { oublierCaptureLocale, relireLocales, useCapturesLocales, type CaptureLocale } from "@/lib/captures/locales";
import { oublierPhotoLocale, relirePhotosLocales, usePhotosLocales, type PhotoLocale } from "@/lib/captures/photosLocales";
import { resumeElement, titreElement } from "@/lib/captures/resume";
import { demanderSuggestion, useAnalyses } from "@/lib/captures/useAnalyses";
import { EVENEMENT_FILE_AJOUT } from "@/lib/offline/queue";
import { precharger } from "@/lib/prechargement";
import { queryKeys } from "@/lib/query/keys";
import { erreurElement, type ElementSaisie } from "@/lib/saisie/compute";
import { DUREE_TOAST_AVERTISSEMENT_MS } from "@/lib/taches/compute";
import { card, errorText, ghostButton, kcalPillTag, linkButton, metaText, primaryButton, secondaryButton, sectionTitle } from "@/lib/ui";
import { VignettePhoto } from "./VignettePhoto";

// Feuille « Changer » : téléchargée au premier affichage d'une capture.
const chargerApercu = () => import("./ApercuSaisie");
const ApercuSaisie = dynamic(() => chargerApercu().then((m) => m.ApercuSaisie), { ssr: false });
const chargerGarderPhoto = () => import("./GarderPhoto");
const GarderPhoto = dynamic(() => chargerGarderPhoto().then((m) => m.GarderPhoto), { ssr: false });

/** Captures visibles avant « Voir tout » : le bloc ne doit pas repousser la journée. */
const VISIBLES = 3;
/** Laisse la liste préchargée par le serveur arriver avant de la demander. */
const DELAI_LECTURE_MS = 2500;
const MASQUE = "capture";

const tronquer = (texte: string) => (texte.length > 60 ? `${texte.slice(0, 57).trimEnd()}…` : texte);

type Edition = { capture: Capture; propositionId: string; element: ElementSaisie; source: string; erreur: string | null };

/** Captures sans suggestion : pourquoi, et quoi faire. */
const MESSAGES: Record<Exclude<Capture["etat"], "analysee">, string> = {
  a_analyser: "Suggestion en attente…",
  quota: "Pas de suggestion : le quota gratuit de Gemini est atteint.",
  echec: "Pas de suggestion : Gemini n'a pas répondu.",
};

const ouGardee = (g: PhotoGardee) => (g.module === "documents" ? "Documents" : g.nom ? `« ${tronquer(g.nom)} »` : "Collection");

/** « À classer (n) » : captures de l'accueil, chacune avec sa suggestion à valider ou à changer. */
export function BlocAClasser() {
  const queryClient = useQueryClient();
  const locales = useCapturesLocales();
  const photos = usePhotosLocales();
  const masques = useMasques(MASQUE);
  const [lectureDirecte, setLectureDirecte] = useState(false);
  const [toutVoir, setToutVoir] = useState(false);
  const [edition, setEdition] = useState<Edition | null>(null);
  useBackClose(edition !== null, () => setEdition(null));
  const [aGarder, setAGarder] = useState<Capture | null>(null);
  useBackClose(aGarder !== null, () => setAGarder(null));
  // Valeur du dernier rendu : un ajout peut finir après la fermeture de la feuille.
  const editionRef = useRef(edition);
  useEffect(() => {
    editionRef.current = edition;
  });

  const { data, isError, dataUpdatedAt, refetch } = useQuery({
    queryKey: queryKeys.captures,
    queryFn: getCaptures,
    enabled: lectureDirecte || locales.length > 0 || photos.length > 0,
  });

  useEffect(() => {
    const minuteur = window.setTimeout(() => setLectureDirecte(true), DELAI_LECTURE_MS);
    const relire = () => void relireLocales();
    window.addEventListener(EVENEMENT_FILE_AJOUT, relire);
    return () => {
      window.clearTimeout(minuteur);
      window.removeEventListener(EVENEMENT_FILE_AJOUT, relire);
    };
  }, []);
  // Au montage et après chaque lecture du serveur : la file a pu être envoyée entre-temps.
  useEffect(() => {
    void relireLocales();
    void relirePhotosLocales();
  }, [dataUpdatedAt]);

  const captures = useMemo(
    () =>
      (data ?? [])
        .filter((c) => !masques.has(c.id))
        .map((c) => ({ capture: c, restantes: aClasser(c).filter((p) => !masques.has(p.id)) }))
        // Tout est masqué (« Valider » en cours) : la carte disparaît. Une photo reste, on peut encore la garder.
        .filter(({ capture, restantes }) => capture.photo || capture.propositions.length === 0 || restantes.length > 0),
    [data, masques]
  );
  const enAttente = useMemo(() => {
    const recues = new Set(data?.map((c) => c.id));
    return [...locales, ...photos]
      .filter((c) => !recues.has(c.id) && !masques.has(c.id))
      .sort((a, b) => Date.parse(b.creeLe) - Date.parse(a.creeLe));
  }, [data, locales, photos, masques]);
  useAnalyses(useMemo(() => captures.map((c) => c.capture), [captures]));

  const aDesTaches = captures.some((c) => c.restantes.some((p) => p.element.type === "tache"));
  const { data: listes = [] } = useQuery({ queryKey: queryKeys.listes, queryFn: getListes, enabled: aDesTaches });
  const vide = captures.length === 0 && enAttente.length === 0;
  useEffect(() => {
    if (!vide) precharger(chargerApercu);
  }, [vide]);

  function rafraichir(destination: ElementSaisie["type"]) {
    void queryClient.invalidateQueries({ queryKey: DESTINATIONS[destination].cle });
  }

  async function annuler(captureId: string, propositionId: string, destination: ElementSaisie["type"]) {
    const r = await runAction(() => annulerClassement(captureId, propositionId), {
      erreur: "L'annulation a échoué. Réessaie.",
    });
    if (!r.ok) return;
    await poserCapture(queryClient, r.data);
    rafraichir(destination);
  }

  /** Renvoie le message d'erreur, ou `null` si c'est classé. */
  async function classer(capture: Capture, propositionId: string, element: ElementSaisie, silencieux: boolean) {
    const r = await runAction(() => classerCapture(capture.id, propositionId, element), {
      silencieux,
      erreur: "L'ajout a échoué. Réessaie.",
    });
    if (!r.ok) return r.error;
    const { classement, avertissement } = r.data;
    await poserCapture(queryClient, r.data.capture);
    rafraichir(classement.destination);
    const quoi = element.type === "courses" ? "" : ` : « ${tronquer(titreElement(element))} »`;
    showActionToast(`${DESTINATIONS[classement.destination].ajoute(classement)}${quoi}`, {
      ariaLabel: "Annuler le classement et revenir à « À classer »",
      onAction: () => void annuler(capture.id, propositionId, classement.destination),
    });
    if (avertissement) showToast(avertissement, DUREE_TOAST_AVERTISSEMENT_MS);
    return null;
  }

  async function valider(capture: Capture, propositionId: string, element: ElementSaisie) {
    // Il manque une information (date d'un événement…) : on la demande.
    const invalide = erreurElement(element);
    if (invalide) {
      changer(capture, propositionId, element, invalide);
      return;
    }
    masquerElement(MASQUE, propositionId);
    await classer(capture, propositionId, element, false);
    // Classée, elle n'est plus dans la liste ; en échec ou annulée, elle doit y revenir.
    reafficherElement(MASQUE, propositionId);
  }

  function changer(capture: Capture, propositionId: string, element: ElementSaisie, erreur: string | null = null) {
    setEdition({ capture, propositionId, element, source: texteSource(capture, element), erreur });
  }

  async function garder(capture: Capture, collectionId: string | null): Promise<string | null> {
    const r = await runAction(() => garderPhoto(capture.id, collectionId), {
      silencieux: true,
      erreur: "La photo n'a pas pu être gardée. Réessaie.",
    });
    if (!r.ok) return r.error;
    const { gardee } = r.data;
    await poserCapture(queryClient, r.data.capture);
    void queryClient.invalidateQueries({ queryKey: queryKeys.collections });
    showActionToast(`Photo gardée dans ${ouGardee(gardee)}`, {
      ariaLabel: "Annuler et retirer la photo de l'endroit où elle est gardée",
      onAction: () => void annulerGardee(capture.id),
    });
    return null;
  }

  async function annulerGardee(captureId: string) {
    const r = await runAction(() => annulerPhotoGardee(captureId), { erreur: "L'annulation a échoué. Réessaie." });
    if (!r.ok) return;
    await poserCapture(queryClient, r.data);
    void queryClient.invalidateQueries({ queryKey: queryKeys.collections });
  }

  function supprimer(captureId: string, propositionId: string | undefined, texte: string) {
    const quoi = tronquer(texte);
    supprimerAvecAnnulation({
      texte: `« ${quoi} » supprimé`,
      ariaLabel: `Annuler la suppression de « ${quoi} »`,
      masque: { type: MASQUE, id: propositionId ?? captureId },
      supprimer: async () => {
        // Pas encore envoyée : la file ne doit plus la recréer.
        const locale = !queryClient.getQueryData<Capture[]>(queryKeys.captures)?.some((c) => c.id === captureId);
        if (locale) await Promise.all([oublierCaptureLocale(captureId), oublierPhotoLocale(captureId)]);
        // Hors ligne et jamais reçue par le serveur : il n'y a rien d'autre à supprimer.
        if (locale && !navigator.onLine) return;
        return supprimerCapture(captureId, propositionId);
      },
      erreur: "La capture n'a pas pu être supprimée. Réessaie.",
      onSupprime: (restante) => {
        if (restante) void poserCapture(queryClient, restante as Capture);
        else void retirerCapture(queryClient, captureId);
      },
    });
  }

  // Hors de la section : elle disparaît avec la dernière capture classée.
  const feuille = (
    <AnimatePresence>
      {edition && (
        <Modal key="edition-capture" title="Classer" onClose={() => history.back()}>
          {/* Sous les yeux pour recopier ce que Gemini n'a pas lu. */}
          {edition.capture.photo && (
            <div className="mb-4">
              <VignettePhoto url={edition.capture.photo.url} legende={edition.capture.texte} grande />
            </div>
          )}
          <ApercuSaisie
            initial={edition.element}
            source={edition.source}
            erreurInitiale={edition.erreur}
            onAnnuler={() => setEdition(null)}
            onValider={async (element) => {
              const erreur = await classer(edition.capture, edition.propositionId, element, true);
              if (!erreur) setEdition((e) => (e === edition ? null : e));
              else if (editionRef.current !== edition) showErrorToast(erreur);
              return erreur;
            }}
          />
        </Modal>
      )}
      {aGarder && (
        <Modal key="garder-photo" title="Garder la photo" onClose={() => history.back()}>
          <GarderPhoto
            onGarder={async (collectionId) => {
              const erreur = await garder(aGarder, collectionId);
              if (!erreur) setAGarder((c) => (c === aGarder ? null : c));
              return erreur;
            }}
          />
        </Modal>
      )}
    </AnimatePresence>
  );

  if (vide) {
    if (!isError) return feuille;
    return (
      <p role="alert" className={errorText}>
        Impossible de charger tes captures à classer.{" "}
        <button type="button" onClick={() => void refetch()} className={linkButton}>
          Réessayer
        </button>
      </p>
    );
  }

  const nombre = enAttente.length + captures.reduce((n, c) => n + Math.max(1, c.restantes.length), 0);
  // Les plus récentes d'abord ; ce qui n'est pas encore envoyé vient d'être tapé.
  const cartes = [
    ...enAttente.map((c) =>
      "url" in c ? (
        <CartePhotoLocale key={c.id} photo={c} onSupprimer={() => supprimer(c.id, undefined, "Photo")} />
      ) : (
        <CarteLocale key={c.id} capture={c} onSupprimer={() => supprimer(c.id, undefined, c.texte)} />
      )
    ),
    ...captures.map(({ capture, restantes }) => (
      <li key={capture.id} className={`${card} flex flex-col gap-3`}>
        {capture.photo && (
          <EntetePhoto
            photo={capture.photo}
            legende={capture.texte}
            onGarder={() => setAGarder(capture)}
            onSupprimer={() => supprimer(capture.id, undefined, capture.texte)}
          />
        )}
        {/* Phrase d'origine : seulement si la suggestion ne la répète pas. */}
        {!capture.photo && (restantes.length !== 1 || titreElement(restantes[0].element) !== capture.texte) && (
          <p className="break-words text-label text-ink-2">« {capture.texte} »</p>
        )}
        {restantes.length === 0 ? (
          // Suggestions d'une photo en train d'être validées ou écartées : rien à proposer entre-temps.
          aClasser(capture).length === 0 && (
            <SansSuggestion
              capture={capture}
              onClasser={() => changer(capture, capture.id, elementDeDepart(capture))}
              onSupprimer={capture.photo ? null : () => supprimer(capture.id, undefined, capture.texte)}
            />
          )
        ) : (
          <ul className="flex flex-col gap-3">
            {restantes.map((p) => {
              // Écarter la seule suggestion d'une phrase supprime la phrase ; une photo reste à classer.
              const seule = capture.propositions.length === 1 && !capture.photo;
              return (
                <LigneSuggestion
                  key={p.id}
                  element={p.element}
                  details={resumeElement(p.element, listes)}
                  onValider={() => void valider(capture, p.id, p.element)}
                  onChanger={() => changer(capture, p.id, p.element)}
                  onSupprimer={() => supprimer(capture.id, seule ? undefined : p.id, seule ? capture.texte : titreElement(p.element))}
                />
              );
            })}
          </ul>
        )}
      </li>
    )),
  ];

  return (
    <>
      <section aria-labelledby="titre-a-classer" className="flex flex-col gap-2.5">
        <h2 id="titre-a-classer" className={sectionTitle}>
          À classer <span className="tabular-nums text-ink-2">({nombre})</span>
        </h2>
        <ul className="flex flex-col gap-2.5">{toutVoir ? cartes : cartes.slice(0, VISIBLES)}</ul>
        {cartes.length > VISIBLES && (
          <button type="button" onClick={() => setToutVoir((v) => !v)} aria-expanded={toutVoir} className={`${ghostButton} self-center`}>
            {toutVoir ? "Voir moins" : `Voir tout (${cartes.length})`}
          </button>
        )}
      </section>
      {feuille}
    </>
  );
}

function BoutonSupprimer({ quoi, onClick }: { quoi: string; onClick: () => void }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={`Supprimer « ${tronquer(quoi)} »`}
      title="Supprimer"
      className="-mr-2 -mt-2 flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-2 transition-colors hover:bg-surface-alt hover:text-alert focus-visible:text-alert focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
    >
      <CrossIcon size={14} />
    </button>
  );
}

function LigneSuggestion({
  element,
  details,
  onValider,
  onChanger,
  onSupprimer,
}: {
  element: ElementSaisie;
  details: string[];
  onValider: () => void;
  onChanger: () => void;
  onSupprimer: () => void;
}) {
  const titre = titreElement(element);
  return (
    <li className="flex flex-col gap-2.5 border-t border-line pt-3 first:border-t-0 first:pt-0">
      <div className="flex items-start gap-2">
        {/* Films et séries : l'affiche confirme d'un coup d'œil que c'est le bon titre. */}
        {element.type === "film" && <AfficheFilm chemin={element.film?.affiche ?? null} className="mr-1 h-[84px] w-14" />}
        <div className="flex min-w-0 flex-1 flex-col items-start gap-1.5">
          <span className={kcalPillTag}>
            <span className="sr-only">Suggestion : </span>
            {DESTINATIONS[element.type].libelle}
          </span>
          <p className="break-words text-body font-medium text-ink">{titre}</p>
          {details.length > 0 && <p className={`${metaText} line-clamp-2 break-words`}>{details.join(" · ")}</p>}
        </div>
        <BoutonSupprimer quoi={titre} onClick={onSupprimer} />
      </div>
      <div className="flex gap-2">
        <button type="button" onClick={onChanger} aria-label={`Changer « ${tronquer(titre)} »`} className={`${secondaryButton} min-h-11 flex-1 py-0 text-label`}>
          Changer
        </button>
        <button type="button" onClick={onValider} aria-label={`Valider « ${tronquer(titre)} »`} className={`${primaryButton} min-h-11 flex-1 py-0 text-label`}>
          Valider
        </button>
      </div>
    </li>
  );
}

/** Photo d'une capture, sa légende et ce qu'on peut faire de la photo elle-même. */
function EntetePhoto({
  photo,
  legende,
  onGarder,
  onSupprimer,
}: {
  photo: NonNullable<Capture["photo"]>;
  legende: string;
  onGarder: () => void;
  onSupprimer: () => void;
}) {
  return (
    <div className="flex items-start gap-3">
      <VignettePhoto url={photo.url} legende={legende} />
      <div className="flex min-w-0 flex-1 flex-col items-start gap-1">
        <p className="line-clamp-2 break-words text-body font-medium text-ink">{legende}</p>
        {photo.gardee ? (
          <p className={metaText}>Gardée dans {ouGardee(photo.gardee)}</p>
        ) : (
          <button
            type="button"
            onClick={onGarder}
            onPointerDown={() => precharger(chargerGarderPhoto)}
            aria-label={`Garder la photo « ${tronquer(legende)} »`}
            className={`${linkButton} py-1`}
          >
            Garder la photo
          </button>
        )}
      </div>
      <BoutonSupprimer quoi={legende} onClick={onSupprimer} />
    </div>
  );
}

function SansSuggestion({
  capture,
  onClasser,
  onSupprimer,
}: {
  capture: Capture;
  onClasser: () => void;
  /** `null` : le bouton est déjà ailleurs sur la carte. */
  onSupprimer: (() => void) | null;
}) {
  const queryClient = useQueryClient();
  const [demande, setDemande] = useState(false);
  // Photo lue sans rien y trouver : en redemander une suggestion donnerait la même réponse.
  const rienTrouve = !!capture.photo && capture.etat === "analysee";
  const etat = capture.etat === "analysee" ? "echec" : capture.etat;

  async function demander() {
    setDemande(true);
    const abouti = await demanderSuggestion(queryClient, capture.id, true);
    setDemande(false);
    if (!abouti) showToast("Pas de suggestion pour l'instant. Réessaie dans une minute.");
  }

  return (
    <div className="flex flex-col gap-2.5">
      <div className="flex items-start gap-2">
        <p role="status" className={`${metaText} min-w-0 flex-1`}>
          {demande ? MESSAGES.a_analyser : rienTrouve ? "Pas de suggestion pour cette photo." : MESSAGES[etat]}
        </p>
        {onSupprimer && <BoutonSupprimer quoi={capture.texte} onClick={onSupprimer} />}
      </div>
      <div className="flex gap-2">
        {etat !== "a_analyser" && !rienTrouve && (
          <button type="button" onClick={demander} disabled={demande} className={`${secondaryButton} min-h-11 flex-1 px-2 py-0 text-label`}>
            Demander une suggestion
          </button>
        )}
        <button
          type="button"
          onClick={onClasser}
          aria-label={`Classer « ${tronquer(capture.texte)} »`}
          className={`${etat === "a_analyser" ? secondaryButton : primaryButton} min-h-11 flex-1 py-0 text-label`}
        >
          Classer
        </button>
      </div>
    </div>
  );
}

function CarteLocale({ capture, onSupprimer }: { capture: CaptureLocale; onSupprimer: () => void }) {
  return (
    <li className={`${card} flex items-start gap-2`}>
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="break-words text-body font-medium text-ink">{capture.texte}</p>
        <p className={metaText}>{capture.enEnvoi ? "Envoi…" : "Gardée sur ce téléphone, envoi dès que possible."}</p>
      </div>
      <BoutonSupprimer quoi={capture.texte} onClick={onSupprimer} />
    </li>
  );
}

function CartePhotoLocale({ photo, onSupprimer }: { photo: PhotoLocale; onSupprimer: () => void }) {
  return (
    <li className={`${card} flex items-start gap-3`}>
      <VignettePhoto url={photo.url} legende="Photo" />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-body font-medium text-ink">Photo</p>
        {photo.erreur ? (
          <p className={errorText}>{photo.erreur} Elle reste sur ce téléphone.</p>
        ) : (
          <p className={metaText}>{photo.enEnvoi ? "Envoi…" : "Gardée sur ce téléphone, envoi dès que possible."}</p>
        )}
      </div>
      <BoutonSupprimer quoi="Photo" onClick={onSupprimer} />
    </li>
  );
}
