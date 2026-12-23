import { BackLink } from "@/components/BackLink";
import { ErrorInline } from "@/components/ErrorInline";
import { CHEMIN_MEDIA, LIBELLE_MEDIA } from "@/lib/films/types";

// Adresse invalide ou série absente de TMDB : on reste dans le module (barre du bas comprise),
// avec un retour vers les séries plutôt que la 404 racine. Pas de « Réessayer » : il ne servirait à rien.
export default function SerieIntrouvable() {
  return (
    <div className="flex flex-col gap-4">
      <BackLink href={CHEMIN_MEDIA.serie}>{LIBELLE_MEDIA.serie.pluriel}</BackLink>
      <ErrorInline titre="Série introuvable" message="Elle n'existe pas ou n'est plus référencée sur TMDB." />
    </div>
  );
}
