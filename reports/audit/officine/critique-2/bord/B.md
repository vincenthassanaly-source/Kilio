# Zone « Bord » : Assessment B (détecteur + preuves navigateur et usage réel)

Périmètre : onglet Bord d'une partie (`src/app/(app)/officine/[partieId]/TableauDeBord.tsx`, `Graphiques.tsx`, la barre de jeu et le passage vers l'onglet Savoir dans `PartieView.tsx`, l'atterrissage des liens « Comprendre » dans `Comprendre.tsx`).
Mobile 390 × 844, tactile, clair puis sombre, pile isolée (`e2e/pile-isolee.sh`, faux Supabase neuf à chaque appel).
Captures et scénarios : `$CAPT = /tmp/claude-0/-home-user-Kilio/8802f755-fac7-5efe-abd9-7d76e0c4d714/scratchpad/captures/bord/B` (noté `$CAPT` ci-dessous).

## 1. Détecteur impeccable

| Cible | Commande | Résultat |
|---|---|---|
| `TableauDeBord.tsx`, `Graphiques.tsx`, `PartieView.tsx` | `impeccable detect --json` | `[]`, code 0 : **0 constat** |
| mêmes fichiers | `--no-config` (sans DESIGN.md ni ignores) | `[]`, code 0 |
| tout `src/app/(app)/officine` | `detect --json` | `[]`, code 0 |

- Aucun commentaire `impeccable-disable` dans la zone : le résultat vide n'est pas obtenu par des exclusions.
- Faux positifs : aucun (rien à trier). Faux négatifs : le détecteur statique ne voit ni le décalage de défilement de « Comprendre », ni l'euro orphelin, ni le recouvrement des zones tactiles (tous trouvés en navigateur ci-dessous). Le détecteur n'a pas été lancé en mode URL avec overlay injecté (voir § 5).
- Sortie brute : `$CAPT/detect.json`.

## 2. Preuves navigateur

### 2.1 Mesures automatiques (script `$CAPT/scenarios/mesure.mjs`, sortie `$CAPT/mesures/mesures.json`)

| Mesure | Partie A (semaine 0, clair/sombre) | Partie B (semaine 40, clair/sombre) |
|---|---|---|
| axe-core (wcag2a/aa, 2.1aa, 2.2aa, best-practice) | 0 violation | 0 violation |
| Contraste (règle axe `color-contrast`) | conforme | conforme, liens « Comprendre » en `--accent-officine` compris |
| Cibles tactiles < 44 px (zone `::after` comprise) | 0 sur 8 | 0 sur 12 ; boutons de jeu 46 px de haut |
| Débordement horizontal de page | non (390 px) | non (390 px) |
| Recouvrement de zones tactiles | aucun | **oui** : « Rotation et jours de stock » / « Taux de service », 115 × 16 px |
| Focus clavier (Tab) | ordre logique : jeu → onglets → barre du bas | ordre logique : jeu → onglets → 4 liens Comprendre → barre du bas ; anneau vert visible (`mesures/B-clair-focus-comprendre.png`) |
| Console / réseau | seul le 404 `/_vercel/speed-insights/script.js` (artefact local, hors production Vercel) | idem |
| Chargement jusqu'au contenu | ≈ 2,0 à 2,2 s (dont latence artificielle du faux Supabase) | idem |

Les « débordements » relevés sur les boutons Comprendre (scrollWidth 89 > 85) viennent du pseudo-élément `after:-inset-x-1` qui élargit la zone de tap : faux positif de ma mesure, pas un vrai débordement.

### 2.2 Parcours joués (`parcours.mjs`, une capture par étape)

| Parcours | Étapes | Résultat |
|---|---|---|
| `bord-B-an1-clair` / `-sombre` : ouvrir le Bord semaine 40, défiler jusqu'en bas | 6 | ok (seule anomalie : 404 speed-insights) |
| `bord-A-depart-clair` / `-sombre` : situation de départ | 3 | ok fonctionnel ; défaut visuel (constat 2) |
| `bord-jouer` : Semaine suivante, puis +4 semaines, résumé, rechargement | 17 | ok ; le résumé disparaît au rechargement (constat 4) |
| `bord-comprendre` : liens « Comprendre » MBG et Taux de service, retour navigateur, retour à l'onglet Bord | 11 | ok fonctionnel ; atterrissage décalé (constat 1), retour hors partie (constat 3) |

### 2.3 Sondes ciblées (`$CAPT/scenarios/sonde.mjs`, `sonde2.mjs`, captures `$CAPT/sondes/`)

- **Atterrissage des liens « Comprendre »** : position du titre de la notion relevée toutes les 200 ms après le tap.
  - Marge brute globale : `0` en permanence (bon).
  - Taux de service : `0` pendant 0,8 s, puis **`−326`** une fois la requête comptable arrivée (`scrollHeight` 4254 → 4580).
  - Tiers payant : `0` puis **`−326`** (4369 → 4695).
  - Reproduit sans molette (défilement par `scrollIntoViewIfNeeded`).
- **Retour navigateur** depuis Savoir (arrivé par « Comprendre ») : on atterrit sur `/officine`, la liste des parties, et non sur le Bord.
- **Retour au Bord par l'onglet** : le défilement passe de 515 px à 0. L'utilisateur revient en haut, pas à la carte qu'il lisait.
- **Double tap sur « Semaine suivante »** : une seule semaine jouée (semaine 1). Le verrou `aria-disabled` + garde `enCours` fonctionne.
- **Pendant « +4 semaines »** : `role=status` annonce « Calcul de 4 semaines… », le contenu porte `aria-busy=true` et est atténué (`sondes/sonde-7-pendant-calcul.png`).
- **Résumé « Pendant ces 4 semaines »** : il survit à un aller-retour Compta → Bord, puis disparaît au rechargement (`parcours-bord-jouer/.../17-expect_absent.png`, étape réussie = texte absent).
- **Boutons de jeu à 390 px** : « +13 semaines » passe seul sur une deuxième ligne (y 185 → 239).

## 3. Constats

| # | Gravité | Type | Constat | Preuve | Piste de correction |
|---|---|---|---|---|---|
| 1 | P1 | bug-usage | Un lien « Comprendre » vers une notion du bas du glossaire (Taux de service, Tiers payant) amène d'abord au bon endroit. Environ 0,8 s plus tard, la vue saute de 326 px : le titre de la notion sort par le haut, et l'écran montre la fin de l'explication puis une grande zone vide. La requête comptable (`useQuery` compta) arrive après le `scrollIntoView` unique et agrandit la page de 326 px. L'effet ne se relance pas. Seul « Marge brute globale » n'est pas touché. | `sondes/sonde-1-taux-service.png`, `parcours-bord-comprendre/bord-comprendre/08-click.png` (bon) puis `09-wait.png` (décalé), sortie de `sonde2.mjs` ; `Comprendre.tsx:208-226` | Relancer le défilement quand `compta` est résolu (dépendance `compta.isSuccess` dans l'effet). Sinon, réserver la hauteur du bloc chargé (squelette de même taille), ou rendre le glossaire avant le débrief dépendant de la compta. |
| 2 | P2 | visuel | Départ (semaine 0) : « 2 320 000 € » et « 1 577 295 € » se coupent, et le symbole « € » passe seul à la ligne suivante. Le chiffre-clé à 22 px ne tient pas dans une tuile d'environ 155 px, et `overflow-wrap:anywhere` coupe avant l'euro. | `parcours-bord-A-depart-clair/bord-A-depart-clair/03-scroll.png` ; `TableauDeBord.tsx:34` | Insécable entre le nombre et « € » dans `eurosEntiers`, ou chiffre réduit (`text-title`) au-delà de 7 chiffres, ou tuiles pleine largeur pour les montants annuels. |
| 3 | P2 | ux | Après un lien « Comprendre », le bouton Retour du téléphone quitte la partie et ramène à la liste des parties : l'onglet change par `replaceState`. Revenir par l'onglet « Bord » remet le défilement en haut (515 → 0 px). Dans les deux cas, on perd la carte qu'on lisait. | `sondes/sonde-1b-retour.png` (URL `/officine`), sortie sonde 2 ; `PartieView.tsx:43-50, 148-151` | Pour la navigation « Comprendre » seulement, `pushState` (le Retour ramène au Bord). Mémoriser le défilement du Bord et le restaurer au retour sur l'onglet, ou ajouter un lien « Revenir au tableau de bord » dans la notion ouverte. |
| 4 | P2 | ux | Le résumé « Pendant ces N semaines » n'existe qu'en mémoire (`useState`). Un rechargement, une mise en veille avec rechargement ou une réouverture de la partie le font disparaître définitivement, ainsi que les alertes et réformes des semaines sautées. Il disparaît aussi après une « Semaine suivante ». | `parcours-bord-jouer/bord-jouer/13-expect_text.png` (présent), `17-expect_absent.png` (absent après reload) ; `PartieView.tsx:74, 87` | Garder `depuis` dans l'adresse (`?depuis=1`) ou en `sessionStorage`. Sinon, proposer un « Voir les N dernières semaines » permanent, calculable depuis l'historique déjà chargé (`resumerPeriode` est pur). |
| 5 | P2 | a11y | Après un tap sur « Comprendre », le focus ne va pas sur la notion ouverte. Il retombe sur un conteneur de l'écran (activeElement = bloc d'en-tête de la partie). Au lecteur d'écran ou au clavier, on ne sait pas où on est arrivé. | sortie `sonde.mjs` § 1 (« focus après clic Comprendre : Pharmacie des Tilleuls… ») ; `Comprendre.tsx:224-226` | Après le défilement, déplacer le focus sur le bouton d'accordéon de la notion (`focus({preventScroll:true})`). |
| 6 | P3 | a11y | Carte Stock : les zones tactiles étendues de « Rotation et jours de stock » et « Taux de service » se recouvrent sur 115 × 16 px, car les deux liens sont empilés à 8 px d'écart. Dans la bande commune, le tap va à « Taux de service », plus bas dans le DOM. | `mesures.json` → `B-clair.recouvrements` ; `parcours-bord-B-an1-clair/bord-B-an1-clair/03-scroll.png` ; `TableauDeBord.tsx:10, 37` | `gap-y-4` quand les liens passent à la ligne, ou inset vertical `-inset-y-2`, ou une seule ligne de liens sous la tuile. |
| 7 | P3 | visuel | Un libellé de lien sur deux lignes (« Rotation et jours / de stock ») est centré dans son bouton (alignement par défaut d'un `<button>`), alors que tout le reste de la tuile est aligné à gauche. | `parcours-bord-B-an1-clair/bord-B-an1-clair/03-scroll.png`, sombre `…-sombre/03-scroll.png` ; `TableauDeBord.tsx:10` | Ajouter `text-left` à `LIEN_COMPRENDRE`. |
| 8 | P3 | visuel | À 390 px, la barre de jeu se casse : « +13 semaines » est seul sur une deuxième ligne. Avec le statut vide réservé (`min-h-5`), le premier écran ne montre que deux rangées d'indicateurs, et le lien « Rotation et jours… » est coupé par la barre du bas. | `mesures/B-clair-pleine.png`, sortie sonde § 5 ; `PartieView.tsx:115-128` | Trois boutons sur une ligne (`grid-cols-[1fr_auto_auto]`, libellés « +4 » / « +13 sem. ») ou barre de jeu compacte. |
| 9 | P3 | contenu | Après la première semaine, ni Trésorerie ni Chiffre d'affaires n'ont d'écart « vs semaine précédente » : la semaine 0 n'est pas dans l'historique. La trésorerie de départ (46 400 €), affichée juste avant, n'est pas reprise. | `parcours-bord-jouer/bord-jouer/05-expect_text.png` ; `TableauDeBord.tsx:140, 161` | Pour la semaine 1, comparer à `etat` initial (« +44 055 € depuis la reprise »). |
| 10 | P3 | visuel | Barres des ventes : le dimanche fermé n'est qu'un trait de 2 % à 25 % d'opacité, quasi invisible en sombre. « fermé » n'existe que dans l'`aria-label`. | `parcours-bord-B-an1-sombre/bord-B-an1-sombre/03-scroll.png` ; `Graphiques.tsx:64-66` | Écrire « fermé » (ou « — ») sous la colonne à la place de la barre fantôme. |
| 11 | P3 | coherence-DESIGN | Les tuiles d'indicateur sont des cartes dans une carte (`rounded-row` + `shadow-card` à l'intérieur d'un `card` qui a déjà `shadow-card`) : double ombre. DESIGN.md réserve `rounded-row` aux lignes de liste, et `ui.ts` décrit ce style comme « jamais un conteneur ». | captures B (toutes) ; `TableauDeBord.tsx:31`, `DESIGN.md:286`, `src/lib/ui.ts:10-19` | Tuiles en `bg-surface-alt` sans ombre ni bordure, ou séparateurs, à l'intérieur de la carte. |
| 12 | P3 | contenu | Courbes « Sur les 40 dernières semaines » : l'échelle part de zéro, donc la courbe du CA (29 k à 54 k) est tassée dans le haut du cadre avec un grand blanc dessous. La baisse à 29 210 € se lit à peine sur le trait ; elle se lit dans le texte, mais ce texte est `aria-hidden` (doublon de l'`aria-label`, donc bon pour l'accessibilité). | `parcours-bord-B-an1-clair/bord-B-an1-clair/04-scroll.png` ; `Graphiques.tsx:26-29` | Choix assumé (échelle honnête, PRODUCT.md). Au plus, un point marqué au plus bas. Signalé pour mémoire, pas à corriger d'office. |

Artefacts ignorés conformément au brief : badge « Hors ligne », polices externes, latence de 400 ms. Le 404 `_vercel/speed-insights/script.js` est un artefact de `next start` hors Vercel. La latence ne crée pas le constat 1 : elle le rend seulement visible ; toute réponse comptable plus lente que le rendu le produit.

## 4. Étapes sautées ou échouées

- « +13 semaines » non joué, à la demande du parent (calcul très long avec la latence du faux Supabase). Le résumé de période a été vérifié avec « +4 semaines », même code (`ResumePeriode`).
- Overlay `impeccable live-server` + injection de `detect.js` dans la page : non fait. Le navigateur est piloté par script Playwright dans un espace réseau isolé, inaccessible au live-server. Les preuves navigateur viennent d'axe-core injecté et des mesures DOM.
- Les écritures du faux Supabase (`--mock …/__writes`) remontent à 0 dans `parcours.json`, alors que les semaines se jouent bien (en-tête « semaine 1 », puis « semaine 5 »). Le point d'écoute `__writes` ne semble pas exposé par ce mock, donc je n'ai pas compté les écritures.
- Mesure « fin de page sous la barre du bas » (sonde § 4) invalide : le défilement est porté par `main`, pas par le document. Remplacée par la lecture de `04-scroll.png` : la dernière carte passe bien au-dessus de la barre du bas.

## 5. Ce qui est solide / non vérifié

**Solide** : 0 constat du détecteur ; 0 violation axe dans les deux thèmes ; toutes les cibles ≥ 44 px ; anneau de focus visible et ordre de tabulation logique ; pas de débordement horizontal ; double tap sans double semaine ; état de calcul annoncé (`role=status`, `aria-busy`) ; courbes et barres avec nom accessible chiffré ; résumé de période juste (cumul 197 342 €, écarts signés, réforme de la semaine 3 reprise) et conservé entre onglets.

**Non vérifié** : « +13 semaines » (voir § 4) ; trésorerie négative (alerte rouge `text-alert`) : aucune donnée de test n'y conduit en 4 semaines ; lecteur d'écran réel (seules les propriétés ARIA ont été lues) ; zoom texte 200 % ; vraie latence Supabase en production pour le constat 1 (le mécanisme ne dépend pas de la durée exacte).
