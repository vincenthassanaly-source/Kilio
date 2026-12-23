"use client";

import { memo } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { toggleEpingle, type NoteAvecRelations } from "@/app/actions/notes";
import { queryKeys } from "@/lib/query/keys";
import { showToast } from "@/components/toast/toast-store";
import { noteBackgroundStyle } from "@/lib/notes/palette";
import { CheckToggle } from "@/components/CheckToggle";
import { titreNote } from "@/lib/notes/saisie";
import { card, linkButton, nameTextComplet, pillTag } from "@/lib/ui";
import { vibrate } from "@/lib/haptics";
import { enqueueAction, isNetworkError } from "@/lib/offline/queue";
import { oublierActionsPerimees } from "@/lib/offline/perimees";
import { couleurTagStyle, Progression } from "./NoteElements";
import { useCocheItem } from "./useCocheItem";

const ITEMS_PREVIEW_LIMIT = 6;

// Courbe `--ease-out` de globals.css, pour framer-motion qui ne lit pas les
// variables CSS : entrée et sortie des tuiles décélèrent comme les cartes de Tâches.
const TUILE_TRANSITION = { duration: 0.18, ease: [0.22, 1, 0.36, 1] as const };

function PinIcon({ filled }: { filled: boolean }) {
  return (
    <svg
      width="18"
      height="18"
      viewBox="0 0 24 24"
      fill={filled ? "currentColor" : "none"}
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      {/* Punaise : le geste s'appelle « Épingler », l'icône doit le dire (pas une étoile). */}
      <path d="M12 17v5" />
      <path d="M9 10.76a2 2 0 0 1-1.11 1.79l-1.78.9A2 2 0 0 0 5 15.24V16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1v-.76a2 2 0 0 0-1.11-1.79l-1.78-.9A2 2 0 0 1 15 10.76V7a1 1 0 0 1 1-1 2 2 0 0 0 0-4H8a2 2 0 0 0 0 4 1 1 0 0 1 1 1z" />
    </svg>
  );
}

/**
 * Tuile d'une note. Elle ne porte pas la feuille de lecture ou d'édition : la
 * grille la démonte dès qu'elle change de colonne (note ajoutée ou supprimée
 * avant elle), ce qui fermait la feuille et perdait la saisie. Voir NoteFeuille.
 */
function NoteCardImpl({ note, onOuvrir }: { note: NoteAvecRelations; onOuvrir: (note: NoteAvecRelations) => void }) {
  const reduceMotion = useReducedMotion() ?? false;
  const queryClient = useQueryClient();
  const itemMutation = useCocheItem(note);

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: queryKeys.notes });
  }

  // Épingler et cocher un item de checklist sont les actions les plus
  // fréquentes sur une note existante : mise à jour optimiste du cache,
  // rollback silencieux + toast discret en cas d'échec serveur.
  const pinMutation = useMutation({
    // Hors ligne : la mutation doit s'exécuter pour atteindre la file Dexie
    // (sinon TanStack la met en pause, bouton grisé, épingle perdue à la fermeture).
    networkMode: "always",
    mutationFn: async () => {
      vibrate();
      const epingle = !note.epingle;
      try {
        await toggleEpingle(note.id, epingle);
        void oublierActionsPerimees("notes", "toggleEpingle", [note.id, epingle]);
        return { enfile: false };
      } catch (err) {
        if (!isNetworkError(err)) throw err;
        await enqueueAction("notes", "toggleEpingle", [note.id, epingle]);
        showToast("Enregistré, sera synchronisé à la reconnexion");
        return { enfile: true };
      }
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: queryKeys.notes });
      // Snapshot d'un seul champ (pas de tout le tableau, CLICK-PATH-603) :
      // le rollback d'un échec ici ne doit pas effacer une mutation sœur
      // indépendante (ex. un item coché sur une autre note) déjà appliquée
      // au cache entre-temps.
      const previousEpingle = note.epingle;
      queryClient.setQueryData<NoteAvecRelations[]>(queryKeys.notes, (old) =>
        old?.map((n) => (n.id === note.id ? { ...n, epingle: !n.epingle } : n))
      );
      return { previousEpingle };
    },
    onError: (_err, _vars, context) => {
      if (context) {
        queryClient.setQueryData<NoteAvecRelations[]>(queryKeys.notes, (old) =>
          old?.map((n) => (n.id === note.id ? { ...n, epingle: context.previousEpingle } : n))
        );
      }
      showToast("Impossible de mettre à jour la note.");
    },
    // Action en file : relire le serveur rendrait l'ancien état jusqu'au rejeu.
    onSettled: (resultat) => (resultat?.enfile ? undefined : invalidate()),
  });

  const titre = titreNote(note);
  const ouvrir = () => onOuvrir(note);
  const itemsCoches = note.items.filter((i) => i.coche).length;
  const itemsAffiches = note.items.slice(0, ITEMS_PREVIEW_LIMIT);
  const itemsRestants = note.items.length - itemsAffiches.length;

  // Plus de `active:scale` sur la tuile : elle contient des cases à cocher et
  // l'épingle, toute la carte « s'enfonçait » au moindre tap sur l'un d'eux.
  // Modifier / Supprimer vivent dans la feuille de lecture (un tap sur la
  // tuile l'ouvre) : la tuile reste une lecture épurée.
  return (
    <motion.li
      layout={!reduceMotion}
      initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -10 }}
      transition={reduceMotion ? { duration: 0 } : TUILE_TRANSITION}
      className={`${card} flex flex-col gap-2 !p-3.5`}
      style={noteBackgroundStyle(note.couleur)}
    >
      <div className="flex items-start justify-between gap-2">
        {/* Checklist sans titre : le bouton d'ouverture reste (annoncé
            « Liste sans titre ») mais n'affiche rien de plus que les items. */}
        <button
          type="button"
          onClick={ouvrir}
          aria-label={`Ouvrir la note ${titre}`}
          // Troncature sur le <span> : sur le bouton, son `overflow: hidden` rognerait la zone de tap étendue.
          className={`${nameTextComplet} relative min-w-0 flex-1 rounded-md text-left after:absolute after:-inset-x-1 after:-inset-y-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal ${note.titre.trim() ? "" : "min-h-6"}`}
        >
          <span className="line-clamp-4">{note.titre.trim()}</span>
        </button>
        <button
          type="button"
          disabled={pinMutation.isPending}
          onClick={() => pinMutation.mutate()}
          aria-label={`Épingler la note « ${titre} »`}
          aria-pressed={note.epingle}
          // Épingle de 18 px : zone de tap étendue à 44 px (T6), focus visible,
          // retour au survol et au tap.
          className={`relative -m-1 shrink-0 rounded-lg p-1 transition-[color,transform] duration-150 ease-[var(--ease-out)] after:absolute after:-inset-2.5 active:scale-[0.9] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal ${note.epingle ? "text-kcal" : "text-ink-3 hover:text-ink-2"}`}
        >
          <PinIcon filled={note.epingle} />
        </button>
      </div>

      {note.type === "texte" ? (
        note.contenu && (
          <button
            type="button"
            onClick={ouvrir}
            tabIndex={-1}
            aria-hidden="true"
            className="text-left"
          >
            <p className="line-clamp-6 whitespace-pre-wrap break-words text-label text-ink-2">{note.contenu}</p>
          </button>
        )
      ) : (
        <div className="flex flex-col gap-1.5">
          {note.items.length > 0 && (
            <Progression coches={itemsCoches} total={note.items.length} />
          )}
          {itemsAffiches.map((item) => (
            <div key={item.id} className="flex items-start gap-2">
              <CheckToggle
                checked={item.coche}
                onToggle={() => itemMutation.mutate({ itemId: item.id, coche: !item.coche })}
                label={item.coche ? `Décocher « ${item.libelle} »` : `Cocher « ${item.libelle} »`}
                size={18}
                // `flex flex-col gap-1.5` (6px) entre lignes : l'extension verticale est
                // plafonnée à 3 px (pas de chevauchement), l'horizontale va à 13 px
                // (cible 44 px de large, la colonne de gauche est libre).
                hitSlop={0}
                className="after:absolute after:-inset-x-[13px] after:-inset-y-[3px]"
              />
              {/* Le libellé ouvre la note (comme le corps d'une note texte) :
                  seule la case coche. Pas annoncé (le titre ouvre déjà). */}
              <button
                type="button"
                onClick={ouvrir}
                tabIndex={-1}
                aria-hidden="true"
                className={`min-w-0 flex-1 break-words pt-px text-left text-label ${item.coche ? "text-ink-2 line-through" : "text-ink"}`}
              >
                {item.libelle}
              </button>
            </div>
          ))}
          {itemsRestants > 0 && (
            <button type="button" onClick={ouvrir} className={`${linkButton} self-start tabular-nums`}>
              +{itemsRestants} autres
            </button>
          )}
        </div>
      )}

      {note.tags.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {note.tags.map((tag) => (
            <span key={tag.id} className={`${pillTag} max-w-full truncate`} style={couleurTagStyle(tag.couleur)}>
              #{tag.nom}
            </span>
          ))}
        </div>
      )}
    </motion.li>
  );
}

// memo : la grille re-rend à chaque frappe de recherche ; `note` garde sa
// référence tant que le cache TanStack ne change pas, `onOuvrir` aussi.
export const NoteCard = memo(NoteCardImpl);
