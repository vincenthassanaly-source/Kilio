import type { Metadata } from "next";

// Titre des fiches de Pharmacie : leurs pages sont des composants client, qui ne peuvent pas exporter `metadata`.
// `template` : un titre simple ici couperait celui du layout racine pour les pages en dessous.
export const metadata: Metadata = { title: { default: "Pharmacie", template: "%s · Kilio" } };

export default function PharmacieLayout({ children }: { children: React.ReactNode }) {
  return children;
}
