"use client";

import { useId } from "react";
import { LONGUEUR_MAX_ETIQUETTE, MAX_ETIQUETTES, ajouterEtiquette, cleTexte, nettoyerEtiquettes } from "@/lib/wishlist/envies";
import { input, label, secondaryButton, zoneTapPill } from "@/lib/ui";
import { CHIP_ACTIF, CHIP_BASE, CHIP_INACTIF } from "./pastilles";

/**
 * Étiquettes d'un article : les étiquettes déjà utilisées s'affichent en
 * pastilles à cocher d'un tap, un champ en crée une nouvelle (Entrée, « Ajouter »
 * ou en quittant le champ). Même orthographe réutilisée : une étiquette qui
 * existe déjà, à la casse et aux accents près, est cochée au lieu d'être dupliquée.
 * Le texte en cours de frappe appartient au formulaire, qui l'enregistre aussi
 * quand on touche « Ajouter » ou « Enregistrer » sans avoir validé l'étiquette.
 */
export function EtiquettesChamp({
  etiquettes,
  connues,
  brouillon,
  onBrouillon,
  onChange,
}: {
  etiquettes: readonly string[];
  /** Étiquettes déjà utilisées par d'autres articles. */
  connues: readonly string[];
  /** Étiquette en cours de frappe, pas encore ajoutée. */
  brouillon: string;
  onBrouillon: (texte: string) => void;
  onChange: (etiquettes: string[]) => void;
}) {
  const uid = useId();

  // Pastilles : les étiquettes connues, puis celles de cet article pas encore connues.
  const pastilles = nettoyerEtiquettes([...connues, ...etiquettes]);
  const cochee = (e: string) => etiquettes.some((x) => cleTexte(x) === cleTexte(e));
  const plein = etiquettes.length >= MAX_ETIQUETTES;

  function basculer(e: string) {
    if (cochee(e)) onChange(etiquettes.filter((x) => cleTexte(x) !== cleTexte(e)));
    else if (!plein) onChange(nettoyerEtiquettes([...etiquettes, e]));
  }

  function ajouterBrouillon() {
    if (!brouillon.trim()) return;
    if (!plein) onChange(ajouterEtiquette(etiquettes, brouillon, connues));
    onBrouillon("");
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
          value={brouillon}
          onChange={(e) => onBrouillon(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              ajouterBrouillon();
            }
          }}
          onBlur={ajouterBrouillon}
          maxLength={LONGUEUR_MAX_ETIQUETTE}
          // Un texte resté dans le champ quand la limite est atteinte doit pouvoir être effacé.
          disabled={plein && !brouillon}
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
