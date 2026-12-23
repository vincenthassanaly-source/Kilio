"use client";

import { useEffect, useId, useRef, useState, useTransition, type Dispatch, type SetStateAction } from "react";
import { flushSync } from "react-dom";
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
import { useMasques } from "@/lib/actions/elementsMasques";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { showErrorToast } from "@/components/toast/toast-store";
import type { Enums, Tables } from "@/lib/supabase/types";
import { NOTE_PALETTE, estCouleurValide } from "@/lib/notes/palette";
import {
  aGarder,
  ecrireBrouillon,
  lireBrouillon,
  oublierBrouillon,
  type DepartNote,
  type SaisieNote,
} from "@/lib/notes/brouillon";
import { CheckToggle } from "@/components/CheckToggle";
import {
  errorText,
  ghostButton,
  ghostButtonIcone,
  input,
  label as labelClass,
  primaryButton,
  secondaryButton,
  textButton,
  zoneTapPill,
} from "@/lib/ui";
import { SegmentedControl } from "@/components/SegmentedControl";
import { useFormulaireAction } from "@/hooks/useFormulaireAction";
import { LONGUEURS_NOTE, titreNote } from "@/lib/notes/saisie";
import { useCocherItem } from "./ecritures";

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
  "relative h-9 w-9 rounded-full border-2 transition-transform duration-150 ease-[var(--ease-out)] after:absolute after:-inset-1 active:scale-[0.92] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";
// Pastille choisie : anneau d'encre détaché, comme CouleurPicker (Tâches) ;
// la bordure verte collée se perdait sur les teintes pastel.
const PASTILLE_CHOISIE = "ring-2 ring-ink ring-offset-2 ring-offset-surface";

const initialState: NoteFormState = { error: null };
const ERREUR_RESEAU =
  "Connexion impossible : la note n'a pas été enregistrée. Ta saisie est gardée sur ce téléphone, réessaie une fois en ligne.";

type SetTexte = Dispatch<SetStateAction<string>>;

// Libellé d'un item enregistré : validé en quittant le champ, ou quand la
// feuille se ferme champ encore actif (Retour du téléphone, Échap) — le champ
// est alors retiré sans `blur` et le renommage était perdu.
function ChampLibelle({
  item,
  renommer,
}: {
  item: Tables<"note_items">;
  renommer: (libelle: string, siEchec: () => void) => void;
}) {
  const [valeur, setValeur] = useState(item.libelle);
  const [libelleVu, setLibelleVu] = useState(item.libelle);
  // Libellé changé en base alors que le champ n'était pas modifié : on le suit.
  if (libelleVu !== item.libelle) {
    if (valeur === libelleVu) setValeur(item.libelle);
    setLibelleVu(item.libelle);
  }

  // Dernier libellé envoyé : la fermeture juste après un `blur` ne renvoie pas.
  const envoyeRef = useRef<string | null>(null);
  function valider() {
    const propre = valeur.trim();
    if (!propre) {
      // Un item vide n'existe pas : l'ancien libellé revient, au lieu d'un champ
      // vide qui laissait croire l'item effacé.
      setValeur(item.libelle);
      return;
    }
    if (propre === envoyeRef.current) return;
    if (propre === item.libelle && envoyeRef.current === null) return;
    envoyeRef.current = propre;
    renommer(propre, () => {
      // Ressortir du champ doit retenter l'envoi.
      envoyeRef.current = null;
    });
  }

  const validerRef = useRef(valider);
  useEffect(() => {
    validerRef.current = valider;
  });
  useEffect(() => () => validerRef.current(), []);

  return (
    <input
      value={valeur}
      onChange={(e) => setValeur(e.target.value)}
      maxLength={LONGUEURS_NOTE.item}
      aria-label={`Libellé de l'item « ${item.libelle} »`}
      onKeyDown={(e) => {
        // Entrée valide le champ (via blur) sans soumettre ni fermer le formulaire.
        if (e.key === "Enter") {
          e.preventDefault();
          e.currentTarget.blur();
        }
      }}
      onBlur={valider}
      className={`${CHAMP_ITEM} ${item.coche ? "text-ink-2 line-through" : ""}`}
    />
  );
}

// Éditeur d'items persistés en direct (note existante, id déjà connu) :
// chaque action (toggle/renommer/réordonner/supprimer) part immédiatement
// via startTransition, indépendamment du bouton "Enregistrer" du formulaire
// — même pattern que SousTachesList dans src/app/(app)/taches/TasksList.tsx.
// `nouvelItem` appartient au formulaire : gardé dans le brouillon, et envoyé
// avec « Enregistrer » s'il a été tapé sans appuyer sur « Ajouter ».
function NoteItemsEditor({
  noteId,
  items: tousItems,
  nouvelItem,
  setNouvelItem,
}: {
  noteId: string;
  items: Tables<"note_items">[];
  nouvelItem: string;
  setNouvelItem: SetTexte;
}) {
  // Items retirés en attente de suppression (toast « Annuler » en cours) : store
  // partagé, la tuile et la feuille de lecture les cachent aussi.
  const masques = useMasques("note-item");
  const items = tousItems.filter((i) => !masques.has(i.id));
  const champRef = useRef<HTMLInputElement>(null);
  const [isPending, startTransition] = useTransition();
  const queryClient = useQueryClient();
  // Même coche optimiste que la tuile (CLICK-PATH-602), file hors ligne comprise.
  const cocher = useCocherItem(noteId);

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: queryKeys.notes });
  }

  // Contrat T1 : chaque écriture passe par `runAction`, qui transforme une
  // exception (réseau, serveur) en toast `role="alert"` au lieu de faire
  // basculer tout l'éditeur sur error.tsx.
  function executer(action: () => Promise<unknown>, erreur: string, onError?: () => void) {
    startTransition(async () => {
      const resultat = await runAction(action, { erreur, onError });
      if (resultat.ok) invalidate();
    });
  }

  function ajouter() {
    const trimmed = nouvelItem.trim();
    if (!trimmed) return;
    // Champ vidé tout de suite (sinon « Enregistrer » touché pendant l'envoi
    // ajouterait l'item une seconde fois) ; un échec y remet la saisie.
    setNouvelItem("");
    champRef.current?.focus();
    executer(
      () => addNoteItem(noteId, trimmed),
      "L'item n'a pas pu être ajouté. Réessaie.",
      () => setNouvelItem((actuel) => actuel || trimmed)
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      {items.map((item, index) => (
        <div key={item.id} className="flex items-center gap-1.5">
          <CheckToggle
            checked={item.coche}
            onToggle={() => cocher.mutate({ itemId: item.id, coche: !item.coche })}
            label={item.coche ? `Décocher « ${item.libelle} »` : `Cocher « ${item.libelle} »`}
            size={20}
            // `flex flex-col gap-1.5` (6px) entre lignes : hitSlop réduit, voir
            // reports/2026-09-16-fix-dashboard-audit-constats-1-2.md.
            hitSlop={2}
          />
          <ChampLibelle
            item={item}
            renommer={(libelle, siEchec) =>
              executer(
                () => updateNoteItemLibelle(item.id, libelle),
                "Le renommage n'a pas pu être enregistré. Réessaie.",
                siEchec
              )
            }
          />
          <button
            type="button"
            disabled={isPending || index === 0}
            onClick={() =>
              executer(() => reorderNoteItems(noteId, item.id, "haut"), "L'ordre n'a pas pu être modifié. Réessaie.")
            }
            className={BOUTON_LIGNE}
            aria-label={`Monter « ${item.libelle} »`}
          >
            <IconeMonter />
          </button>
          <button
            type="button"
            disabled={isPending || index === items.length - 1}
            onClick={() =>
              executer(() => reorderNoteItems(noteId, item.id, "bas"), "L'ordre n'a pas pu être modifié. Réessaie.")
            }
            className={BOUTON_LIGNE}
            aria-label={`Descendre « ${item.libelle} »`}
          >
            <IconeDescendre />
          </button>
          <button
            type="button"
            disabled={isPending}
            onClick={() =>
              // Suppression différée : l'item disparaît, « Annuler » le ramène
              // pendant le délai ; deleteNoteItem ne part qu'ensuite.
              supprimerAvecAnnulation({
                texte: `« ${item.libelle} » supprimé`,
                ariaLabel: `Annuler la suppression de « ${item.libelle} »`,
                masque: { type: "note-item", id: item.id },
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
          disabled={isPending || !nouvelItem.trim()}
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
  nouvelItem,
  setNouvelItem,
}: {
  items: string[];
  onChange: (items: string[]) => void;
  nouvelItem: string;
  setNouvelItem: SetTexte;
}) {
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

function saisieDeDepart(note: NoteAvecRelations | undefined, initial: NoteInitiale | undefined): SaisieNote {
  return {
    titre: note?.titre ?? initial?.titre ?? "",
    type: note?.type ?? initial?.type ?? "texte",
    contenu: note?.contenu ?? initial?.contenu ?? "",
    couleur: note?.couleur && estCouleurValide(note.couleur) ? note.couleur : null,
    tagIds: note?.tags.map((t) => t.id) ?? initial?.tagIds ?? [],
    nouveauxTags: initial?.nouveauxTags.join(", ") ?? "",
    items: initial?.items ?? [],
    nouvelItem: "",
  };
}

function departDe(note: NoteAvecRelations | undefined): DepartNote | null {
  if (!note) return null;
  return { titre: note.titre, contenu: note.contenu, couleur: note.couleur, tagIds: note.tags.map((t) => t.id) };
}

export function NoteForm({
  note,
  tags,
  onDone,
  initial,
}: {
  note?: NoteAvecRelations;
  tags: Tables<"tags">[];
  onDone?: () => void;
  initial?: NoteInitiale;
}) {
  // Ids uniques par instance (T11) : formulaire rendu en ajout et en édition.
  const uid = useId();
  const queryClient = useQueryClient();
  const formRef = useRef<HTMLFormElement>(null);
  const noteId = note?.id;
  const avecBrouillon = !initial;

  // Saisie laissée en plan (fond de la feuille touché, Retour, app fermée par le
  // téléphone) : reprise à la réouverture. Jamais par-dessus un contenu proposé.
  const [repris, setRepris] = useState(() => (avecBrouillon ? lireBrouillon(noteId) : null));
  const [vierge] = useState(() => saisieDeDepart(note, initial));
  const [saisie, setSaisie] = useState<SaisieNote>(() => repris?.saisie ?? vierge);
  const { type, couleur, tagIds, contenu } = saisie;
  const changer = (champs: Partial<SaisieNote>) => setSaisie((actuelle) => ({ ...actuelle, ...champs }));

  // Note telle qu'affichée à l'ouverture, renvoyée au serveur pour qu'il n'écrase
  // pas une modification faite ailleurs entre-temps (`fusionnerAvecServeur`).
  const [depart, setDepart] = useState<DepartNote | null>(() => repris?.depart ?? departDe(note));

  useEffect(() => {
    if (!avecBrouillon) return;
    if (aGarder(saisie, vierge, noteId !== undefined)) ecrireBrouillon(noteId, { saisie, depart });
    else oublierBrouillon(noteId);
  }, [avecBrouillon, saisie, depart, vierge, noteId]);

  // La feuille peut être fermée pendant l'envoi : l'échec s'annonce alors par un toast.
  const monteRef = useRef(true);
  useEffect(() => {
    monteRef.current = true;
    return () => {
      monteRef.current = false;
    };
  }, []);

  // Aucune exception ne remonte : la page d'erreur effacerait la saisie.
  const { state, pending, onSubmit } = useFormulaireAction<NoteFormState>(async (precedent, formData) => {
    let resultat: NoteFormState;
    try {
      // Hors ligne annoncé par le système : inutile d'attendre l'échec de l'envoi.
      resultat =
        navigator.onLine === false
          ? { error: ERREUR_RESEAU }
          : await (noteId ? updateNote : createNote)(precedent, formData);
    } catch (err) {
      resultat = { error: isNetworkError(err) ? ERREUR_RESEAU : "La note n'a pas pu être enregistrée. Réessaie." };
    }
    if (!resultat.error) {
      if (avecBrouillon) oublierBrouillon(noteId);
      void queryClient.invalidateQueries({ queryKey: queryKeys.notes });
      void queryClient.invalidateQueries({ queryKey: queryKeys.tags });
    } else if (!monteRef.current) {
      showErrorToast(resultat.error);
    }
    return resultat;
  }, initialState);

  const prevPending = useRef(pending);
  useEffect(() => {
    if (prevPending.current && !pending && !state.error) {
      onDone?.();
    }
    prevPending.current = pending;
  }, [pending, state.error, onDone]);

  function abandonnerBrouillon() {
    setRepris(null);
    setSaisie(vierge);
    setDepart(departDe(note));
    // Le bouton touché disparaît : le focus reste dans le formulaire.
    formRef.current?.focus();
  }

  // Conflit : la version choisie devient le nouveau point de départ.
  const [conflitTraite, setConflitTraite] = useState<NoteFormState["conflit"]>();
  const conflit = state.conflit !== conflitTraite ? state.conflit : undefined;
  function resoudreConflit(garder: "mienne" | "autre") {
    if (!conflit) return;
    const autre = { titre: conflit.titre, contenu: conflit.contenu };
    // `flushSync` : les champs cachés doivent porter le nouveau départ avant l'envoi.
    flushSync(() => {
      setDepart((d) => d && { ...d, ...autre });
      if (garder === "autre") changer(autre);
      setConflitTraite(conflit);
    });
    if (garder === "mienne") formRef.current?.requestSubmit();
    else formRef.current?.focus();
  }

  function toggleTag(id: string) {
    changer({ tagIds: tagIds.includes(id) ? tagIds.filter((t) => t !== id) : [...tagIds, id] });
  }

  const setNouvelItem: SetTexte = (valeur) =>
    setSaisie((s) => ({ ...s, nouvelItem: typeof valeur === "function" ? valeur(s.nouvelItem) : valeur }));

  const limiteAtteinte = contenu.length >= LONGUEURS_NOTE.contenu;

  return (
    <form ref={formRef} tabIndex={-1} onSubmit={onSubmit} className="flex flex-col gap-3 outline-none">
      {note && <input type="hidden" name="id" value={note.id} />}
      {depart && (
        <>
          <input type="hidden" name="depart_titre" value={depart.titre} />
          <input type="hidden" name="depart_contenu" value={depart.contenu} />
          <input type="hidden" name="depart_couleur" value={depart.couleur ?? ""} />
          {depart.tagIds.map((id) => (
            <input key={id} type="hidden" name="depart_tag_ids" value={id} />
          ))}
        </>
      )}
      <input type="hidden" name="type" value={type} />
      <input type="hidden" name="couleur" value={couleur ?? ""} />
      {tagIds.map((id) => (
        <input key={id} type="hidden" name="tag_ids" value={id} />
      ))}

      {repris && (
        <div className="flex flex-wrap items-center justify-between gap-x-3 rounded-2xl bg-surface-alt px-3.5 py-1">
          <p role="status" className="text-small text-ink-2">
            Brouillon non enregistré, repris ici.
          </p>
          <button type="button" onClick={abandonnerBrouillon} className={textButton}>
            {note ? "Revenir à la note" : "Effacer"}
          </button>
        </div>
      )}

      {!note && (
        <SegmentedControl
          ariaLabel="Type de note"
          taille="sm"
          options={[
            { value: "texte", label: "Texte" },
            { value: "checklist", label: "Checklist" },
          ]}
          value={type}
          onChange={(valeur) => changer({ type: valeur })}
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
          value={saisie.titre}
          onChange={(e) => changer({ titre: e.target.value })}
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
            required
            maxLength={LONGUEURS_NOTE.contenu}
            rows={note ? 12 : 5}
            value={contenu}
            onChange={(e) => changer({ contenu: e.target.value })}
            aria-describedby={limiteAtteinte ? `${uid}-limite` : undefined}
            className={input}
          />
          {/* Un texte collé trop long est coupé par le champ sans un mot. */}
          {limiteAtteinte && (
            <p id={`${uid}-limite`} role="status" className="text-small text-ink-2">
              Limite de {LONGUEURS_NOTE.contenu.toLocaleString("fr-FR")} caractères atteinte : la suite n&apos;est pas
              gardée.
            </p>
          )}
        </div>
      ) : (
        <div role="group" aria-labelledby={`${uid}-items`} className="flex flex-col gap-1">
          <span id={`${uid}-items`} className={labelClass}>
            Items
          </span>
          {note ? (
            <>
              <p className="text-small text-ink-2">Chaque item s&apos;enregistre tout de suite.</p>
              <NoteItemsEditor
                noteId={note.id}
                items={note.items}
                nouvelItem={saisie.nouvelItem}
                setNouvelItem={setNouvelItem}
              />
              <input type="hidden" name="nouvel_item" value={saisie.nouvelItem} />
              <input type="hidden" name="contenu" value={contenu} />
            </>
          ) : (
            <NoteItemsDraft
              items={saisie.items}
              onChange={(items) => changer({ items })}
              nouvelItem={saisie.nouvelItem}
              setNouvelItem={setNouvelItem}
            />
          )}
        </div>
      )}

      <div role="group" aria-labelledby={`${uid}-couleur`} className="flex flex-col gap-1">
        <span id={`${uid}-couleur`} className={labelClass}>
          Couleur
        </span>
        <div className="flex flex-wrap gap-2">
          <button
            type="button"
            onClick={() => changer({ couleur: null })}
            aria-label="Aucune couleur"
            aria-pressed={couleur === null}
            className={`${PASTILLE_COULEUR} border-control-border bg-surface ${couleur === null ? PASTILLE_CHOISIE : ""}`}
          />
          {NOTE_PALETTE.map((c) => (
            <button
              key={c.cle}
              type="button"
              onClick={() => changer({ couleur: c.cle })}
              aria-label={c.label}
              aria-pressed={couleur === c.cle}
              className={`${PASTILLE_COULEUR} border-line ${couleur === c.cle ? PASTILLE_CHOISIE : ""}`}
              style={{ backgroundColor: `var(--note-${c.cle})` }}
            />
          ))}
        </div>
      </div>

      {tags.length > 0 && (
        <div role="group" aria-labelledby={`${uid}-tags`} className="flex flex-col gap-1">
          <span id={`${uid}-tags`} className={labelClass}>
            Tags
          </span>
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
          value={saisie.nouveauxTags}
          onChange={(e) => changer({ nouveauxTags: e.target.value })}
          placeholder="perso, idées"
          className={input}
        />
      </div>

      {state.error && (!state.conflit || conflit) && (
        <p className={errorText} role="alert">
          {state.error}
        </p>
      )}
      {conflit && (
        <div className="flex flex-col gap-2">
          <details className="rounded-2xl border border-line px-3.5">
            <summary className="min-h-11 cursor-pointer rounded-md py-3 text-label font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal">
              Voir l&apos;autre version
            </summary>
            <p className="break-words pb-1 text-label font-semibold text-ink">{titreNote(conflit)}</p>
            <p className="max-h-52 overflow-y-auto whitespace-pre-wrap break-words pb-3 text-label text-ink-2">
              {conflit.contenu}
            </p>
          </details>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => resoudreConflit("mienne")}
              className={`${secondaryButton} flex-1`}
            >
              Garder la mienne
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => resoudreConflit("autre")}
              className={`${secondaryButton} flex-1`}
            >
              Prendre l&apos;autre
            </button>
          </div>
        </div>
      )}

      <button type="submit" disabled={pending} aria-busy={pending} className={primaryButton}>
        {pending ? "Enregistrement…" : note ? "Enregistrer" : "Ajouter"}
      </button>
    </form>
  );
}
