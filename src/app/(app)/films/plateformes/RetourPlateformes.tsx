"use client";

import { useState } from "react";
import { BackLink } from "@/components/BackLink";
import { CHEMIN_MEDIA } from "@/lib/films/types";
import { lireDernierMedia } from "../etatFilms";

/** Retour vers l'écran d'où l'on vient : /films ou /series (l'écran des plateformes est commun aux deux). */
export function RetourPlateformes() {
  const [media] = useState(lireDernierMedia);
  return <BackLink href={CHEMIN_MEDIA[media]}>Films et séries</BackLink>;
}
