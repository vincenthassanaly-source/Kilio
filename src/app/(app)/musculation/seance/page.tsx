import type { Metadata } from "next";
import { SeanceView } from "./SeanceView";

export const metadata: Metadata = { title: "Séance en cours" };

// Pas de `connection()` : la séance vit entièrement sur le téléphone (Dexie).
// La page est donc statique et s'ouvre sans aller-retour serveur, même avec un
// réseau très mauvais en salle.
export default function SeancePage() {
  return <SeanceView />;
}
