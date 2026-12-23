"use client";

import { useEffect, useRef } from "react";
import { EPAISSEURS, type Epaisseur } from "@/lib/vidage/traits";
import type { Outil } from "./FeuilleCanvas";

type Props = {
  outil: Outil;
  onOutil: (outil: Outil) => void;
  epaisseur: Epaisseur;
  onEpaisseur: (epaisseur: Epaisseur) => void;
  peutAnnuler: boolean;
  peutRetablir: boolean;
  onAnnuler: () => void;
  onRetablir: () => void;
  /** Faux sur une feuille vide : rien à transcrire. */
  peutTranscrire: boolean;
  enTranscription: boolean;
  onTranscrire: () => void;
};

// Diamètre du point qui représente chaque épaisseur (px).
const DIAMETRE: Record<Epaisseur, number> = { 1: 4, 2: 8, 3: 13 };
const LIBELLE_EPAISSEUR: Record<Epaisseur, string> = { 1: "Trait fin", 2: "Trait moyen", 3: "Trait épais" };

/** Épaisseur suivante (fin → moyen → épais → fin) : un seul bouton pour les trois. */
export function epaisseurSuivante(e: Epaisseur): Epaisseur {
  return EPAISSEURS[(EPAISSEURS.indexOf(e) + 1) % EPAISSEURS.length];
}

// Boutons de 40 px collés (sans écart ni pseudo-élément débordant) : chaque
// zone de tap est exactement le bouton visible, jamais à cheval sur sa
// voisine. En texte agrandi ils se resserrent (plancher 40 px) pour que « Transcrire » reste à l'écran. 44 px dès que la barre a la place.
// Survol en `surface-alt` (sauf l'outil actif, déjà teinté) ; un bouton désactivé ne
// réagit plus ni au survol ni au tap.
const bouton =
  "relative flex h-10 w-10 min-w-[40px] shrink items-center justify-center rounded-full text-ink transition-[color,background-color,opacity,transform] duration-150 ease-[var(--ease-out)] min-[26rem]:h-11 min-[26rem]:w-11 active:scale-[0.94] disabled:opacity-35 disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal";
const boutonRepos = `${bouton} hover:bg-surface-alt disabled:hover:bg-transparent`;
const boutonActif = `${bouton} bg-kcal-soft text-kcal`;

const separateur = "mx-0.5 h-6 w-px shrink-0 bg-line min-[26rem]:mx-1";

function Icone({ children }: { children: React.ReactNode }) {
  return (
    <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      {children}
    </svg>
  );
}

function Rotation() {
  return (
    <svg className="animate-spin motion-reduce:animate-none" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
      <path d="M12 3a9 9 0 1 0 9 9" />
    </svg>
  );
}

/**
 * Barre d'outils flottante en bas de l'écran : stylo, gomme, épaisseur, annuler / rétablir, transcrire.
 * Tient dans 360 px avec le mot « Transcrire » : l'épaisseur est un seul bouton qui fait défiler
 * fin / moyen / épais (le point montre l'épaisseur active).
 */
export function BarreOutils({
  outil,
  onOutil,
  epaisseur,
  onEpaisseur,
  peutAnnuler,
  peutRetablir,
  onAnnuler,
  onRetablir,
  peutTranscrire,
  enTranscription,
  onTranscrire,
}: Props) {
  const libelleTranscrire = enTranscription ? "Transcription en cours…" : "Transcrire";
  const annulerRef = useRef<HTMLButtonElement>(null);
  const retablirRef = useRef<HTMLButtonElement>(null);
  // Bouton qui avait le focus au moment du clic : s'il devient désactivé (plus rien à
  // annuler / rétablir), le focus clavier passe à son voisin au lieu de tomber sur la page.
  const focusARendre = useRef<"annuler" | "retablir" | null>(null);

  useEffect(() => {
    const quitte = focusARendre.current;
    focusARendre.current = null;
    const actif = document.activeElement;
    const perdu = (bouton: HTMLButtonElement | null) => !actif || actif === document.body || actif === bouton;
    if (quitte === "annuler" && !peutAnnuler && peutRetablir && perdu(annulerRef.current)) retablirRef.current?.focus();
    if (quitte === "retablir" && !peutRetablir && peutAnnuler && perdu(retablirRef.current)) annulerRef.current?.focus();
  }, [peutAnnuler, peutRetablir]);

  return (
    <div className="fixed inset-x-0 bottom-0 z-40 flex justify-center px-2 pb-[calc(env(safe-area-inset-bottom)+14px)] min-[26rem]:px-3">
      <div
        role="toolbar"
        aria-label="Outils d'écriture"
        className="flex max-w-full items-center rounded-full border border-line bg-surface/95 p-1 shadow-float backdrop-blur min-[26rem]:gap-0.5 min-[26rem]:p-1.5"
      >
        <button
          type="button"
          aria-label="Stylo"
          aria-pressed={outil === "stylo"}
          onClick={() => onOutil("stylo")}
          className={outil === "stylo" ? boutonActif : boutonRepos}
        >
          <Icone>
            <path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1z" />
            <path d="M14.5 6.5l3 3" />
          </Icone>
        </button>
        <button
          type="button"
          aria-label="Gomme"
          aria-pressed={outil === "gomme"}
          onClick={() => onOutil("gomme")}
          className={outil === "gomme" ? boutonActif : boutonRepos}
        >
          <Icone>
            <path d="M19 20H9L4.3 15.3a1.4 1.4 0 0 1 0-2l8.9-8.9a1.4 1.4 0 0 1 2 0l4.5 4.5a1.4 1.4 0 0 1 0 2L12 18" />
            <path d="M8 11l5 5" />
          </Icone>
        </button>
        <button
          type="button"
          aria-label={`Épaisseur : ${LIBELLE_EPAISSEUR[epaisseur].toLowerCase()}`}
          onClick={() => onEpaisseur(epaisseurSuivante(epaisseur))}
          className={boutonRepos}
        >
          <span className="rounded-full bg-ink transition-[width,height] duration-150 ease-[var(--ease-out)]" style={{ width: DIAMETRE[epaisseur], height: DIAMETRE[epaisseur] }} />
        </button>

        <span className={separateur} aria-hidden="true" />

        <button
          ref={annulerRef}
          type="button"
          aria-label="Annuler"
          disabled={!peutAnnuler}
          onClick={(e) => {
            focusARendre.current = document.activeElement === e.currentTarget ? "annuler" : null;
            onAnnuler();
          }}
          className={boutonRepos}
        >
          <Icone>
            <path d="M9 14L4 9l5-5" />
            <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
          </Icone>
        </button>
        <button
          ref={retablirRef}
          type="button"
          aria-label="Rétablir"
          disabled={!peutRetablir}
          onClick={(e) => {
            focusARendre.current = document.activeElement === e.currentTarget ? "retablir" : null;
            onRetablir();
          }}
          className={boutonRepos}
        >
          <Icone>
            <path d="M15 14l5-5-5-5" />
            <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
          </Icone>
        </button>

        <span className={separateur} aria-hidden="true" />

        {/* Action principale : vert Kilio (accent unique), le mot toujours visible dès 360 px. */}
        <button
          type="button"
          aria-busy={enTranscription}
          disabled={!peutTranscrire || enTranscription}
          onClick={onTranscrire}
          // Largeur minimale du mot : la barre ne rétrécit pas quand la rotation le remplace.
          className="relative flex h-10 min-w-[100px] shrink-0 items-center justify-center gap-1.5 rounded-full bg-kcal px-[14px] text-label font-semibold text-on-kcal transition-[opacity,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.96] disabled:opacity-35 disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 min-[26rem]:h-11 min-[26rem]:px-4"
        >
          {enTranscription && <Rotation />}
          <span className={enTranscription ? "sr-only" : undefined}>{libelleTranscrire}</span>
        </button>
      </div>
    </div>
  );
}
