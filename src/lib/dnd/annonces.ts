import type { DndContextProps, UniqueIdentifier } from "@dnd-kit/core";

/**
 * Consignes et annonces de dnd-kit pour les lecteurs d'écran : en anglais, avec
 * les identifiants bruts, si on ne les fournit pas.
 */
export function annoncesDnd(
  ids: readonly UniqueIdentifier[],
  libelle: (id: UniqueIdentifier) => string
): NonNullable<DndContextProps["accessibility"]> {
  const place = (id: UniqueIdentifier) => `place ${ids.indexOf(id) + 1} sur ${ids.length}`;
  return {
    screenReaderInstructions: {
      draggable: "Espace pour saisir, flèches haut et bas pour déplacer, Espace pour déposer, Échap pour annuler.",
    },
    announcements: {
      onDragStart: ({ active }) => `« ${libelle(active.id)} » saisie, ${place(active.id)}.`,
      onDragOver: ({ over }) => (over ? `Déplacée, ${place(over.id)}.` : undefined),
      onDragEnd: ({ active, over }) =>
        over ? `« ${libelle(active.id)} » déposée, ${place(over.id)}.` : `« ${libelle(active.id)} » non déplacée.`,
      onDragCancel: ({ active }) => `Déplacement annulé, « ${libelle(active.id)} » n'a pas bougé.`,
    },
  };
}
