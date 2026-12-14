"use client";

import { useRef, type InputHTMLAttributes } from "react";

type Props = Omit<InputHTMLAttributes<HTMLInputElement>, "type" | "value" | "onChange"> & {
  value: number;
  onValeur: (valeur: number) => void;
  /** Le geste était un défilement : remettre la valeur d'avant le toucher (par défaut, via `onValeur`). */
  onAnnule?: (avant: number) => void;
  /** Le doigt se pose : de quoi mémoriser ce que `onAnnule` devra rétablir. */
  onDebut?: () => void;
};

/**
 * Curseur qu'un défilement ne dérègle pas. Sur téléphone, un curseur natif prend la valeur du point touché dès que le doigt
 * se pose : un balayage vertical commencé dessus changeait le réglage, qui était ensuite enregistré. `touch-action: pan-y`
 * laisse le navigateur faire défiler la page ; il envoie alors `pointercancel`, et la valeur d'avant le toucher est rétablie.
 * Un tap ou un glissement horizontal restent des réglages.
 */
export function Curseur({ value, onValeur, onAnnule, onDebut, onPointerDown, onPointerCancel, className = "", ...reste }: Props) {
  const avant = useRef<number | null>(null);
  return (
    <input
      {...reste}
      type="range"
      value={value}
      onChange={(e) => onValeur(Number(e.target.value))}
      onPointerDown={(e) => {
        avant.current = value;
        onDebut?.();
        onPointerDown?.(e);
      }}
      onPointerCancel={(e) => {
        if (avant.current !== null) (onAnnule ?? onValeur)(avant.current);
        avant.current = null;
        onPointerCancel?.(e);
      }}
      // h-11 : zone de toucher de 44 px (le curseur natif ne fait que 16 px) ; anneau de focus du design système.
      className={`h-11 w-full touch-pan-y accent-[var(--accent-officine)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 ${className}`}
    />
  );
}
