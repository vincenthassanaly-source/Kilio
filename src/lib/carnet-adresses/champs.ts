import type { HTMLInputTypeAttribute } from "react";
import type { ContactSaisie } from "./contacts";

type ChampTexte = {
  cle: Exclude<keyof ContactSaisie, "note">;
  libelle: string;
  type: HTMLInputTypeAttribute;
  inputMode?: "text" | "tel" | "email";
  autoCapitalize: "words" | "sentences" | "none";
};

// Nom, rôle puis les moyens de joindre la personne, du plus au moins utilisé.
// Pas d'auto-remplissage du navigateur : ce sont les coordonnées d'un tiers,
// pas celles de Vincent (`autoComplete="off"` sur chaque champ).
export const CHAMPS_CONTACT: readonly ChampTexte[] = [
  { cle: "nom", libelle: "Nom", type: "text", autoCapitalize: "words" },
  { cle: "role", libelle: "Rôle", type: "text", autoCapitalize: "sentences" },
  { cle: "telephone", libelle: "Téléphone", type: "tel", inputMode: "tel", autoCapitalize: "none" },
  { cle: "email", libelle: "E-mail", type: "email", inputMode: "email", autoCapitalize: "none" },
  { cle: "adresse", libelle: "Adresse", type: "text", autoCapitalize: "sentences" },
  { cle: "ville", libelle: "Ville", type: "text", autoCapitalize: "words" },
];
