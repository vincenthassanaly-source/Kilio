"use client";

import { useId, useRef, useState } from "react";
import { normalizeSearch } from "@/lib/normalize";
import { input, label } from "@/lib/ui";

const MAX_SUGGESTIONS = 8;

// Saisie de tags (indications, propriétés) : Entrée, virgule ou sortie du champ
// ajoute le tag ; les tags déjà utilisés dans les autres fiches sont proposés
// pour garder un vocabulaire cohérent (et donc des filtres utiles).
export function TagsInput({
  libelle,
  aide,
  placeholder,
  valeur,
  onChange,
  suggestions,
}: {
  libelle: string;
  aide?: string;
  placeholder?: string;
  valeur: string[];
  onChange: (tags: string[]) => void;
  suggestions: string[];
}) {
  const id = useId();
  const [saisie, setSaisie] = useState("");
  const champRef = useRef<HTMLInputElement>(null);

  function ajouter(brut: string) {
    const deja = new Set(valeur.map(normalizeSearch));
    const nouveaux: string[] = [];
    for (const morceau of brut.split(/[,\n]/)) {
      const tag = morceau.trim().replace(/\s+/g, " ");
      const cle = normalizeSearch(tag);
      if (!tag || deja.has(cle)) continue;
      deja.add(cle);
      nouveaux.push(tag);
    }
    if (nouveaux.length > 0) onChange([...valeur, ...nouveaux]);
    setSaisie("");
  }

  function retirer(tag: string) {
    onChange(valeur.filter((t) => t !== tag));
  }

  // Le bouton touché (« Retirer », suggestion) disparaît de la liste : s'il avait le
  // focus clavier, celui-ci revient au champ au lieu de tomber sur la page. Seulement après une
  // activation clavier (detail 0) : sur Android un tap donne aussi le focus au bouton, et déplacer
  // le focus au champ ouvrirait le clavier virtuel.
  function rendreFocus(e: React.MouseEvent<HTMLElement>) {
    if (e.detail === 0 && document.activeElement === e.currentTarget) champRef.current?.focus();
  }

  const choisis = new Set(valeur.map(normalizeSearch));
  const recherche = normalizeSearch(saisie);
  const proposees = suggestions
    .filter((s) => !choisis.has(normalizeSearch(s)) && (!recherche || normalizeSearch(s).includes(recherche)))
    .slice(0, MAX_SUGGESTIONS);

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className={label}>
        {libelle}
      </label>
      {valeur.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label={`${libelle} choisies`}>
          {valeur.map((tag) => (
            <li key={tag} className="inline-flex min-h-11 max-w-full items-center rounded-full bg-surface-alt pl-3 text-label font-medium text-ink [overflow-wrap:anywhere]">
              {tag}
              <button
                type="button"
                onClick={(e) => {
                  rendreFocus(e);
                  retirer(tag);
                }}
                aria-label={`Retirer ${tag}`}
                className="flex size-11 shrink-0 items-center justify-center rounded-full text-ink-2 transition-[color,background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-ink/5 hover:text-ink active:scale-[0.94] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal"
              >
                <svg aria-hidden viewBox="0 0 20 20" className="size-3.5" fill="none" stroke="currentColor" strokeWidth={2} strokeLinecap="round">
                  <path d="m5 5 10 10M15 5 5 15" />
                </svg>
              </button>
            </li>
          ))}
        </ul>
      )}
      <input
        ref={champRef}
        id={id}
        type="text"
        value={saisie}
        // Virgule lue dans la valeur, pas seulement au clavier : les claviers virtuels
        // Android n'annoncent pas la touche, et un collage peut en contenir plusieurs.
        onChange={(e) => (e.target.value.includes(",") ? ajouter(e.target.value) : setSaisie(e.target.value))}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === ",") {
            e.preventDefault();
            ajouter(saisie);
          }
        }}
        onBlur={() => saisie.trim() && ajouter(saisie)}
        placeholder={placeholder}
        enterKeyHint="done"
        autoCapitalize="none"
        className={input}
      />
      {aide && <p className="text-small text-ink-2">{aide}</p>}
      {proposees.length > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Suggestions">
          {proposees.map((s) => (
            <li key={s}>
              <button
                type="button"
                onClick={(e) => {
                  rendreFocus(e);
                  ajouter(s);
                }}
                className="inline-flex min-h-11 items-center gap-1 rounded-full border border-line bg-surface px-3 text-small font-medium text-ink-2 transition-[background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-surface-alt active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal"
              >
                <span aria-hidden>+</span>
                {s}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
