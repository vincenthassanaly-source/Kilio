import type { Metadata } from "next";
import { nomDePartie } from "@/lib/officine/nomPartie";
import { PartieView } from "./PartieView";

/**
 * Titre du document (onglet du navigateur, historique) : le nom de la partie. Résolu côté serveur, il survit à la
 * revalidation qui suit chaque action serveur (un `document.title` posé côté client y revenait à « Kilio »).
 */
export async function generateMetadata({ params }: { params: Promise<{ partieId: string }> }): Promise<Metadata> {
  const { partieId } = await params;
  const nom = await nomDePartie(partieId);
  return { title: { absolute: nom ? `${nom} · Officine` : "Partie introuvable · Officine" } };
}

// Shell serveur : la partie est chargée côté client via TanStack Query.
export default async function PartiePage({ params }: { params: Promise<{ partieId: string }> }) {
  const { partieId } = await params;
  return <PartieView partieId={partieId} />;
}
