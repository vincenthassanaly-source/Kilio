"use client";

import { useId, useRef, useState, useTransition } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { modifierNotion, supprimerNotion } from "@/app/actions/pharmacie";
import { Modal } from "@/components/Modal";
import { useBackClose } from "@/hooks/useBackClose";
import { runAction } from "@/lib/actions/runAction";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { showToast } from "@/components/toast/toast-store";
import { queryKeys } from "@/lib/query/keys";
import { dangerButton, errorText, input, label, primaryButton } from "@/lib/ui";
import {
  appliquerNiveau,
  contientAutreCouleur,
  contientNiveau,
  META_NIVEAU,
  NIVEAUX_AUTRES,
  NIVEAUX_FIXES,
  type Niveau,
} from "@/lib/pharmacie/contenu";
import { pluriel } from "@/lib/pharmacie/format";
import type { PharmaNotion } from "@/lib/pharmacie/types";
import { ContenuColore, IconeNiveau } from "../../ContenuColore";
import { SaisieReprise } from "../../SaisieReprise";
import { useRendreFocus } from "../../useRendreFocus";
import { useSaisieGardee } from "../../useSaisieGardee";

// Cible tactile de 44 px (min-h-11), anneau de focus au clavier comme les autres boutons.
const boutonNiveau =
  "flex min-h-11 items-center gap-1.5 rounded-xl border border-line bg-surface px-2.5 text-small font-semibold text-ink transition-[background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-surface-alt active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";

// Correction rapide d'une notion (l'original dicté n'est pas conservé : c'est
// le seul filet si une reformulation est ratée). L'ajout, lui, passe par le chat.
export function NotionEditeur({
  notion,
  nbCartes,
  onClose,
}: {
  notion: PharmaNotion;
  nbCartes: number;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const garde = useSaisieGardee(`notion-${notion.id}`, { titre: notion.titre, contenu: notion.contenu, tags: notion.tags.join(", ") });
  const [titre, setTitre] = useState(garde.initiale.titre);
  const [contenu, setContenu] = useState(garde.initiale.contenu);
  const [tags, setTags] = useState(garde.initiale.tags);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, startTransition] = useTransition();
  const idContenu = useId();
  const idAutres = useId();
  // Les couleurs de catégorie restent repliées, sauf si la notion en utilise déjà.
  const [autresOuvertes, setAutresOuvertes] = useState(() => contientAutreCouleur(garde.initiale.contenu));
  const zoneRef = useRef<HTMLTextAreaElement>(null);
  const enregistrerRef = useRef<HTMLButtonElement>(null);

  function fermer() {
    garde.quitter({ titre, contenu, tags }, enCours);
    onClose();
  }

  function repartirDeLaFiche() {
    setTitre(garde.depart.titre);
    setContenu(garde.depart.contenu);
    setTags(garde.depart.tags);
    garde.repartir();
  }

  useBackClose(true, fermer);
  useRendreFocus(enCours, enregistrerRef);

  // Colore la ligne du curseur (ou toutes les lignes de la sélection) sans
  // que l'utilisateur ait à taper la syntaxe `[couleur]` à la main.
  function colorer(niveau: Niveau | null) {
    const zone = zoneRef.current;
    if (!zone) return;
    const edition = appliquerNiveau(contenu, zone.selectionStart, zone.selectionEnd, niveau);
    setContenu(edition.texte);
    requestAnimationFrame(() => {
      zone.focus();
      zone.setSelectionRange(edition.debut, edition.fin);
    });
  }

  function boutonCouleur(niveau: Niveau) {
    const libelle = META_NIVEAU[niveau].libelle;
    return (
      <button
        key={niveau}
        type="button"
        // Garde la sélection du champ pendant le tap sur le bouton.
        onMouseDown={(e) => e.preventDefault()}
        onClick={() => colorer(niveau)}
        aria-label={`Colorer en ${niveau}${libelle.toLowerCase() === niveau ? "" : ` (${libelle.toLowerCase()})`}`}
        className={boutonNiveau}
      >
        <IconeNiveau niveau={niveau} taille={14} />
        {libelle}
      </button>
    );
  }

  function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    setErreur(null);
    startTransition(async () => {
      const resultat = await runAction(
        () =>
          modifierNotion(notion.id, {
            titre,
            contenu,
            tags: tags.split(","),
          }),
        { silencieux: true, onError: setErreur }
      );
      if (!resultat.ok) return garde.signalerEchec(resultat.error);
      garde.oublier();
      await queryClient.invalidateQueries({ queryKey: queryKeys.pharmacie });
      showToast("Notion enregistrée");
      if (!garde.estFermee()) onClose();
    });
  }

  // Suppression différée : la notion disparaît tout de suite du chapitre (la
  // fenêtre se ferme), « Annuler » la ramène pendant le délai du toast. Ses cartes
  // de révision partent avec elle à l'expiration du délai ; annuler = rien n'a changé.
  function supprimer() {
    garde.oublier();
    supprimerAvecAnnulation({
      texte: `Notion « ${notion.titre} » supprimée${nbCartes > 0 ? ` avec ${pluriel(nbCartes, "carte")} de révision` : ""}`,
      ariaLabel: `Annuler la suppression de la notion « ${notion.titre} »`,
      masque: { type: "pharma-notion", id: notion.id },
      masquer: onClose,
      supprimer: () => supprimerNotion(notion.id),
      erreur: `Impossible de supprimer la notion « ${notion.titre} ». Réessaie.`,
      onSupprime: () => void queryClient.invalidateQueries({ queryKey: queryKeys.pharmacie }),
    });
  }

  return (
    <>
      <Modal title="Modifier la notion" onClose={fermer}>
        <form onSubmit={enregistrer} className="flex flex-col gap-3.5">
          {garde.reprise && <SaisieReprise libelle="Repartir de la notion" onRepartir={repartirDeLaFiche} />}
          <label className="flex flex-col gap-1.5">
            <span className={label}>Titre</span>
            <input value={titre} onChange={(e) => setTitre(e.target.value)} className={input} required maxLength={200} />
          </label>
          <div className="flex flex-col gap-1.5">
            <label htmlFor={idContenu} className={label}>
              Contenu
            </label>
            <div role="group" aria-label="Colorer la ligne" className="flex flex-col gap-1.5">
              <div className="flex flex-wrap gap-1.5">
                {NIVEAUX_FIXES.map(boutonCouleur)}
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => colorer(null)}
                  className={`${boutonNiveau} text-ink-2`}
                >
                  Sans couleur
                </button>
                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => setAutresOuvertes((o) => !o)}
                  aria-expanded={autresOuvertes}
                  aria-controls={idAutres}
                  className={`${boutonNiveau} text-ink-2`}
                >
                  Autres couleurs
                  <svg
                    width="14"
                    height="14"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                    className={`transition-transform duration-150 ${autresOuvertes ? "rotate-180" : ""}`}
                  >
                    <path d="m6 9 6 6 6-6" />
                  </svg>
                </button>
              </div>
              {autresOuvertes && (
                <div id={idAutres} className="flex flex-wrap gap-1.5">
                  {NIVEAUX_AUTRES.map(boutonCouleur)}
                </div>
              )}
            </div>
            <p className="text-caption text-ink-3">La couleur s&apos;applique à la ligne du curseur ou aux lignes sélectionnées.</p>
            <textarea
              id={idContenu}
              ref={zoneRef}
              value={contenu}
              onChange={(e) => setContenu(e.target.value)}
              rows={6}
              className={`${input} resize-y leading-[1.5]`}
              required
            />
          </div>
          {contientNiveau(contenu) && (
            <div className="flex flex-col gap-1.5">
              <span className={label}>Aperçu</span>
              <div className="rounded-2xl border border-line bg-surface-alt p-3">
                <ContenuColore contenu={contenu} />
              </div>
            </div>
          )}
          <label className="flex flex-col gap-1.5">
            <span className={label}>Tags (séparés par des virgules)</span>
            <input value={tags} onChange={(e) => setTags(e.target.value)} className={input} />
          </label>
          {erreur && (
            <p role="alert" className={errorText}>
              {erreur}
            </p>
          )}
          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={supprimer}
              disabled={enCours}
              className={`${dangerButton} hover:bg-surface-alt disabled:hover:bg-transparent disabled:active:scale-100`}
            >
              Supprimer
            </button>
            <button ref={enregistrerRef} type="submit" disabled={enCours} aria-busy={enCours} className={`${primaryButton} min-h-11 disabled:active:scale-100`}>
              {enCours ? "Enregistrement…" : "Enregistrer"}
            </button>
          </div>
        </form>
      </Modal>
    </>
  );
}
