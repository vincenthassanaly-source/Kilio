"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";

import { idVideoTiktok } from "@/app/actions/collections";
import { CopierLienVideoButton } from "@/app/(app)/collection/[id]/CopierLienVideoButton";
import { useBackClose } from "@/hooks/useBackClose";
import { useDialogFocus } from "@/hooks/useDialogFocus";
import { Portal } from "@/components/Portal";
import { indexApresPas, indexDepuisScroll } from "@/lib/collection/fil";
import { extraireIdVideoYoutube } from "@/lib/collection/youtube";
import type { Tables } from "@/lib/supabase/types";

type Video = Tables<"collection_items">;

const ORIGINE_YOUTUBE = "https://www.youtube.com";
const ORIGINE_TIKTOK = "https://www.tiktok.com";
const CLE_SON = "kilio-collection-video-son";

/** Préférence de son mémorisée sur l'appareil ; son activé par défaut. */
function lireSonMemorise(): boolean {
  try {
    return window.localStorage.getItem(CLE_SON) !== "0";
  } catch {
    return true;
  }
}

function memoriserSon(son: boolean) {
  try {
    window.localStorage.setItem(CLE_SON, son ? "1" : "0");
  } catch {
    // Stockage indisponible (navigation privée) : la préférence vaut pour cette session.
  }
}

/** Coupe ou réactive le son d'un lecteur déjà chargé, sans recharger l'iframe. */
function commanderMuet(iframe: HTMLIFrameElement, video: Video, muet: boolean) {
  const cible = iframe.contentWindow;
  if (!cible) return;
  if (video.type === "tiktok") {
    cible.postMessage({ "x-tiktok-player": true, type: muet ? "mute" : "unMute" }, ORIGINE_TIKTOK);
  } else {
    cible.postMessage(JSON.stringify({ event: "command", func: muet ? "mute" : "unMute", args: [] }), ORIGINE_YOUTUBE);
  }
}

function Lecteur({ video }: { video: Video }) {
  const [idTiktok, setIdTiktok] = useState<string | null>(null);
  const [erreur, setErreur] = useState(false);
  const estTiktok = video.type === "tiktok";

  useEffect(() => {
    if (!estTiktok) return;
    let annule = false;
    idVideoTiktok(video.url).then((id) => {
      if (annule) return;
      if (id) setIdTiktok(id);
      else setErreur(true);
    }, () => {
      if (!annule) setErreur(true);
    });
    return () => {
      annule = true;
    };
  }, [estTiktok, video.url]);

  if (!estTiktok) {
    const id = extraireIdVideoYoutube(video.url);
    if (!id) return <Message texte="Impossible de charger cette vidéo YouTube." />;
    return (
      <iframe
        // Toujours lancé muet (autoplay garanti) ; le son est réactivé via
        // l'API postMessage quand la préférence est « son » (cf. VideoFeed).
        src={`https://www.youtube.com/embed/${id}?autoplay=1&mute=1&enablejsapi=1&playsinline=1`}
        onLoad={(event) =>
          // Abonne la page aux événements du lecteur (onReady, état du son).
          event.currentTarget.contentWindow?.postMessage(
            JSON.stringify({ event: "listening", id: 1, channel: "widget" }),
            ORIGINE_YOUTUBE,
          )
        }
        title="Vidéo YouTube"
        allow="autoplay; encrypted-media; fullscreen"
        allowFullScreen
        className="aspect-video max-h-full w-full max-w-[960px] border-0"
      />
    );
  }
  if (erreur) return <Message texte="Impossible de charger cette vidéo TikTok." />;
  if (!idTiktok) return <Message texte="Chargement…" faible />;
  return <LecteurTiktok idTiktok={idTiktok} url={video.url} />;
}

/** Délai sans aucun message du lecteur avant de le juger bloqué. */
const DELAI_LECTEUR_MS = 8000;
/** Pause avant la relance automatique (laisse retomber la limitation de débit). */
const PAUSE_RELANCE_MS = 1500;

/** Lecteur TikTok. Quand TikTok refuse le chargement (« Access Denied » du CDN,
 * fréquent après plusieurs vidéos d'affilée), l'iframe affiche l'erreur sans
 * que la page puisse la lire : l'absence de tout message `x-tiktok-player`
 * dans le délai sert de signal. On relance alors une fois, puis on propose
 * « Réessayer ». */
function LecteurTiktok({ idTiktok, url }: { idTiktok: string; url: string }) {
  const iframeRef = useRef<HTMLIFrameElement>(null);
  const [tentative, setTentative] = useState(0);
  const [bloque, setBloque] = useState(false);

  useEffect(() => {
    let pret = false;
    let relance: ReturnType<typeof setTimeout> | undefined;

    function surMessage(event: MessageEvent) {
      if (event.origin !== ORIGINE_TIKTOK) return;
      if (event.source !== iframeRef.current?.contentWindow) return;
      const d = event.data as { "x-tiktok-player"?: boolean } | null;
      if (d && typeof d === "object" && d["x-tiktok-player"] === true) {
        pret = true;
        setBloque(false);
      }
    }
    window.addEventListener("message", surMessage);

    const surveillance = setTimeout(() => {
      if (pret) return;
      if (tentative === 0) {
        relance = setTimeout(() => setTentative(1), PAUSE_RELANCE_MS);
      } else {
        setBloque(true);
      }
    }, DELAI_LECTEUR_MS);

    return () => {
      window.removeEventListener("message", surMessage);
      clearTimeout(surveillance);
      clearTimeout(relance);
    };
  }, [tentative]);

  function reessayer() {
    setBloque(false);
    setTentative((n) => n + 1);
  }

  return (
    <>
      {/* `embed/v2` renvoie « Player authentication failed » : TikTok sert
          désormais `player/v1` (cf. son oEmbed). Le son est piloté par
          postMessage (`mute` / `unMute`) ; `muted` n'existe pas dans l'API.
          Le paramètre `_r` ne sert qu'à contourner un refus mis en cache. */}
      <iframe
        key={tentative}
        ref={iframeRef}
        src={`https://www.tiktok.com/player/v1/${idTiktok}?embed_from=oembed&music_info=1&description=1&autoplay=1${tentative ? `&_r=${tentative}` : ""}`}
        title="Vidéo TikTok"
        allow="accelerometer; autoplay; clipboard-write; encrypted-media; fullscreen; gyroscope; picture-in-picture; web-share"
        allowFullScreen
        className="h-full max-h-full w-full max-w-[420px] border-0"
      />
      <div className="absolute bottom-[calc(env(safe-area-inset-bottom)+16px)] left-1/2 z-10 flex -translate-x-1/2 gap-2">
        {bloque && (
          <button
            type="button"
            onClick={reessayer}
            className="inline-flex min-h-11 items-center rounded-full bg-white px-4 text-xs font-bold text-black transition-[background-color,transform] hover:bg-white/85 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black"
          >
            Réessayer
          </button>
        )}
        {/* Secours : l'erreur du lecteur est invisible depuis l'iframe. */}
        <a
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex min-h-11 items-center rounded-full bg-black/60 px-4 text-xs font-bold text-white transition-[background-color,transform] hover:bg-black/75 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          Ouvrir dans TikTok
        </a>
      </div>
    </>
  );
}

function Message({ texte, faible }: { texte: string; faible?: boolean }) {
  return <p className={`px-6 text-center text-sm ${faible ? "text-white/60" : "text-white/80"}`}>{texte}</p>;
}

function Fleche({ sens, onClick, desactive }: { sens: -1 | 1; onClick: () => void; desactive: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={desactive}
      aria-label={sens === -1 ? "Vidéo précédente" : "Vidéo suivante"}
      className="flex h-11 w-11 items-center justify-center rounded-full bg-black/40 text-white transition-[background-color,opacity,transform] enabled:hover:bg-black/60 active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white disabled:opacity-30"
    >
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d={sens === -1 ? "M6 15l6-6 6 6" : "M6 9l6 6 6-6"} />
      </svg>
    </button>
  );
}

/** Fil vidéo plein écran façon TikTok/Reels : une vidéo par écran, scroll
 * vertical avec accroche (`scroll-snap`). Seule la vidéo visible est montée
 * (autoplay) ; les autres écrans affichent leur miniature. Les iframes
 * captent le toucher : des bandeaux de swipe sur les bords laissent le geste
 * au conteneur, et des flèches / la molette / ↑↓ complètent la navigation. */
export function VideoFeed({
  videos,
  indexDepart,
  onClose,
  onSupprimer,
}: {
  videos: Video[];
  indexDepart: number;
  onClose: () => void;
  /** Supprime la vidéo (avec toast « Annuler ») ; `videos` doit alors la retirer. */
  onSupprimer: (video: Video) => void;
}) {
  const [courant, setCourant] = useState(indexDepart);
  // Préférence de son (mémorisée sur l'appareil) et état réel rapporté par le
  // lecteur : le navigateur peut refuser le son automatique, auquel cas le
  // bouton doit refléter le muet réel et un tap suffit pour l'activer.
  const [son, setSon] = useState(lireSonMemorise);
  const sonRef = useRef(son);
  const [etatMuet, setEtatMuet] = useState<{ id: string; muet: boolean } | null>(null);
  const conteneurRef = useRef<HTMLDivElement>(null);
  const overlayRef = useRef<HTMLDivElement>(null);
  const rafRef = useRef(0);
  const videoCourante: Video | undefined = videos[courant];
  const muetEffectif =
    videoCourante && etatMuet?.id === videoCourante.id ? etatMuet.muet : !son;

  useBackClose(true, onClose);
  useDialogFocus(overlayRef, onClose);

  // Positionne le fil sur la vidéo ouverte avant le premier rendu visible.
  useLayoutEffect(() => {
    const el = conteneurRef.current;
    if (el) el.scrollTop = indexDepart * el.clientHeight;
  }, [indexDepart]);

  const surScroll = useCallback(() => {
    cancelAnimationFrame(rafRef.current);
    rafRef.current = requestAnimationFrame(() => {
      const el = conteneurRef.current;
      if (el) setCourant(indexDepuisScroll(el.scrollTop, el.clientHeight, videos.length));
    });
  }, [videos.length]);

  useEffect(() => () => cancelAnimationFrame(rafRef.current), []);

  const aller = useCallback(
    (pas: -1 | 1) => {
      const el = conteneurRef.current;
      if (!el) return;
      const cible = indexApresPas(courant, pas, videos.length);
      el.scrollTo({ top: cible * el.clientHeight, behavior: "smooth" });
    },
    [courant, videos.length],
  );

  // Supprime la vidéo courante : la suivante prend sa place (même index) et se
  // lance ; si c'était la dernière du fil, on ferme le lecteur.
  const supprimerCourante = useCallback(() => {
    const video = videos[courant];
    if (!video) return;
    onSupprimer(video);
    if (courant >= videos.length - 1) onClose();
  }, [videos, courant, onSupprimer, onClose]);

  const iframeCourante = useCallback(
    () => overlayRef.current?.querySelector<HTMLIFrameElement>('[data-courant="true"] iframe') ?? null,
    [],
  );

  // Écoute le lecteur de la vidéo courante : applique la préférence de son dès
  // qu'il est prêt (YouTube démarre toujours muet) et suit l'état réel du son.
  useEffect(() => {
    const video = videoCourante;
    if (!video) return;
    const estTiktok = video.type === "tiktok";

    function surMessage(event: MessageEvent) {
      const iframe = iframeCourante();
      if (!iframe || event.source !== iframe.contentWindow) return;

      if (estTiktok) {
        if (event.origin !== ORIGINE_TIKTOK) return;
        const d = event.data as { "x-tiktok-player"?: boolean; type?: string; value?: unknown } | null;
        if (!d || typeof d !== "object" || d["x-tiktok-player"] !== true) return;
        if (d.type === "onPlayerReady") {
          commanderMuet(iframe, video, !sonRef.current);
        } else if (d.type === "onMute" && typeof d.value === "boolean") {
          setEtatMuet({ id: video.id, muet: d.value });
        } else if (d.type === "onPlayerError" && (d.value as { errorCode?: number } | undefined)?.errorCode === 3002) {
          // Autoplay avec son refusé : on relance en muet, le bouton son prendra le relais.
          commanderMuet(iframe, video, true);
          iframe.contentWindow?.postMessage({ "x-tiktok-player": true, type: "play" }, ORIGINE_TIKTOK);
          setEtatMuet({ id: video.id, muet: true });
        }
        return;
      }

      if (event.origin !== ORIGINE_YOUTUBE || typeof event.data !== "string") return;
      let d: { event?: string; info?: { muted?: unknown } };
      try {
        d = JSON.parse(event.data);
      } catch {
        return;
      }
      if (d.event === "onReady") {
        commanderMuet(iframe, video, !sonRef.current);
      } else if (d.event === "infoDelivery" && typeof d.info?.muted === "boolean") {
        setEtatMuet({ id: video.id, muet: d.info.muted });
      }
    }

    window.addEventListener("message", surMessage);
    return () => window.removeEventListener("message", surMessage);
  }, [videoCourante, iframeCourante]);

  function basculerSon() {
    if (!videoCourante) return;
    const muet = !muetEffectif;
    sonRef.current = !muet;
    setSon(!muet);
    memoriserSon(!muet);
    setEtatMuet({ id: videoCourante.id, muet });
    const iframe = iframeCourante();
    if (iframe) commanderMuet(iframe, videoCourante, muet);
  }

  useEffect(() => {
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === "ArrowDown") {
        event.preventDefault();
        aller(1);
      } else if (event.key === "ArrowUp") {
        event.preventDefault();
        aller(-1);
      }
    }
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [aller]);

  return (
    <Portal>
      <div
        ref={overlayRef}
        tabIndex={-1}
        role="dialog"
        aria-modal="true"
        aria-label="Fil de vidéos"
        className="fixed inset-0 z-50 bg-black outline-none"
      >
        <div
          ref={conteneurRef}
          onScroll={surScroll}
          className="h-full snap-y snap-mandatory overflow-y-auto overscroll-contain [scrollbar-width:none]"
        >
          {videos.map((video, index) => (
            <section
              key={video.id}
              aria-label={video.titre || `Vidéo ${index + 1} sur ${videos.length}`}
              aria-hidden={index !== courant}
              data-courant={index === courant}
              className="relative flex h-dvh w-full snap-start snap-always items-center justify-center"
            >
              {index === courant ? (
                <Lecteur video={video} />
              ) : (
                // eslint-disable-next-line @next/next/no-img-element -- miniature externe (CDN YouTube/TikTok), hors remotePatterns
                <img
                  src={video.thumbnail_url ?? undefined}
                  alt=""
                  onError={(event) => {
                    event.currentTarget.style.visibility = "hidden";
                  }}
                  className="max-h-full max-w-full object-contain opacity-60"
                />
              )}
              {/* Bandeaux de swipe : au-dessus de l'iframe, ils laissent le
                  geste vertical au conteneur scrollable. */}
              <div aria-hidden="true" className="absolute inset-y-0 left-0 w-10 touch-pan-y" />
              <div aria-hidden="true" className="absolute inset-y-0 right-0 w-10 touch-pan-y" />
            </section>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Fermer"
          className="absolute right-4 top-[calc(env(safe-area-inset-top)+16px)] z-10 flex h-11 w-11 items-center justify-center rounded-full bg-black/40 text-white transition-[background-color,opacity,transform] enabled:hover:bg-black/60 active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
        >
          <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
            <path d="M6 6l12 12M18 6L6 18" />
          </svg>
        </button>
        <div className="absolute right-4 top-1/2 z-10 flex -translate-y-1/2 flex-col gap-2">
          <Fleche sens={-1} onClick={() => aller(-1)} desactive={courant === 0} />
          <Fleche sens={1} onClick={() => aller(1)} desactive={courant === videos.length - 1} />
          <button
            type="button"
            onClick={basculerSon}
            aria-label={muetEffectif ? "Activer le son" : "Couper le son"}
            className="flex h-11 w-11 items-center justify-center rounded-full bg-black/40 text-white transition-[background-color,opacity,transform] enabled:hover:bg-black/60 active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M11 5L6 9H3v6h3l5 4V5z" />
              {muetEffectif ? <path d="M16 9l5 6M21 9l-5 6" /> : <path d="M15.5 8.5a5 5 0 0 1 0 7M18.5 5.5a9 9 0 0 1 0 13" />}
            </svg>
          </button>
          {videoCourante && <CopierLienVideoButton key={videoCourante.id} url={videoCourante.url} variante="lecteur" />}
          {/* Écarté des flèches pour éviter un tap involontaire. */}
          <button
            type="button"
            onClick={supprimerCourante}
            aria-label="Supprimer la vidéo"
            className="mt-6 flex h-11 w-11 items-center justify-center rounded-full bg-red-600/80 text-white transition-[background-color,transform] hover:bg-red-600 active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white"
          >
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4h6v3" />
            </svg>
          </button>
        </div>
        <p className="pointer-events-none absolute left-4 top-[calc(env(safe-area-inset-top)+28px)] z-10 rounded-full bg-black/40 px-2.5 py-0.5 text-xs font-bold text-white tabular-nums">
          {courant + 1} / {videos.length}
        </p>
      </div>
    </Portal>
  );
}
