"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";

type Props = {
  /** Le jour a déjà un texte (transcriptions validées, notes tapées) : « Voir le texte ». */
  aTexte: boolean;
  enTranscription: boolean;
  /** Faux sur une feuille vide : rien à effacer. */
  peutEffacer: boolean;
  onVoirTexte: () => void;
  onEffacer: () => void;
  /**
   * Réglage « Écrire aussi au doigt » (mode Stylo seulement) : rare, il quitte
   * l'écran pour le menu et libère une ligne au-dessus de la feuille.
   */
  doigt?: { actif: boolean; onBasculer: () => void };
};

// Cible tactile de 44 px (guide UX : zone minimale, 8 px d'écart entre cibles voisines). Le
// `py-2` garde de l'air autour d'un libellé qui passerait sur deux lignes (texte agrandi).
const item =
  "flex min-h-11 w-full items-center gap-3 px-3.5 py-2 text-left text-body font-medium transition-colors hover:bg-surface-alt active:bg-surface-alt disabled:opacity-40 disabled:hover:bg-transparent focus-visible:bg-surface-alt focus-visible:outline-none";

function Icone({ children }: { children: ReactNode }) {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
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
 * Menu « … » de l'en-tête : les actions rares de la feuille (relire le texte, effacer),
 * rangées loin de la zone d'écriture pour qu'un geste de paume ne les déclenche pas.
 * « Transcrire », d'usage courant, vit dans la barre d'outils du bas.
 */
export function MenuFeuille({ aTexte, enTranscription, peutEffacer, onVoirTexte, onEffacer, doigt }: Props) {
  const [ouvert, setOuvert] = useState(false);
  const racine = useRef<HTMLDivElement>(null);
  const declencheur = useRef<HTMLButtonElement>(null);
  const menu = useRef<HTMLDivElement>(null);

  const elementsActifs = () =>
    Array.from(
      menu.current?.querySelectorAll<HTMLButtonElement>('[role="menuitem"]:not(:disabled), [role="menuitemcheckbox"]:not(:disabled)') ?? []
    );

  // À l'ouverture, le focus va au premier choix possible (clavier et lecteur d'écran).
  useEffect(() => {
    if (ouvert) elementsActifs()[0]?.focus();
  }, [ouvert]);

  // Toucher ailleurs ferme le menu.
  useEffect(() => {
    if (!ouvert) return;
    const dehors = (e: PointerEvent) => {
      if (!racine.current?.contains(e.target as Node)) setOuvert(false);
    };
    document.addEventListener("pointerdown", dehors);
    return () => document.removeEventListener("pointerdown", dehors);
  }, [ouvert]);

  function fermer(rendreLeFocus: boolean) {
    setOuvert(false);
    if (rendreLeFocus) declencheur.current?.focus();
  }

  function choisir(action: () => void) {
    fermer(false);
    action();
  }

  function auClavier(e: React.KeyboardEvent) {
    // Tab quitte le menu : il se referme au lieu de rester ouvert derrière le focus (comme <MenuActions>).
    if (e.key === "Tab" && ouvert) {
      setOuvert(false);
      return;
    }
    if (e.key === "Escape" && ouvert) {
      e.preventDefault();
      fermer(true);
      return;
    }
    // Flèches (en boucle), Début et Fin : le parcours clavier attendu d'un menu.
    if (!ouvert || !["ArrowDown", "ArrowUp", "Home", "End"].includes(e.key)) return;
    const choix = elementsActifs();
    if (choix.length === 0) return;
    e.preventDefault();
    const courant = choix.indexOf(document.activeElement as HTMLButtonElement);
    const suivant =
      e.key === "Home"
        ? 0
        : e.key === "End"
          ? choix.length - 1
          : e.key === "ArrowDown"
            ? (courant + 1) % choix.length
            : (courant - 1 + choix.length) % choix.length;
    choix[suivant].focus();
  }

  return (
    <div ref={racine} className="relative" onKeyDown={auClavier}>
      <button
        ref={declencheur}
        type="button"
        aria-label={enTranscription ? "Transcription en cours…" : "Plus d'actions"}
        aria-haspopup="menu"
        aria-expanded={ouvert}
        aria-busy={enTranscription}
        disabled={!enTranscription && !aTexte && !peutEffacer && !doigt}
        onClick={() => setOuvert((o) => !o)}
        // Même bouton que <MenuActions> : fond gardé tant que le menu est ouvert, anneau détaché.
        className="flex h-11 w-11 items-center justify-center rounded-xl border border-control-border text-ink transition-[color,background-color,opacity,transform] duration-150 ease-[var(--ease-out)] hover:bg-surface-alt active:scale-[0.97] aria-expanded:bg-surface-alt disabled:opacity-35 disabled:hover:bg-transparent disabled:active:scale-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
      >
        {enTranscription ? (
          <Rotation />
        ) : (
          <svg width="20" height="20" viewBox="0 0 24 24" fill="currentColor" aria-hidden="true">
            <circle cx="5" cy="12" r="1.8" />
            <circle cx="12" cy="12" r="1.8" />
            <circle cx="19" cy="12" r="1.8" />
          </svg>
        )}
      </button>

      {ouvert && (
        <div
          ref={menu}
          role="menu"
          aria-label="Actions de la feuille"
          // Même cadre que <MenuActions> (py-1), un peu plus large : « Écrire aussi au doigt » et
          // sa case tiennent sur une ligne.
          className="absolute right-0 top-[calc(100%+8px)] z-30 flex w-[17rem] flex-col overflow-hidden rounded-2xl border border-line bg-surface py-1 shadow-float"
        >
          {aTexte && (
            <>
              <button type="button" role="menuitem" onClick={() => choisir(onVoirTexte)} className={`${item} text-ink`}>
                <Icone>
                  <path d="M6 3h9l4 4v14H6z" />
                  <path d="M14 3v5h5M9 13h6M9 17h6" />
                </Icone>
                Voir le texte
              </button>
              <span className="mx-3.5 my-1 h-px bg-line" role="separator" />
            </>
          )}
          {doigt && (
            <>
              {/* Bascule : le menu reste ouvert pour qu'on voie l'état changer. */}
              <button
                type="button"
                role="menuitemcheckbox"
                aria-checked={doigt.actif}
                onClick={doigt.onBasculer}
                className={`${item} text-ink`}
              >
                <Icone>
                  <path d="M9 11V5.5a1.5 1.5 0 0 1 3 0V10m0 0V8.5a1.5 1.5 0 0 1 3 0V11m0 0v-.5a1.5 1.5 0 0 1 3 0V15a6 6 0 0 1-6 6h-1a6 6 0 0 1-5-2.7L4 14.5a1.5 1.5 0 0 1 2.4-1.8L9 15" />
                </Icone>
                <span className="flex-1">Écrire aussi au doigt</span>
                <span
                  aria-hidden="true"
                  className={`flex h-5 w-5 items-center justify-center rounded-md border-2 transition-colors ${
                    doigt.actif ? "border-kcal bg-kcal text-on-kcal" : "border-control-border"
                  }`}
                >
                  {doigt.actif && (
                    <svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round">
                      <path d="M5 12.5l4.5 4.5L19 7.5" />
                    </svg>
                  )}
                </span>
              </button>
              <span className="mx-3.5 my-1 h-px bg-line" role="separator" />
            </>
          )}
          <button type="button" role="menuitem" disabled={!peutEffacer} onClick={() => choisir(onEffacer)} className={`${item} text-alert`}>
            <Icone>
              <path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" />
            </Icone>
            Effacer la feuille
          </button>
        </div>
      )}
    </div>
  );
}
