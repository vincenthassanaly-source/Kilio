---
name: Kilio
description: App personnelle mono-utilisateur (nutrition, agenda, courses, habitudes...) — mobile d'abord, ton "tableau de bord doux"
colors:
  primary: "oklch(0.495 0.14 165)"
  primary-soft: "oklch(0.495 0.14 165 / 0.12)"
  macro-protein: "oklch(0.52 0.13 265)"
  macro-carbs: "oklch(0.52 0.14 85)"
  macro-fat: "oklch(0.53 0.15 340)"
  warning: "oklch(0.6 0.15 55)"
  alert: "oklch(0.52 0.19 25)"
  background: "oklch(0.97 0.012 95)"
  surface: "oklch(0.995 0.006 95)"
  surface-alt: "oklch(0.935 0.012 95)"
  line: "oklch(0.915 0.01 95)"
  ink: "oklch(0.22 0.02 150)"
  ink-2: "oklch(0.42 0.018 150)"
  ink-3: "oklch(0.52 0.014 150)"
  on-kcal: "oklch(1 0 0)"
  on-accent: "oklch(1 0 0)"
  control-border: "oklch(0.64 0.012 150)"
  module-agenda: "oklch(0.55 0.14 230)"
  module-habitudes: "oklch(0.55 0.14 45)"
  module-courses: "oklch(0.55 0.14 305)"
  module-collection: "oklch(0.55 0.14 280)"
  module-documents: "oklch(0.55 0.14 25)"
  module-planning-travail: "oklch(0.38 0.09 150)"
typography:
  display:
    fontFamily: "Sora, ui-sans-serif, system-ui"
    fontSize: "1.5rem"
    fontWeight: 700
    lineHeight: 1.2
    letterSpacing: "-0.01em"
  body:
    fontFamily: "Inter, ui-sans-serif, system-ui"
    fontSize: "0.9375rem"
    fontWeight: 400
    lineHeight: 1.45
  label:
    fontFamily: "Inter, ui-sans-serif, system-ui"
    fontSize: "0.78125rem"
    fontWeight: 600
    lineHeight: 1.3
  mono:
    fontFamily: "ui-monospace, monospace"
    fontSize: "0.75rem"
    fontWeight: 400
rounded:
  xs: "12px"
  sm: "16px"
  md: "20px"
  lg: "22px"
  xl: "24px"
  pill: "9999px"
components:
  button-primary:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-kcal}"
    rounded: "{rounded.sm}"
    padding: "10px 16px"
  button-primary-disabled:
    backgroundColor: "{colors.primary}"
    textColor: "{colors.on-kcal}"
    rounded: "{rounded.sm}"
    padding: "10px 16px"
  button-secondary:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "10px 16px"
  card:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.lg}"
    padding: "16px"
  card-tight:
    backgroundColor: "{colors.surface}"
    textColor: "{colors.ink}"
    rounded: "{rounded.md}"
    padding: "14px"
  input:
    backgroundColor: "{colors.surface-alt}"
    textColor: "{colors.ink}"
    rounded: "{rounded.sm}"
    padding: "10px 14px"
  chip:
    backgroundColor: "{colors.surface-alt}"
    textColor: "{colors.ink-2}"
    rounded: "{rounded.pill}"
    padding: "4px 10px"
---

# Design System: Kilio

## Overview

**Creative North Star: "Le Tableau de Bord Doux"**

Kilio est l'app personnelle de Vincent : un tableau de bord de vie quotidienne (nutrition, agenda, courses, habitudes, tâches...) pensé pour être rouvert plusieurs fois par jour, sur téléphone, sans jamais fatiguer. L'interface ne cherche pas à impressionner : elle cherche à rester **lisible, calme et instantanément familière**, avec juste assez de mouvement et de douceur pour rendre le quotidien agréable. Tout est arrondi, tout est feutré — un fond ivoire chaud, une encre presque noire teintée de vert olive (écho direct du logo « K »), et une unique couleur d'accent franche qui sert de fil rouge dans toute l'app.

La densité d'information reste modérée : une carte = une idée (un repas, une tâche, une transaction), jamais un tableau dense. Les micro-interactions (pastille active qui glisse dans la barre du bas, transitions de page directionnelles, suppression optimiste avec sortie animée) donnent à l'app une sensation d'app native, alors qu'elle est servie en PWA.

**Key Characteristics:**
- Palette OKLCH entièrement teintée : même les neutres (`ink`, `ink-2`, `ink-3`) portent une pointe de vert, rien n'est gris pur.
- Une seule couleur d'accent "brand" (le vert `--accent-kcal`) porte toute l'interaction primaire ; les autres teintes sont strictement sémantiques (macro, alerte) ou identitaires par module.
- Coins très arrondis partout, avec un rayon qui grandit avec la taille du conteneur (boutons < lignes de liste < cartes hero < barre de nav).
- Plat au repos, une seule ombre douce et ambiante pour signaler "ceci est une carte" — jamais d'ombre dure.
- Deux polices seulement : Sora (display, titres et chiffres-clés) et Inter (tout le reste).

## Colors

Palette OKLCH entièrement teintée verte, construite autour d'un unique accent "brand" et de teintes strictement sémantiques.

### Primary
- **Vert Olive Kcal** (`oklch(0.495 0.14 165)`, ≈ `#00794d` ; assombri depuis `oklch(0.55 0.14 165)` pour atteindre 4,5:1 en texte) : seule couleur "brand"/interactive de l'app — boutons primaires, onglet actif de la nav, anneau de focus, anneau de progression calorique. **The One Accent Rule.** Aucun autre composant interactif (bouton, lien, état actif) n'utilise une autre teinte que celle-ci ; les couleurs de module et de macro restent des indicateurs passifs, jamais des CTA.
- **Vert Olive Kcal Doux** (`oklch(0.495 0.14 165 / 0.12)`) : fond du pastille active en barre de navigation et du tag kcal — jamais utilisé comme fond de bouton plein.

### Secondary — Triade Macro
- **Bleu Protéines** (`oklch(0.52 0.13 265)`) : barre de progression et libellé "Protéines" uniquement.
- **Jaune Glucides** (`oklch(0.52 0.14 85)`) : barre de progression et libellé "Glucides" uniquement.
- **Magenta Lipides** (`oklch(0.53 0.15 340)`) : barre de progression et libellé "Lipides" uniquement.

### Tertiary
- **Ambre Avertissement** (`oklch(0.6 0.15 55)`) : dépassement léger d'un objectif nutritionnel (≤10% au-delà de la cible kcal ou macro) — ton informatif, jamais alarmant. N'est utilisé nulle part ailleurs que ce cas précis.
- **Rouge Alerte** (`oklch(0.52 0.19 25)`) : dépassement net d'un objectif (>10% au-delà de la cible), texte et bouton "Supprimer" uniquement. Un dépassement léger passe par l'Ambre Avertissement ci-dessus, pas directement par le rouge — voir The Graduated Alert Rule.

### Neutral
- **Fond Ivoire Chaud** (`oklch(0.97 0.012 95)`, teinte 95 = légèrement jaune) : fond de page.
- **Surface** (`oklch(0.995 0.006 95)`) : fond des cartes, quasi blanc mais jamais blanc pur.
- **Surface Alt** (`oklch(0.935 0.012 95)`) : fond des inputs, segmented control, pastilles/chips — un cran plus sombre que la carte.
- **Ligne** (`oklch(0.915 0.01 95)`, valeur de `--line` dans `globals.css`, qui fait foi) : bordures hairline (1px) des cartes et inputs.
- **Encre** (`oklch(0.22 0.02 150)`, teinte 150 = vert) : texte principal — pas de noir pur, toujours teinté vert comme le logo.
- **Encre 2 / Encre 3** (`oklch(0.42 0.018 150)` / `oklch(0.52 0.014 150)`) : texte secondaire et tertiaire (labels, meta, placeholders). Encre 2 a été assombrie de 0,50 à 0,42 en clair (≈ 8,3:1 sur `surface`) : à 0,50 elle était presque indiscernable d'Encre 3 (5,9:1 contre 5,4:1). Encre 3 a été assombrie en septembre 2026 (0,64 → 0,55 en clair, 0,54 → 0,64 en sombre) pour passer ≥ 4,5:1 sur `surface` ; elle ne descend jamais sous 11px. Lot 6 (octobre 2026) : 0,52 en clair et 0,66 en sombre, pour atteindre 4,5:1 aussi sur `surface-alt`.
- **Bordure de contrôle** (`--control-border`, `oklch(0.64 0.012 150)` / sombre `oklch(0.54 0.02 195)`) : contour des contrôles non textuels à l'état « off » (cercle non coché de `CheckToggle`, piste d'interrupteur éteint) — ≥ 3:1 sur `surface`. `--line` reste réservé aux séparations décoratives.

**Contraste sur surfaces teintées (octobre 2026, lot 6).** `--ink-3`, `--accent-alert` (clair et sombre) et les trois teintes de macro (clair) atteignent désormais 4,5:1 sur `surface-alt` (et pas seulement sur `surface`) : l'audit avec données avait relevé 4,1 à 4,2:1 sur les pastilles et tuiles de `surface-alt`. Sur les teintes de notes (`--note-*`), le texte secondaire reste en `ink-2` (`ink-3` n'y atteint pas 4,5:1). Le texte d'une étiquette colorée par l'utilisateur est mélangé à 45 % d'`--ink` pour rester lisible quelle que soit la couleur choisie.

### Texte sur accent
- **`--on-kcal`** : texte et icône posés sur un fond `--accent-kcal` plein (bouton primaire, segment actif, FAB). Blanc en clair, encre très sombre (`oklch(0.17 0.02 165)`) en sombre — le blanc sur le vert sombre ne fait que 2,3:1. Classe `text-on-kcal`.
- **`--on-accent`** : même règle pour tout autre fond d'accent plein (icône « + » des cartes d'ajout, pastille d'alerte, coche d'un `CheckToggle` coloré). Classe `text-on-accent`.
- **`--on-agenda`** : variante historique de l'Agenda, même principe.
- Ne jamais écrire `text-white` sur un fond d'accent : il échoue en thème sombre.

### Module Accents (optional)
Chaque module a sa propre teinte identitaire (agenda `230`, habitudes `45`, courses `305`, collection `280`, documents `200`, notes `115`, pharmacie `355`, musculation `20`, officine `195`, films `70`, journal `250`, réglages `150`, planning-travail `150` foncé), toutes construites avec la même formule `oklch(0.55 0.14 <hue>)` que le vert Kcal (`oklch(0.72 0.13 <hue>)` en sombre) — seule la teinte change. Aujourd'hui, Nutrition et Tâches portent le vert Kcal. Documents a quitté la teinte `25` (celle du Rouge Alerte) le 2026-11-23 ; Notes a son propre `--accent-notes` au lieu du bleu Protéines (Semantic-Only Macro Rule). **Exceptions :** Revue reprend `--accent-agenda` (même donnée temporelle que l'Agenda) ; elle n'a pas de teinte propre. Elles servent à colorer l'icône/l'identité de leur module dans la grille "Plus", et la coche des éléments cochables de ce module (Courses en violet, Habitudes en orange : décision du 2026-11-14) ; elles ne remplacent jamais le vert Kcal pour les autres contrôles interactifs d'un module (boutons, segments, champs, FAB).

### Note Tints (optional)
Huit teintes pastel très claires (`--note-sauge`, `--note-peche`, `--note-lavande`, `--note-ciel`, `--note-rose`, `--note-citron`, `--note-menthe`, `--note-argile`) réservées aux fonds de note du module Notes — hors périmètre du Carnet alimentaire, listées ici pour mémoire de complétude du système.

### Named Rules
**The One Accent Rule.** Le vert Kcal est la seule couleur autorisée pour un élément interactif primaire (bouton plein, lien, focus ring, onglet actif), quel que soit le module affiché.
**The Semantic-Only Macro Rule.** Bleu/Jaune/Magenta ne désignent jamais rien d'autre que Protéines/Glucides/Lipides — jamais réutilisées comme couleurs décoratives ailleurs.
**The Graduated Alert Rule.** Un dépassement d'objectif (nutritionnel) n'est jamais binaire : léger (≤10% au-delà de la cible) passe par l'Ambre Avertissement, net (>10%) par le Rouge Alerte. Le rouge — partagé avec les actions destructives — ne s'applique qu'aux dépassements qui le méritent vraiment, pour ne pas transformer un usage quotidien en cadrage anxiogène.

### Exceptions assumées
Écarts volontaires aux règles ci-dessus, documentés pour ne pas être « corrigés » par erreur :
- **Agenda** : les contrôles (sélecteur Jour/Semaine/Mois glissant, FAB, anneau de focus, « Aujourd'hui ») sont en vert Kcal comme partout (One Accent Rule, ancienne exception retirée le 2026-11-10). Le bleu `--accent-agenda` désigne uniquement de la donnée temporelle : blocs d'événement (texte `--on-agenda`, y compris les boutons qui ouvrent un événement dans la liste, la vue Jour et la frise), repère de l'heure courante, points du mois, icône du module. Jamais un contrôle d'action.
- **Échelle de priorité des tâches** : les badges et blocs de priorité (basse / moyenne / haute) utilisent `agenda` / `carbs` / `alert` en **teinte de fond à 10-15 %**, toujours doublée d'un marqueur non chromatique (glyphe ou libellé). Ce sont des indicateurs passifs, jamais des contrôles ; le sélecteur de priorité, lui, est un contrôle segmenté standard (actif en vert Kcal).
- **Barre de navigation** : les labels de la barre du bas sont en 11px (plancher du système).
- **Journal** : teinte `--accent-vidage` (`oklch(0.55 0.14 250)`, identité du module et vignette du calendrier). L'écran d'écriture est **immersif** : pas de barre du bas, une barre d'outils flottante à sa place (stylo, gomme, un bouton d'épaisseur qui fait défiler fin / moyen / épais, annuler/rétablir, puis « Transcrire » en vert Kcal plein avec son mot visible dès 360 px). Les boutons sont collés, sans zone de tap débordante : 40 px sous 26rem, 44 px au-delà, jamais de chevauchement. « Écrire aussi au doigt » vit dans le menu « … » de l'en-tête ; le statut d'enregistrement suit la date sur la même ligne. L'encre est `--ink` (suit clair/sombre) sur la surface, avec des lignes d'écriture `--line` ; les aperçus PNG du calendrier restent en encre sombre sur papier clair quel que soit le thème (image opaque).
- **Musculation** : teinte `--accent-musculation` (`oklch(0.55 0.14 20)`, identité du module). Sa teinte est voisine de `--alert` (25) : ne jamais la placer à côté d'une alerte sans marqueur non chromatique.
- **Officine** : teinte `--accent-officine` (`oklch(0.55 0.14 195)` en clair, `oklch(0.72 0.13 195)` en sombre, identité du module dans le menu Plus). Elle colore uniquement de la donnée et des repères du module : courbes et barres des graphiques (SVG avec `role="img"` et `aria-label`, jamais la couleur seule), barres d'effet estimé et jauge de comparaison au secteur (décoratives, `aria-hidden`, doublées d'une phrase), curseurs et choix de type d'officine (`accent-color`). Les boutons, onglets (segments) et anneaux de focus restent en vert Kcal (One Accent Rule). L'écran d'une partie est **immersif** : pas de barre du bas, une barre de jeu flottante à sa place (même habillage que la barre : `rounded-dock`, `bg-nav`, `shadow-float`), message d'état au-dessus des boutons ; les onglets sont `sticky` sous le haut de l'écran ; tout curseur passe par `officine/Curseur.tsx` (`touch-action: pan-y`, valeur rétablie si le geste devient un défilement). **Chiffres** : libellé en mots simples (`text-label`), terme exact du métier dessous (`text-caption`), montant en Sora ; trois chiffres clés au plus en `text-display` par écran. **Missions** (`officine/missions/`) : l'objectif se lit en un seul grand chiffre et une jauge (barre à la teinte du module, trait `ink` au seuil, libellé qui finit au trait) ; le verdict s'écrit (« Mission réussie », « Mission ratée ») avec une icône, sans étoiles ni confettis ; la courbe du bilan oppose un trait plein (« avec tes choix ») à des tirets (« sans rien changer »), et son tracé qui se découvre une fois (`kl-trace`) est la seule animation de l'écran. En mission, l'effet estimé d'un réglage se compare au réglage de départ, pas au secteur. La ligne entière se touche (icône `InfoIcon` en `ink-3`) et ouvre `FeuilleExplication` (Modal). Les badges de fiabilité, les sources et le nom « CGP » d'une moyenne n'apparaissent que dans ces feuilles et dans le glossaire ouvert ; sur un écran, le repère s'appelle « secteur ». Le secondaire se range dans `Repli` (titre, résumé d'une ligne, chevron), entre des filets et sans carte. Teinte voisine du vert Kcal (165) : un graphique ne doit jamais s'appuyer sur la seule différence de teinte avec une valeur Kcal.
- **Pastilles de Musculation (type de séance, type de série)** : conservées telles quelles, colorées selon le type de séance ou de série, alors que les autres pastilles du système sont neutres (`surface-alt`) ou Kcal. Exception assumée : en pleine séance, le type d'une série doit se lire d'un coup d'œil, sans lire le libellé. Ce sont des indicateurs passifs (jamais des contrôles d'action), toujours doublés de leur libellé ; ne pas les « neutraliser » lors d'une passe d'harmonisation.
- **Avertissement (`--accent-warning`)** : en clair, `oklch(0.53 0.15 55)` (et non 0.6) pour tenir 4,5:1 en texte sur `surface`. Le fond `bg-warning/15` reste une teinte douce.
## Typography

**Display Font:** Sora (600/700/800), fallback `ui-sans-serif, system-ui`
**Body Font:** Inter (400/500/600/700), fallback `ui-sans-serif, system-ui`
**Label/Mono Font:** monospace système (`font-mono` Tailwind par défaut), pour les valeurs chiffrées alignées (ex. `120 / 150 g`)

**Character:** Sora est géométrique et ferme, réservée à ce qui doit "peser" visuellement : titres d'écran et chiffres-clés (kcal consommées, kcal par repas). Inter porte tout le reste — labels, corps de texte, boutons — pour rester neutre et très lisible en petite taille sur mobile.

### Hierarchy
- **Display** (600, 28px / 1.1, tracking −0,03em) : `screenTitle` — titre d'écran ("Carnet alimentaire"), et chiffres-clés isolés (kcal restantes au centre de l'anneau, kcal d'une entrée de repas).
- **Title** (700, 15px) : `sectionTitle` — titres de section ("Résumé du jour", "Repas du jour").
- **Body** (600, 14.5px) : nom d'une entité dans une liste (nom d'un repas, d'une tâche).
- **Label** (600, 12.5–13.5px) : `eyebrow` (date du jour, contexte), onglets de sous-nav.
- **Caption** (400–600, 11–12px) : `metaText`/meta (détail de quantité, libellés de moment de repas en majuscules espacées, labels de la barre de nav du bas). **Plancher : 11px** pour tout texte lisible. Seule exception : les pastilles blanches sur photo (fond noir, contraste élevé).
- **Champs de saisie** : 16px minimum (en dessous, iOS zoome la page au focus) ; un filet global dans `globals.css` l'impose sur écran tactile.

**Échelle observée** (toutes ces tailles sont légitimes) : 11 · 12 · 12,5 · 13 · 13,5 · 14 · 14,5 · 15 · 16 · 17 (titres de carte hero) · 22 (chiffre-clé de carte) · 28px (titre d'écran et chiffre-clé hero).

### Named Rules
**The Two-Voice Rule.** Une app entière tient sur deux polices : Sora uniquement pour les titres et les chiffres qui doivent dominer visuellement, Inter pour absolument tout le reste. Aucune troisième police, aucune variation de graisse Sora en dessous de 600. Concrètement, Sora = titre d'écran (`screenTitle`), chiffres-clés et titre d'un état d'erreur pleine page ; **jamais** les noms de tuiles (grille « Plus »), les titres de cartes d'ajout (`addCardTitre`), ni les titres d'états vides.

## Layout

Mobile d'abord et quasi exclusivement : conteneur unique en colonne (`flex flex-col`), pas de grille multi-colonnes sur les écrans de contenu — le desktop n'est pas un layout cible distinct. Rythme vertical par `gap` Tailwind : `gap-5` (20px) entre grandes sections d'écran (nav secondaire / résumé / liste), `gap-2` à `gap-3` (8–12px) entre éléments d'une même liste, `gap-1.5` (6px) pour les groupes très rapprochés (label + valeur). Padding interne des cartes : 14–18px selon la taille de la carte.

Motifs récurrents de composition :
- **Contrôle segmenté** (pilule `surface-alt` contenant des onglets `rounded-xl` dont l'actif passe en fond `bg-kcal` plein, texte `--on-kcal` ; composant `<SegmentedControl>`) : utilisé aussi bien pour la sous-nav Journal/Recettes que pour le toggle Repos/Entraînement — c'est le motif de choix binaire/multiple de tout le système, jamais de radio ou dropdown à sa place.
- **Barre de navigation flottante** : pilule détachée du bord de l'écran (padding horizontal + `bottom` respectant `env(safe-area-inset-bottom)`), fond flouté (`backdrop-blur-xl`) semi-transparent, jamais collée en pleine largeur.
- **Navigation directionnelle** : chaque changement d'écran (bottom nav, jour précédent/suivant) déclenche une View Transition en glissement horizontal (~200ms, easing `ease-out`) dont le sens dépend de la position relative dans la hiérarchie de nav — jamais un simple fondu par défaut si un sens est connu.
- `prefers-reduced-motion: reduce` est systématiquement respecté (règle globale + `MotionConfig`) : les déplacements (glissements, entrées en montée, pastille de nav, boucles) sont coupés à ~0ms ou remplacés par un fondu de 150 ms (entrées, changement de page, halo de mise en surbrillance en un seul estompage), et les transitions d'état (couleur, opacité, focus) durent 120 ms au lieu d'être supprimées.

## Elevation & Depth

Système **plat avec un soulèvement doux** : deux ombres seulement. `--shadow-card` signale "ceci est un élément détaché du fond" (cartes, lignes) ; `--shadow-float` signale "ceci flotte au-dessus du contenu" (barre du bas, feuilles modales, bouton d'action rapide, menu de recherche, séance flottante). Jamais d'ombre intermédiaire ni d'ombre dure. La séparation entre zones vient d'abord de la couleur de fond (`background` vs `surface` vs `surface-alt`) et de bordures hairline `--line` (1px), pas de l'ombre.

### Shadow Vocabulary
- **Card** (clair : `0 1px 2px oklch(0.3 0.03 150 / 0.05), 0 8px 24px -10px oklch(0.3 0.03 150 / 0.12)` ; sombre : reflet `0 1px 0 oklch(1 0 0 / 0.04) inset` + `0 10px 28px -10px rgba(0,0,0,0.55)`) : cartes et lignes de liste, tout élément "détaché" du fond de page.
- **Float** (`--shadow-float`, clair : trois couches `0 1px 2px / 0 4px 10px -2px / 0 18px 40px -12px` en `oklch(0.3 0.03 150 / 0.06–0.2)` ; sombre : reflet inset + `0 6px 14px -4px` et `0 22px 48px -14px` en noir) : uniquement ce qui recouvre le contenu — barre du bas, `Modal`, bouton d'action rapide, menu de recherche globale, séance flottante.

### Named Rules
**The Two Shadows Rule.** Deux tokens d'ombre existent : `--shadow-card` (posé) et `--shadow-float` (flottant). Ne jamais en introduire un troisième (pas d'ombre "hover" distincte) : un élément est soit posé sur le fond, soit détaché (`card`), soit au-dessus du contenu (`float`).

## Shapes

Le langage de forme est délibérément très arrondi, en écho au squircle du logo "K" : aucun coin vif nulle part dans l'app. Le rayon **augmente avec la taille du conteneur** plutôt que d'être uniforme :
- 12px : petits boutons secondaires (ghost, danger), boutons icône.
- 16px : boutons pleins (primaire/secondaire), champs de saisie, contrôle segmenté.
- 20px : lignes de liste denses (`cardTight`, `listCard`) — une entité par ligne.
- 22px : cartes standard et cartes "ajouter" (`card`, `addCard`).
- 24px : carte "hero" (résumé du jour), grands conteneurs mis en avant.
- 26px : conteneur de la barre de navigation flottante — le plus grand rayon du système.
- Plein (`rounded-full`) : badges/chips, pastilles de tag, cercle de progression, avatar-like `checkCircle`.

Bordures : hairline 1px `--line` sur quasi tout élément de surface (cartes, inputs, boutons secondaires) — jamais de bordure épaisse ni de double bordure.

### Named Rules
**The Escalating Round Rule.** Le rayon d'un élément suit la taille de son conteneur, pas un rayon fixe unique : plus la surface est grande/englobante, plus le coin est arrondi (12px → 26px), jusqu'au plein cercle pour les éléments ponctuels (tags, avatars, anneaux).

## Components

### Buttons
- **Shape:** 16px (`rounded-2xl`) pour primaire/secondaire pleine taille ; 12px (`rounded-xl`) pour ghost/danger/icône compacts.
- **Primary:** fond `--accent-kcal` plein, texte `--on-kcal`, `active:scale-[0.97]` au tap, `disabled:opacity-60`.
- **Secondary:** fond `surface`, bordure `line`, texte `ink` — même géométrie et même feedback tap que le primaire.
- **Ghost / Danger / Link:** sans fond (ou fond transparent avec hover `surface-alt`), texte `ink` (ghost), `alert` (danger) ou `kcal` (link) ; toujours le même `active:scale-[0.97]`.
- **Focus:** anneau `focus-visible:ring-2 ring-kcal ring-offset-2` — jamais sur simple `focus`/clic souris, toujours détaché du fond par l'offset.
- **Cible tactile : 44px minimum.** Les boutons compacts (`ghostButton`, `dangerButton` ≈ 32px, `iconButton` 36px) gardent leur taille visible mais portent une zone de tap étendue (pseudo-élément `after:`) jusqu'à 44px ; `navArrowButton` fait 44×44px en propre.
- **Suppression d'une ligne — un seul style :** le bouton « Supprimer » (ou « Retirer ») posé sur une ligne de liste est un texte **neutre** (`ink-2`), qui ne passe au rouge `alert` qu'au survol/focus ; la suppression est **toujours annulable** (disparition immédiate + toast « Annuler », `supprimerAvecAnnulation`), jamais une boîte de confirmation. Modèle : Courses. Le rouge plein (`dangerButton`) reste réservé aux confirmations d'actions sans retour et aux feuilles de détail.
- **Menu « … » (`<MenuActions>`, `src/components/MenuActions.tsx`) :** les actions de gestion rares d'un écran ou d'une carte (Réorganiser, Modifier, Archiver…) y sont rangées, hors de la lecture. Bouton 44×44 `rounded-xl`, menu `shadow-float`, focus au premier choix, flèches, Échap. Sur les cartes de liste (Notes, Documents…), ces actions vont dans le menu ou dans la fiche/feuille de détail, pas en rangée sous chaque carte.
- **Libellés :** les verbes des boutons suivent la charte « Vocabulaire des actions » de `GLOSSARY.md` (Ajouter / Enregistrer / Supprimer / Retirer / Annuler) ; jamais d'abréviation (« Suppr. »). Dans un dialogue de confirmation déclenché par l'action inverse (ex. « Terminer » sans série validée), le bouton sûr « Garder » est le bouton primaire et l'action destructrice passe en style `dangerButton` (`ConfirmDialog` : `gardePrimaire`).

### Chips / Pills
- **Style:** fond `surface-alt`, texte `ink-2`, entièrement arrondi, 11px semibold — usage neutre (tag générique).
- **Variante Kcal:** fond `--accent-kcal-soft` (12% d'opacité), texte `kcal` — réservée aux tags portant une valeur calorique.

### Cards / Containers
- **Corner Style:** 20–24px selon densité (voir Shapes).
- **Background:** `surface`, bordure hairline `line`.
- **Shadow Strategy:** `--shadow-card` (posé) et `--shadow-float` (flottant) uniquement (voir Elevation & Depth).
- **Internal Padding:** 14px (dense/liste) à 18px (hero).
- **Feedback tap:** les cartes "ligne de liste unique" (`cardTight`, `listCard`) ont un `active:scale-[0.97]` ; les cartes "conteneur de groupe" (plusieurs enfants indépendants) n'en ont volontairement pas, pour ne pas faire "trembler" tout un groupe au tap d'un enfant. Même règle pour une tuile qui contient ses propres contrôles (note avec cases à cocher et épingle) et pour une carte entièrement lien (Documents) : retour en teinte (`hover/active:bg-surface-alt`), pas d'échelle.
- **Grille de notes :** deux colonnes remplies **ligne par ligne** en JS (`repartirEnColonnes`, `lib/notes/colonnes.ts`), pas `columns-2` qui remplit la colonne de gauche d'abord.

### Inputs / Fields
- **Style:** fond `surface-alt`, bordure `line`, 16px de rayon, texte 16px.
- **Focus:** bordure `kcal/60` + même anneau `focus-visible` que les boutons.
- **Erreur:** texte `alert`, `role="alert"` sous le champ concerné (pas de bordure rouge sur le champ lui-même dans le code observé).

### Navigation
- **Barre du bas :** pilule flottante flou verre (`backdrop-blur-xl`, fond `--nav-bg` translucide), items icône + label 11px, pastille de fond active (`--accent-kcal-soft`) qui **glisse** (layout animation Framer Motion) d'un onglet à l'autre plutôt que d'apparaître/disparaître. Anneau `focus-visible:ring-kcal` (sans offset) sur chaque emplacement ; à 360 px avec des libellés longs épinglés, les emplacements rétrécissent (`min-w-0`, label tronqué) au lieu de faire déborder la barre.
- **Grille « Plus » en mode édition :** le tremblement anime la carte intérieure de la tuile, jamais le lien qui porte le transform de dnd-kit ; l'alternance des deux rotations se lit sur la cellule (`.plus-grille > :nth-child(odd|even)`). « Personnaliser la navigation » (Réglages) ouvre `/plus?edition=1`, déjà en mode édition.
- **Contrôle segmenté — composant unique `<SegmentedControl>`** (`src/components/SegmentedControl.tsx`) : pilule `surface-alt`, segments `rounded-xl` de 44px de haut, actif en fond `kcal` + `text-on-kcal`, `aria-pressed`, anneau de focus, option `glissant` (pastille animée). Les variantes « lien » (sous-navigation Journal/Recettes, bascule Repos/Entraînement) réutilisent `SEGMENT_CADRE` et `segmentClasse()` (`src/lib/segmented.ts`). Tout choix à 2-4 options passe par lui — jamais un `<select>`, jamais une couleur de module pour l'actif.
- **États :** actif = couleur `kcal` + `font-weight: 700` ; inactif = `ink-3` + `font-weight: 500`. Toujours `aria-current="page"` sur l'item actif.

### Progress (signature)
- **Anneau circulaire** (SVG, `stroke-dasharray`/`dashoffset` animés par `transition-[width]`/directement en style) : progression calorique du jour, piste `surface-alt`, tracé `accent-kcal` (ou `accent-alert` si dépassé), embout arrondi (`strokeLinecap="round"`), chiffre `font-display` au centre.
- **Barre linéaire fine** (1.5px de hauteur, `rounded-full`) : une par macro (protéines/glucides/lipides), même logique de dépassement → bascule vers `accent-alert`.

## Do's and Don'ts

### Do:
- **Do** réserver `--accent-kcal` (vert) à l'interaction primaire et à l'identité générale de l'app — c'est la seule couleur "cliquable" par défaut.
- **Do** garder les neutres teintés vert OKLCH (`ink`/`ink-2`/`ink-3`/`background`/`surface`) plutôt que d'introduire du gris pur ou un autre hex de neutre.
- **Do** faire grandir le rayon avec la taille du conteneur (12px boutons → 26px barre de nav → plein cercle pour badges/anneaux).
- **Do** utiliser `focus-visible` (jamais `focus`) pour l'anneau de focus clavier, avec `ring-offset-2` pour qu'il reste visible sur fond `kcal`.
- **Do** réduire le mouvement via `prefers-reduced-motion: reduce` globalement (déplacements coupés, fondu court à la place, retours d'état conservés) plutôt que composant par composant : c'est fait globalement (règle `*` dans `globals.css` pour le CSS, `<MotionConfig reducedMotion="user">` dans `providers.tsx` pour framer-motion).
- **Do** rendre les dialogues via `Modal` (portal, focus piégé, Échap) et les overlays plein écran dans un `Portal`.
- **Do** utiliser Sora exclusivement pour les titres d'écran et les chiffres-clés qui doivent dominer visuellement ; Inter pour tout le reste.

### Don't:
- **Don't** introduire une deuxième couleur "brand"/interactive à côté du vert Kcal — les couleurs de macro et de module restent des indicateurs passifs.
- **Don't** ajouter une ombre plus dure ou un troisième niveau d'ombre : le système n'a que deux tokens d'élévation (`--shadow-card`, `--shadow-float`).
- **Don't** utiliser un coin vif (radius 0) ou un rayon uniforme sur tous les composants, quelle que soit leur taille.
- **Don't** ajouter `active:scale` à une carte "conteneur de groupe" englobant plusieurs éléments indépendants (formulaires, sections listant plusieurs entités) — réservé aux cartes représentant une entité unique.
- **Don't** utiliser une police tierce ou une graisse Sora sous 600 : la hiérarchie typographique du système repose sur seulement deux familles et une plage de graisses restreinte.

## Tokens de finition (polish premium)

- **Typographie** : huit tailles nommées remplacent les `text-[Npx]` arbitraires — `text-micro` (11 px), `text-caption` (12), `text-small` (13), `text-label` (14), `text-body` (15), `text-heading-sm` (17, titre de carte), `text-heading` (22, chiffre-clé et titre secondaire) et `text-display` (28, titre d'écran). Les demi-pixels historiques (11,5 / 12,5 / 13,5 / 14,5 / 15,5) sont arrondis au palier supérieur ou inférieur le plus proche. Les anciens 18 et 20 px sont ramenés à 17 et 22. Les titres `h1`–`h3` sont équilibrés (`text-wrap: balance`) et les paragraphes `p` évitent les lignes orphelines (`text-wrap: pretty`).
- **Rayons** : `rounded-row` (20 px, lignes de liste), `rounded-card` (22 px, cartes et feuilles), `rounded-hero` (24 px), `rounded-dock` (26 px, barre du bas).
- **Mouvement** : toutes les animations CSS et transitions de vue utilisent `var(--ease-out)` (jamais `ease-out` générique) ; les transitions des boutons et cartes sont explicites (`transition-transform`) plutôt que `transition` global.

## Exception : la fiche Mémo

La fiche de posologie (`/memo/<id>`) est un écran plein, sans barre du bas, sur fond vert profond (jetons `--m-*` de `.memo-fiche` dans `globals.css`). Chiffres de dose jusqu'à 132 px, boutons de forme ou d'indication en bas, poids vide à chaque ouverture.
L'accueil et la révision du Mémo reprennent ce vert (classe `.memo-vert`) en gardant la barre du bas, teintée elle aussi.
