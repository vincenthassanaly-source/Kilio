"use client";

import { useEffect, useRef, useState } from "react";
import { AnimatePresence, useIsPresent } from "framer-motion";
import { useBackClose } from "@/hooks/useBackClose";
import { Modal } from "@/components/Modal";
import { showErrorToast, showToast } from "@/components/toast/toast-store";
import { dangerButton, input, primaryButton, secondaryButton } from "@/lib/ui";

type Props = {
  open: boolean;
  /**
   * « proposition » : texte qui vient d'être transcrit, à relire puis valider (fermer sans valider
   * ne change rien). « texte » : texte du jour déjà validé, modifiable.
   */
  mode: "proposition" | "texte";
  texte: string;
  /** Appelé à la fermeture avec le texte du champ : en mode « texte », l'appelant enregistre s'il a changé. */
  /** Promesse fausse : l'enregistrement a échoué, la fenêtre reste ouverte. */
  onFermer: (texte: string) => void | Promise<boolean>;
  /** Mode « proposition » : ajoute le texte (corrigé) au texte du jour et vide la feuille. */
  onValider: (texte: string) => Promise<boolean>;
  /** Mode « texte » : supprimer le texte du jour. */
  onSupprimer: () => void;
};

function Corps({ mode, texte, onFermer, onValider, onSupprimer }: Omit<Props, "open">) {
  // Le champ garde ce qui est tapé : le composant n'existe que fenêtre ouverte, donc chaque
  // ouverture repart du texte enregistré.
  const [valeur, setValeur] = useState(texte);
  const [enCours, setEnCours] = useState(false);
  const proposition = mode === "proposition";
  const champ = useRef<HTMLTextAreaElement>(null);
  const boutonAjouter = useRef<HTMLButtonElement>(null);
  // Faux pendant l'animation de fermeture : la fenêtre ne reprend plus le focus.
  const present = useIsPresent();
  const presentRef = useRef(present);
  useEffect(() => {
    presentRef.current = present;
  }, [present]);

  // Retour système : ferme la fenêtre (et enregistre) au lieu de quitter le Journal avec les
  // corrections. Si l'enregistrement échoue, elle reste ouverte : le retour est réarmé.
  const [retourArme, setRetourArme] = useState(true);
  useBackClose(retourArme, () => {
    setRetourArme(false);
    void Promise.resolve(onFermer(valeur)).then((fermee) => {
      if (fermee === false) setRetourArme(true);
    });
  });

  async function copier() {
    try {
      await navigator.clipboard.writeText(valeur);
      showToast("Texte copié");
    } catch {
      showErrorToast("Copie impossible : sélectionne le texte à la main.");
    }
  }

  async function valider() {
    setEnCours(true);
    let reussi = false;
    try {
      reussi = await onValider(valeur);
    } finally {
      setEnCours(false);
      // Échec (la fenêtre reste ouverte) : le bouton s'était désactivé pendant l'envoi, le focus
      // revient au champ au lieu de sortir de la fenêtre. Succès : la fenêtre se ferme, on n'y touche pas.
      const actif = document.activeElement;
      if (!reussi && presentRef.current && (!actif || actif === document.body || actif === boutonAjouter.current)) champ.current?.focus();
    }
  }

  return (
    <Modal title={proposition ? "Texte transcrit" : "Texte du jour"} onClose={() => void onFermer(valeur)}>
      <div className="flex flex-col gap-3">
        <label htmlFor="texte-transcrit" className="sr-only">
          {proposition ? "Texte transcrit" : "Texte du jour"}
        </label>
        <textarea
          ref={champ}
          id="texte-transcrit"
          lang="fr"
          spellCheck
          value={valeur}
          onChange={(e) => setValeur(e.target.value)}
          className={`${input} min-h-[40dvh] w-full resize-none text-body leading-relaxed`}
        />
        <p className="text-small leading-snug text-ink-2">
          {proposition
            ? "Lu par Gemini : relis-le, des mots peuvent être faux. En l'ajoutant, il rejoint le texte du jour et la feuille est vidée, sans retour possible. En fermant sans l'ajouter, rien ne change."
            : "Tes corrections sont enregistrées en fermant."}
        </p>
        <div className="flex flex-col gap-2 sm:flex-row sm:justify-between">
          {proposition ? (
            <>
              <button type="button" onClick={() => void copier()} className={`${secondaryButton} min-h-11`}>
                Copier
              </button>
              <button
                ref={boutonAjouter}
                type="button"
                onClick={() => void valider()}
                disabled={enCours || valeur.trim() === ""}
                aria-busy={enCours}
                className={`${primaryButton} min-h-11`}
              >
                {enCours ? "Ajout…" : "Ajouter au texte du jour"}
              </button>
            </>
          ) : (
            <>
              <button type="button" onClick={() => void copier()} className={`${primaryButton} min-h-11`}>
                Copier
              </button>
              {/* Même hauteur que « Copier » : empilés sur mobile, les deux boutons font 44 px. */}
              <button type="button" onClick={onSupprimer} className={`${dangerButton} min-h-11`}>
                Supprimer le texte
              </button>
            </>
          )}
        </div>
      </div>
    </Modal>
  );
}

/** Texte transcrit à valider, ou texte du jour : modifiable, copiable, supprimable sans toucher à l'écriture. */
export function TranscriptionDialog({ open, ...corps }: Props) {
  return <AnimatePresence>{open && <Corps key={corps.mode} {...corps} />}</AnimatePresence>;
}
