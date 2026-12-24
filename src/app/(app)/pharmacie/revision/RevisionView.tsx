"use client";

import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { noterCarte } from "@/app/actions/pharmacie";
import { TransitionLink } from "@/components/TransitionLink";
import { dismissToast, showActionToast, showErrorToast } from "@/components/toast/toast-store";
import { useMasques } from "@/lib/actions/elementsMasques";
import { estPannePassagere } from "@/lib/network";
import { deposerAvantDepart, enqueueAction } from "@/lib/offline/queue";
import { card, linkButton, primaryButton, screenTitle, secondaryButton } from "@/lib/ui";
import { queryKeys } from "@/lib/query/keys";
import { formaterDelai, pluriel } from "@/lib/pharmacie/format";
import { oublierNote, retenirNote } from "@/lib/pharmacie/notesLocales";
import { etatSm2, noterEnTete, seanceInitiale, type EtatSeance } from "@/lib/pharmacie/seanceRevision";
import { cartesARevoir } from "@/lib/pharmacie/selecteurs";
import { NOTES_REVISION, prochainEtatCarte, type NoteRevision } from "@/lib/pharmacie/srs";
import { modifierSnapshot } from "@/lib/pharmacie/useSnapshotPharmacie";
import type { PharmaNotion, PharmaSnapshot } from "@/lib/pharmacie/types";
import { AvecSnapshot } from "../EtatSnapshot";
import { ContenuColore } from "../ContenuColore";
import { NotionEditeur } from "../[matiereId]/[chapitreId]/NotionEditeur";
import { BackLink } from "@/components/BackLink";

// Taille d'une séance : assez pour être utile, assez court pour se faire en
// pause. Les cartes « À revoir » repassent en fin de séance.
const TAILLE_SEANCE = 20;

// Délai pendant lequel « Annuler » reste possible : la note n'est envoyée au
// serveur qu'à son expiration (ou dès la carte suivante, ou en quittant
// l'écran). Rien à défaire côté serveur, en ligne comme hors ligne.
const DELAI_ANNULATION_MS = 6000;

// « Voir la réponse » et les notes occupent la même place : le second tap d'un
// double tap tombait sur une note (ou révélait la carte suivante). On l'ignore.
const DELAI_DOUBLE_TAP_MS = 350;

const LIBELLES: Record<NoteRevision, string> = {
  "a-revoir": "À revoir",
  difficile: "Difficile",
  bien: "Bien",
  facile: "Facile",
};

// « À revoir » se distingue de Difficile et Facile : la carte revient dans la séance.
// Survol : un cran plus teinté (rouge pour « À revoir », `surface-alt` pour les secondaires).
const boutonARevoir =
  "rounded-2xl border border-alert/40 bg-[color-mix(in_oklch,var(--accent-alert)_8%,var(--surface))] font-semibold text-alert transition-[color,background-color,border-color,opacity,transform] hover:bg-[color-mix(in_oklch,var(--accent-alert)_14%,var(--surface))] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";

function classeBouton(note: NoteRevision): string {
  if (note === "bien") return primaryButton;
  if (note === "a-revoir") return boutonARevoir;
  return `${secondaryButton} hover:bg-surface-alt`;
}

function classeDelai(note: NoteRevision): string {
  if (note === "bien") return "opacity-80";
  if (note === "a-revoir") return "text-alert";
  return "text-ink-2";
}

export function RevisionView() {
  return (
    <div className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <BackLink href="/pharmacie">Pharmacie</BackLink>
        <h1 className={screenTitle}>Révision</h1>
      </div>
      <AvecSnapshot>{(snapshot) => <Seance snapshot={snapshot} />}</AvecSnapshot>
    </div>
  );
}

type NoteEnAttente = {
  carteId: string;
  note: NoteRevision;
  quand: string;
  timer: ReturnType<typeof setTimeout>;
  toastId: number;
};

const mettreEnFile = (p: { carteId: string; note: NoteRevision; quand: string }) =>
  enqueueAction("pharmacie", "noterCarte", [p.carteId, p.note, p.quand]);

function cartesDeSeance(cartes: PharmaSnapshot["cartes"]): string[] {
  return cartes.slice(0, TAILLE_SEANCE).map((c) => c.id);
}

function Seance({ snapshot }: { snapshot: PharmaSnapshot }) {
  const queryClient = useQueryClient();
  // File figée au montage : noter une carte modifie l'instantané (et donc la
  // liste « à réviser ») sans réordonner la séance en cours.
  const [etat, setEtat] = useState<EtatSeance>(() =>
    seanceInitiale(cartesDeSeance(cartesARevoir(snapshot.cartes, new Date())))
  );
  // Carte dont la réponse est affichée : si elle disparaît, la suivante arrive cachée.
  const [reveleeId, setReveleeId] = useState<string | null>(null);
  const [enEdition, setEnEdition] = useState<PharmaNotion | null>(null);
  const enAttente = useRef<NoteEnAttente | null>(null);
  // « Voir la réponse » et les boutons de note se remplacent : le bouton touché
  // disparaît et le focus clavier tomberait sur la page. Il passe au bloc suivant
  // (première note, puis « Voir la réponse » ou le bouton de fin de séance).
  const focusApresAction = useRef(false);
  const notesRef = useRef<HTMLUListElement>(null);
  const voirRef = useRef<HTMLButtonElement>(null);
  const finRef = useRef<HTMLElement | null>(null);
  const dernierGeste = useRef(0);
  // Notions en cours de suppression (toast « Annuler » encore affiché) : leurs cartes sont passées.
  const notionsMasquees = useMasques("pharma-notion");

  const cartes = useMemo(() => new Map(snapshot.cartes.map((c) => [c.id, c])), [snapshot.cartes]);
  // Une carte peut disparaître en cours de séance (notion supprimée ici ou depuis
  // le chat) : on passe à la suivante, la séance ne s'arrête pas là.
  const file = etat.file.filter((id) => {
    const c = cartes.get(id);
    return c !== undefined && !(c.notion_id && notionsMasquees.has(c.notion_id));
  });
  const dues = cartesARevoir(snapshot.cartes, new Date()).filter((c) => !(c.notion_id && notionsMasquees.has(c.notion_id)));
  const carte = file.length > 0 ? cartes.get(file[0]) : undefined;
  const revele = carte !== undefined && reveleeId === carte.id;
  const total = etat.fait + file.length;

  const envoyerNote = useCallback(
    async (p: { carteId: string; note: NoteRevision; quand: string }) => {
      try {
        await noterCarte(p.carteId, p.note, p.quand);
      } catch (err) {
        // `noterCarte` est idempotente : une réponse perdue ou un déploiement en
        // cours se rejoue sans risque de compter la note deux fois.
        if (estPannePassagere(err)) {
          await mettreEnFile(p);
          return;
        }
        oublierNote(p.carteId, p.quand);
        showErrorToast("La note n'a pas pu être enregistrée : la carte reste à réviser.");
        void queryClient.invalidateQueries({ queryKey: queryKeys.pharmacie });
      }
    },
    [queryClient]
  );

  // Envoie tout de suite la note encore annulable (carte suivante notée, écran
  // quitté, onglet masqué) : elle n'est jamais perdue.
  const envoyerEnAttente = useCallback(
    (envoyer: (p: NoteEnAttente) => unknown = envoyerNote) => {
      const p = enAttente.current;
      if (!p) return;
      enAttente.current = null;
      clearTimeout(p.timer);
      dismissToast(p.toastId);
      void envoyer(p);
    },
    [envoyerNote]
  );

  useEffect(() => {
    const auMasquage = () => {
      if (document.visibilityState === "hidden") envoyerEnAttente();
    };
    document.addEventListener("visibilitychange", auMasquage);
    // Page rechargée ou fermée : le navigateur coupe la requête en route. La note
    // est déposée en local, puis envoyée à la prochaine ouverture.
    const auDepart = () =>
      envoyerEnAttente((p) => deposerAvantDepart("pharmacie", "noterCarte", [p.carteId, p.note, p.quand]));
    window.addEventListener("pagehide", auDepart);
    return () => {
      document.removeEventListener("visibilitychange", auMasquage);
      window.removeEventListener("pagehide", auDepart);
      envoyerEnAttente();
    };
  }, [envoyerEnAttente]);

  const carteVue = carte?.id;
  useLayoutEffect(() => {
    if (!focusApresAction.current) return;
    focusApresAction.current = false;
    const actif = document.activeElement;
    if (actif && actif !== document.body) return;
    const cible = !carteVue ? finRef.current : revele ? notesRef.current?.querySelector("button") : voirRef.current;
    cible?.focus();
  }, [revele, carteVue]);

  /** À appeler au clic : ne déplace le focus que s'il était sur le bouton (clavier). */
  function suivreFocus(e: React.MouseEvent<HTMLElement>) {
    focusApresAction.current = document.activeElement === e.currentTarget;
  }

  /** Second tap d'un double tap (jamais le clavier, dont le clic a `detail` 0). */
  function doubleTap(e: React.MouseEvent<HTMLElement>): boolean {
    if (e.detail > 0 && e.timeStamp - dernierGeste.current < DELAI_DOUBLE_TAP_MS) return true;
    dernierGeste.current = e.timeStamp;
    return false;
  }

  // Next garde l'écran quitté en mémoire et relance ses effets au retour : « Commencer » retrouvait
  // « Séance terminée » de la fois d'avant. Une séance finie repart alors avec les cartes dues.
  const dejaAffiche = useRef(false);
  const [deRetour, setDeRetour] = useState(false);
  useLayoutEffect(() => {
    if (dejaAffiche.current) setDeRetour(true);
    dejaAffiche.current = true;
  }, []);
  if (deRetour) {
    setDeRetour(false);
    if (file.length === 0 && dues.length > 0) setEtat(seanceInitiale(cartesDeSeance(dues)));
  }

  // Rien n'a encore été noté et des cartes sont dues : elles sont arrivées après l'ouverture
  // de l'écran (actualisation, ajout par le chat). La séance commence au lieu de « Rien à réviser ».
  if (total === 0 && dues.length > 0) setEtat(seanceInitiale(cartesDeSeance(dues)));

  if (total === 0) {
    return (
      <div className={`${card} flex flex-col gap-1`} role="status">
        <p className="text-body font-bold text-ink">Rien à réviser</p>
        <p className="text-label text-ink-2">Toutes tes cartes sont à jour. Reviens plus tard.</p>
      </div>
    );
  }

  if (!carte) {
    // Cartes au-delà de la taille d'une séance : on enchaîne sans repasser par l'accueil.
    const restantes = dues.length;
    return (
      <div className={`${card} flex flex-col gap-4`} role="status">
        <div>
          <p className="kl-in font-display text-heading font-bold text-ink">Séance terminée, bien joué.</p>
          <p className="text-label text-ink-2">
            {etat.fait} carte{etat.fait > 1 ? "s" : ""} revue{etat.fait > 1 ? "s" : ""}.
            {restantes > 0 && ` Encore ${pluriel(restantes, "carte")} à réviser aujourd'hui.`}
          </p>
        </div>
        <ul className="grid grid-cols-4 gap-2 text-center">
          {NOTES_REVISION.map((note) => (
            <li key={note} className="rounded-2xl bg-surface-alt px-1 py-2">
              <p className="font-display text-heading-sm font-bold tabular-nums text-ink">{etat.bilan[note]}</p>
              <p className="text-micro font-semibold text-ink-2">{LIBELLES[note]}</p>
            </li>
          ))}
        </ul>
        {restantes > 0 && (
          <button
            ref={(el) => {
              finRef.current = el;
            }}
            type="button"
            onClick={(e) => {
              suivreFocus(e);
              envoyerEnAttente();
              setEtat(seanceInitiale(cartesDeSeance(dues)));
            }}
            className={`${primaryButton} min-h-12 w-full`}
          >
            Continuer
          </button>
        )}
        <TransitionLink
          ref={(el) => {
            if (restantes === 0) finRef.current = el;
          }}
          href="/pharmacie"
          className={`${restantes > 0 ? `${secondaryButton} hover:bg-surface-alt` : primaryButton} text-center`}
        >
          Retour à la Pharmacie
        </TransitionLink>
      </div>
    );
  }

  const carteCourante = carte;
  const notion = carteCourante.notion_id
    ? snapshot.notions.find((n) => n.id === carteCourante.notion_id)
    : undefined;
  const progression = Math.round((etat.fait / total) * 100);

  function noter(note: NoteRevision, e: React.MouseEvent<HTMLButtonElement>) {
    if (doubleTap(e)) return;
    suivreFocus(e);
    envoyerEnAttente();
    const maintenant = new Date();
    const quand = maintenant.toISOString();
    const suivant = prochainEtatCarte(carteCourante, note, maintenant);
    const etatAvant = etat;
    const sm2Avant = etatSm2(carteCourante);
    const carteId = carteCourante.id;

    // Optimiste : la séance avance tout de suite, l'écriture part à la fin du
    // délai d'annulation (ou dans la file hors ligne si le réseau manque).
    setReveleeId(null);
    setEtat(noterEnTete(etatAvant, note, carteId));
    retenirNote({ carteId, note, quand });
    modifierSnapshot(queryClient, (s) => ({
      ...s,
      cartes: s.cartes.map((c) => (c.id === carteId ? { ...c, ...suivant } : c)),
    }));

    const toastId = showActionToast(`Carte notée « ${LIBELLES[note]} »`, {
      ariaLabel: `Annuler la note « ${LIBELLES[note]} »`,
      dureeMs: DELAI_ANNULATION_MS,
      onAction: () => {
        const p = enAttente.current;
        if (!p || p.toastId !== toastId) return;
        enAttente.current = null;
        clearTimeout(p.timer);
        oublierNote(carteId, quand);
        // Retour à la carte précédente, réponse affichée : état SM-2 et file restaurés.
        setEtat(etatAvant);
        setReveleeId(carteId);
        modifierSnapshot(queryClient, (s) => ({
          ...s,
          cartes: s.cartes.map((c) => (c.id === carteId ? { ...c, ...sm2Avant } : c)),
        }));
      },
    });
    const timer = setTimeout(() => {
      if (enAttente.current?.toastId !== toastId) return;
      enAttente.current = null;
      void envoyerNote({ carteId, note, quand });
    }, DELAI_ANNULATION_MS);
    enAttente.current = { carteId, note, quand, timer, toastId };
  }

  return (
    <section className="flex flex-col gap-4" aria-label="Carte de révision">
      <div className="flex items-center gap-3">
        <span
          className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-alt"
          role="progressbar"
          aria-label="Progression de la séance"
          aria-valuemin={0}
          aria-valuemax={total}
          aria-valuenow={etat.fait}
          aria-valuetext={`${etat.fait} sur ${total}`}
        >
          <span
            className="block h-full rounded-full bg-pharmacie transition-[width] duration-200 ease-[var(--ease-out)]"
            style={{ width: `${progression}%` }}
          />
        </span>
        <span className="shrink-0 text-small font-semibold tabular-nums text-ink-3" aria-hidden="true">
          {etat.fait} / {total}
        </span>
      </div>

      <div className={`${card} flex min-h-[220px] flex-col justify-center gap-4 rounded-hero p-6`}>
        <ContenuColore
          contenu={carteCourante.question}
          className="whitespace-pre-line text-heading-sm font-semibold leading-snug text-ink text-balance"
        />
        <div aria-live="polite">
          {revele && (
            <div className="border-t border-line pt-4">
              <ContenuColore
                contenu={carteCourante.reponse}
                className="whitespace-pre-line text-body leading-[1.55] text-ink"
              />
            </div>
          )}
        </div>
        {notion && (
          <button
            type="button"
            onClick={() => setEnEdition(notion)}
            className={`${linkButton} self-start rounded text-small underline-offset-2 hover:underline`}
            aria-label={`Modifier la notion ${notion.titre}`}
          >
            Modifier la notion
          </button>
        )}
      </div>

      {revele ? (
        <ul ref={notesRef} className="grid grid-cols-4 gap-2" aria-label="Noter la carte">
          {NOTES_REVISION.map((note) => (
            <li key={note}>
              <button
                type="button"
                onClick={(e) => noter(note, e)}
                className={`${classeBouton(note)} flex min-h-14 w-full flex-col items-center justify-center px-1 py-2 text-small leading-tight`}
              >
                <span>{LIBELLES[note]}</span>
                <span className={`whitespace-nowrap text-micro font-medium ${classeDelai(note)}`}>
                  {formaterDelai(prochainEtatCarte(carteCourante, note, new Date()))}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <button
          ref={voirRef}
          type="button"
          onClick={(e) => {
            if (doubleTap(e)) return;
            suivreFocus(e);
            setReveleeId(carteCourante.id);
          }}
          className={`${primaryButton} min-h-12 w-full`}
        >
          Voir la réponse
        </button>
      )}

      <AnimatePresence>
        {enEdition && (
          <NotionEditeur
            key={enEdition.id}
            notion={enEdition}
            nbCartes={snapshot.cartes.filter((c) => c.notion_id === enEdition.id).length}
            onClose={() => setEnEdition(null)}
          />
        )}
      </AnimatePresence>
    </section>
  );
}
