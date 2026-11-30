# Critique impeccable n° 2, zone Savoir : Assessment B (détecteur + preuves navigateur)

Zone : onglet Savoir (`src/app/(app)/officine/[partieId]/Comprendre.tsx`, montage dans `PartieView.tsx`), glossaire et notions, recherche, carte EBE, liens « Voir le chiffre dans le jeu » et « Voir la notion », légende Confiance.
Mobile 390 × 844, thèmes clair et sombre, pile isolée (`e2e/pile-isolee.sh`), app buildée.
Captures : `$CAPT = /tmp/claude-0/-home-user-Kilio/8802f755-fac7-5efe-abd9-7d76e0c4d714/scratchpad/captures/savoir/B` (scénarios dans `$CAPT/scenarios/`, parcours dans `$CAPT/parcours/`, mesures dans `$CAPT/mesures*/`).

## 1. Détecteur `impeccable detect`

| Cible | Résultat |
|---|---|
| Source : `Comprendre.tsx`, `PartieView.tsx`, dossier `[partieId]/` | `[]`, code 0 : aucune règle déclenchée sur le TSX (le détecteur lit mal le JSX + classes Tailwind ; « propre » ne prouve rien ici) |
| URL `…/officine/<A>?onglet=comprendre`, `--viewport 390x844` | 3 avertissements, code 2 (`$CAPT/detect-url-0001.json`) |
| URL `…/officine/<B>?onglet=comprendre`, `--viewport 390x844` | 3 avertissements, code 2 (`$CAPT/detect-url-0002.json`) |

Règles déclenchées (identiques sur A et B) :

- `overused-font` (Inter, 93 % du texte). **Faux positif** : DESIGN.md impose Inter pour le corps de texte (« Two-Voice Rule », DESIGN.md:109 et :170).
- `cream-palette` (fond `rgb(247,245,236)`). **Faux positif** : le « fond ivoire chaud » est voulu (DESIGN.md:100).
- `nested-cards` : « Card inside card (and 5 more) » sur A, « (and 6 more) » sur B, sélecteur `#indicateur-chiffreAffaires`. **Vrai positif** : chaque carte d'indicateur (`rounded-row border bg-surface shadow-card`, Comprendre.tsx:92) est posée dans la carte de section « Indicateurs clés » (`card`, Comprendre.tsx:286). Cela fait deux bordures et deux ombres empilées. DESIGN.md réserve ce style de ligne à « une ligne de liste, jamais un conteneur » (`cardTight`, src/lib/ui.ts:10-19).

Pas d'injection de l'overlay `detect.js` dans le navigateur : le réseau de la pile est privé et le scan d'URL fait par la CLI couvre le même rendu. Aucun overlay visuel n'est donc revendiqué.

## 2. Preuves navigateur et usage réel

### Parcours joués (7 scénarios, 54 étapes, aucune étape en échec)

| Scénario | Thème | Ce qui est vérifié | Résultat |
|---|---|---|---|
| 01-A-glossaire-clair | clair | A sem. 0 : légende Confiance, recherche « tfr », sans résultat, « generique » sans accent, EBE, « Voir le chiffre », rechargement | OK sauf « Voir le chiffre » sans cible réelle (constat 4) |
| 02-B-indicateurs-clair | clair | B sem. 40 : « Règle et source » de l'EBE → « Voir la notion » → « Voir le chiffre » (aller-retour), recherche « stock » → jours de stock | aller-retour fonctionnel (`02-…/06-wait.png`, `08-wait.png`, `12-wait.png`) |
| 03-B-jouer-depuis-savoir | clair | jouer une semaine depuis Savoir avec recherche et notion ouvertes | état perdu (constat 2) |
| 04-A-ebe-absent | clair | A sem. 1 : EBE pas encore calculé, « Voir le chiffre » de la notion EBE | lien sans effet (constat 1) |
| 05-B-depuis-bord | clair | lien « Comprendre » du Bord → notion ouverte dans Savoir, retour Bord, retour arrière | fonctionne (`05-…/03-wait.png`) ; retour arrière → `/officine` (constat 14) |
| 06-A-sombre | sombre | légende, recherche BFR | lisible (`06-…/04-click.png`) |
| 07-B-sombre | sombre | « Règle et source » de la trésorerie | lisible ; chemin de fichier affiché (constat 9) |

Mesures complémentaires (scripts `$CAPT/mesure.mjs`, `mesure2.mjs`, `mesure3.mjs`) : zones tactiles, contrastes (couleurs OKLCH converties par canvas), axe-core 4 thèmes × parties, parcours au clavier, état après « Semaine suivante », ordre des résultats de recherche.

### Console et réseau
- Une seule erreur, à chaque chargement : `404 /_vercel/speed-insights/script.js` + « Refused to execute script… MIME type ». C'est un artefact de l'environnement (pas de Vercel en local), pas de la zone. Aucune autre erreur console, aucune exception, aucune requête de la zone en échec.
- Chargement de l'onglet par l'adresse : 2,4 à 3,2 s jusqu'à l'affichage de « Glossaire ». Ce temps inclut la latence artificielle du faux Supabase, qui n'est pas à signaler.

### Débordements
- Aucun débordement horizontal de la page (390 px), clair et sombre, tout déplié (18 notions + toutes les règles). Les seuls éléments « coupés » relevés sont des `.sr-only` (attendu).

### Zones tactiles < 44 px (tout déplié, `$CAPT/mesures/mesures.json`)
- `<summary>` « Que veut dire « Confiance A, B, C ou N » ? » : **324 × 20 px**, sur les 4 combinaisons de thème et de partie. Seul le texte est touchable : le padding de la carte `details` (p-4) ne l'est pas.
- Liens de source (`LigneSource`, Comprendre.tsx:60) : 13 à 15 liens par écran, 39 px de haut (2 lignes) et **20 px** pour « ameli.fr : Les honoraires… » (1 ligne). Ils sont sous la règle des 44 px de DESIGN.md:233 et le dernier est sous 24 px (WCAG 2.5.8).
- Conformes : « Règle et source » et en-têtes de notion (`min-h-11`, 44 px), « Voir la notion » et « Voir le chiffre dans le jeu » (zone étendue par `after:-inset-y-3`), champ de recherche, « Réessayer » (`textButton`, min-h-11).

### Contrastes (305 nœuds texte mesurés par thème, partie B tout déplié)
- **Aucun échec** sur les seuils 4,5:1 et 3:1. Ratios minimaux en clair : lien `--accent-officine` 4,69:1, `ink-3` 5,41:1, pastille « Confiance » 6,97:1, placeholder de recherche 4,56:1. En sombre : `ink-3` 5,65:1, lien 7,5:1, placeholder 4,82:1.
- Le lien teinte officine en clair (4,69:1) et le placeholder (4,56:1) passent de justesse : à surveiller si les teintes bougent.

### axe-core
- 0 violation (A et B, clair et sombre, tout déplié).

### Focus et clavier
- Anneau de focus vert Kcal visible sur le `summary` et les boutons dépliants (`$CAPT/mesures/B-clair-focus-0.png`). Sur le `summary`, l'anneau entoure une ligne de 20 px collée au texte (même capture).
- Après « Voir le chiffre dans le jeu » au clavier, la page défile jusqu'à la carte (`$CAPT/mesures/B-clair-saut-clavier.png`) mais **le focus reste sur le lien du glossaire**. La touche Tab suivante envoie sur « Aujourd'hui » de la barre du bas (`B-clair-saut-clavier-tab.png`, mesure `apresTab.focus = "Aujourd'hui"`) : constat 3.

## 3. Constats

| # | Gravité | Type | Constat | Preuve | Piste de correction |
|---|---|---|---|---|---|
| 1 | P1 | bug-usage | **Lien mort** : de la semaine 1 à la semaine 7, la notion EBE affiche « Voir le chiffre dans le jeu », mais la carte `#indicateur-ebe` n'existe pas encore (EBE avant 56 jours). Le toucher ne fait rien : pas de défilement, pas de message. | `$CAPT/parcours/04-A-ebe-absent/08-click.png` et `09-wait.png` identiques ; Comprendre.tsx:336 vise `indicateur-${cle}` sans vérifier son existence, Comprendre.tsx:225 ignore `null` en silence | Si l'indicateur n'est pas dans `explications`, viser le paragraphe « L'EBE apparaît après 8 semaines… » (Comprendre.tsx:305), ou remplacer le lien par ce texte dans la notion. |
| 2 | P1 | bug-usage | **Jouer une semaine depuis Savoir efface tout l'état de lecture** : la recherche (« marge » → vide), la notion ouverte (MBG) et la « Règle et source » dépliée. Le composant est remonté parce que sa `key` contient `partie.semaine`. L'utilisateur qui lit une notion puis avance d'une semaine perd sa place. | `$CAPT/mesures3/mesures3.json` (`avant.q = "marge"`, 2 dépliés ; `apres.q = ""`, 0 déplié), `$CAPT/mesures3/avant-jouer.png`, `apres-jouer.png` ; PartieView.tsx:167 | Retirer `partie.semaine` de la `key` du composant Comprendre (garder `notion`), ou remonter `recherche` et `ouverts` dans PartieView. |
| 3 | P2 | a11y | « Voir le chiffre dans le jeu » et « Voir la notion » font défiler la page sans déplacer le focus. Au clavier ou au lecteur d'écran, on reste dans le glossaire et la touche Tab suivante sort vers la barre du bas. Rien n'annonce l'arrivée sur la carte. | `$CAPT/mesures/B-clair-saut-clavier-tab.png` ; mesures `saut.focusSur = "Voir le chiffre dans le jeu"`, `apresTab.focus = "Aujourd'hui"` ; Comprendre.tsx:224-226 | Après `scrollIntoView`, appeler `focus()` sur la cible (titre `h3` ou carte avec `tabIndex={-1}`). |
| 4 | P2 | ux | Partie neuve (semaine 0) : « Voir le chiffre dans le jeu » remonte d'environ 120 px vers « Rien à expliquer pour l'instant ». Le déplacement est à peine visible et rien ne dit pourquoi il n'y a pas de chiffre. Le lien promet ce qu'il ne peut pas tenir. | `$CAPT/parcours/01-A-glossaire-clair/09-click.png` → `11-wait.png` ; Comprendre.tsx:336 | Sans rapport, masquer le lien ou le remplacer par « Le chiffre apparaîtra après votre première semaine ». |
| 5 | P2 | a11y | Le `summary` de la légende Confiance fait 20 px de haut (cible sous 44 px et sous 24 px). La carte `details` autour paraît touchable mais son padding n'est pas actif. | `$CAPT/mesures/mesures.json` (`SUMMARY 324×20`, 4 combinaisons) ; `01-A-…/01-goto.png` ; Comprendre.tsx:274-275 | Mettre le padding sur le `summary` (`block p-4 min-h-11`) et l'enlever de `details`. |
| 6 | P2 | ux | La recherche est un simple « contient » : « fond de roulement » (singulier) donne **0 notion sur 18**, alors que « Fonds de roulement » et « Besoin en fonds de roulement » existent. | `$CAPT/mesures3/mesures3.json` (`fondSingulier : "0 notion sur 18"`) ; glossaire.ts:350-357 | Chercher mot par mot et tolérer le « s » final (ou une distance d'édition de 1). |
| 7 | P2 | ux | Les résultats sont triés par ordre alphabétique et non par pertinence. Pour « marge », « Marge brute globale » arrive 5ᵉ sur 6, après « Achat direct », « Démarque », EBE et « Grossiste » (trouvés dans le texte de la définition). Pour « stock », « Rotation et jours de stock » arrive 4ᵉ sur 5. | `$CAPT/mesures3/mesures3.json` (`ordreMarge`, `ordreStock`) ; `03-B-…/03-click.png` ; glossaire.ts:354 | Mettre d'abord les correspondances sur le terme ou le sigle, puis celles de la définition. |
| 8 | P2 | ux | Partie avancée : le glossaire commence après le débrief, la légende et 7 cartes d'indicateurs, soit plusieurs écrans de défilement. Le nom accessible de l'onglet promet pourtant « explications et glossaire ». Il n'y a ni ancre ni raccourci vers la recherche. | `$CAPT/parcours/02-B-…/09-fill.png` (le champ n'apparaît qu'après 7 cartes) ; Comprendre.tsx:285-313 | Mettre un lien « Glossaire » ou le champ de recherche en tête de l'onglet, ou replier les indicateurs. |
| 9 | P2 | contenu | Une source montre un chemin de code à l'utilisateur : « Modèle du moteur de simulation (moteur/semaine.ts), hypothèse non sourcée ». | `$CAPT/parcours/07-B-sombre/04-scroll.png` | Écrire « Modèle de la simulation (hypothèse non sourcée) ». |
| 10 | P2 | coherence-DESIGN | Les cartes d'indicateurs sont imbriquées dans une carte de section : double bordure et double ombre. Le détecteur relève 6 à 7 cas. | `detect-url-0002.json` (`nested-cards`) ; Comprendre.tsx:92 dans :286 ; DESIGN.md (`cardTight` « jamais un conteneur ») | Retirer la carte de section autour de la grille (titre + grille à plat) ou alléger les cartes internes (filet seul, sans ombre). |
| 11 | P3 | contenu | Carte EBE : le même ratio est écrit à deux précisions, « 10,0 % du chiffre d'affaires » puis « 9,99 % depuis le début de l'exercice ». | `$CAPT/parcours/02-B-…/04-screenshot.png` | Une seule précision (2 décimales, comme la référence 10,13 %), ou une seule mention. |
| 12 | P3 | contenu | La remise génériques est marquée « Proche » alors que le texte dit « Dans la fourchette observée (25 % à 30 %) ». Le libellé du verdict contredit la phrase. | `$CAPT/parcours/02-B-…/12-wait.png` | Verdict « Dans la fourchette » quand la valeur est dans l'intervalle. |
| 13 | P3 | visuel | Coupure typographique : « (25 % à 30 » puis « %) : 28,0 % » à la ligne. L'espace avant « % » est sécable. | `$CAPT/parcours/02-B-…/12-wait.png`, `06-A-sombre/04-click.png` | Espace fine insécable (U+202F) avant « % » dans les textes de comparaison. |
| 14 | P3 | ux | Arrivé dans Savoir par « Comprendre » depuis le Bord, le retour arrière du navigateur quitte la partie (`/officine`) au lieu de revenir au Bord. La notion demandée n'est pas non plus dans l'adresse : un rechargement la referme. | `$CAPT/parcours/05-B-depuis-bord/parcours.json` (étape 6 → `/officine`) ; PartieView.tsx:49 (`replaceState`) | Pour ce saut contextuel seulement, `pushState` avec `?onglet=comprendre&notion=<id>`. |
| 15 | P3 | a11y | Liens de source de 20 à 39 px de haut, sous la règle des 44 px de DESIGN.md:233. Le plus court (« ameli.fr… », une ligne) fait 20 px. | `$CAPT/mesures/mesures.json` (`petites`, tag `A`) ; Comprendre.tsx:60 | Zone de tap étendue `after:-inset-y-3` comme `LIEN_NOTION`. |
| 16 | P3 | coherence-DESIGN | La légende Confiance garde le triangle natif du navigateur (« ▶ / ▼ »), alors que les autres dépliants de l'onglet ont le chevron maison à droite. | `$CAPT/parcours/01-A-…/01-goto.png` et `04-click.png` | `list-none` + composant `Chevron` à droite, comme `BOUTON_DEPLIANT`. |
| 17 | P3 | ux | Le défilement vers une notion ou une carte colle la cible au bord haut de l'écran, sans marge. Le titre se retrouve sous la zone d'état ou de l'encoche. | `$CAPT/parcours/02-B-…/06-wait.png`, `08-wait.png` ; Comprendre.tsx:225 (`block: "start"`) | `scroll-mt-4` (ou plus selon la zone sûre) sur `article[id^=indicateur-]` et `li[id^=terme-]`. |
| 18 | P3 | contenu | « Règles appliquées » répète la même source CGP deux fois de suite sous deux règles voisines, ce qui allonge la carte trésorerie. | `$CAPT/parcours/07-B-sombre/04-scroll.png` | Regrouper les règles par source ou citer la source une fois. |

## 4. Étapes sautées ou échouées

- **Overlay `detect.js` injecté dans la page** : non fait. Le réseau de la pile est isolé, et le scan d'URL de la CLI (même moteur, viewport 390) le remplace. Aucun overlay n'est revendiqué.
- **Ordre des parcours et état** : les scénarios ont tourné dans une seule pile sans `--reset`. Les scénarios 05 à 07 et `mesure.mjs` ont donc vu B en semaine 41 et A en semaine 1 (après les scénarios 03 et 04). L'état « A semaine 0 » n'a été mesuré qu'au scénario 01 et dans `mesure2.mjs` (partie Asem0). Les constats ne dépendent pas de cet ordre.
- **Captures pleine page** (`*-repos-pleine.png`) : sous le premier écran, le contenu est vide. C'est un artefact de capture (contenu révélé au défilement), pas observé en usage réel puisque les captures avec défilement sont complètes. Il n'est pas compté comme constat.
- **Mesure du défilement par `window.scrollY`** : elle reste à 0. L'écran défile probablement dans un conteneur interne, donc le saut a été vérifié sur les captures et par `getBoundingClientRect` (carte à `top = 0`).
- **Compteur d'écritures du faux Supabase** : 0 partout, y compris pour « Semaine suivante ». Le point `__writes` ne semble pas exposé par ce mock. L'onglet Savoir est en lecture seule, donc rien n'est perdu.

## 5. Ce qui est solide

- Aller-retour « Voir la notion » ↔ « Voir le chiffre dans le jeu » fonctionnel quand la carte existe. Le lien « Comprendre » du Bord ouvre bien la bonne notion dépliée (`05-…/03-wait.png`).
- Recherche insensible aux accents et à la casse (« generique », « tfr »). Compteur « n notions sur 18 » en `role=status`. État vide clair.
- 0 violation axe-core, aucun échec de contraste dans les deux thèmes, aucun débordement horizontal à 390 px tout déplié.
- L'onglet survit au rechargement (`?onglet=comprendre`). Le thème sombre est lisible et cohérent.
- Badges Confiance avec leur sens en `sr-only`, sources externes annoncées « s'ouvre dans un nouvel onglet », `aria-expanded` et `aria-controls` sur tous les dépliants.

## 6. Non vérifié (et pourquoi)

- Lecteur d'écran réel (VoiceOver, TalkBack) : pas disponible dans le conteneur. Seuls l'arbre d'accessibilité et axe-core ont été vérifiés.
- Échec du calcul de l'EBE (branche « L'EBE n'a pas pu être calculé. Réessayer ») : le faux Supabase ne permet pas de provoquer cette erreur de façon ciblée.
- Comportement avec le clavier virtuel iOS (masquage de la barre du bas, zoom au focus) : Chromium headless seulement.
- Liens de source externes (ameli, Légifrance) : réseau isolé, leur validité n'est pas contrôlée.
