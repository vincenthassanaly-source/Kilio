"use client";

import { useEffect, useRef, useState } from "react";
import dynamic from "next/dynamic";
import { AnimatePresence } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { noteItemVersTache, noteVersTache, type NoteAvecRelations } from "@/app/actions/notes";
import { supprimerTaches } from "@/app/actions/taches";
import { CheckToggle } from "@/components/CheckToggle";
import { EtincelleIcon } from "@/components/EtincelleIcon";
import { Modal } from "@/components/Modal";
import { showActionToast, showToast } from "@/components/toast/toast-store";
import { useBackClose } from "@/hooks/useBackClose";
import { useMasques } from "@/lib/actions/elementsMasques";
import { runAction } from "@/lib/actions/runAction";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { titreNote } from "@/lib/notes/saisie";
import { queryKeys } from "@/lib/query/keys";
import type { Tables } from "@/lib/supabase/types";
import { dangerButton, ghostButton, linkButton, primaryButton, textButton } from "@/lib/ui";
import { supprimerNote, useCocherItem } from "./ecritures";
import { Progression, TagsDeNote } from "./elements";

const NoteForm = dynamic(() => import("./NoteForm").then((m) => m.NoteForm), { ssr: false });
const AssistantNoteModal = dynamic(() => import("./AssistantNoteModal").then((m) => m.AssistantNoteModal), {
  ssr: false,
});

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

function Lecture({
  note,
  onModifier,
  onAssistant,
  onSupprimer,
}: {
  note: NoteAvecRelations;
  onModifier: () => void;
  onAssistant: () => void;
  onSupprimer: () => void;
}) {
  const queryClient = useQueryClient();
  const cocher = useCocherItem(note.id);
  const itemsMasques = useMasques("note-item");
  const items = note.items.filter((i) => !itemsMasques.has(i.id));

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

  return (
    <div className="flex flex-col gap-4">
      {note.type === "texte" ? (
        note.contenu ? (
          <p className="whitespace-pre-wrap break-words text-base leading-relaxed text-ink">{note.contenu}</p>
        ) : (
          <p className="text-label text-ink-2">Note vide.</p>
        )
      ) : items.length === 0 ? (
        <p className="text-label text-ink-2">Aucun item pour l&apos;instant.</p>
      ) : (
        <div className="flex flex-col gap-3">
          <Progression coches={items.filter((i) => i.coche).length} total={items.length} />
          {items.map((item) => (
            <div key={item.id} className="flex items-start gap-3">
              <CheckToggle
                checked={item.coche}
                onToggle={() => cocher.mutate({ itemId: item.id, coche: !item.coche })}
                label={item.coche ? `Décocher « ${item.libelle} »` : `Cocher « ${item.libelle} »`}
                size={22}
                hitSlop={6}
              />
              <span
                className={`min-w-0 flex-1 break-words text-base ${item.coche ? "text-ink-2 line-through" : "text-ink"}`}
              >
                {item.libelle}
              </span>
              <button
                type="button"
                disabled={creationEnCours}
                onClick={() => creerTache(() => noteItemVersTache(item.id))}
                aria-label={`Ajouter une tâche : ${item.libelle}`}
                // Lignes au pas de 36 px : la zone de tap de `linkButton` (12 px de
                // débord) mordait sur la ligne voisine et créait la mauvaise tâche.
                className={`${linkButton} inline-flex shrink-0 items-center gap-1 transition-opacity after:!-inset-y-1.5 disabled:opacity-60`}
              >
                <FlecheIcon />
                Tâche
              </button>
            </div>
          ))}
        </div>
      )}
      <TagsDeNote tags={note.tags} />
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
        onClick={onAssistant}
        aria-haspopup="dialog"
        className={`${ghostButton} flex items-center justify-center gap-2`}
      >
        <EtincelleIcon size={16} />
        Assistant IA
      </button>
      <div className="flex gap-2">
        <button type="button" onClick={onModifier} className={`${primaryButton} flex-1`}>
          Modifier
        </button>
        <button type="button" onClick={onSupprimer} className={dangerButton}>
          Supprimer
        </button>
      </div>
    </div>
  );
}

/** Lecture ou édition, dans la même feuille : passer de l'une à l'autre ne rend
 * pas le focus à la tuile pendant qu'on commence à taper. */
function ContenuFeuille({
  note,
  tags,
  onAssistant,
  onFermer,
  edition,
  onModifier,
}: {
  note: NoteAvecRelations;
  tags: Tables<"tags">[];
  onAssistant: () => void;
  onFermer: () => void;
  edition: boolean;
  onModifier: () => void;
}) {
  const queryClient = useQueryClient();
  const contenuRef = useRef<HTMLDivElement>(null);

  // « Modifier » disparaît avec la lecture : le focus reste dans la feuille, en haut.
  useEffect(() => {
    if (!edition) return;
    contenuRef.current?.focus({ preventScroll: true });
    contenuRef.current?.scrollIntoView?.({ block: "start" });
  }, [edition]);

  function supprimer() {
    const titre = titreNote(note);
    // Masque partagé : la note reste cachée même si sa tuile change de colonne
    // ou si l'écran est quitté puis rouvert pendant le délai.
    supprimerAvecAnnulation({
      texte: `Note « ${titre} » supprimée`,
      ariaLabel: `Annuler la suppression de la note « ${titre} »`,
      masque: { type: "note", id: note.id },
      supprimer: () => supprimerNote(queryClient, note.id),
      erreur: `Impossible de supprimer la note « ${titre} ». Réessaie.`,
    });
    onFermer();
  }

  return (
    <div ref={contenuRef} tabIndex={-1} className="outline-none">
      {edition ? (
        <>
          <NoteForm note={note} tags={tags} onDone={onFermer} />
          {/* « Fermer », pas « Annuler » : les items d'une checklist
              s'enregistrent au fil de l'eau, et le reste est gardé en
              brouillon jusqu'à « Enregistrer ». */}
          <button type="button" onClick={onFermer} className={`${textButton} mt-2`}>
            Fermer
          </button>
        </>
      ) : (
        <Lecture note={note} onModifier={onModifier} onAssistant={onAssistant} onSupprimer={supprimer} />
      )}
    </div>
  );
}

/**
 * Feuille d'une note (lecture, édition, assistant), rendue une seule fois par
 * la grille et non par la tuile : une tuile qui change de colonne, sort du
 * filtre ou disparaît pendant un chargement est démontée, et emportait avec
 * elle la feuille ouverte et le texte en cours de frappe.
 *
 * `ouverte` garde la note telle qu'au tap ; `notes` donne sa version à jour
 * tant qu'elle existe.
 */
export function NoteFeuille({
  ouverte,
  notes,
  tags,
  onFermer,
}: {
  ouverte: NoteAvecRelations | null;
  notes: NoteAvecRelations[] | undefined;
  tags: Tables<"tags">[];
  onFermer: () => void;
}) {
  const queryClient = useQueryClient();
  const [edition, setEdition] = useState(false);
  const [assistant, setAssistant] = useState(false);
  const note = ouverte && (notes?.find((n) => n.id === ouverte.id) ?? ouverte);

  function fermer() {
    setAssistant(false);
    setEdition(false);
    onFermer();
  }

  useBackClose(ouverte !== null, fermer);
  // Retour ferme l'assistant seul ; il restait ouvert, la note fermée dessous.
  useBackClose(assistant, () => setAssistant(false));

  return (
    <AnimatePresence>
      {note && (
        <Modal
          key={`note-${note.id}`}
          title={edition ? "Modifier la note" : titreNote(note)}
          // Échap atteint les deux feuilles empilées : seule celle du dessus se ferme.
          onClose={() => {
            if (!assistant) fermer();
          }}
        >
          <ContenuFeuille
            note={note}
            tags={tags}
            edition={edition}
            onModifier={() => setEdition(true)}
            onAssistant={() => setAssistant(true)}
            onFermer={fermer}
          />
        </Modal>
      )}
      {note && assistant && (
        <AssistantNoteModal
          key="assistant"
          note={note}
          onClose={() => setAssistant(false)}
          onApplied={(message) => {
            setAssistant(false);
            void queryClient.invalidateQueries({ queryKey: queryKeys.notes });
            showToast(message);
          }}
        />
      )}
    </AnimatePresence>
  );
}
