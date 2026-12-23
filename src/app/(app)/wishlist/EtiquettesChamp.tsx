"use client";

import { useId, useState } from "react";
import { LONGUEUR_MAX_ETIQUETTE, MAX_ETIQUETTES, cleTexte, nettoyerEtiquettes } from "@/lib/wishlist/envies";
import { input, label, secondaryButton, zoneTapPill } from "@/lib/ui";
import { CHIP_ACTIF, CHIP_BASE, CHIP_INACTIF } from "./pastilles";

/** Nom du champ « Nouvelle étiquette » dans le formulaire. */
export const CHAMP_BROUILLON = "etiquette-brouillon";

/**
 * Étiquettes d'un article : les étiquettes déjà utilisées s'affichent en
 * pastilles à cocher d'un tap, un champ en crée une nouvelle (Entrée, « Ajouter »
 * ou en quittant le champ). Même orthographe réutilisée : une étiquette qui
 * existe déjà, à la casse et aux accents près, est cochée au lieu d'être dupliquée.
 */
export function EtiquettesChamp({
  etiquettes,
  connues,
  onChange,
}: {
  etiquettes: readonly string[];
  /** Étiquettes déjà utilisées par d'autres articles. */
  connues: readonly string[];
  onChange: (etiquettes: string[]) => void;
}) {
  const uid = useId();
  const [brouillon, setBrouillon] = useState("");

  // Pastilles : les étiquettes connues, puis celles de cet article pas encore connues.
  const pastilles = nettoyerEtiquettes([...connues, ...etiquettes]);
  const cochee = (e: string) => etiquettes.some((x) => cleTexte(x) === cleTexte(e));
  const plein = etiquettes.length >= MAX_ETIQUETTES;

  function basculer(e: string) {
    if (cochee(e)) onChange(etiquettes.filter((x) => cleTexte(x) !== cleTexte(e)));
    else if (!plein) onChange(nettoyerEtiquettes([...etiquettes, e]));
  }

  function ajouterBrouillon() {
    const texte = brouillon.replace(/\s+/g, " ").trim();
    if (!texte) return;
    // Une étiquette déjà connue reprend sa graphie existante.
    const existante = pastilles.find((p) => cleTexte(p) === cleTexte(texte));
    if (!plein || (existante && cochee(existante))) {
      onChange(nettoyerEtiquettes([...etiquettes, existante ?? texte]));
    }
    setBrouillon("");
  }

  return (
    <div className="flex flex-col gap-2">
      <span id={`${uid}-titre`} className={label}>
        Étiquettes <span className="font-normal text-ink-2">(facultatif)</span>
      </span>

      {pastilles.length > 0 && (
        <div
          role="group"
          aria-labelledby={`${uid}-titre`}
          aria-describedby={plein ? `${uid}-plein` : undefined}
          className="flex flex-wrap gap-x-2 gap-y-4"
        >
          {pastilles.map((e) => {
            const actif = cochee(e);
            return (
              <button
                key={cleTexte(e)}
                type="button"
                onClick={() => basculer(e)}
                aria-pressed={actif}
                disabled={!actif && plein}
                className={`${CHIP_BASE} ${zoneTapPill} whitespace-nowrap disabled:opacity-50 ${actif ? CHIP_ACTIF : CHIP_INACTIF}`}
              >
                {e}
              </button>
            );
          })}
        </div>
      )}

      <div className="flex gap-2">
        <input
          id={`${uid}-nouvelle`}
          name={CHAMP_BROUILLON}
          value={brouillon}
          onChange={(e) => setBrouillon(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              ajouterBrouillon();
            }
          }}
          onBlur={ajouterBrouillon}
          maxLength={LONGUEUR_MAX_ETIQUETTE}
          disabled={plein}
          aria-label="Nouvelle étiquette"
          aria-describedby={plein ? `${uid}-plein` : undefined}
          placeholder={plein ? `${MAX_ETIQUETTES} étiquettes au plus` : "Nouvelle étiquette"}
          autoComplete="off"
          autoCapitalize="sentences"
          enterKeyHint="done"
          className={`${input} min-w-0 flex-1`}
        />
        {/* « Ajouter » nommé en entier : le bouton du formulaire porte le même verbe. */}
        <button
          type="button"
          onClick={ajouterBrouillon}
          disabled={plein || !brouillon.trim()}
          aria-label="Ajouter l'étiquette"
          className={`${secondaryButton} shrink-0 text-label`}
        >
          Ajouter
        </button>
      </div>

      {/* Région toujours présente (vide et masquée sinon) pour que l'atteinte de la
          limite soit annoncée ; le texte explique pourquoi les pastilles sont grisées. */}
      <p id={`${uid}-plein`} aria-live="polite" className="text-small text-ink-2 text-pretty empty:hidden">
        {plein ? `${MAX_ETIQUETTES} étiquettes au plus : décoche-en une pour en choisir une autre.` : null}
      </p>
    </div>
  );
}
