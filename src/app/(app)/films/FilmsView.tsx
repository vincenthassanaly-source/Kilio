"use client";

import { useEffect, useState } from "react";
import { SegmentedControl } from "@/components/SegmentedControl";
import { LIBELLE_MEDIA, type Media } from "@/lib/films/types";
import { AttributionTmdb } from "./AttributionTmdb";
import { lireEtatFilms, memoriserDernierMedia, memoriserEtatFilms, type OngletFilms } from "./etatFilms";
import { ListeFilms } from "./ListeFilms";
import { RechercheFilms } from "./RechercheFilms";

const ONGLETS: { value: OngletFilms; label: string }[] = [
  { value: "decouvrir", label: "Découvrir" },
  { value: "liste", label: "Ma liste" },
];

export function FilmsView({ media }: { media: Media }) {
  const [onglet, setOnglet] = useState<OngletFilms>(() => lireEtatFilms(media).onglet);

  useEffect(() => memoriserDernierMedia(media), [media]);

  function choisir(valeur: OngletFilms) {
    setOnglet(valeur);
    memoriserEtatFilms(media, { onglet: valeur });
  }

  return (
    <div className="flex flex-col gap-4">
      <SegmentedControl<OngletFilms> ariaLabel={`Section des ${LIBELLE_MEDIA[media].pluriel.toLowerCase()}`} options={ONGLETS} value={onglet} onChange={choisir} glissant />
      {onglet === "decouvrir" ? <RechercheFilms media={media} /> : <ListeFilms media={media} onDecouvrir={() => choisir("decouvrir")} />}
      <AttributionTmdb />
    </div>
  );
}
