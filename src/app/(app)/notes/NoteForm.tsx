"use client";

import { useId, useActionState, useEffect, useRef, useState, useTransition, type Ref } from "react";
import { useQueryClient } from "@tanstack/react-query";
import {
  addNoteItem,
  createNote,
  deleteNoteItem,
  reorderNoteItems,
  updateNote,
  updateNoteItemLibelle,
  type NoteAvecRelations,
  type NoteFormState,
} from "@/app/actions/notes";
import { queryKeys } from "@/lib/query/keys";
import { isNetworkError } from "@/lib/network";
import { runAction } from "@/lib/actions/runAction";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import type { Enums, Tables } from "@/lib/supabase/types";
import { NOTE_PALETTE, estCouleurValide, type NoteCouleur } from "@/lib/notes/palette";
import { CheckToggle } from "@/components/CheckToggle";
import { errorText, ghostButton, ghostButtonIcone, input, label as labelClass, primaryButton, zoneTapPill } from "@/lib/ui";
import { SegmentedControl } from "@/components/SegmentedControl";
import { LONGUEURS_NOTE } from "@/lib/notes/saisie";
import { useCocheItem } from "./useCocheItem";

// Pictogrammes des boutons de ligne (monter, descendre, retirer) : tracé
// unique, à la place des glyphes ↑ ↓ × qui dépendent de la police (le ×
// sortait deux fois plus petit que les flèches).
const ICONE = {
  width: 18,
  height: 18,
  viewBox: "0 0 24 24",
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 2,
  strokeLinecap: "round" as const,
  strokeLinejoin: "round" as const,
  "aria-hidden": true,
};
const IconeMonter = () => (
  <svg {...ICONE}>
    <path d="M6 15l6-6 6 6" />
  </svg>
);
const IconeDescendre = () => (
  <svg {...ICONE}>
    <path d="M6 9l6 6 6-6" />
  </svg>
);
const IconeRetirer = () => (
  <svg {...ICONE}>
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

// Ligne d'item : champ et boutons à la même hauteur de 44 px. Le `py-1.5`
// ajouté au champ perdait contre le `py-2.5` de `input` (46 px) et les
// boutons icône restaient à 32 px : les contrôles d'une même ligne ne
// s'alignaient pas.
const CHAMP_ITEM = `${input} h-11 min-w-0 flex-1 !py-0`;
// Bouton icône d'une ligne d'item : carré de 44 px (`ghostButtonIcone` + h-11),
// neutre au repos ; le retrait passe au rouge au survol ou au focus clavier.
const BOUTON_LIGNE = `${ghostButtonIcone} h-11 shrink-0 !py-0 text-ink-2 disabled:opacity-30 disabled:hover:bg-transparent`;
const BOUTON_RETIRER = `${BOUTON_LIGNE} hover:text-alert focus-visible:text-alert`;
// « Ajouter » un item : désactivé tant que le champ est vide (le tap ne
// faisait rien, sans le montrer).
const BOUTON_AJOUTER_ITEM = `${ghostButton} h-11 shrink-0 !py-0 disabled:opacity-60 disabled:hover:bg-transparent`;

// Pastille de couleur : 36 px visibles, zone de tap portée à 44 px, anneau de
// focus clavier (ces boutons n'en avaient aucun), retour au tap.
const PASTILLE_COULEUR =
  "relative h-9 w-9 rounded-full border-2 transition-transform duration-150 ease-[var(--ease-out)] after:absolute after:-inset-[6px] active:scale-[0.92] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";
// Pastille choisie : anneau d'encre détaché, comme CouleurPicker (Tâches) ;
// la bordure verte collée se perdait sur les teintes pastel.
const PASTILLE_CHOISIE = "ring-2 ring-ink ring-offset-2 ring-offset-surface";

const initialState: NoteFormState = { error: null };

// Éditeur d'items persistés en direct (note existante, id déjà connu) :
// chaque action (toggle/renommer/réordonner/supprimer) part immédiatement
// via startTransition, indépendamment du bouton "Enregistrer" du formulaire
// — même pattern que SousTachesList dans src/app/(app)/taches/TasksList.tsx.
function NoteItemsEditor({ note }: { note: NoteAvecRelations }) {
  const [nouvelItem, setNouvelItem] = useState("");
  // Items retirés en attente de suppression (toast « Annuler » en cours).
  const [masques, setMasques] = useState<ReadonlySet<string>>(new Set());
  const items = note.items.filter((i) => !masques.has(i.id));
  function basculerMasque(id: string, masque: boolean) {
    setMasques((prev) => {
      const next = new Set(prev);
      if (masque) next.add(id);
      else next.delete(id);
      return next;
    });
  }
  const champRef = useRef<HTMLInputElement>(null);
  const [, startTransition] = useTransition();
  const queryClient = useQueryClient();
  const cocheItem = useCocheItem(note);

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: queryKeys.notes });
  }

  // Contrat T1 : chaque écriture passe par `runAction`, qui transforme une
  // exception (réseau, serveur) en toast `role="alert"` au lieu de faire
  // basculer tout l'éditeur sur error.tsx.
  // Aucun bouton n'est désactivé pendant l'envoi : les Server Actions partent
  // l'une après l'autre, et un bouton désactivé par le renommage du champ que
  // l'on quitte avalait le tap qui le visait.
  function executer(action: () => Promise<unknown>, erreur: string, onError?: () => void) {
    startTransition(async () => {
      const resultat = await runAction(action, { erreur, onError });
      if (resultat.ok) invalidate();
    });
  }

  function ajouter() {
    const trimmed = nouvelItem.trim();
    if (!trimmed) return;
    // Champ vidé tout de suite : une seconde touche Entrée ajoutait l'item deux
    // fois, et le suivant, tapé pendant l'envoi, était effacé. Un échec rend la
    // saisie, sauf si autre chose a été tapé depuis.
    setNouvelItem("");
    champRef.current?.focus();
    executer(
      () => addNoteItem(note.id, trimmed),
      `« ${trimmed} » n'a pas pu être ajouté. Réessaie.`,
      () => setNouvelItem((courant) => courant || trimmed)
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      {items.map((item, index) => (
        <div key={item.id} className="flex items-center gap-1.5">
          <CheckToggle
            checked={item.coche}
            onToggle={() => cocheItem.mutate({ itemId: item.id, coche: !item.coche })}
            label={item.coche ? `Décocher « ${item.libelle} »` : `Cocher « ${item.libelle} »`}
            size={20}
            // `flex flex-col gap-1.5` (6px) entre lignes : hitSlop réduit, voir
            // reports/2026-09-16-fix-dashboard-audit-constats-1-2.md.
            hitSlop={2}
          />
          <input
            defaultValue={item.libelle}
            maxLength={LONGUEURS_NOTE.item}
            aria-label={`Libellé de l'item « ${item.libelle} »`}
            onKeyDown={(e) => {
              // Entrée valide le champ (via blur) sans soumettre ni fermer le formulaire.
              if (e.key === "Enter") {
                e.preventDefault();
                e.currentTarget.blur();
              }
            }}
            onBlur={(e) => {
              const value = e.target.value.trim();
              // Champ vidé : l'item garde son libellé (« × » le supprime), on le réaffiche.
              if (!value) e.target.value = item.libelle;
              if (value && value !== item.libelle) {
                executer(
                  () => updateNoteItemLibelle(item.id, value),
                  "Le renommage n'a pas pu être enregistré. Réessaie."
                );
              }
            }}
            className={`${CHAMP_ITEM} ${item.coche ? "text-ink-2 line-through" : ""}`}
          />
          <button
            type="button"
            disabled={index === 0}
            onClick={() =>
              executer(() => reorderNoteItems(note.id, item.id, "haut"), "L'ordre n'a pas pu être modifié. Réessaie.")
            }
            className={BOUTON_LIGNE}
            aria-label={`Monter « ${item.libelle} »`}
          >
            <IconeMonter />
          </button>
          <button
            type="button"
            disabled={index === items.length - 1}
            onClick={() =>
              executer(() => reorderNoteItems(note.id, item.id, "bas"), "L'ordre n'a pas pu être modifié. Réessaie.")
            }
            className={BOUTON_LIGNE}
            aria-label={`Descendre « ${item.libelle} »`}
          >
            <IconeDescendre />
          </button>
          <button
            type="button"
            onClick={() =>
              // Suppression différée : l'item disparaît, « Annuler » le ramène
              // pendant le délai ; deleteNoteItem ne part qu'ensuite.
              supprimerAvecAnnulation({
                texte: `« ${item.libelle} » supprimé`,
                ariaLabel: `Annuler la suppression de « ${item.libelle} »`,
                masquer: () => basculerMasque(item.id, true),
                restaurer: () => basculerMasque(item.id, false),
                supprimer: () => deleteNoteItem(item.id),
                erreur: `Impossible de supprimer « ${item.libelle} ». Réessaie.`,
                onSupprime: invalidate,
              })
            }
            // Écarté du groupe ↑ ↓ : un tap approximatif ne supprime plus.
            className={`${BOUTON_RETIRER} ml-3`}
            aria-label={`Supprimer « ${item.libelle} »`}
          >
            <IconeRetirer />
          </button>
        </div>
      ))}
      {/* Item tapé sans toucher « Ajouter » : « Enregistrer » l'emporte (voir updateNote). */}
      {nouvelItem.trim() && <input type="hidden" name="item_libelle" value={nouvelItem.trim()} />}
      <div className="flex items-center gap-2">
        <input
          ref={champRef}
          value={nouvelItem}
          onChange={(e) => setNouvelItem(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              ajouter();
            }
          }}
          aria-label="Ajouter un item"
          maxLength={LONGUEURS_NOTE.item}
          placeholder="Ajouter un item…"
          className={CHAMP_ITEM}
        />
        <button
          type="button"
          onClick={ajouter}
          disabled={!nouvelItem.trim()}
          aria-label="Ajouter l'item"
          className={BOUTON_AJOUTER_ITEM}
        >
          Ajouter
        </button>
      </div>
    </div>
  );
}

// Éditeur d'items locaux (création : pas encore d'id de note pour appeler
// addNoteItem) — soumis avec le formulaire via des inputs cachés
// "item_libelle", insérés en base par createNote au submit.
function NoteItemsDraft({
  items,
  onChange,
}: {
  items: string[];
  onChange: (items: string[]) => void;
}) {
  const [nouvelItem, setNouvelItem] = useState("");
  const champRef = useRef<HTMLInputElement>(null);

  function ajouter() {
    const trimmed = nouvelItem.trim();
    if (!trimmed) return;
    onChange([...items, trimmed]);
    setNouvelItem("");
    champRef.current?.focus();
  }

  return (
    <div className="flex flex-col gap-1.5">
      {items.map((libelle, index) => (
        <div key={index} className="flex items-center gap-2">
          <input type="hidden" name="item_libelle" value={libelle} />
          <span className="min-w-0 flex-1 break-words text-base text-ink">{libelle}</span>
          <button
            type="button"
            onClick={() => onChange(items.filter((_, i) => i !== index))}
            className={BOUTON_RETIRER}
            aria-label={`Retirer « ${libelle} »`}
          >
            <IconeRetirer />
          </button>
        </div>
      ))}
      {/* Un item tapé mais pas encore validé par « Ajouter » part quand même avec
          le formulaire : sinon il disparaissait en silence à la création. */}
      {nouvelItem.trim() && <input type="hidden" name="item_libelle" value={nouvelItem.trim()} />}
      <div className="flex items-center gap-2">
        <input
          ref={champRef}
          value={nouvelItem}
          onChange={(e) => setNouvelItem(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              ajouter();
            }
          }}
          aria-label="Ajouter un item"
          maxLength={LONGUEURS_NOTE.item}
          placeholder="Ajouter un item…"
          className={CHAMP_ITEM}
        />
        <button
          type="button"
          onClick={ajouter}
          disabled={!nouvelItem.trim()}
          aria-label="Ajouter l'item"
          className={BOUTON_AJOUTER_ITEM}
        >
          Ajouter
        </button>
      </div>
    </div>
  );
}

// Valeurs de départ d'une nouvelle note (ex. proposition de « Ajouter avec
// l'IA ») ; ignorées en édition, où la note existante fait foi.
export type NoteInitiale = {
  titre: string;
  type: Enums<"note_type">;
  contenu: string;
  items: string[];
  tagIds: string[];
  nouveauxTags: string[];
};

/** Saisie d'une modification fermée sans enregistrer, remise en place par « Reprendre ». */
export type NoteReprise = { titre: string; contenu: string };

export function NoteForm({
  note,
  tags,
  onDone,
  initial,
  reprise,
  formRef,
}: {
  note?: NoteAvecRelations;
  tags: Tables<"tags">[];
  onDone?: () => void;
  initial?: NoteInitiale;
  reprise?: NoteReprise;
  formRef?: Ref<HTMLFormElement>;
}) {
  // Ids uniques par instance (T11) : formulaire rendu en ajout et en édition.
  const uid = useId();
  const actionServeur = note ? updateNote : createNote;
  // Envoi impossible (hors ligne, erreur réseau) : erreur de formulaire en
  // français au lieu d'une exception jusqu'à error.tsx, saisie conservée.
  // Enregistré, fermeture imminente : le bouton redevient actif un instant avant
  // qu'onDone ne ferme, un tap à ce moment enregistrait une seconde fois.
  const enregistre = useRef(false);
  const action = async (prevState: NoteFormState, formData: FormData): Promise<NoteFormState> => {
    const messageReseau = "Connexion impossible : la note n'a pas été enregistrée. Vérifie ta connexion et réessaie.";
    if (typeof navigator !== "undefined" && navigator.onLine === false) return { error: messageReseau };
    try {
      const resultat = await actionServeur(prevState, formData);
      if (!resultat.error && onDone) enregistre.current = true;
      return resultat;
    } catch (err) {
      if (isNetworkError(err)) return { error: messageReseau };
      // Serveur en panne ou app mise à jour entre-temps : lever remplaçait
      // l'écran par error.tsx et emportait le texte tapé.
      console.error("Échec de l'enregistrement de la note", err);
      return { error: "La note n'a pas pu être enregistrée. Réessaie." };
    }
  };
  const [state, formAction, pending] = useActionState(action, initialState);
  const [, startTransition] = useTransition();
  const prevPending = useRef(pending);

  const [type, setType] = useState<Enums<"note_type">>(note?.type ?? initial?.type ?? "texte");
  const [couleur, setCouleur] = useState<NoteCouleur | null>(
    note?.couleur && estCouleurValide(note.couleur) ? note.couleur : null
  );
  const [tagIds, setTagIds] = useState<string[]>(note?.tags.map((t) => t.id) ?? initial?.tagIds ?? []);
  const [draftItems, setDraftItems] = useState<string[]>(initial?.items ?? []);
  // Contrôlé : passer de Texte à Checklist démonte le champ, la saisie doit survivre.
  const [contenu, setContenu] = useState(reprise?.contenu ?? note?.contenu ?? initial?.contenu ?? "");

  useEffect(() => {
    if (prevPending.current && !pending && !state.error) {
      onDone?.();
    }
    prevPending.current = pending;
  }, [pending, state.error, onDone]);

  function toggleTag(id: string) {
    setTagIds((ids) => (ids.includes(id) ? ids.filter((t) => t !== id) : [...ids, id]));
  }

  // <form onSubmit> plutôt que <form action> : React 19 réinitialise les champs
  // non contrôlés d'un formulaire à action même quand elle renvoie une erreur,
  // ce qui effaçait titre et nouveaux tags après un échec (même raison que
  // AddTaskForm). formAction est appelé dans une transition pour garder `pending`.
  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (pending || enregistre.current) return;
    const formData = new FormData(e.currentTarget);
    startTransition(() => {
      formAction(formData);
    });
  }

  return (
    <form ref={formRef} onSubmit={handleSubmit} className="flex flex-col gap-3">
      {note && <input type="hidden" name="id" value={note.id} />}
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="couleur" value={couleur ?? ""} />
      {tagIds.map((id) => (
        <input key={id} type="hidden" name="tag_ids" value={id} />
      ))}

      {!note && (
        <SegmentedControl
          ariaLabel="Type de note"
          taille="sm"
          options={[
            { value: "texte", label: "Texte" },
            { value: "checklist", label: "Checklist" },
          ]}
          value={type}
          onChange={setType}
        />
      )}

      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-titre`} className={labelClass}>
          {type === "checklist" ? "Titre (facultatif)" : "Titre"}
        </label>
        {/* Une checklist se comprend par ses items : titre facultatif (voir parseNoteInput). */}
        <input
          id={`${uid}-titre`}
          name="titre"
          maxLength={LONGUEURS_NOTE.titre}
          required={type === "texte"}
          defaultValue={reprise?.titre ?? note?.titre ?? initial?.titre}
          className={input}
        />
      </div>

      {type === "texte" ? (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${uid}-contenu`} className={labelClass}>
            Contenu
          </label>
          <textarea
            id={`${uid}-contenu`}
            name="contenu"
            maxLength={LONGUEURS_NOTE.contenu}
            rows={note ? 12 : 5}
            value={contenu}
            onChange={(e) => setContenu(e.target.value)}
            className={input}
          />
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <span className={labelClass}>Items</span>
          {note ? (
            <>
              <p className="text-small text-ink-2">Chaque item s&apos;enregistre tout de suite.</p>
              <NoteItemsEditor note={note} />
            </>
          ) : (
            <NoteItemsDraft items={draftItems} onChange={setDraftItems} />
          )}
        </div>
      )}

      <div className="flex flex-col gap-1">
        <span className={labelClass}>Couleur</span>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => setCouleur(null)}
            aria-label="Aucune couleur"
            aria-pressed={couleur === null}
            className={`${PASTILLE_COULEUR} border-control-border bg-surface ${couleur === null ? PASTILLE_CHOISIE : ""}`}
          />
          {NOTE_PALETTE.map((c) => (
            <button
              key={c.cle}
              type="button"
              onClick={() => setCouleur(c.cle)}
              aria-label={c.label}
              aria-pressed={couleur === c.cle}
              className={`${PASTILLE_COULEUR} border-line ${couleur === c.cle ? PASTILLE_CHOISIE : ""}`}
              style={{ backgroundColor: `var(--note-${c.cle})` }}
            />
          ))}
        </div>
      </div>

      {tags.length > 0 && (
        <div className="flex flex-col gap-1">
          <span className={labelClass}>Tags</span>
          <div className="flex flex-wrap gap-x-1.5 gap-y-4">
            {tags.map((tag) => (
              <button
                key={tag.id}
                type="button"
                onClick={() => toggleTag(tag.id)}
                aria-pressed={tagIds.includes(tag.id)}
                // `truncate` sur le texte : sur le bouton, son `overflow: hidden`
                // rognait la zone de tap étendue (`zoneTapPill`).
                className={`${zoneTapPill} max-w-full rounded-full px-2.5 py-1 text-caption font-semibold transition-[color,background-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 ${
                  tagIds.includes(tag.id) ? "bg-kcal text-on-kcal" : "bg-surface-alt text-ink-2 hover:text-ink"
                }`}
              >
                <span className="block truncate">#{tag.nom}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-nouveaux_tags`} className={labelClass}>
          Nouveaux tags (optionnel, séparés par une virgule)
        </label>
        <input
          id={`${uid}-nouveaux_tags`}
          name="nouveaux_tags"
          defaultValue={initial?.nouveauxTags.join(", ")}
          placeholder="perso, idées"
          className={input}
        />
      </div>

      {state.error && (
        <p className={errorText} role="alert">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={pending} aria-busy={pending} className={primaryButton}>
        {pending ? "Enregistrement…" : note ? "Enregistrer" : "Ajouter"}
      </button>
    </form>
  );
}
