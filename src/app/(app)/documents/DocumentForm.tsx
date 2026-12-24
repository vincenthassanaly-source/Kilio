"use client";

import { useId, useActionState, useEffect, useMemo, useRef, useState, startTransition } from "react";
import Image from "next/image";
import {
  createDocument,
  deleteDocumentFichier,
  updateDocument,
  type DocumentAvecFichiers,
  type DocumentFormState,
} from "@/app/actions/documents";
import { SegmentedControl } from "@/components/SegmentedControl";
import { showErrorToast, showToast } from "@/components/toast/toast-store";
import { useMasques } from "@/lib/actions/elementsMasques";
import { creerIdsEnvoi } from "@/lib/documents/idsEnvoi";
import type { Tables } from "@/lib/supabase/types";
import { errorText, input, label as labelClass, primaryButton } from "@/lib/ui";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { MESSAGE_HORS_LIGNE, estErreurReseau } from "@/lib/actions/runAction";
import { estPdf, genererApercuPdf } from "@/lib/pdf/apercuPdf";
import { ErreurLectureFichier, TAILLE_MAX_REQUETE_OCTETS, compresserFormData, formatTaille } from "@/lib/images/compression";

const initialState: DocumentFormState = { error: null };

// Ajoute au FormData l'aperçu (1re page, JPEG) de chaque PDF, sous les noms
// lus par fichiersRecus (actions/documents.ts) : `apercu:fichier_recto|verso`, et
// `apercu:fichiers:<n>` pour le n-ième fichier non vide de « fichiers ». Un
// rendu impossible n'ajoute rien : le PDF part quand même, avec son icône.
async function ajouterApercusPdf(formData: FormData) {
  async function ajouter(fichier: File, nom: string) {
    if (!(await estPdf(fichier))) return;
    const apercu = await genererApercuPdf(fichier);
    if (apercu) formData.append(nom, apercu, "apercu.jpg");
  }
  for (const champ of ["fichier_recto", "fichier_verso"]) {
    const fichier = formData.get(champ);
    if (fichier instanceof File && fichier.size > 0) await ajouter(fichier, `apercu:${champ}`);
  }
  const fichiers = formData.getAll("fichiers").filter((f): f is File => f instanceof File && f.size > 0);
  for (const [index, fichier] of fichiers.entries()) await ajouter(fichier, `apercu:fichiers:${index}`);
}

// Case « ajouter un fichier » (pointillés) : retour au survol et au tap comme
// les autres cibles, anneau porté par l'input caché (peer) au clavier.
const AJOUT_FICHIER =
  "flex cursor-pointer items-center justify-center rounded-2xl border-[1.5px] border-dashed border-control-border text-ink-2 transition-[color,background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-surface-alt hover:text-ink active:scale-[0.97] peer-focus-visible:ring-2 peer-focus-visible:ring-kcal peer-focus-visible:ring-offset-2";

function FichierIcon() {
  return (
    <svg aria-hidden="true" width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <rect x="3" y="4.5" width="18" height="15" rx="2.5" />
      <circle cx="8.5" cy="9.5" r="1.6" />
      <path d="M3.8 16.5l5-5a1.8 1.8 0 0 1 2.5 0l3.4 3.4M14.5 12.7l1.4-1.4a1.8 1.8 0 0 1 2.5 0l2.4 2.4" />
    </svg>
  );
}

function PdfIcon() {
  return (
    <svg aria-hidden="true" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M6 3.5h9l3 3V19a1.5 1.5 0 0 1-1.5 1.5h-10.5A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5z" />
      <path d="M9 13h6M9 16.5h4" />
    </svg>
  );
}

function FichierThumb({
  src,
  estImage,
  onRemove,
  removeLabel,
  disabled,
}: {
  src: string;
  estImage: boolean;
  onRemove: () => void;
  removeLabel: string;
  disabled?: boolean;
}) {
  return (
    <div className="relative h-14 w-14 shrink-0">
      {estImage ? (
        <Image
          src={src}
          alt=""
          width={56}
          height={56}
          className="h-14 w-14 rounded-2xl border border-line object-cover"
        />
      ) : (
        <div className="flex h-14 w-14 items-center justify-center rounded-2xl border border-line bg-surface-alt text-ink-2">
          <PdfIcon />
        </div>
      )}
      <button
        type="button"
        disabled={disabled}
        onClick={onRemove}
        aria-label={removeLabel}
        // Zone de tap de 44 px centrée sur la pastille visible de 20 px.
        className="group absolute -right-3.5 -top-3.5 flex h-11 w-11 items-center justify-center rounded-full disabled:opacity-60 focus-visible:outline-none"
      >
        <span className="flex h-5 w-5 items-center justify-center rounded-full bg-alert text-on-accent transition-transform duration-150 ease-[var(--ease-out)] group-active:scale-[0.9] group-focus-visible:ring-2 group-focus-visible:ring-kcal group-focus-visible:ring-offset-2">
          {/* Croix dessinée plutôt que le glyphe « × », décentré selon la police. */}
          <svg width="10" height="10" viewBox="0 0 10 10" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" aria-hidden="true">
            <path d="M2.5 2.5l5 5M7.5 2.5l-5 5" />
          </svg>
        </span>
      </button>
    </div>
  );
}

// Un emplacement de fichier dédié (Recto ou Verso), pour le mode
// « Recto / verso ». L'input file reste toujours monté (avec son `name`)
// pour faire partie du FormData soumis, seul son affichage change selon
// qu'un fichier existant, une sélection locale en attente, ou rien n'est
// présent.
function RectoVersoSlot({
  label,
  name,
  existing,
  inactif,
  onRemoveExisting,
}: {
  label: string;
  name: "fichier_recto" | "fichier_verso";
  existing: Tables<"document_fichiers"> | null;
  /** Mode « Document » affiché : la sélection est gardée mais n'est pas envoyée. */
  inactif: boolean;
  onRemoveExisting: () => void;
}) {
  // Id unique par instance : Next garde l'écran quitté dans la page, avec son
  // formulaire. Un id fixe pouvait envoyer la photo dans le formulaire caché.
  const id = useId();
  const inputRef = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const preview = useMemo(() => (file ? URL.createObjectURL(file) : null), [file]);

  useEffect(() => {
    return () => {
      if (preview) URL.revokeObjectURL(preview);
    };
  }, [preview]);

  function removeSelection() {
    setFile(null);
    if (!inputRef.current) return;
    inputRef.current.value = "";
    // La croix disparaît avec la vignette : le focus revient au champ.
    inputRef.current.focus();
  }

  return (
    <div className="flex flex-col items-center gap-1">
      <input
        ref={inputRef}
        type="file"
        id={id}
        name={name}
        accept="image/*,application/pdf"
        aria-label={`Ajouter le ${label.toLowerCase()}`}
        // Emplacement déjà occupé : rien à choisir ni à envoyer. Sans cela, annuler
        // la suppression du recto après en avoir choisi un autre en envoyait deux.
        disabled={inactif || existing !== null}
        // Une photo est choisie : seule la croix de la vignette est utile au clavier.
        tabIndex={file ? -1 : undefined}
        className="peer sr-only"
        onChange={(e) => setFile(e.target.files?.[0] ?? null)}
      />
      {existing ? (
        <FichierThumb
          src={existing.url}
          estImage={existing.fichier_type === "image"}
          onRemove={onRemoveExisting}
          removeLabel={`Supprimer le ${label.toLowerCase()}`}
        />
      ) : file && preview ? (
        <FichierThumb
          src={preview}
          estImage={file.type.startsWith("image/")}
          onRemove={removeSelection}
          removeLabel={`Retirer le ${label.toLowerCase()}`}
        />
      ) : (
        <label
          htmlFor={id}
          className={`${AJOUT_FICHIER} h-14 w-14`}
        >
          <FichierIcon />
        </label>
      )}
      <span className="text-xs text-ink-3">{label}</span>
    </div>
  );
}

/** Nom accessible distinct quand plusieurs vignettes se suivent. */
function numeroter(texte: string, index: number, total: number) {
  return total > 1 ? `${texte} (${index + 1} sur ${total})` : texte;
}

type ModeFichiers = "document" | "recto_verso";

export function DocumentForm({
  document,
  categories,
  onDone,
}: {
  document?: DocumentAvecFichiers;
  /** Noms des catégories (table documents_categories). */
  categories: string[];
  onDone?: () => void;
}) {
  // Ids uniques par instance (T11) : formulaire rendu en ajout et en édition.
  const uid = useId();
  const action = document ? updateDocument : createDocument;
  // Photos compressées côté client avant l'envoi (vague 1, point
  // « uploads ») : recto + verso bruts dépassaient le plafond de 4 Mo des
  // Server Actions (requête rejetée, error boundary). Contrat T1 : toute
  // exception devient un message dans le formulaire, la saisie reste.
  const monte = useRef(false);
  useEffect(() => {
    monte.current = true;
    return () => {
      monte.current = false;
    };
  }, []);
  const [idsEnvoi] = useState(() => creerIdsEnvoi());

  async function envoyer(precedent: DocumentFormState, formData: FormData): Promise<DocumentFormState> {
    try {
      idsEnvoi.ajouter(formData);
      const taille = await compresserFormData(formData, ["fichiers", "fichier_recto", "fichier_verso"]);
      if (taille > TAILLE_MAX_REQUETE_OCTETS) {
        return {
          error: `Fichiers trop lourds (${formatTaille(taille)}, maximum ${formatTaille(TAILLE_MAX_REQUETE_OCTETS)} par envoi) : ajoute-les en plusieurs fois, ou réduis la taille des PDF.`,
        };
      }
      await ajouterApercusPdf(formData);
      return await action(precedent, formData);
    } catch (err) {
      console.error("Échec de l'enregistrement du document", err);
      // « Failed to fetch » / « Load failed » surviennent aussi en ligne
      // (requête rejetée ou coupée, souvent à cause du poids des photos) :
      // on n'annonce « hors ligne » que si le navigateur l'est vraiment.
      if (err instanceof ErreurLectureFichier) return { error: err.message };
      const horsLigne = typeof navigator !== "undefined" && navigator.onLine === false;
      // Détail technique ajouté au message : sans accès à la console du
      // téléphone, c'est le seul moyen de connaître la vraie cause.
      const detail = err instanceof Error ? ` (${err.name} : ${err.message})` : "";
      return {
        error: horsLigne
          ? MESSAGE_HORS_LIGNE
          : estErreurReseau(err)
            ? `L'envoi a échoué alors que tu es en ligne : fichiers trop lourds ou connexion instable. Réessaie avec des photos plus légères.${detail}`
            : `L'enregistrement du document a échoué. Réessaie.${detail}`,
      };
    }
  }

  const [state, formAction, pending] = useActionState<DocumentFormState, FormData>(async (precedent, formData) => {
    const resultat = await envoyer(precedent, formData);
    if (!resultat.error) idsEnvoi.renouveler();
    // Formulaire refermé ou écran quitté pendant l'envoi : il continue, et son
    // issue s'annonce en bas de l'écran au lieu de se perdre avec le formulaire.
    if (!monte.current) {
      const nom = String(formData.get("nom") ?? "").trim();
      if (resultat.error) showErrorToast(`« ${nom} » n'a pas été enregistré. ${resultat.error}`);
      else showToast(`« ${nom} » enregistré`);
    }
    return resultat;
  }, initialState);
  const prevPending = useRef(pending);
  const erreurRef = useRef<HTMLParagraphElement>(null);

  // « Document » : plusieurs fichiers libres ; « Recto / verso » : deux
  // emplacements dédiés (carte d'identité…). Présélectionné quand le document a
  // déjà des fichiers recto/verso.
  const [modeFichiers, setModeFichiers] = useState<ModeFichiers>(
    document?.fichiers.some((f) => f.role === "recto" || f.role === "verso") ? "recto_verso" : "document"
  );

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [selectedFiles, setSelectedFiles] = useState<File[]>([]);
  const previews = useMemo(() => selectedFiles.map((file) => URL.createObjectURL(file)), [selectedFiles]);
  // Fichiers en cours de suppression : liste partagée avec la fiche, qui les
  // cache aussi. Un état local les faisait réapparaître en refermant le formulaire.
  const fichiersMasques = useMasques("document-fichier");

  useEffect(() => {
    if (prevPending.current && !pending && !state.error) {
      onDone?.();
    }
    prevPending.current = pending;
  }, [pending, state.error, onDone]);

  // Le message d'erreur apparaît au-dessus du bouton, sous la barre de
  // navigation fixe : on le ramène dans la zone visible.
  useEffect(() => {
    if (state.error) erreurRef.current?.scrollIntoView({
        block: "center",
        behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "auto" : "smooth",
      });
  }, [state]);

  useEffect(() => {
    return () => previews.forEach((url) => URL.revokeObjectURL(url));
  }, [previews]);

  // Un document se photographie page par page : chaque prise AJOUTE à la
  // sélection (le navigateur, lui, remplace le contenu de l'input à chaque
  // choix). Un `change` vide (sélecteur annulé, Chrome vide l'input) ne retire
  // rien. L'input est ensuite réaligné sur la sélection, car le FormData lit
  // l'input, pas l'état.
  function handleFilesChange(e: React.ChangeEvent<HTMLInputElement>) {
    const nouveaux = Array.from(e.target.files ?? []);
    const next = nouveaux.length > 0 ? [...selectedFiles, ...nouveaux] : selectedFiles;
    setSelectedFiles(next);
    const dataTransfer = new DataTransfer();
    next.forEach((file) => dataTransfer.items.add(file));
    e.target.files = dataTransfer.files;
  }

  function removeSelectedFile(index: number) {
    const next = selectedFiles.filter((_, i) => i !== index);
    setSelectedFiles(next);
    // Reconstruit le FileList de l'input à partir du tableau filtré : un
    // FileList n'est pas modifiable directement, DataTransfer est le
    // mécanisme standard pour repasser une sélection modifiée à l'input.
    const dataTransfer = new DataTransfer();
    next.forEach((file) => dataTransfer.items.add(file));
    if (!fileInputRef.current) return;
    fileInputRef.current.files = dataTransfer.files;
    fileInputRef.current.focus();
  }

  // Suppression d'un fichier existant : masqué tout de suite, toast
  // « Annuler », retrait du Storage seulement à l'expiration du délai
  // (constat T2 : le × supprimait définitivement en un tap). Contrat T1 :
  // un échec réaffiche le fichier avec un toast, jamais error.tsx.
  function removeExistingFichier(fichier: Tables<"document_fichiers">) {
    const libelle = fichier.role === "recto" ? "Recto" : fichier.role === "verso" ? "Verso" : "Fichier";
    supprimerAvecAnnulation({
      texte: `${libelle} supprimé`,
      ariaLabel: `Annuler la suppression du ${libelle.toLowerCase()}`,
      masque: { type: "document-fichier", id: fichier.id },
      supprimer: () => deleteDocumentFichier(fichier.id),
      erreur: `Impossible de supprimer le ${libelle.toLowerCase()}. Réessaie.`,
    });
  }

  const fichiersVisibles = (document?.fichiers ?? []).filter((f) => !fichiersMasques.has(f.id));
  const existingRecto = fichiersVisibles.find((f) => f.role === "recto") ?? null;
  const existingVerso = fichiersVisibles.find((f) => f.role === "verso") ?? null;
  // Fichiers sans emplacement dans un document passé en mode recto/verso (sans
  // rôle, ou second recto) : gardés visibles, donc supprimables.
  const existingHorsRectoVerso = fichiersVisibles.filter((f) => f !== existingRecto && f !== existingVerso);
  const rectoVersoActif = modeFichiers === "recto_verso";

  const aucunFichier =
    !document && fichiersVisibles.length === 0 && selectedFiles.length === 0 && !existingRecto && !existingVerso;

  return (
    <form
      // Pas de `action={formAction}` : React 19 remet à zéro un formulaire à
      // action après CHAQUE soumission, erreur comprise, ce qui effaçait la
      // saisie et les fichiers après un échec. Le `onSubmit` conserve les
      // champs ; la validation native (`required`) s'applique toujours.
      onSubmit={(e) => {
        e.preventDefault();
        const formData = new FormData(e.currentTarget);
        startTransition(() => formAction(formData));
      }}
      className="flex flex-col gap-3"
    >
      {document && <input type="hidden" name="id" value={document.id} />}

      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-nom`} className={labelClass}>
          Nom
        </label>
        <input id={`${uid}-nom`} name="nom" required maxLength={200} defaultValue={document?.nom} className={input} />
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-categorie`} className={labelClass}>
          Catégorie (optionnel)
        </label>
        <select id={`${uid}-categorie`} name="categorie" defaultValue={document?.categorie ?? ""} className={input}>
          <option value="">Sans catégorie</option>
          {/* Catégorie actuelle d'abord si elle a disparu de la liste (fusion
              dans un autre onglet) : l'enregistrer ne la perd pas en silence. */}
          {(document?.categorie && !categories.includes(document.categorie)
            ? [document.categorie, ...categories]
            : categories
          ).map((c) => (
            <option key={c} value={c}>
              {c}
            </option>
          ))}
        </select>
      </div>

      <div className="flex flex-col gap-1.5">
        <span className={labelClass}>Type de fichiers</span>
        <SegmentedControl<ModeFichiers>
          ariaLabel="Type de fichiers"
          value={modeFichiers}
          onChange={setModeFichiers}
          options={[
            { value: "document", label: "Document" },
            { value: "recto_verso", label: "Recto / verso" },
          ]}
        />
      </div>

      {/* Les deux modes restent montés, l'autre étant caché et désactivé (donc ni
          validé ni envoyé) : revenir en arrière retrouve les photos déjà choisies. */}
      <div className={rectoVersoActif ? "flex flex-col gap-1" : "hidden"}>
        <span className={labelClass}>Recto / verso</span>
        <div className="flex flex-wrap items-start gap-4">
          <RectoVersoSlot
            label="Recto"
            name="fichier_recto"
            existing={existingRecto}
            inactif={!rectoVersoActif}
            onRemoveExisting={() => removeExistingFichier(existingRecto!)}
          />
          <RectoVersoSlot
            label="Verso"
            name="fichier_verso"
            existing={existingVerso}
            inactif={!rectoVersoActif}
            onRemoveExisting={() => removeExistingFichier(existingVerso!)}
          />
        </div>
        {existingHorsRectoVerso.length > 0 && (
          <div className="mt-1 flex flex-wrap items-center gap-2">
            {existingHorsRectoVerso.map((fichier, index) => (
              <FichierThumb
                key={fichier.id}
                src={fichier.url}
                estImage={fichier.fichier_type === "image"}
                onRemove={() => removeExistingFichier(fichier)}
                removeLabel={numeroter("Supprimer ce fichier", index, existingHorsRectoVerso.length)}
              />
            ))}
          </div>
        )}
      </div>

      <div className={rectoVersoActif ? "hidden" : "flex flex-col gap-1"}>
        <span className={labelClass}>
          Fichiers (photos ou PDF)
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            id={`${uid}-document-fichiers`}
            name="fichiers"
            accept="image/*,application/pdf"
            multiple
            aria-label="Ajouter des fichiers"
            disabled={rectoVersoActif}
            required={aucunFichier}
            className="peer sr-only"
            onChange={handleFilesChange}
          />
          <label
            htmlFor={`${uid}-document-fichiers`}
            className={`${AJOUT_FICHIER} h-14 w-14 shrink-0`}
          >
            <FichierIcon />
          </label>

          {fichiersVisibles.map((fichier, index) => (
            <FichierThumb
              key={fichier.id}
              src={fichier.url}
              estImage={fichier.fichier_type === "image"}
              onRemove={() => removeExistingFichier(fichier)}
              removeLabel={numeroter("Supprimer ce fichier", index, fichiersVisibles.length)}
            />
          ))}

          {selectedFiles.map(
            (file, index) =>
              previews[index] && (
                <FichierThumb
                  key={`${file.name}-${index}`}
                  src={previews[index]}
                  estImage={file.type.startsWith("image/")}
                  onRemove={() => removeSelectedFile(index)}
                  removeLabel={numeroter("Retirer ce fichier de la sélection", index, selectedFiles.length)}
                />
              )
          )}
        </div>
      </div>

      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-notes`} className={labelClass}>
          Notes (optionnel)
        </label>
        <textarea id={`${uid}-notes`} name="notes" maxLength={10_000} rows={3} defaultValue={document?.notes ?? ""} className={input} />
      </div>

      {state.error && (
        <p ref={erreurRef} className={errorText} role="alert">
          {state.error}
        </p>
      )}

      <button type="submit" disabled={pending} aria-busy={pending} className={primaryButton}>
        {pending ? "Enregistrement…" : document ? "Enregistrer" : "Ajouter le document"}
      </button>
    </form>
  );
}
