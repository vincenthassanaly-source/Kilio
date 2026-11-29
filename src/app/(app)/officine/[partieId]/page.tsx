import { PartieView } from "./PartieView";

// Shell serveur : la partie est chargée côté client via TanStack Query.
export default async function PartiePage({ params }: { params: Promise<{ partieId: string }> }) {
  const { partieId } = await params;
  return <PartieView partieId={partieId} />;
}
