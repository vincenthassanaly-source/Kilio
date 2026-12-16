import type { CSSProperties } from "react";
import { FadeInImage } from "@/components/FadeInImage";
import { estTypeVideo } from "@/lib/collection/video";
import type { ApercuItem } from "@/app/actions/collections";

/** Pictogramme « photo » des couvertures et des états vides de Collection. */
export function PhotoPlaceholderIcon() {
  return (
    <svg width="28" height="28" viewBox="0 0 24 24" fill="none" stroke="var(--ink-3)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="3.5" y="4.5" width="17" height="15" rx="2.5" />
      <circle cx="9" cy="9.5" r="1.3" />
      <path d="M4.5 16.5l4.5-4.5 3 3 3.5-3.5 4.5 4.5" />
    </svg>
  );
}

const CADRE = "aspect-square overflow-hidden rounded-2xl border border-line bg-surface-alt";

/** Une vignette de la mosaïque, qui remplit sa cellule. */
function Vignette({
  photo,
  sizes,
  style,
  className = "",
}: {
  photo: ApercuItem;
  sizes: string;
  style?: CSSProperties;
  className?: string;
}) {
  return (
    <div className={`relative h-full w-full ${className}`}>
      <FadeInImage
        src={photo.url}
        alt=""
        fill
        sizes={sizes}
        unoptimized={estTypeVideo(photo.type)}
        style={style}
        className="object-cover"
      />
    </div>
  );
}

// Mosaïque de couverture d'une collection, façon Raindrop : jusqu'à 4
// vignettes selon le nombre de photos disponibles. La première porte le nom
// de transition partagé avec la grille de la collection.
export function CollectionMosaic({
  photos,
  viewTransitionName,
}: {
  photos: ApercuItem[];
  viewTransitionName?: string;
}) {
  const premiere = { viewTransitionName };

  if (photos.length === 0) {
    return (
      <div className={`flex items-center justify-center ${CADRE}`}>
        <PhotoPlaceholderIcon />
      </div>
    );
  }

  if (photos.length === 1) {
    return (
      <div className={`relative ${CADRE}`}>
        <Vignette photo={photos[0]} sizes="50vw" style={premiere} />
      </div>
    );
  }

  if (photos.length === 2) {
    return (
      <div className={`grid grid-cols-2 gap-0.5 ${CADRE}`}>
        {photos.map((photo, i) => (
          <Vignette key={i} photo={photo} sizes="25vw" style={i === 0 ? premiere : undefined} />
        ))}
      </div>
    );
  }

  if (photos.length === 3) {
    return (
      // Deux rangées explicites, chaque colonne les couvre toutes les deux : sans
      // `row-span-2` à droite, la colonne de droite n'occupait que la moitié haute.
      <div className={`grid grid-cols-2 grid-rows-2 gap-0.5 ${CADRE}`}>
        <Vignette photo={photos[0]} sizes="25vw" style={premiere} className="row-span-2" />
        <div className="row-span-2 grid grid-rows-2 gap-0.5">
          <Vignette photo={photos[1]} sizes="25vw" />
          <Vignette photo={photos[2]} sizes="25vw" />
        </div>
      </div>
    );
  }

  return (
    <div className={`grid grid-cols-2 grid-rows-2 gap-0.5 ${CADRE}`}>
      {photos.slice(0, 4).map((photo, i) => (
        <Vignette key={i} photo={photo} sizes="25vw" style={i === 0 ? premiere : undefined} />
      ))}
    </div>
  );
}
