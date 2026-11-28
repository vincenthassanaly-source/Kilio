import { NAV_ITEMS, isModuleRootPath, versModule } from "@/lib/navigation/registry";

const FICHE_REFERENTIEL = /^\/pharmacie\/referentiel\/(classe|medicament|pathologie)\/[^/]+$/;
// L'éditeur de routine (/musculation/routines/<id>) n'a pas de page « /musculation/routines » :
// son parent est l'accueil du module.
const EDITEUR_ROUTINE = /^\/musculation\/routines\/[^/]+$/;
const FEUILLE_VIDAGE = /^\/journal\/\d{4}-\d{2}-\d{2}$/;

/**
 * Exception au retour « parent logique » : un jour du Journal ouvert depuis le
 * Bilan (`?from=bilan`, conservé par ‹ › et le swipe) ramène au Bilan, pas à
 * l'accueil Nutrition. Les bascules par les onglets Nutrition n'ont pas ce
 * paramètre et gardent le retour vers l'accueil.
 */
function retourJournalVersBilan(de: string, vers: string, searchCourant: string): boolean {
  return (
    de === "/nutrition/journal" &&
    vers === "/nutrition/bilan" &&
    new URLSearchParams(searchCourant).get("from") === "bilan"
  );
}

/**
 * Exception au retour « parent logique » : un jour des « 7 prochains jours » de
 * la Revue ouvre l'Agenda (`?from=revue`) ; le retour ramène à la Revue, pas à
 * l'écran parent de l'Agenda.
 */
function retourAgendaVersRevue(de: string, vers: string, searchCourant: string): boolean {
  return de === "/agenda" && vers === "/revue" && new URLSearchParams(searchCourant).get("from") === "revue";
}

/**
 * La Revue s'ouvre depuis la carte d'Aujourd'hui ou depuis la grille « Plus » :
 * le retour revient là d'où l'on vient, sans trancher entre les deux.
 */
function retourRevueVersOrigine(de: string, vers: string): boolean {
  return de === "/revue" && (vers === "/" || vers === "/plus");
}

/**
 * Exception au retour « parent logique » : depuis une fiche du référentiel
 * (classe, médicament, pathologie), le retour suit l'historique réel tant
 * qu'il reste dans le référentiel — on revient ainsi à la pathologie, à la
 * classe ou à la recherche d'où l'on vient, pas toujours à son accueil.
 */
export function retourHistoriqueAutorise(courant: string, arrivee: string, searchCourant = ""): boolean {
  const normaliser = (p: string) => (p.length > 1 ? p.replace(/\/+$/, "") : p);
  const de = normaliser(courant);
  const vers = normaliser(arrivee);
  if (de === vers) return false;
  if (retourJournalVersBilan(de, vers, searchCourant)) return true;
  if (retourAgendaVersRevue(de, vers, searchCourant)) return true;
  if (retourRevueVersOrigine(de, vers)) return true;
  if (!FICHE_REFERENTIEL.test(de)) return false;
  return vers === "/pharmacie/referentiel" || FICHE_REFERENTIEL.test(vers);
}

/**
 * Écran vers lequel le retour (bouton/geste du téléphone) doit ramener
 * depuis `pathname`, indépendamment du chemin réellement parcouru :
 * - l'accueil n'a pas de parent (`null` : c'est là qu'on quitte l'app) ;
 * - un module épinglé en barre du bas ramène à l'accueil ;
 * - un module non épinglé (ouvert depuis la grille « Plus ») ramène à /plus ;
 * - /plus ramène à l'accueil ;
 * - une sous-page remonte d'un segment, jusqu'à la racine de son module.
 */
export function parentRoute(pathname: string, modulesBarreBasse: readonly string[]): string | null {
  const chemin = pathname.length > 1 ? pathname.replace(/\/+$/, "") : pathname;
  if (chemin === "/" || chemin === "") return null;
  if (chemin === "/plus") return "/";

  if (isModuleRootPath(chemin)) {
    return modulesBarreBasse.includes(versModule(chemin)) ? "/" : "/plus";
  }

  // Les fiches du référentiel pharmacie (…/referentiel/<type>/<id>) n'ont pas
  // de page « <type> » : retirer un segment tomberait sur /pharmacie/<matière>/<chapitre>
  // (« Ce chapitre n'existe plus »). Leur parent est l'accueil du référentiel.
  if (FICHE_REFERENTIEL.test(chemin)) {
    return "/pharmacie/referentiel";
  }

  if (EDITEUR_ROUTINE.test(chemin)) return "/musculation";

  // `/nutrition` sert le Carnet (l'onglet de la barre du bas n'a plus de hub) :
  // remonter de `/nutrition/journal` à `/nutrition` rouvrirait le même écran.
  // Le Carnet est donc la racine du module ; Bilan, Menus et Recettes
  // remontent vers lui par le parent « d'un segment » ci-dessous.
  if (chemin === "/nutrition/journal") return parentRoute("/nutrition", modulesBarreBasse);

  // Une feuille d'un autre jour s'ouvre depuis le calendrier de relecture.
  if (FEUILLE_VIDAGE.test(chemin)) return "/journal/calendrier";

  const segments = chemin.split("/").filter(Boolean);
  segments.pop();
  const parent = segments.length ? `/${segments.join("/")}` : "/";
  // Route inconnue hors de tout module : retomber sur l'accueil plutôt que
  // sur un chemin qui n'existe pas.
  if (parent === "/") return "/";
  const parentModule = versModule(parent);
  const moduleParent = NAV_ITEMS.find(
    (item) => item.href !== "/" && (parentModule === item.href || parentModule.startsWith(`${item.href}/`))
  );
  return moduleParent ? parent : "/";
}
