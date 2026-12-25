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
  return { title: nom ? `${nom} · Officine` : "Partie introuvable · Officine" };
}

// Shell serveur : la partie est chargée côté client via TanStack Query.
export default async function PartiePage({ params }: { params: Promise<{ partieId: string }> }) {
  const { partieId } = await params;
  // Clé : rejouer une mission remplace la partie, l'écran repart de zéro (onglet, annonce).
  return <PartieView key={partieId} partieId={partieId} />;
}
