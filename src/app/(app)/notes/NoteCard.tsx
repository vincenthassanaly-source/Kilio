"use client";

import { memo, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence, motion, useReducedMotion } from "framer-motion";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  deleteNote,
  noteItemVersTache,
  noteVersTache,
  toggleEpingle,
  toggleNoteItem,
  type NoteAvecRelations,
} from "@/app/actions/notes";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { runAction } from "@/lib/actions/runAction";
import { queryKeys } from "@/lib/query/keys";
import { supprimerTaches } from "@/app/actions/taches";
import { showActionToast, showToast } from "@/components/toast/toast-store";
import { noteBackgroundStyle } from "@/lib/notes/palette";
import { CheckToggle } from "@/components/CheckToggle";
import { Modal } from "@/components/Modal";
import { useBackClose } from "@/hooks/useBackClose";
import type { Tables } from "@/lib/supabase/types";
import { titreNote } from "@/lib/notes/saisie";
import {
  card,
  dangerButton,
  ghostButton,
  linkButton,
  nameTextComplet,
  pillTag,
  primaryButton,
  textButton,
} from "@/lib/ui";
import { EtincelleIcon } from "@/components/EtincelleIcon";
import { vibrate } from "@/lib/haptics";
import { enqueueAction, isNetworkError } from "@/lib/offline/queue";
import { oublierActionsPerimees } from "@/lib/offline/perimees";

const NoteForm = dynamic(() => import("./NoteForm").then((m) => m.NoteForm), { ssr: false });
const AssistantNoteModal = dynamic(() => import("./AssistantNoteModal").then((m) => m.AssistantNoteModal), {
  ssr: false,
});

const ITEMS_PREVIEW_LIMIT = 6;

// Courbe `--ease-out` de globals.css, pour framer-motion qui ne lit pas les
// variables CSS : entrée et sortie des tuiles décélèrent comme les cartes de Tâches.
const TUILE_TRANSITION = { duration: 0.18, ease: [0.22, 1, 0.36, 1] as const };

function couleurTagStyle(couleur: string | null) {
  if (!couleur) return undefined;
  return { backgroundColor: `${couleur}1a`, color: `color-mix(in oklch, ${couleur} 55%, var(--ink))` };
}

// Barre de progression d'une checklist : annoncée « n sur total » aux lecteurs
// d'écran, piste en mélange --ink (visible sur une note teintée), largeur animée.
function Progression({ coches, total }: { coches: number; total: number }) {
  const pourcent = total > 0 ? Math.round((coches / total) * 100) : 0;
  return (
    <div className="flex items-center gap-2">
      <div
        role="progressbar"
        aria-label="Progression"
        aria-valuemin={0}
        aria-valuemax={total}
        aria-valuenow={coches}
        aria-valuetext={`${coches} sur ${total}`}
        className="h-1.5 flex-1 overflow-hidden rounded-full bg-ink/10"
      >
        <div
          className="h-full rounded-full bg-kcal transition-[width] duration-200 ease-[var(--ease-out)]"
          style={{ width: `${pourcent}%` }}
        />
      </div>
      <span className="text-micro tabular-nums text-ink-2" aria-hidden="true">
        {coches}/{total}
      </span>
    </div>
  );
}

// Flèche tracée de « → Tâche » : le glyphe « → » d'Inter tombait sous la
// ligne de base du mot, en plus petit.
function FlecheIcon() {
  return (
    <svg
      width="14"
      height="14"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="2.2"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d="M5 12h14M13 6l6 6-6 6" />
    </svg>
  );
}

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

function NoteCardImpl({ note, tags }: { note: NoteAvecRelations; tags: Tables<"tags">[] }) {
  // Lecture et édition s'ouvrent dans une feuille plein largeur (Modal) : la
  // tuile est une colonne de ~half-écran, trop étroite pour lire ou éditer.
  const [mode, setMode] = useState<"closed" | "view" | "edit">("closed");
  const [assistantOuvert, setAssistantOuvert] = useState(false);
  const reduceMotion = useReducedMotion() ?? false;
  const queryClient = useQueryClient();
  useBackClose(mode !== "closed", () => setMode("closed"));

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

  const itemMutation = useMutation({
    // Hors ligne, la mutation doit s'exécuter quand même pour atteindre la file
    // Dexie : sinon TanStack la met en pause et elle est perdue si l'app est fermée.
    networkMode: "always",
    mutationFn: async ({ itemId, coche }: { itemId: string; coche: boolean }) => {
      vibrate();
      try {
        await toggleNoteItem(itemId, coche);
        void oublierActionsPerimees("notes", "toggleNoteItem", [itemId, coche]);
        return { enfile: false };
      } catch (err) {
        if (!isNetworkError(err)) throw err;
        await enqueueAction("notes", "toggleNoteItem", [itemId, coche]);
        showToast("Enregistré, sera synchronisé à la reconnexion");
        return { enfile: true };
      }
    },
    onMutate: async ({ itemId, coche }) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.notes });
      // Idem pinMutation : snapshot du seul item touché, pas de la note (et
      // encore moins de tout le tableau) entière (CLICK-PATH-603).
      const previousCoche = note.items.find((i) => i.id === itemId)?.coche ?? !coche;
      queryClient.setQueryData<NoteAvecRelations[]>(queryKeys.notes, (old) =>
        old?.map((n) =>
          n.id === note.id
            ? { ...n, items: n.items.map((i) => (i.id === itemId ? { ...i, coche } : i)) }
            : n
        )
      );
      return { itemId, previousCoche };
    },
    onError: (_err, _vars, context) => {
      if (context) {
        queryClient.setQueryData<NoteAvecRelations[]>(queryKeys.notes, (old) =>
          old?.map((n) =>
            n.id === note.id
              ? {
                  ...n,
                  items: n.items.map((i) => (i.id === context.itemId ? { ...i, coche: context.previousCoche } : i)),
                }
              : n
          )
        );
      }
      showToast("Impossible de mettre à jour l'item.");
    },
    onSettled: (resultat) => (resultat?.enfile ? undefined : invalidate()),
  });

  const deleteMutation = useMutation({
    networkMode: "always",
    mutationFn: async () => {
      try {
        await deleteNote(note.id);
      } catch (err) {
        if (!isNetworkError(err)) throw err;
        await enqueueAction("notes", "deleteNote", [note.id]);
        showToast("Enregistré, sera synchronisé à la reconnexion");
      }
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: queryKeys.notes });
      const previous = queryClient.getQueryData<NoteAvecRelations[]>(queryKeys.notes);
      queryClient.setQueryData<NoteAvecRelations[]>(queryKeys.notes, (old) =>
        old?.filter((n) => n.id !== note.id)
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      // Pas de toast ici : l'échec est annoncé une fois par supprimerAvecAnnulation.
      if (context?.previous) queryClient.setQueryData(queryKeys.notes, context.previous);
    },
    onSettled: invalidate,
  });

  // Note (ou élément) → tâche : un tap, sans formulaire. La note reste telle quelle.
  const [creationEnCours, setCreationEnCours] = useState(false);
  async function creerTache(creation: () => ReturnType<typeof noteVersTache>) {
    if (creationEnCours) return;
    setCreationEnCours(true);
    const resultat = await runAction(creation, { erreur: "Impossible de créer la tâche. Réessaie." });
    setCreationEnCours(false);
    if (!resultat.ok) return;
    void queryClient.invalidateQueries({ queryKey: queryKeys.taches });
    // « Annuler » supprime la tâche qui vient d'être créée : un second tap par
    // erreur ne laisse plus un doublon silencieux. La note reste intacte.
    const tacheId = resultat.data.id;
    showActionToast("Tâche créée", {
      ariaLabel: "Annuler : tâche créée",
      onAction: () => {
        void runAction(() => supprimerTaches([tacheId]), { erreur: "Impossible d'annuler. Réessaie." }).then((r) => {
          if (r.ok) void queryClient.invalidateQueries({ queryKey: queryKeys.taches });
        });
      },
    });
  }

  // Suppression différée : la note disparaît tout de suite, « Annuler » la
  // ramène pendant le délai du toast, la Server Action ne part qu'ensuite.
  const [masquee, setMasquee] = useState(false);
  function supprimer() {
    supprimerAvecAnnulation({
      texte: `Note « ${titreNote(note)} » supprimée`,
      ariaLabel: `Annuler la suppression de la note « ${titreNote(note)} »`,
      masquer: () => {
        setMode("closed");
        setMasquee(true);
      },
      restaurer: () => setMasquee(false),
      supprimer: () => deleteMutation.mutateAsync(),
      erreur: `Impossible de supprimer la note « ${titreNote(note)} ». Réessaie.`,
    });
  }

  if (masquee) return null;

  const titre = titreNote(note);
  const ouvrir = () => setMode("view");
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
          className={`${nameTextComplet} line-clamp-4 min-w-0 flex-1 rounded-md text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal ${note.titre.trim() ? "" : "min-h-6"}`}
        >
          {note.titre.trim()}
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
            <p className="line-clamp-6 whitespace-pre-wrap text-label text-ink-2">{note.contenu}</p>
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

      <AnimatePresence>
        {mode === "view" && (
          <Modal key="lecture" title={titre} onClose={() => setMode("closed")}>
            <div className="flex flex-col gap-4">
              {note.type === "texte" ? (
                note.contenu ? (
                  <p className="whitespace-pre-wrap break-words text-base leading-relaxed text-ink">{note.contenu}</p>
                ) : (
                  <p className="text-label text-ink-2">Note vide.</p>
                )
              ) : (
                <div className="flex flex-col gap-3">
                  {note.items.length > 0 && (
                    <Progression coches={itemsCoches} total={note.items.length} />
                  )}
                  {note.items.map((item) => (
                    <div key={item.id} className="flex items-start gap-3">
                      <CheckToggle
                        checked={item.coche}
                        onToggle={() => itemMutation.mutate({ itemId: item.id, coche: !item.coche })}
                        label={item.coche ? `Décocher « ${item.libelle} »` : `Cocher « ${item.libelle} »`}
                        size={22}
                        hitSlop={6}
                      />
                      <span className={`min-w-0 flex-1 break-words text-base ${item.coche ? "text-ink-2 line-through" : "text-ink"}`}>
                        {item.libelle}
                      </span>
                      <button
                        type="button"
                        disabled={creationEnCours}
                        onClick={() => creerTache(() => noteItemVersTache(item.id))}
                        aria-label={`Ajouter une tâche : ${item.libelle}`}
                        className={`${linkButton} inline-flex shrink-0 items-center gap-1 transition-opacity disabled:opacity-60`}
                      >
                        <FlecheIcon />
                        Tâche
                      </button>
                    </div>
                  ))}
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
              <button
                type="button"
                disabled={creationEnCours}
                aria-busy={creationEnCours}
                onClick={() => creerTache(() => noteVersTache(note.id))}
                // `ghostButton` n'a pas d'état désactivé : pendant la création,
                // le bouton s'estompe au lieu de sembler ignorer le tap.
                className={`${ghostButton} disabled:opacity-60 disabled:hover:bg-transparent`}
              >
                Ajouter une tâche depuis cette note
              </button>
              <button
                type="button"
                onClick={() => setAssistantOuvert(true)}
                aria-haspopup="dialog"
                className={`${ghostButton} flex items-center justify-center gap-2`}
              >
                <EtincelleIcon size={16} />
                Assistant IA
              </button>
              <div className="flex gap-2">
                <button type="button" onClick={() => setMode("edit")} className={`${primaryButton} flex-1`}>
                  Modifier
                </button>
                <button type="button" onClick={supprimer} className={dangerButton}>
                  Supprimer
                </button>
              </div>
            </div>
          </Modal>
        )}
        {assistantOuvert && (
          <AssistantNoteModal
            key="assistant"
            note={note}
            onClose={() => setAssistantOuvert(false)}
            onApplied={(message) => {
              setAssistantOuvert(false);
              invalidate();
              showToast(message);
            }}
          />
        )}
        {mode === "edit" && (
          <Modal key="edition" title="Modifier la note" onClose={() => setMode("closed")}>
            <NoteForm
              note={note}
              tags={tags}
              onDone={() => {
                setMode("closed");
                invalidate();
              }}
            />
            {/* « Fermer », pas « Annuler » : les items d'une checklist
                s'enregistrent au fil de l'eau, fermer n'annule rien de ce
                qui a déjà été coché ou renommé (seuls titre, couleur et
                tags attendent « Enregistrer »). */}
            <button type="button" onClick={() => setMode("closed")} className={`${textButton} mt-2`}>
              Fermer
            </button>
          </Modal>
        )}
      </AnimatePresence>
    </motion.li>
  );
}

// memo : la grille re-rend à chaque frappe de recherche ; `note` garde sa
// référence tant que le cache TanStack ne change pas, `tags` aussi.
export const NoteCard = memo(NoteCardImpl);
