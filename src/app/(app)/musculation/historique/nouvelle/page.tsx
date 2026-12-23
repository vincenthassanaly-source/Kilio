import type { Metadata } from "next";
import { EditionEntrainement } from "../EditionEntrainement";

export const metadata: Metadata = { title: "Séance passée" };

export default function NouvelleSeancePassee() {
  return <EditionEntrainement id={null} />;
}
