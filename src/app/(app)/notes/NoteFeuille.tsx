"use client";

import { useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence } from "framer-motion";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { deleteNote, noteItemVersTache, noteVersTache, type NoteAvecRelations } from "@/app/actions/notes";
import { supprimerTaches } from "@/app/actions/taches";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { runAction } from "@/lib/actions/runAction";
import { queryKeys } from "@/lib/query/keys";
import { showActionToast, showToast } from "@/components/toast/toast-store";
import { CheckToggle } from "@/components/CheckToggle";
import { Modal } from "@/components/Modal";
import { useBackClose } from "@/hooks/useBackClose";
import type { Tables } from "@/lib/supabase/types";
import { titreNote } from "@/lib/notes/saisie";
import { dangerButton, ghostButton, linkButton, pillTag, primaryButton, textButton } from "@/lib/ui";
import { EtincelleIcon } from "@/components/EtincelleIcon";
import { enqueueAction, isNetworkError } from "@/lib/offline/queue";
import { couleurTagStyle, Progression } from "./NoteElements";
import type { NoteReprise } from "./NoteForm";
import { useCocheItem } from "./useCocheItem";

const NoteForm = dynamic(() => import("./NoteForm").then((m) => m.NoteForm), { ssr: false });
const AssistantNoteModal = dynamic(() => import("./AssistantNoteModal").then((m) => m.AssistantNoteModal), {
  ssr: false,
});

export type ModeFeuille = "closed" | "view" | "edit";

/** Type des notes masquées pendant le délai « Annuler » (voir elementsMasques). */
export const MASQUE_NOTE = "note";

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

/**
 * Feuille de lecture et d'édition d'une note, plein largeur (la tuile fait un
 * demi-écran). Montée par la grille, hors des tuiles : la liste peut bouger ou
 * être filtrée dessous sans la fermer.
 */
export function NoteFeuille({
  note,
  tags,
  mode,
  onMode,
}: {
  note: NoteAvecRelations;
  tags: Tables<"tags">[];
  mode: ModeFeuille;
  onMode: (mode: ModeFeuille) => void;
}) {
  const [assistantOuvert, setAssistantOuvert] = useState(false);
  const queryClient = useQueryClient();
  const itemMutation = useCocheItem(note);
  const formRef = useRef<HTMLFormElement>(null);
  const [reprise, setReprise] = useState<NoteReprise | undefined>(undefined);
  const fermer = () => {
    setReprise(undefined);
    onMode("closed");
  };

  // Fermeture sans « Enregistrer » (fond touché, Retour, Échap) : titre ou texte
  // modifiés ne sont pas perdus, le message permet de rouvrir où on en était.
  function fermerEdition() {
    const saisie = formRef.current ? new FormData(formRef.current) : null;
    fermer();
    if (!saisie) return;
    const titre = String(saisie.get("titre") ?? "");
    const contenu = String(saisie.get("contenu") ?? note.contenu);
    if (titre.trim() === note.titre.trim() && contenu.trim() === note.contenu.trim()) return;
    showActionToast("Modifications non enregistrées", {
      label: "Reprendre",
      ariaLabel: `Reprendre la modification de « ${titreNote(note)} »`,
      onAction: () => {
        setReprise({ titre, contenu });
        onMode("edit");
      },
    });
  }

  useBackClose(mode !== "closed", mode === "edit" ? fermerEdition : fermer);
  useBackClose(assistantOuvert, () => setAssistantOuvert(false));

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: queryKeys.notes });
  }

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
  function supprimer() {
    supprimerAvecAnnulation({
      texte: `Note « ${titreNote(note)} » supprimée`,
      ariaLabel: `Annuler la suppression de la note « ${titreNote(note)} »`,
      masque: { type: MASQUE_NOTE, id: note.id },
      masquer: fermer,
      supprimer: () => deleteMutation.mutateAsync(),
      erreur: `Impossible de supprimer la note « ${titreNote(note)} ». Réessaie.`,
    });
  }

  const titre = titreNote(note);
  const itemsCoches = note.items.filter((i) => i.coche).length;

  return (
    <>
      <AnimatePresence>
        {mode === "view" && (
          <Modal key="lecture" title={titre} onClose={() => fermer()}>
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
                <button type="button" onClick={() => onMode("edit")} className={`${primaryButton} flex-1`}>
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
          <Modal key="edition" title="Modifier la note" onClose={fermerEdition}>
            <NoteForm
              formRef={formRef}
              reprise={reprise}
              note={note}
              tags={tags}
              onDone={() => {
                fermer();
                invalidate();
              }}
            />
            {/* « Fermer », pas « Annuler » : les items d'une checklist
                s'enregistrent au fil de l'eau, fermer n'annule rien de ce
                qui a déjà été coché ou renommé (seuls titre, couleur et
                tags attendent « Enregistrer »). */}
            <button type="button" onClick={fermerEdition} className={`${textButton} mt-2`}>
              Fermer
            </button>
          </Modal>
        )}
      </AnimatePresence>
    </>
  );
}
