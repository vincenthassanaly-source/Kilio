/**
 * Navigue depuis une feuille. `useBackClose` referme la feuille par un `history.back()` asynchrone ; naviguer avant ferait
 * annuler le push par ce retour arrière (l'écran revenait en arrière, feuille ouverte). On attend donc son popstate, avec
 * un repli si aucun n'arrive.
 */
export function apresFermeture(fermer: () => void, aller: () => void): void {
  let fait = false;
  const partir = () => {
    if (fait) return;
    fait = true;
    window.removeEventListener("popstate", partir);
    clearTimeout(repli);
    aller();
  };
  const repli = setTimeout(partir, 400);
  window.addEventListener("popstate", partir);
  fermer();
}
