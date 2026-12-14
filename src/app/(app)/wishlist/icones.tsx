// Pictogrammes du module Wishlist (trait de 1,8, comme icons.tsx).

const PROPS = {
  fill: "none",
  stroke: "currentColor",
  strokeWidth: 1.8,
  strokeLinecap: "round",
  strokeLinejoin: "round",
  "aria-hidden": true,
} as const;

/** Vignette d'un article sans photo : un sac. */
export function ArticleIcon({ taille = 24 }: { taille?: number }) {
  return (
    <svg width={taille} height={taille} viewBox="0 0 24 24" {...PROPS}>
      <path d="M5.5 8.5h13l-1 11a1.5 1.5 0 0 1-1.5 1.4H8a1.5 1.5 0 0 1-1.5-1.4l-1-11z" />
      <path d="M9 8.5V7a3 3 0 0 1 6 0v1.5" />
    </svg>
  );
}

/** Marque d'un cadeau, devant « Pour … » : un paquet. */
export function CadeauIcon() {
  return (
    <svg width="14" height="14" viewBox="0 0 24 24" className="shrink-0 text-wishlist" {...PROPS}>
      <path d="M4 9h16v3H4zM5.5 12v7.5h13V12M12 9v10.5" />
      <path d="M12 9S10.5 4.5 8.500 5.2 9 9 12 9zm0 0s1.500-4.500 3.500-3.800S15 9 12 9z" />
    </svg>
  );
}

export function AppareilPhotoIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" {...PROPS}>
      <path d="M4 8.5A1.5 1.5 0 0 1 5.5 7h1.6l1-1.7a1.5 1.5 0 0 1 1.3-.8h5.2a1.5 1.5 0 0 1 1.3.8l1 1.7h1.6A1.5 1.5 0 0 1 20 8.5v9a1.5 1.5 0 0 1-1.5 1.5h-13A1.5 1.5 0 0 1 4 17.5v-9z" />
      <circle cx="12" cy="13" r="3.3" />
    </svg>
  );
}
