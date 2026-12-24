// Shared Tailwind class fragments for the "Kilio — mobile" design system.
// Keeps cards/buttons/inputs visually consistent across screens.

// `focus-visible:ring-*` (jamais `focus:`, pour ne pas afficher l'anneau au
// clic souris/tap) : anneau détaché du fond (`ring-offset-2`) donc visible
// quel que soit le fond du bouton, y compris sur `primaryButton` (bg-kcal).
const focusRing = "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";

export const card = "rounded-card border border-line bg-surface p-4 shadow-card";
// `cardTight` : toujours une ligne de liste (un ingrédient, une étape, une
// entrée de journal...), jamais un conteneur groupant plusieurs éléments
// indépendants — press state ajouté sans risque de doublon avec un enfant.
// `card` (ci-dessus), lui, sert aussi bien de conteneur de groupe (ex.
// DashboardTachesSection, qui rassemble plusieurs tâches sous un seul
// conteneur `card`) que de formulaire (Add*Toggle) : y ajouter
// `active:scale` ferait "trembler" tout le groupe/formulaire au moindre tap
// sur un champ ou un bouton interne, pas seulement l'élément pressé — non
// modifié ici pour cette raison (voir reports/2026-09-13-fluidite-4-chantiers.md).
export const cardTight = `rounded-row border border-line bg-surface p-3.5 shadow-card transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.985] ${focusRing}`;

// `text-balance` (T-polish) : titres courts (1-3 lignes) répartis plus
// régulièrement entre les lignes, pour éviter une dernière ligne orpheline
// d'un seul mot sur les libellés longs (ex. noms de catégories/objectifs).
export const screenTitle = "font-display text-display leading-[1.1] font-semibold text-ink tracking-[-0.03em] text-balance";
export const sectionTitle = "text-body font-semibold tracking-[-0.01em] text-ink text-balance";
export const eyebrow = "text-small font-medium text-ink-3";


// 16 px (et non 15) : en dessous, iOS zoome la page au focus d'un champ (T15).
export const input = `rounded-2xl border border-control-border bg-surface-alt px-3.5 py-2.5 text-base text-ink outline-none focus:border-kcal/60 transition-colors ${focusRing}`;
// Champ précédé d'une icône posée en `absolute left-3` : réserve la place de l'icône.
export const inputAvecIcone = `${input} pl-10`;
export const label = "text-label font-medium text-ink";
export const errorText = "text-label text-alert";

export const primaryButton =
  `rounded-2xl bg-kcal px-4 py-2.5 font-semibold text-on-kcal transition-[color,background-color,border-color,opacity,transform] active:scale-[0.97] disabled:opacity-60 ${focusRing}`;
export const secondaryButton =
  `rounded-2xl border border-line bg-surface px-4 py-2.5 font-semibold text-ink transition-[color,background-color,border-color,opacity,transform] active:scale-[0.97] disabled:opacity-60 ${focusRing}`;
export const addCard =
  `flex w-full items-center gap-[13px] rounded-card border border-line bg-surface p-4 shadow-card text-left transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.99] ${focusRing}`;
// Pastille de l'icône « + » des cartes d'ajout (T9, `PlusIcon` de components/icons) : aplat vert Kcal, sans le dégradé ni
// la seconde ombre colorée copiés-collés dans chaque *Toggle (Single Shadow
// Rule, One Accent Rule) — un seul endroit à modifier désormais.
export const addCardIcon =
  "flex h-[38px] w-[38px] shrink-0 items-center justify-center rounded-[13px] bg-kcal text-on-kcal";
// Titre et sous-titre d'une carte d'ajout : Inter, pas Sora (réservée aux
// titres d'écran et aux chiffres-clés, The Two-Voice Rule de DESIGN.md).
export const addCardTitre = "text-body font-semibold tracking-[-0.01em] text-ink";
export const addCardSousTitre = "text-caption font-medium text-ink-3";

// Zone de tap étendue à 44 px de haut (T6) sans grossir le bouton visible :
// pseudo-élément transparent débordant de 6 px en haut et en bas (le bouton
// fait ≈ 32 px). Les lignes de liste qui les accueillent ont toutes au moins
// 12 px d'espace vertical, donc pas de chevauchement.
const zoneTap44 = "relative after:absolute after:inset-x-0 after:-inset-y-1.5";

export const ghostButton =
  `${zoneTap44} rounded-xl border border-control-border px-2.5 py-1.5 text-label font-medium text-ink transition-[color,background-color,border-color,opacity,transform] active:scale-[0.97] hover:bg-surface-alt disabled:opacity-60 ${focusRing}`;
// `ghostButton` à icône seule : le bouton est plus étroit que 44 px, donc on
// garantit aussi la largeur de tap (`zoneTap44` n'étend que la hauteur). Variante
// à part pour ne pas élargir les `ghostButton` à texte.
export const ghostButtonIcone = `${ghostButton} inline-flex min-w-11 items-center justify-center`;
// Variante de `ghostButton` dédiée aux flèches de navigation de période
// (Agenda : jour/semaine/mois précédent-suivant) — cible tactile 44×44px
// minimum (h-11 w-11), contrairement à `ghostButton` (compact, utilisé
// ailleurs dans l'app) qu'on ne modifie pas pour ne pas grossir tous ses
// autres usages.
export const navArrowButton =
  `flex h-11 w-11 items-center justify-center rounded-xl border border-line text-ink transition-[color,background-color,border-color,opacity,transform] active:scale-[0.97] hover:bg-surface-alt disabled:opacity-40 ${focusRing}`;
export const dangerButton =
  `${zoneTap44} rounded-xl border border-alert/30 px-2.5 py-1.5 text-label font-medium text-alert transition-[color,background-color,border-color,opacity,transform] active:scale-[0.97] disabled:opacity-60 ${focusRing}`;
// Confirmation d'une action sans retour (« Supprimer », retour arrière qui efface des semaines) : bouton rouge plein
// (DESIGN.md : Rouge Alerte pour le bouton « Supprimer » ; rouge plein réservé aux confirmations sans retour), même
// gabarit que `secondaryButton` pour qu'« Annuler » ne domine plus l'action.
export const dangerPleinButton =
  `rounded-2xl bg-alert px-4 py-2.5 font-semibold text-on-accent transition-[color,background-color,border-color,opacity,transform] active:scale-[0.97] disabled:opacity-60 aria-disabled:opacity-60 ${focusRing}`;
// Lien-texte discret (« Annuler » sous un formulaire) : zone de tap de 44 px.
export const textButton = `relative inline-flex min-h-11 items-center text-label text-ink-2 underline ${focusRing}`;
// Lien « Comprendre » de l'officine (vers une notion du glossaire) : teinte du module, zone de tap étendue par pseudo-élément.
export const LIEN_COMPRENDRE =
  "relative self-start rounded text-left text-label font-semibold text-[var(--accent-officine)] hover:underline after:absolute after:-inset-x-1 after:-inset-y-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";
export const linkButton = `relative after:absolute after:-inset-x-2 after:-inset-y-3 text-label font-semibold text-kcal ${focusRing}`;

// Zone de tap étendue des pills compacts cliquables (chips de filtre,
// « + sous-tâches » : ≈ 25 px de haut) à ≈ 41 px, sans grossir le pill visible.
// Le pseudo-élément déborde de 8 px en haut et en bas ; les conteneurs qui
// l'utilisent gardent donc au moins 16 px entre deux rangées de pills pour ne
// jamais chevaucher la zone du voisin.
export const zoneTapPill = "relative after:absolute after:inset-x-0 after:-inset-y-2";
// Même pill dans une rangée unique : pas de rangée voisine à 16 px, la zone
// atteint donc 44 px. Sur un conteneur qui défile (`overflow-x-auto` rogne aussi en
// hauteur), ajouter `rangeePills` ; deux rangées superposées : 20 px d'écart, padding compris.
export const zoneTapPillRangee = "relative after:absolute after:inset-x-0 after:-inset-y-2.5";
export const rangeePills = "-my-2.5 py-2.5";

// Action texte seule d'une tuile (Modifier, Supprimer…) : pas de contour, pour que
// deux boutons bordés n'écrasent pas chaque tuile d'une grille ; zone de tap de 44 px
// par pseudo-élément. La couleur du texte est donnée par l'appelant.
export const actionTuile =
  "relative rounded-lg px-1.5 py-1.5 text-small font-semibold transition-[color,background-color,transform] active:scale-[0.97] after:absolute after:inset-x-0 after:-inset-y-[6.5px] hover:bg-ink/5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal disabled:opacity-60";

// Carte vide sans icône : bordure pointillée, texte d'aide centré.
export const emptyState =
  "rounded-card border border-dashed border-control-border px-4 py-6 text-center text-small text-ink-2 text-pretty";

export const pillTag =
  "shrink-0 rounded-full bg-surface-alt px-2.5 py-1 text-micro font-semibold text-ink-2";
export const kcalPillTag =
  "shrink-0 rounded-full bg-kcal-soft px-2.5 py-1 text-micro font-bold tabular-nums text-kcal";

// Toujours une ligne de liste représentant une seule entité (une tâche, un
// objectif, une transaction...), jamais un groupe : même raisonnement que
// `cardTight` ci-dessus.
export const listCard =
  "flex flex-col gap-1.5 rounded-row border border-line bg-surface p-3.5 shadow-card transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.985]";

export const checkCircle =
  "flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-full border-2";

export const nameText = "text-body font-medium text-ink truncate";
// Variante pour un nom qui distingue l'élément des autres (étiquette,
// catégorie, ingrédient…) : « Attestation d'assurance habitation » et
// « …véhicule » ne diffèrent qu'à la fin, un « … » les rendrait identiques.
// Le nom passe à la ligne ; le conteneur du texte doit porter `min-w-0`.
export const nameTextComplet = "text-body font-medium text-ink break-words";
// Rangée d'actions d'une ligne de gestion (Modifier, Supprimer…), sous le
// texte et alignée à droite : le nom garde toute la largeur de la carte au lieu
// de pousser les boutons hors de l'écran.
export const actionsLigne = "flex flex-wrap justify-end gap-2";
export const metaText = "text-small text-ink-2 tabular-nums";

// Teinte d'une classe thérapeutique : exige `--classe` posé par un ancêtre
// (voir `styleClasse` dans `lib/pharmacie/couleurClasse.ts`).
export const pillClasse =
  "shrink-0 rounded-full bg-[color-mix(in_oklch,var(--classe)_14%,transparent)] px-2.5 py-1 text-micro font-semibold text-[var(--classe)]";
/** Indication d'une fiche : même teinte (vert Kilio) pour toutes les classes, qui ne portent que l'identité du titre. */
export const pillIndication =
  "max-w-full break-words rounded-full bg-[color-mix(in_oklch,var(--accent-kcal)_14%,transparent)] px-2.5 py-1 text-micro font-semibold text-[var(--accent-kcal)]";
export const titreBlocClasse = "text-small font-semibold uppercase tracking-wide text-[var(--classe)]";
