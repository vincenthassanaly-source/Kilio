"use client";

import { useBackClose } from "@/hooks/useBackClose";
import { useEffect, useId, useRef, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { ajouterLienVideo, uploadCollectionPhotos } from "@/app/actions/collections";
import { queryKeys } from "@/lib/query/keys";
import { runAction } from "@/lib/actions/runAction";
import { envoyerPhotos, messageEnvoi, preparerPhotos, type PhotoAEnvoyer } from "@/lib/collection/envoiPhotos";
import { showErrorToast } from "@/components/toast/toast-store";
import { errorText, input, primaryButton, secondaryButton, textButton } from "@/lib/ui";

const ADD_PHOTO_BUTTON =
  "flex flex-1 cursor-pointer items-center justify-center gap-1.5 min-h-11 rounded-2xl border-[1.5px] border-dashed border-kcal/50 px-2 py-3 text-small font-semibold text-kcal transition-[background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-kcal-soft active:scale-[0.97] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-kcal has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-kcal";

function CameraIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M4 8.5a1.5 1.5 0 0 1 1.5-1.5h1.6l1-1.7A1.5 1.5 0 0 1 9.4 4.5h5.2a1.5 1.5 0 0 1 1.3.8l1 1.7h1.6A1.5 1.5 0 0 1 20 8.5v9A1.5 1.5 0 0 1 18.5 19h-13A1.5 1.5 0 0 1 4 17.5v-9z" />
      <circle cx="12" cy="13" r="3.3" />
    </svg>
  );
}

function GalerieIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <circle cx="9" cy="9.5" r="1.4" />
      <path d="M4.5 16.5l4.5-4.5 3 3 3.5-3.5 4.5 4.5" />
    </svg>
  );
}

// Icône neutre (lecture) plutôt qu'un logo de plateforme : le même champ
// accepte indifféremment un lien TikTok ou YouTube.
function VideoIcon() {
  return (
    <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="8.5" />
      <path d="M10.2 8.8v6.4l5-3.2-5-3.2z" />
    </svg>
  );
}

// Deux points d'entrée distincts plutôt qu'un seul input `capture` : sur pas
// mal de navigateurs mobiles, l'attribut `capture` fait sauter directement à
// l'appareil photo sans proposer la galerie. Un input dédié par usage
// (caméra vs galerie) garantit que les deux restent accessibles.
export function AddPhotoButton({
  collectionId,
  onAjoute,
}: {
  collectionId: string;
  /** Appelé une fois les nouveaux éléments rechargés (le parent propose alors de les décrire). */
  onAjoute?: () => void;
}) {
  const queryClient = useQueryClient();
  // Un état simple et non `useTransition` : React lie entre elles les transitions
  // asynchrones, un long envoi retarderait donc aussi les changements de page.
  const [isPending, setIsPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [etape, setEtape] = useState<string | null>(null);
  const [source, setSource] = useState<"camera" | "galerie" | "reprise" | null>(null);
  // Photos déjà compressées dont l'envoi n'a pas abouti : gardées pour « Réessayer ».
  const [restantes, setRestantes] = useState<PhotoAEnvoyer[]>([]);

  const [videoOpen, setVideoOpen] = useState(false);
  const [videoUrl, setVideoUrl] = useState("");
  const [videoPending, setVideoPending] = useState(false);
  const [videoError, setVideoError] = useState<string | null>(null);
  // Cohérent avec AddCollectionToggle : le geste retour ferme le formulaire.
  useBackClose(videoOpen, () => setVideoOpen(false));

  const idErreurVideo = useId();
  const boutonVideoRef = useRef<HTMLButtonElement>(null);
  const champVideoRef = useRef<HTMLInputElement>(null);

  // Écran quitté pendant un envoi : le message part en bas de l'écran au lieu de se perdre.
  const affiche = useRef(false);
  useEffect(() => {
    affiche.current = true;
    return () => {
      affiche.current = false;
    };
  }, []);

  function signaler(message: string, afficher: (message: string) => void) {
    afficher(message);
    if (!affiche.current) showErrorToast(message);
  }

  // Résolue une fois la collection rechargée : `onAjoute` lit alors les
  // éléments à jour dans le cache.
  function invalidate() {
    queryClient.invalidateQueries({ queryKey: queryKeys.collections });
    return queryClient.invalidateQueries({ queryKey: queryKeys.collection(collectionId) });
  }

  // Compression côté client avant envoi (vague 1, point « uploads ») : les
  // photos de téléphone (2-5 Mo) dépassaient à deux ou trois le plafond de
  // 4 Mo des Server Actions. Les photos compressées partent ensuite par lots
  // qui tiennent chacun sous ce plafond. Celles d'un envoi précédent qui n'ont
  // pas abouti repartent avec.
  async function envoyer(selection: File[], origine: "camera" | "galerie" | "reprise") {
    setError(null);
    setVideoError(null);
    setSource(origine);
    setIsPending(true);
    try {
      if (selection.length > 0) setEtape("Compression…");
      const { pretes, tropLourdes, illisibles } = await preparerPhotos(selection);
      const photos = [...restantes, ...pretes];
      const bilan = await envoyerPhotos(
        photos,
        (formData) => uploadCollectionPhotos(collectionId, formData),
        (rang, total) => setEtape(total > 1 ? `Envoi ${rang}/${total}…` : "Envoi…")
      );
      setRestantes(bilan.restantes);
      const message = messageEnvoi(bilan, { tropLourdes, illisibles });
      if (message) signaler(message, setError);
      // Même après un échec : la réponse a pu se perdre alors que les photos sont arrivées.
      if (photos.length > 0) await invalidate();
      if (bilan.envoyees > 0) onAjoute?.();
    } catch {
      signaler("L'envoi des photos a échoué. Réessaie.", setError);
    } finally {
      setEtape(null);
      setIsPending(false);
    }
  }

  function handleFiles(input: HTMLInputElement, origine: "camera" | "galerie") {
    const selection = Array.from(input.files ?? []);
    // Vidé tout de suite : rechoisir la même photo doit redéclencher `change`.
    input.value = "";
    if (selection.length > 0) void envoyer(selection, origine);
  }

  async function handleAjouterVideo(e: React.FormEvent) {
    e.preventDefault();
    const lien = videoUrl.trim();
    if (!lien || videoPending) return;

    setVideoError(null);
    setError(null);
    setVideoPending(true);
    // `runAction` : un lien refusé arrive comme message lisible (une exception
    // de Server Action est masquée en production, d'où l'ancienne erreur #441).
    const resultat = await runAction(() => ajouterLienVideo(collectionId, lien), {
      silencieux: true,
      erreur: "Erreur lors de l'ajout.",
    });
    if (!resultat.ok) {
      signaler(resultat.error, setVideoError);
      setVideoPending(false);
      champVideoRef.current?.focus();
      // La réponse a pu se perdre alors que le lien est enregistré.
      void invalidate();
      return;
    }
    await invalidate();
    setVideoPending(false);
    setVideoUrl("");
    fermerVideo();
    onAjoute?.();
  }

  // Le champ qui avait le focus disparaît : on le rend au bouton qui l'a ouvert.
  function fermerVideo() {
    setVideoOpen(false);
    if (affiche.current) boutonVideoRef.current?.focus();
  }

  return (
    <div className="flex flex-col gap-1.5">
      <div className="flex gap-2">
        {/* Inputs `sr-only` (et non `hidden`) dans leur label : atteignables au
            clavier et au lecteur d'écran ; l'anneau de focus passe sur le label. */}
        <label className={`${ADD_PHOTO_BUTTON} relative ${isPending ? "pointer-events-none opacity-60" : ""}`}>
          <CameraIcon />
          {isPending && source === "camera" ? (etape ?? "Envoi…") : "Appareil photo"}
          <input
            type="file"
            accept="image/*"
            capture="environment"
            multiple
            disabled={isPending}
            className="sr-only"
            onChange={(e) => handleFiles(e.currentTarget, "camera")}
          />
        </label>

        <label className={`${ADD_PHOTO_BUTTON} relative ${isPending ? "pointer-events-none opacity-60" : ""}`}>
          <GalerieIcon />
          {isPending && source === "galerie" ? (etape ?? "Envoi…") : "Galerie"}
          <input
            type="file"
            accept="image/*"
            multiple
            disabled={isPending}
            className="sr-only"
            onChange={(e) => handleFiles(e.currentTarget, "galerie")}
          />
        </label>
      </div>

      <span role="status" className="sr-only">
        {etape ?? ""}
      </span>

      {/* Bloqué pendant l'ajout : refermer le formulaire en cours d'envoi
          masquerait l'erreur éventuelle du lien. */}
      <button
        ref={boutonVideoRef}
        type="button"
        onClick={() => setVideoOpen((v) => !v)}
        aria-expanded={videoOpen}
        disabled={videoPending}
        className={`${ADD_PHOTO_BUTTON} disabled:pointer-events-none disabled:opacity-60`}
      >
        <VideoIcon />
        Lien vidéo
      </button>

      {videoOpen && (
        // noValidate : sans lui, un texte qui n'est pas une URL déclenche la bulle
        // native du navigateur (« Please enter a URL. », en anglais). Le serveur
        // renvoie déjà « Lien TikTok ou YouTube invalide », affiché en français.
        <form onSubmit={handleAjouterVideo} noValidate className="flex flex-wrap items-center gap-2">
          <input
            ref={champVideoRef}
            autoFocus
            type="url"
            inputMode="url"
            aria-label="Lien TikTok ou YouTube"
            value={videoUrl}
            onChange={(e) => setVideoUrl(e.target.value)}
            placeholder="https://www.tiktok.com/… ou https://youtube.com/…"
            readOnly={videoPending}
            aria-invalid={videoError !== null}
            aria-describedby={videoError ? idErreurVideo : undefined}
            className={`${input} min-w-[min(12rem,100%)] flex-1`}
          />
          <button type="submit" disabled={videoPending} className={primaryButton}>
            {videoPending ? "Ajout…" : "Ajouter"}
          </button>
          <button
            type="button"
            onClick={() => {
              fermerVideo();
              setVideoUrl("");
              setVideoError(null);
            }}
            disabled={videoPending}
            className={textButton}
          >
            Annuler
          </button>
        </form>
      )}

      {(error || videoError) && (
        <p id={idErreurVideo} className={errorText} role="alert">
          {error ?? videoError}
        </p>
      )}

      {restantes.length > 0 && !isPending && (
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <button type="button" onClick={() => void envoyer([], "reprise")} className={secondaryButton}>
            Réessayer l&apos;envoi ({restantes.length})
          </button>
          <button
            type="button"
            onClick={() => {
              setRestantes([]);
              setError(null);
            }}
            className={textButton}
          >
            Abandonner
          </button>
        </div>
      )}
      {isPending && source === "reprise" && (
        <p className="text-label text-ink-2" aria-hidden="true">
          {etape ?? "Envoi…"}
        </p>
      )}
    </div>
  );
}
