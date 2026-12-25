import { getCollections } from "@/app/actions/collections";
import { getListes, getTags } from "@/app/actions/taches";
import { PhotosDejaEnvoyees } from "./PhotosDejaEnvoyees";
import { PhotosPartageesEnAttente } from "./PhotosPartageesEnAttente";
import { TextePartage } from "./TextePartage";
import { FadeInImage } from "@/components/FadeInImage";
import { estTypeVideo } from "@/lib/collection/video";
import { screenTitle, sectionTitle } from "@/lib/ui";
import { estUuid } from "@/lib/uuid";

// La suggestion de collection appelle Gemini (jusqu'à 30 s) : au-delà du
// plafond par défaut d'une fonction.
export const maxDuration = 60;

// Atterrissage du Web Share Target (partage natif Android) : reçoit les
// urls des photos déjà uploadées par la Route Handler /collection/partage
// (query param `photo`, répété une fois par photo) et/ou les métadonnées
// d'un lien vidéo TikTok ou YouTube partagé (query params `video_url`/
// `video_thumbnail`/`video_titre`/`video_type`), et laisse choisir entre une
// collection (existante ou créée à la volée) et une nouvelle tâche avec les
// images jointes (`tache_titre`/`tache_notes` : texte partagé en valeurs de départ).
// Un texte ou un lien sans image arrive avec `partage` (id de la future capture,
// voir TextePartage) : « À classer » est alors le premier choix.
export default async function ChoisirCollectionPage({
  searchParams,
}: {
  searchParams: Promise<{
    photo?: string | string[];
    video_url?: string;
    video_thumbnail?: string;
    video_titre?: string;
    video_type?: string;
    tache_titre?: string;
    tache_notes?: string;
    attente?: string;
    nb?: string;
    partage?: string;
  }>;
}) {
  const { photo, video_url, video_thumbnail, video_titre, video_type, tache_titre, tache_notes, attente, nb, partage } = await searchParams;
  // Photos gardées par le service worker, à compresser et envoyer côté client.
  const nbEnAttente = Number(nb);
  const enAttente =
    attente && /^[a-z0-9]{1,32}$/.test(attente) && Number.isInteger(nbEnAttente) && nbEnAttente > 0
      ? { id: attente, nb: Math.min(nbEnAttente, 50) }
      : null;
  const photos = photo === undefined ? [] : Array.isArray(photo) ? photo : [photo];
  const video =
    video_url && video_type && estTypeVideo(video_type)
      ? { url: video_url, thumbnailUrl: video_thumbnail ?? "", titre: video_titre ?? "", type: video_type }
      : null;
  const [collections, listes, tags] = await Promise.all([getCollections(), getListes(), getTags()]);
  const idPartage = estUuid(partage) ? partage : null;
  const texte = { titre: tache_titre ?? "", notes: tache_notes ?? "" };

  return (
    <main
      className="flex-1 overflow-y-auto px-4"
      style={{
        paddingTop: "calc(env(safe-area-inset-top) + 24px)",
        paddingBottom: "calc(env(safe-area-inset-bottom) + 24px)",
      }}
    >
      <div className="flex flex-col gap-4">
        <h1 className={screenTitle}>{video && !idPartage ? "Ajouter à une collection" : "Que faire de ce partage ?"}</h1>

        {enAttente ? (
          <PhotosPartageesEnAttente
            id={enAttente.id}
            nb={enAttente.nb}
            collections={collections}
            listes={listes}
            tags={tags}
            texte={texte}
            video={video}
          />
        ) : idPartage && !video ? (
          <TextePartage id={idPartage} choixTache={{ listes, tags, texte }} />
        ) : photos.length === 0 && !video ? (
          <div className="flex flex-col gap-1 rounded-card border border-dashed border-control-border px-6 py-10 text-center">
            <p className="text-body font-semibold text-ink">Rien reçu</p>
            <p className="text-small text-ink-2 text-balance">Partage un texte, un lien ou une photo depuis une autre application pour le ranger ici.</p>
          </div>
        ) : (
          <>
            <div className="flex gap-2 overflow-x-auto pb-1">
              {photos.map((url) => (
                <FadeInImage
                  key={url}
                  src={url}
                  alt=""
                  width={96}
                  height={96}
                  className="h-24 w-24 shrink-0 rounded-2xl object-cover"
                />
              ))}
              {video && (
                <div className="relative h-24 w-24 shrink-0">
                  {video.thumbnailUrl ? (
                    <FadeInImage
                      src={video.thumbnailUrl}
                      alt=""
                      width={96}
                      height={96}
                      unoptimized
                      className="h-24 w-24 rounded-2xl object-cover"
                    />
                  ) : (
                    <div className="h-24 w-24 rounded-2xl bg-surface-alt" aria-hidden />
                  )}
                  <span className="absolute bottom-1 right-1 rounded-full bg-black/70 px-1.5 py-0.5 text-micro font-bold text-white">
                    {video.type === "youtube" ? "YouTube" : "TikTok"}
                  </span>
                </div>
              )}
            </div>
            {idPartage && (
              <>
                <TextePartage id={idPartage} />
                <h2 className={sectionTitle}>Ou ajoute-le à une collection</h2>
              </>
            )}
            <PhotosDejaEnvoyees
              photos={photos}
              video={video}
              collections={collections}
              listes={listes}
              tags={tags}
              texte={texte}
            />
          </>
        )}
      </div>
    </main>
  );
}
