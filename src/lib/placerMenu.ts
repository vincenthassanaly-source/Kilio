/** Hauteur réservée en bas : barre de navigation (≈ 5 rem) et un peu d'air. */
const RESERVE_BAS_REM = 5.5;

/**
 * Menu « … » ouvert près du bas de l'écran : il se déplie vers le haut quand la
 * barre de navigation cacherait ses derniers choix. À appeler à l'ouverture,
 * avant l'affichage (useLayoutEffect) ; le menu est remonté à chaque ouverture,
 * donc la position repart de zéro.
 */
export function placerMenu(menu: HTMLElement | null) {
  const ancre = menu?.parentElement;
  if (!menu || !ancre) return;
  const rem = parseFloat(getComputedStyle(document.documentElement).fontSize) || 16;
  const cadre = menu.getBoundingClientRect();
  const haut = ancre.getBoundingClientRect().top;
  const ecart = 8;
  const depasse = cadre.bottom > window.innerHeight - RESERVE_BAS_REM * rem;
  if (!depasse || haut - ecart - cadre.height < 0) return;
  menu.style.top = "auto";
  menu.style.bottom = `calc(100% + ${ecart}px)`;
}
