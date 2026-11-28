import { TransitionLink } from "@/components/TransitionLink";
import { SEGMENT_CADRE, segmentClasse } from "@/lib/segmented";
import { CHEMIN_MEDIA, LIBELLE_MEDIA, MEDIAS, type Media } from "@/lib/films/types";

/** Bascule Films | Séries : deux liens (une URL par type), rendus côté serveur. */
export function BasculeMedia({ media }: { media: Media }) {
  return (
    <nav aria-label="Type de contenu" className={SEGMENT_CADRE}>
      {MEDIAS.map((m) => (
        <TransitionLink
          key={m}
          href={CHEMIN_MEDIA[m]}
          aria-current={m === media ? "page" : undefined}
          className={segmentClasse(m === media)}
        >
          {LIBELLE_MEDIA[m].pluriel}
        </TransitionLink>
      ))}
    </nav>
  );
}
