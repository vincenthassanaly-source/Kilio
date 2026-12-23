import type { Metadata } from "next";
import { HistoriqueView } from "./HistoriqueView";

export const metadata: Metadata = { title: "Historique des séances" };

export default function HistoriquePage() {
  return <HistoriqueView />;
}
