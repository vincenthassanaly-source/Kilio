import { createElement, type ReactNode } from "react";

// Registre unique de tous les items navigables de Kilio : les modules
// "primaires" (historiquement codés en dur dans BottomNav.ITEMS) et les
// modules "secondaires" (historiquement MODULES dans src/lib/modules.ts).
// src/lib/modules.ts et BottomNav lisent tous les deux ce registre, pour
// que la personnalisation de navigation (préférences_navigation) puisse
// épingler n'importe quel item dans n'importe quel emplacement.
export type NavItem = {
  href: string;
  label: string;
  /** Non utilisée par BottomNav (icônes seules) : uniquement pour la grille "Plus". */
  description?: string;
  icon: (color: string) => ReactNode;
  accentVar: string;
};

// Comportement actuel préservé si Vincent ne personnalise rien (voir
// migration-preferences-navigation-2026-09-04.sql).
// « Aujourd'hui » (la racine, ex-« Accueil ») regroupe le jour : agenda, tâches,
// habitudes, repas. Courses prend l'emplacement de l'ancien second tableau de
// bord : c'est le module qu'on ouvre d'une main, en magasin ou en cuisine.
// Un href enregistré qui n'existe plus (« /aujourdhui ») retombe sur le défaut.
export const DEFAULT_MODULES_BARRE_BASSE: readonly string[] = ["/", "/courses", "/nutrition", "/taches"];

const ACCUEIL_ICON = (c: string) =>
  createElement(
    "svg",
    { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
    createElement("path", { d: "M4 11.5 12 4l8 7.5" }),
    createElement("path", { d: "M6 10v9a1 1 0 0 0 1 1h10a1 1 0 0 0 1-1v-9" })
  );

const NUTRITION_ICON = (c: string) =>
  createElement(
    "svg",
    { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
    createElement("path", { d: "M4 6c2.4-1.6 5.6-1.6 8 0v13c-2.4-1.6-5.6-1.6-8 0V6z" }),
    createElement("path", { d: "M20 6c-2.4-1.6-5.6-1.6-8 0v13c2.4-1.6 5.6-1.6 8 0V6z" })
  );

const TACHES_ICON = (c: string) =>
  createElement(
    "svg",
    { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
    createElement("rect", { x: 3.5, y: 3.5, width: 17, height: 17, rx: 3 }),
    createElement("path", { d: "M7.5 12.5l2.5 2.5 6-6" })
  );

const HABITUDES_ICON = (c: string) =>
  createElement(
    "svg",
    { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
    createElement("path", {
      d: "M12 3.5c1.2 2.6-.4 3.9-1.4 5-1.3 1.4-1.9 2.7-1.9 4.2a5.3 5.3 0 0 0 10.6 0c0-1.9-1-3.4-2.1-4.5.2 1.6-.5 2.3-1.2 2.3-1 0-1.4-.9-1.1-2 .4-1.5.4-3.2-2.9-5z",
    })
  );

const AGENDA_ICON = (c: string) =>
  createElement(
    "svg",
    { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
    createElement("rect", { x: 3.5, y: 4.5, width: 17, height: 16, rx: 3 }),
    createElement("path", { d: "M3.5 9.5h17" }),
    createElement("path", { d: "M8 3v3M16 3v3" })
  );

const COURSES_ICON = (c: string) =>
  createElement(
    "svg",
    { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
    createElement("path", { d: "M7 8V6a5 5 0 0 1 10 0v2" }),
    createElement("path", { d: "M5.5 8h13l-1 11.5a1.5 1.5 0 0 1-1.5 1.5H8a1.5 1.5 0 0 1-1.5-1.5L5.5 8z" })
  );

const COLLECTION_ICON = (c: string) =>
  createElement(
    "svg",
    { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
    createElement("path", { d: "M8.5 20.5h9a2 2 0 0 0 2-2v-9" }),
    createElement("rect", { x: 3.5, y: 3.5, width: 12.5, height: 12.5, rx: 2.5 }),
    createElement("circle", { cx: 7.2, cy: 7.2, r: 1, fill: c, stroke: "none" }),
    createElement("path", { d: "M4.5 13l2.7-3.1 3 3.3 2-2.2 3.3 3.5" })
  );

const NOTES_ICON = (c: string) =>
  createElement(
    "svg",
    { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
    createElement("path", { d: "M6 3.5h9l3 3V19a1.5 1.5 0 0 1-1.5 1.5h-10.5A1.5 1.5 0 0 1 4.5 19V5A1.5 1.5 0 0 1 6 3.5z" }),
    createElement("path", { d: "M9 9.5h6M9 13h6M9 16.5h3.5" })
  );

const REGLAGES_ICON = (c: string) =>
  createElement(
    "svg",
    { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
    createElement("circle", { cx: 12, cy: 12, r: 3 }),
    createElement("path", {
      d: "M19.4 13.5c.1-.5.1-1 0-1.5l1.6-1.2-1.5-2.6-1.9.6a5.4 5.4 0 0 0-1.3-.75l-.3-2H10l-.3 2a5.4 5.4 0 0 0-1.3.75l-1.9-.6-1.5 2.6 1.6 1.2c-.1.5-.1 1 0 1.5l-1.6 1.2 1.5 2.6 1.9-.6c.4.3.85.55 1.3.75l.3 2h4l.3-2c.45-.2.9-.45 1.3-.75l1.9.6 1.5-2.6z",
    })
  );

const DOCUMENTS_ICON = (c: string) =>
  createElement(
    "svg",
    { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
    createElement("path", {
      d: "M3.5 8.5a2 2 0 0 1 2-2h4.2l2 2.2h6.8a2 2 0 0 1 2 2v7.3a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z",
    }),
    createElement("path", { d: "M9.7 13.2a2.3 2.3 0 1 1 4.6 0v1.3" }),
    createElement("rect", { x: 9.2, y: 14.5, width: 5.6, height: 4, rx: 1 })
  );

const SCANNER_ICON = (c: string) =>
  createElement(
    "svg",
    { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
    createElement("path", { d: "M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" }),
    createElement("path", { d: "M8 8.5h8M8 12h8M8 15.5h5" })
  );

const PHARMACIE_ICON = (c: string) =>
  createElement(
    "svg",
    { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
    createElement("path", { d: "M10.5 20.5 3.5 13.5a4.95 4.95 0 0 1 7-7l7 7a4.95 4.95 0 0 1-7 7z" }),
    createElement("path", { d: "m8.5 8.5 7 7" })
  );

const MUSCULATION_ICON = (c: string) =>
  createElement(
    "svg",
    { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
    createElement("path", { d: "M6.5 7v10M17.5 7v10" }),
    createElement("path", { d: "M3.5 9.5v5M20.5 9.5v5" }),
    createElement("path", { d: "M6.5 12h11" })
  );

const VIDAGE_ICON = (c: string) =>
  createElement(
    "svg",
    { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
    createElement("path", { d: "M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19l-4 1z" }),
    createElement("path", { d: "M14.5 6.5l3 3" })
  );

const OPINIONS_ICON = (c: string) =>
  createElement(
    "svg",
    { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
    createElement("path", { d: "M12 4v15.5M8 19.5h8" }),
    createElement("path", { d: "M5 7.5h14" }),
    createElement("path", { d: "M5 7.5 2.8 13a2.9 2.9 0 0 0 4.4 0zM19 7.5 16.8 13a2.9 2.9 0 0 0 4.4 0z" })
  );

const FILMS_ICON = (c: string) =>
  createElement(
    "svg",
    { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
    createElement("rect", { x: 3.5, y: 4.5, width: 17, height: 15, rx: 3 }),
    createElement("path", { d: "M8 4.5v15M16 4.5v15M3.5 9.5H8M3.5 14.5H8M16 9.5h4.5M16 14.5h4.5" })
  );

const REVUE_ICON = (c: string) =>
  createElement(
    "svg",
    { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
    createElement("rect", { x: 4, y: 4.5, width: 16, height: 16, rx: 3 }),
    createElement("path", { d: "M8 3v3M16 3v3M4 10h16" }),
    createElement("path", { d: "m9 15 2 2 4-4" })
  );

const CARNET_ADRESSES_ICON = (c: string) =>
  createElement(
    "svg",
    { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
    createElement("path", { d: "M6.5 3.5h11a1.5 1.5 0 0 1 1.5 1.5v14a1.5 1.5 0 0 1-1.5 1.5h-11A1.5 1.5 0 0 1 5 19V5a1.5 1.5 0 0 1 1.5-1.5z" }),
    createElement("circle", { cx: 12, cy: 10, r: 2.4 }),
    createElement("path", { d: "M8.3 16.5a4 4 0 0 1 7.4 0" }),
    createElement("path", { d: "M3.5 8h2M3.5 12h2M3.5 16h2" })
  );

const WISHLIST_ICON = (c: string) =>
  createElement(
    "svg",
    { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
    createElement("path", { d: "M5.5 8.5h13l-1 11a1.5 1.5 0 0 1-1.5 1.4H8a1.5 1.5 0 0 1-1.5-1.4l-1-11z" }),
    createElement("path", { d: "M9 8.5V7a3 3 0 0 1 6 0v1.5" }),
    createElement("path", { d: "M12 12.2l.9 1.8 2 .3-1.45 1.4.35 2-1.8-.95-1.8.95.35-2L9.1 14.3l2-.3.9-1.8z" })
  );

const OFFICINE_ICON = (c: string) =>
  createElement(
    "svg",
    { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: c, strokeWidth: 1.8, strokeLinecap: "round", strokeLinejoin: "round" },
    createElement("rect", { x: 3.5, y: 3.5, width: 17, height: 17, rx: 4 }),
    createElement("path", { d: "M12 8v8M8 12h8" })
  );

// Ordre canonique : les modules primaires (épinglés en barre du bas par
// défaut) puis les modules secondaires. La grille "Plus" liste TOUJOURS
// tous les items (voir resolveOrdreGrillePlus dans
// src/app/actions/preferences-navigation.ts) : un module reste accessible
// depuis /plus même s'il est aussi épinglé en barre du bas, pour ne jamais
// perdre l'accès à un module qu'on aurait délogé de la barre du bas (ex.
// Nutrition ou Habitudes remplacées par un autre module épinglé). L'ordre
// réel affiché à Vincent est piloté par preferences_navigation, résolu par
// resolveOrdreGrillePlus / resolveModulesBarreBasse dans
// src/app/actions/preferences-navigation.ts.
export const NAV_ITEMS: NavItem[] = [
  {
    href: "/",
    label: "Aujourd'hui",
    description: "Ta journée : agenda, tâches, habitudes, repas",
    icon: ACCUEIL_ICON,
    accentVar: "var(--accent-kcal)",
  },
  {
    href: "/nutrition",
    label: "Nutrition",
    description: "Carnet alimentaire et macros",
    icon: NUTRITION_ICON,
    accentVar: "var(--accent-kcal)",
  },
  {
    href: "/taches",
    label: "Tâches",
    description: "Listes de tâches et sous-tâches",
    icon: TACHES_ICON,
    accentVar: "var(--accent-kcal)",
  },
  {
    href: "/habitudes",
    label: "Habitudes",
    description: "Suivi quotidien de tes habitudes",
    icon: HABITUDES_ICON,
    accentVar: "var(--accent-habitudes)",
  },
  {
    href: "/agenda",
    label: "Agenda",
    description: "Calendrier de tes tâches à échéance et de tes événements",
    accentVar: "var(--accent-agenda)",
    icon: AGENDA_ICON,
  },
  {
    href: "/courses",
    label: "Courses",
    description: "Liste de courses",
    accentVar: "var(--accent-courses)",
    icon: COURSES_ICON,
  },
  {
    href: "/collection",
    label: "Collection",
    description: "Collections de photos et de liens vidéo",
    accentVar: "var(--accent-collection)",
    icon: COLLECTION_ICON,
  },
  {
    href: "/notes",
    label: "Notes",
    description: "Notes libres",
    accentVar: "var(--accent-notes)",
    icon: NOTES_ICON,
  },
  {
    href: "/pharmacie",
    label: "Pharmacie",
    description: "Cours, recherche et révision",
    accentVar: "var(--accent-pharmacie)",
    icon: PHARMACIE_ICON,
  },
  {
    href: "/musculation",
    label: "Musculation",
    description: "Séances, routines et progression",
    accentVar: "var(--accent-musculation)",
    icon: MUSCULATION_ICON,
  },
  {
    href: "/opinions",
    label: "Opinions",
    description: "Idées politiques, positions et profil",
    accentVar: "var(--accent-opinions)",
    icon: OPINIONS_ICON,
  },
  {
    href: "/films",
    label: "Films et séries",
    description: "Trouver un film ou une série et voir où les regarder",
    accentVar: "var(--accent-films)",
    icon: FILMS_ICON,
  },
  {
    href: "/journal",
    label: "Journal",
    description: "Écrire à la main pour poser la journée",
    accentVar: "var(--accent-vidage)",
    icon: VIDAGE_ICON,
  },
  {
    href: "/revue",
    label: "Revue",
    description: "Tâches terminées, retards, 7 prochains jours",
    accentVar: "var(--accent-agenda)",
    icon: REVUE_ICON,
  },
  {
    href: "/reglages",
    label: "Réglages",
    description: "Profil, apparence et préférences",
    accentVar: "var(--accent-reglages)",
    icon: REGLAGES_ICON,
  },
  {
    href: "/documents",
    label: "Documents",
    description: "Papiers, photos et PDF classés par catégorie",
    accentVar: "var(--accent-documents)",
    icon: DOCUMENTS_ICON,
  },
  {
    href: "/carnet-adresses",
    label: "Carnet d'adresses",
    description: "Médecin, dentiste, artisans : les contacts à retrouver vite",
    accentVar: "var(--accent-contacts)",
    icon: CARNET_ADRESSES_ICON,
  },
  {
    href: "/wishlist",
    label: "Wishlist",
    description: "Ce que tu aimerais acheter, avec photo et prix estimé",
    accentVar: "var(--accent-wishlist)",
    icon: WISHLIST_ICON,
  },
  {
    href: "/officine",
    label: "Officine",
    description: "Simulation d'officine : apprendre le métier, la compta et la stratégie",
    accentVar: "var(--accent-officine)",
    icon: OFFICINE_ICON,
  },
  {
    href: "/scanner",
    label: "Scanner",
    description: "Numériser des documents en PDF ou en images",
    accentVar: "var(--accent-documents)",
    icon: SCANNER_ICON,
  },
];

// Racines d'URL qui appartiennent à un module du registre sans en être le href :
// les séries vivent sous /series mais font partie du module « Films et séries » (/films).
const ALIAS_MODULES: Record<string, string> = { "/series": "/films" };

/** Ramène un chemin d'alias à celui de son module (« /series/12 » → « /films/12 ») ; les autres chemins sont inchangés. */
export function versModule(pathname: string): string {
  for (const [alias, cible] of Object.entries(ALIAS_MODULES)) {
    if (pathname === alias || pathname.startsWith(`${alias}/`)) return cible + pathname.slice(alias.length);
  }
  return pathname;
}

export function findNavItem(href: string): NavItem | undefined {
  return NAV_ITEMS.find((item) => item.href === href);
}

// Routes "racine" de module au sens de la navigation top-level (voir
// useViewTransitionNavigate) : tous les items du registre, plus /plus elle-même
// — pas un module au sens strict, mais un écran de même niveau que les autres
// dans la barre du bas, d'où l'on peut aussi rejoindre n'importe quel module
// non épinglé. Match exact uniquement (pas de sous-route type /taches/abc),
// pour ne jamais transformer un drill-down en racine-à-racine.
const ROOT_MODULE_PATHS = new Set<string>([...NAV_ITEMS.map((item) => item.href), "/plus", ...Object.keys(ALIAS_MODULES)]);

export function isModuleRootPath(pathname: string): boolean {
  return ROOT_MODULE_PATHS.has(pathname);
}

// Résout le href navigable le plus spécifique pour un pathname donné
// (ex. "/taches/123" -> "/taches"), pour déterminer quel onglet mettre en
// surbrillance dans BottomNav quel que soit l'emplacement où un module est
// épinglé.
export function resolveActiveHref(brut: string): string | null {
  const pathname = versModule(brut);
  let best: NavItem | null = null;
  for (const item of NAV_ITEMS) {
    const matches = item.href === "/" ? pathname === "/" : pathname === item.href || pathname.startsWith(`${item.href}/`);
    if (matches && (!best || item.href.length > best.href.length)) best = item;
  }
  return best?.href ?? null;
}
