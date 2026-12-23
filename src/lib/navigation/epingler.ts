/**
 * Barre du bas après avoir déposé `href` sur l'emplacement `index`. Un module
 * déjà présent échange sa place avec celui qu'il remplace : il ne peut jamais
 * figurer deux fois, et aucun autre ne disparaît.
 */
export function epinglerModule(barre: string[], index: number, href: string): string[] {
  const ancienIndex = barre.indexOf(href);
  return barre.map((actuel, i) => {
    if (i === index) return href;
    if (i === ancienIndex) return barre[index];
    return actuel;
  });
}
