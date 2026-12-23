import { notFound } from "next/navigation";
import { connection } from "next/server";
import { dehydrate, HydrationBoundary } from "@tanstack/react-query";
import { getFiche } from "@/app/actions/films";
import { lireResultat } from "@/lib/films/lire";
import { MESSAGES_TMDB } from "@/lib/films/tmdb";
import { queryKeys } from "@/lib/query/keys";
import { makeServerQueryClient } from "@/lib/query/server-client";
import { FicheFilmView } from "../../films/[id]/FicheFilmView";

// La fiche est préchargée côté serveur (TMDB en cache + statut dans la liste)
// puis relue côté client via TanStack Query.
export default async function FichePage({ params }: { params: Promise<{ id: string }> }) {
  const { id: brut } = await params;
  const id = /^\d{1,9}$/.test(brut) ? Number(brut) : 0;
  if (id <= 0) notFound();

  await connection();
  const queryClient = makeServerQueryClient();
  const cle = queryKeys.filmsFiche("serie", id);
  await queryClient.prefetchQuery({ queryKey: cle, queryFn: () => lireResultat(getFiche("serie", id)) });
  // Série inconnue de TMDB : définitif, donc 404. Toute autre erreur (TMDB ou base en panne) est
  // passagère : le client relit la fiche et propose « Réessayer ».
  if (queryClient.getQueryState(cle)?.error?.message === MESSAGES_TMDB.introuvable) notFound();

  return (
    <HydrationBoundary state={dehydrate(queryClient)}>
      <FicheFilmView media="serie" id={id} />
    </HydrationBoundary>
  );
}
