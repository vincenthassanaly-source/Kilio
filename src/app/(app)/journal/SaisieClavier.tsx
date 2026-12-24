"use client";

import { useRef, useState } from "react";
import { libelleJourDuMois } from "@/lib/vidage/jours";
import { input, linkButton, primaryButton } from "@/lib/ui";
import { TransitionLink } from "@/components/TransitionLink";
import { autreJourAvecBrouillon, ecrireBrouillon, lireBrouillon } from "./brouillonClavier";

type Props = {
  /** Jour de la feuille (`AAAA-MM-JJ`) : le brouillon en mémoire est rattaché à ce jour. */
  jour: string;
  /** Ajoute la note au texte du jour ; renvoie vrai si elle a été enregistrée (le champ se vide alors). */
  onAjouter: (texte: string) => Promise<boolean>;
};

/**
 * Saisie au clavier du téléphone, à la place de la feuille de stylo. Rien n'est enregistré tant que
 * « Ajouter » n'a pas été touché : le texte rejoint alors celui du jour, avec l'heure. Le texte tapé
 * reste en mémoire (jamais dans le stockage du navigateur) pour survivre à la bascule Stylo/Clavier
 * et au reverrouillage ; il est vidé une fois la note ajoutée.
 */
export function SaisieClavier({ jour, onAjouter }: Props) {
  const [valeur, setValeur] = useState(() => lireBrouillon(jour));
  const [enCours, setEnCours] = useState(false);
  const [autreJour] = useState(() => autreJourAvecBrouillon(jour));
  const champ = useRef<HTMLTextAreaElement>(null);
  const bouton = useRef<HTMLButtonElement>(null);

  function modifier(texte: string) {
    setValeur(texte);
    ecrireBrouillon(jour, texte);
  }

  async function ajouter() {
    const envoye = valeur;
    setEnCours(true);
    try {
      if (await onAjouter(envoye)) {
        // Le champ reste modifiable pendant l'envoi : seul le texte parti est retiré, la suite tapée
        // entre-temps reste. Modifié au milieu : on garde tout plutôt que de perdre la correction.
        const courant = lireBrouillon(jour);
        modifier(courant.startsWith(envoye) ? courant.slice(envoye.length).trimStart() : courant);
      }
    } finally {
      setEnCours(false);
      // « Ajouter » s'est désactivé pendant l'envoi (et le reste, champ vidé) : le focus revient
      // au champ pour continuer à écrire, au lieu de tomber sur la page.
      const actif = document.activeElement;
      if (!actif || actif === document.body || actif === bouton.current) champ.current?.focus();
    }
  }

  return (
    <div className="flex flex-col gap-3">
      <label htmlFor="saisie-clavier" className="sr-only">
        Ce que tu as en tête
      </label>
      <textarea
        ref={champ}
        id="saisie-clavier"
        lang="fr"
        spellCheck
        autoComplete="off"
        enterKeyHint="enter"
        placeholder="Écris ici ce que tu as en tête…"
        value={valeur}
        onChange={(e) => modifier(e.target.value)}
        className={`${input} min-h-[34dvh] w-full resize-none leading-relaxed`}
      />
      <button
        ref={bouton}
        type="button"
        onClick={() => void ajouter()}
        disabled={enCours || valeur.trim() === ""}
        aria-busy={enCours}
        className={`${primaryButton} min-h-11`}
      >
        {enCours ? "Ajout…" : "Ajouter"}
      </button>
      <p className="text-small leading-snug text-ink-2">
        Ton texte rejoint celui de la journée, avec l&apos;heure. Il n&apos;est gardé qu&apos;une fois « Ajouter » touché.
      </p>
      {autreJour && (
        <p className="text-small leading-snug text-ink-2">
          Ta note du {libelleJourDuMois(autreJour)} n&apos;a pas encore été ajoutée.{" "}
          <TransitionLink href={`/journal/${autreJour}`} className={linkButton}>
            La reprendre
          </TransitionLink>
        </p>
      )}
    </div>
  );
}
