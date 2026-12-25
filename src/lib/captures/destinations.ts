import { queryKeys } from "@/lib/query/keys";
import type { Destination } from "@/lib/saisie/compute";
import type { Classement } from "./compute";

type InfosDestination = {
  /** Nom court : pastille de la carte et choix de « Changer ». */
  libelle: string;
  /** Toast après « Valider ». */
  ajoute: (c: Classement) => string;
  /** Lecture à rafraîchir après un classement ou son annulation. */
  cle: readonly unknown[];
};

export const DESTINATIONS: Record<Destination, InfosDestination> = {
  tache: { libelle: "Tâche", ajoute: () => "Tâche ajoutée", cle: queryKeys.taches },
  evenement: { libelle: "Événement", ajoute: () => "Événement ajouté", cle: queryKeys.evenements },
  note: { libelle: "Note", ajoute: () => "Note ajoutée", cle: queryKeys.notes },
  courses: {
    libelle: "Courses",
    ajoute: ({ ids, reactives }) => {
      const n = ids.length + reactives.length;
      if (n === 0) return "Déjà dans Courses";
      return n === 1 ? "1 article ajouté à Courses" : `${n} articles ajoutés à Courses`;
    },
    cle: queryKeys.courses,
  },
  wishlist: { libelle: "Wishlist", ajoute: () => "Ajouté à la Wishlist", cle: queryKeys.wishlist },
  film: {
    libelle: "Films et séries",
    // Rien de créé : le titre était déjà dans la liste, à voir ou vu.
    ajoute: ({ ids }) => (ids.length === 0 ? "Déjà dans ta liste" : ids[0].startsWith("serie:") ? "Ajouté aux séries à voir" : "Ajouté aux films à voir"),
    cle: queryKeys.films,
  },
  contact: { libelle: "Carnet d'adresses", ajoute: () => "Ajouté au Carnet d'adresses", cle: queryKeys.contacts },
};
