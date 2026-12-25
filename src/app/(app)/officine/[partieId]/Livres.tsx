"use client";

import { useState } from "react";
import { SegmentedControl, type SegmentOption } from "@/components/SegmentedControl";
import { ecrireAdresse, lireAdresse, type VueLivres } from "./adresse";
import { Comptabilite } from "./Comptabilite";
import type { Expliquer } from "./FeuilleExplication";
import { Glossaire } from "./Glossaire";

const VUES: readonly SegmentOption<VueLivres>[] = [
  { value: "resultat", label: "Résultat" },
  { value: "bilan", label: "Bilan" },
  { value: "balance", label: "Balance" },
  { value: "journal", label: "Journal" },
  { value: "glossaire", label: "Glossaire" },
];

/** « Livres » : les états comptables de la partie et le glossaire. La vue ouverte est dans l'adresse (`?vue=bilan`). */
export function Livres({
  partieId,
  semaine,
  onExpliquer,
}: {
  partieId: string;
  semaine: number;
  onExpliquer: Expliquer;
}) {
  const [vue, setVueLocale] = useState<VueLivres>(() => lireAdresse().vue);
  // Glossaire gardé monté une fois ouvert : la recherche et les notions dépliées survivent à un détour par les comptes.
  const [glossaireVu, setGlossaireVu] = useState(vue === "glossaire");
  function setVue(v: VueLivres) {
    setVueLocale(v);
    if (v === "glossaire") setGlossaireVu(true);
    ecrireAdresse("vue", v === "resultat" ? undefined : v);
  }
  return (
    <div className="flex flex-col gap-2.5">
      <SegmentedControl options={VUES} value={vue} onChange={setVue} ariaLabel="Contenu des livres" taille="sm" glissant />
      {vue !== "glossaire" ? <Comptabilite partieId={partieId} semaine={semaine} vue={vue} onExpliquer={onExpliquer} /> : null}
      {glossaireVu ? (
        <div hidden={vue !== "glossaire"} className="pt-2">
          <Glossaire aDejaJoue={semaine > 0} onExpliquer={onExpliquer} />
        </div>
      ) : null}
    </div>
  );
}
