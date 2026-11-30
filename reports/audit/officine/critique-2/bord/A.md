# Critique impeccable n° 2 : zone « Bord », Assessment A (revue de design)

Agent A, isolé (n'a lu ni l'ancien audit, ni les constats, ni le rapport de l'agent B). Mode « Operate ».
Sources lues : `PRODUCT.md`, `DESIGN.md`, `TableauDeBord.tsx`, `Graphiques.tsx`, `PartieView.tsx`, `lib/officine/resume.ts`,
`app/actions/officine.ts` (chargerPartie), `lib/officine/moteur/semaine.ts` (alertes).
Captures (hors dépôt) : `$CAPT = /tmp/claude-0/-home-user-Kilio/8802f755-fac7-5efe-abd9-7d76e0c4d714/scratchpad/captures/bord/A`
- `parcours/` : `b-clair`, `b-sombre` (Bord de la partie B, « Comprendre », retour du navigateur), `a-clair`, `a-sombre` (partie A : départ, 1 semaine, +4, +13, changement d'onglet, rechargement).
- `parcours2/` : `b-scroll-*`, `a-scroll-*` (défilement complet du Bord, avant et après « +13 semaines »).
Mobile 390 px, clair puis sombre. Tous les parcours ont abouti. Seule anomalie technique : le 404 de `/_vercel/speed-insights/script.js` (artefact d'environnement).

## Verdict de spécificité du design

**Assez spécifique sur le contenu, générique dans sa forme.** Ce qui est propre au produit, ce sont le vocabulaire (marge brute globale,
tiers payant, jours de stock, taux de service), l'échelle des courbes qui part de zéro, les valeurs écrites sous les traits, les barres
par jour avec le dimanche fermé et les liens « Comprendre » vers le glossaire. La composition, elle, est une grille de six tuiles
identiques suivie de cartes empilées : c'est un gabarit de tableau de bord SaaS générique, qui pourrait servir à n'importe quel produit.
Rien dans la mise en page ne dit ce qu'il faut regarder **d'abord** dans une officine (trésorerie contre dettes, marge contre CA) ni
**pourquoi** un chiffre a bougé. Pour un outil dont le but est d'« apprendre en jouant », le Bord montre bien les chiffres, mais il ne
raconte pas la semaine.

## Heuristiques de Nielsen (0-4)

| # | Heuristique | Note | Justification |
|---|---|---|---|
| 1 | Visibilité de l'état du système | 3 | Annonce « Calcul… » puis « Semaine jouée. », contenu atténué et `aria-busy` (`PartieView.tsx:202-219`), écart à la semaine précédente. Mais la carte de résumé disparaît au rechargement (`a-clair/16-wait.png`). |
| 2 | Correspondance avec le monde réel | 3 | Termes du métier justes, dates en clair, « semaine du 4 oct. au 10 oct. ». Mais « Stock » est exprimé en € au départ et en jours ensuite, et un lundi de Pâques fermé n'est jamais nommé. |
| 3 | Contrôle et liberté | 2 | Le retour du navigateur depuis Savoir (après « Comprendre ») fait sortir de la partie vers la liste (`b-clair/07-wait.png`). Savoir n'offre aucun « Revenir au Bord ». |
| 4 | Cohérence et standards | 3 | Tokens, rayons, Sora sur les chiffres-clés et teinte officine sur les données sont conformes à DESIGN.md. Écarts : les liens « Comprendre » ne sont pas alignés de la même façon (centrés et coupés sur deux lignes dans la tuile Stock), l'unité de « Stock » change. |
| 5 | Prévention des erreurs | 3 | Le Bord est en lecture seule. Les clics répétés sont ignorés (`aria-disabled`). Peu d'erreurs possibles. |
| 6 | Reconnaissance plutôt que rappel | 2 | Les liens vers les notions n'existent qu'après la 1re semaine (aucun sur l'écran de départ). Le résumé de période ne rappelle pas la trésorerie de départ, qui est pourtant connue (`a-scroll-clair/09-expect_text.png`). |
| 7 | Flexibilité et efficacité | 2 | Seul accélérateur : +4 / +13. Rien pour comparer deux semaines ou voir la valeur d'un jour (les barres n'affichent aucun montant visible). |
| 8 | Esthétique et minimalisme | 2 | Six tuiles de même poids, sans hiérarchie. Grand vide sous les courbes collées en haut du cadre. Résumés des courbes en une ligne de texte continue. |
| 9 | Diagnostiquer et se relever des erreurs | 2 | « Rien à signaler cette semaine » s'affiche à côté d'une trésorerie à −35 598 € (`a-scroll-clair/11-wait.png`). Les écarts sont donnés sans cause. |
| 10 | Aide et documentation | 3 | Liens « Comprendre » contextuels vers le glossaire sourcé (niveau de confiance, source CGP). Absents de l'écran de départ, de la trésorerie et de « À payer ». |
| | **Total** | **25/40** | Correct et soigné, avec des manques réels d'explication et de navigation. |

## Charge cognitive

Échecs de la checklist (4 sur 8, **charge élevée**) :
- **Hiérarchie visuelle** : six indicateurs de même taille et de même graisse. « À payer (fournisseurs) 201 808 € » pèse autant que le CA (`a-scroll-clair/11-wait.png`).
- **Découpage (≤ 4 par groupe)** : six indicateurs dans un même groupe (`TableauDeBord.tsx:147-172`). Au départ, six tuiles aussi (`:71-78`).
- **Mémoire de travail** : pour comprendre une baisse de trésorerie, il faut se rappeler la mensualité vue au départ ou aller dans Compta. Après « +13 semaines » depuis la semaine 0, le résumé n'affiche que les valeurs finales, sans point de départ.
- **Focus unique** : un écran de 4 à 5 hauteurs d'écran, sans fil directeur (Résumé → Semaine → À retenir → Réforme → Ventes → Évolution).

Décisions à plus de 4 options : la rangée « Semaine suivante / +4 / +13 » suivie des 5 segments d'onglets fait 8 commandes dans le premier écran. Le Bord en ajoute jusqu'à 4 (liens « Comprendre » de la grille), soit 12 cibles avant le premier chiffre lu. La grille de la partie B en montre 4 sur un seul écran (`b-clair/03-screenshot.png`).

## Parcours émotionnel

- **Entrée (semaine 0)** : une carte calme et lisible, mais un mur de 6 tuiles de gros chiffres (2 320 000 €, 1 577 295 € d'emprunt) sans clé de lecture ni bouton vers Réglages. Le texte dit « réglez vos choix dans l'onglet Réglages » sans y mener (`a-scroll-clair/04-wait.png`). C'est un creux d'intimidation au moment où l'apprenant a le plus besoin d'aide.
- **Après une semaine** : la satisfaction de voir bouger les chiffres (écart signé), mais aucun récit.
- **Après « +13 »** : le pic potentiel du jeu (« qu'est-il arrivé pendant ce trimestre ? ») retombe. Depuis la semaine 5, la carte annonce une trésorerie à −61 688 € et un CA hebdomadaire à −18 533 €, avec pour seule explication un rejet de factures (`a-clair/12-expect_text.png`). La baisse du CA vient surtout d'une dernière semaine à 4 jours (jours fériés de mai), ce que le résumé ne dit pas. **Fin négative et anxiogène** sur un artefact de calendrier, à l'inverse de la Graduated Alert Rule.
- **Rechargement** : le résumé a disparu (`a-clair/16-wait.png`), alors que la fin d'une période est le moment que la règle pic-fin conseille de soigner.

## Forces

1. **Honnêteté des données** : courbes sur une échelle qui part de zéro, valeurs de début, de fin, plus bas et plus haut écrites et reprises dans le nom accessible (`Graphiques.tsx:6-49`). Les barres de jour ont un `aria-label` daté, le dimanche fermé est rendu en filet atténué (`b-scroll-clair/06-wait.png`).
2. **Respect du système** : teinte officine réservée aux données (barres, courbes, liens « Comprendre »), vert Kcal réservé aux contrôles, chiffres-clés en Sora avec `tabular-nums`, deux thèmes propres (`b-scroll-sombre/06-wait.png`, `a-scroll-sombre/09-expect_text.png`), conformes à l'exception « Officine » de DESIGN.md.
3. **Pont vers l'apprentissage** : les liens « Comprendre » ouvrent directement la notion dépliée dans Savoir, avec sa définition, la moyenne CGP, le niveau de confiance et la source (`b-clair/05-wait.png`).

## Problèmes prioritaires

1. **[P1] Le Bord ne dit jamais pourquoi la trésorerie bouge.** −35 598 € en une semaine avec « Rien à signaler » (`a-scroll-clair/11-wait.png`), −61 688 € sur 13 semaines (`a-clair/12-expect_text.png`). Les alertes ne couvrent que le découvert et le stock (`moteur/semaine.ts:279-281`). Pour un jeu dont l'objectif est de comprendre la trésorerie, c'est le trou pédagogique principal. *Piste* : une ligne « D'où vient l'écart » sous la tuile Trésorerie (encaissements − achats − mensualité − charges), ou une alerte informative au-delà d'un seuil, avec un lien « Comprendre : trésorerie ».
2. **[P1] Le résumé de période compare deux semaines isolées.** Le résumé met face à face la semaine avant la série et la dernière semaine (`resume.ts:47-51`). Une dernière semaine fériée fait lire −38 % de CA (`a-clair/12-expect_text.png`). Depuis la semaine 0, « avant » est nul : la carte répète alors les chiffres de la dernière semaine, affichés juste en dessous, sans le point de départ connu (46 400 € de trésorerie) (`a-scroll-clair/09-expect_text.png`). *Piste* : comparer des moyennes hebdomadaires (période contre 4 semaines précédentes), prendre `etat` initial comme « avant » en semaine 0, signaler les semaines incomplètes.
3. **[P1] « Comprendre » est une impasse de navigation.** L'onglet passe par `replaceState` (`PartieView.tsx:125`). Le geste retour, naturel sur mobile, sort de la partie (`b-clair/07-wait.png`). Savoir n'a pas de « Revenir au Bord » (« Voir le chiffre dans le jeu » reste dans Savoir, `Comprendre.tsx:183`, `:225`) et la position de défilement du Bord est perdue. *Piste* : `pushState` pour l'ouverture d'une notion depuis le Bord (retour = Bord), ou un bouton « ← Revenir au tableau de bord » en tête de la notion ouverte.
4. **[P2] Aucune hiérarchie entre les six indicateurs.** Tuiles identiques (`TableauDeBord.tsx:147-172`). La lecture métier attendue (trésorerie et marge d'abord, « à encaisser / à payer » ensuite) n'est pas exprimée. « À payer 201 808 € » sans aide ni lien inquiète sans expliquer. *Piste* : une rangée héro (CA, marge, trésorerie), puis un sous-groupe « Stock et créances » plus discret. Ajouter des notions à « À payer » et à « Trésorerie ».
5. **[P2] L'écran de départ, moment de plus grand besoin d'aide, n'a aucun lien « Comprendre » ni aucun appel à l'action.** `Depart` ne reçoit pas `onComprendre` (`TableauDeBord.tsx:59-84`, `:136`). L'EBE, l'emprunt et le stock sont des notions clés laissées sans explication, et « l'onglet Réglages » est cité sans lien (`a-scroll-clair/04-wait.png`).

## Alertes par persona

- **Jordan (première fois)** : face à « EBE de référence 9,6 % du CA », il n'a aucun lien pour comprendre au départ. « Stock 226 432 € » devient « Stock 49 jours » une semaine plus tard, sans transition. Après « Comprendre », le bouton retour le renvoie à la liste des parties.
- **Sam (lecteur d'écran)** : la structure est bonne (`h2` par bloc, `role="img"` avec résumé). En revanche, les 7 barres de jours sont chacune un `role="img"` dans une `ul` : 7 arrêts sans total. Le texte résumé des courbes est `aria-hidden` et dupliqué dans le label, ce qui est correct. Le résumé de période est un `section` sans annonce à l'arrivée : après « +13 », seul « 13 semaines jouées. » est annoncé. La carte qui apparaît en haut n'est pas signalée, ni rejointe par le focus.
- **Casey (mobile, une main)** : les boutons pour jouer sont en haut de l'écran (zone hors pouce) et « +13 semaines » passe seul sur une 2e ligne à 390 px (`b-clair/03-screenshot.png`). Le résumé de période est perdu si l'app est rechargée en revenant d'une autre app (`a-clair/16-wait.png`).
- **Vincent (seul utilisateur, apprend la pharmacie, PRODUCT.md)** : il veut relier décision et effet. Or le Bord ne relie jamais un écart à une décision de Réglages ou de Labos (jours de stock visés, remise générique). La carte « Stock » affiche « 49 jours » sans rappeler la cible réglée (au départ, « Visé : 49 jours » existait).

## Observations mineures

- Montants à 7 chiffres coupés avant « € » sur une ligne orpheline dans les tuiles de départ (« 2 320 000 / € », « 1 577 295 / € ») (`a-clair/02-wait.png`, `a-scroll-clair/04-wait.png`). `overflow-wrap:anywhere` évite le débordement mais casse à un mauvais endroit.
- Dans la tuile Stock, deux liens empilés, centrés et coupés (« Rotation et jours / de stock ») alors que « Comprendre » est aligné à gauche ailleurs (`b-scroll-clair/04-wait.png`). Les libellés longs de notion remplacent « Comprendre » dès qu'il y a deux liens (`TableauDeBord.tsx:40`), ce qui rend le motif incohérent.
- Courbes : avec l'échelle depuis zéro, le CA (29 k-54 k €) devient un trait quasi plat collé en haut d'un cadre de 56 px. Le zéro n'est pas dessiné (la ligne pointillée n'apparaît que pour une série négative), donc l'échelle honnête n'est pas lisible comme telle. Il reste un grand vide entre le trait et le texte (`b-scroll-clair/06-wait.png`).
- Le résumé sous chaque courbe est une phrase continue de 4 valeurs et 2 dates, peu lisible d'un coup d'œil. Une mini-légende (début / fin / min / max) serait plus nette.
- Les barres de jours n'affichent aucun montant visible. Un lundi de Pâques à zéro n'est pas étiqueté « férié » (`a-scroll-clair/15-wait.png`).
- Le résumé de période déduplique les alertes par texte (`resume.ts:36-40`) : une alerte récurrente (découvert pendant 8 semaines) n'apparaît qu'une fois, à sa première semaine, sans durée.
- Doublon possible : une réforme apparaît à la fois dans « À retenir » (« Réforme en vigueur : … », `moteur/semaine.ts:277`) et dans son propre bloc (`TableauDeBord.tsx:193-199`) la même semaine (vu dans le code, pas en capture).
- Le texte d'introduction du départ est en `text-body` (15 px) alors que les autres textes secondaires des blocs sont en `metaText` (13 px). Le résumé de période mélange `text-body` (CA cumulé) et `metaText` (libellés).
- Le résumé de période n'a pas de bouton pour le fermer : il reste en tête du Bord jusqu'à la prochaine partie jouée, puis disparaît au rechargement.

## Tableau des constats

| # | Gravité | Type | Constat | Preuve | Piste de correction |
|---|---|---|---|---|---|
| 1 | P1 | ux | Variation forte de trésorerie (−35 598 € en une semaine) sans alerte ni explication : « Rien à signaler cette semaine ». | `parcours2/a-scroll-clair/11-wait.png` ; `moteur/semaine.ts:279-281` | Décomposer l'écart (encaissé, achats, mensualité, charges) sous la tuile, ou alerte informative au-delà d'un seuil, plus un lien vers une notion. |
| 2 | P1 | contenu | Le résumé de période compare deux semaines isolées : une semaine fériée fait lire −38 % de CA et la période paraît catastrophique. | `parcours/a-clair/12-expect_text.png` ; `resume.ts:47-51` | Comparer des moyennes hebdomadaires et signaler les semaines incomplètes (jours d'ouverture). |
| 3 | P1 | ux | Après « +13 » depuis la semaine 0, le résumé n'a pas de point de départ et répète les chiffres de la carte de la semaine. | `parcours2/a-scroll-clair/09-expect_text.png` ; `resume.ts:31` | Prendre l'état initial (`etat.soldes["512"]`, CA de référence / 52) comme « avant ». |
| 4 | P1 | bug-usage | « Comprendre » puis le geste retour fait quitter la partie. Savoir ne propose aucun retour au Bord et le défilement est perdu. | `parcours/b-clair/07-wait.png` ; `PartieView.tsx:119-126` ; `Comprendre.tsx:183` | `pushState` pour la navigation Bord → notion, ou bouton « Revenir au tableau de bord » dans la notion ouverte. |
| 5 | P2 | ux | Le résumé de période (seul récit des semaines sautées) est perdu au rechargement. | `parcours/a-clair/14-click.png` puis `16-wait.png` ; `PartieView.tsx:150` | Mémoriser `depuis` dans l'adresse (`?depuis=`) ou en session. |
| 6 | P2 | visuel | Six indicateurs de même poids, sans hiérarchie : « À payer » pèse autant que le CA. | `parcours2/a-scroll-clair/11-wait.png` ; `TableauDeBord.tsx:147-172` | Rangée héro (CA, marge, trésorerie) et groupe secondaire atténué. |
| 7 | P2 | ux | L'écran de départ n'a ni lien « Comprendre » (EBE, emprunt, stock) ni bouton vers Réglages, alors que le texte y renvoie. | `parcours2/a-scroll-clair/04-wait.png` ; `TableauDeBord.tsx:59-84,136` | Passer `onComprendre` à `Depart`. Ajouter un bouton secondaire « Ouvrir les réglages ». |
| 8 | P2 | contenu | « Stock » change d'unité (€ au départ, jours ensuite) sous le même libellé. La cible réglée n'est plus rappelée. | `parcours2/a-scroll-clair/04-wait.png` vs `11-wait.png` ; `TableauDeBord.tsx:77,163-168` | Libellés « Stock (valeur) » et « Couverture du stock », avec aide « Visé : N jours » après le départ aussi. |
| 9 | P2 | contenu | Trésorerie et « À payer (fournisseurs) » sans aide ni notion : le plus gros chiffre de l'écran n'est pas expliqué. | `parcours2/b-scroll-clair/04-wait.png` ; `TableauDeBord.tsx:157-171` | Ajouter des notions (trésorerie, dettes fournisseurs, BFR) et un lien. |
| 10 | P2 | visuel | Courbes collées en haut d'un cadre de 56 px, zéro non dessiné, grand vide sous le trait. L'échelle honnête n'est pas lisible. | `parcours2/b-scroll-clair/06-wait.png` ; `Graphiques.tsx:26-43` | Dessiner toujours la ligne du zéro (filet `--line`), réduire l'espace vide, étiqueter le max à droite. |
| 11 | P2 | visuel | Montants à 7 chiffres coupés avant « € » sur une ligne orpheline. | `parcours/a-clair/02-wait.png` ; `TableauDeBord.tsx:34` | Espace insécable avant € dans `eurosEntiers`, ou `text-heading-sm` au-delà de 6 chiffres. |
| 12 | P2 | a11y | Apparition du résumé de période non annoncée et sans focus : seul « 13 semaines jouées. » est dit. | `PartieView.tsx:162` ; `TableauDeBord.tsx:93-131` | Annonce « Résumé des 13 semaines affiché en haut du tableau de bord » ou focus sur le titre de la carte. |
| 13 | P2 | contenu | Les alertes de période sont dédupliquées par texte : une alerte récurrente n'apparaît qu'une fois, sans durée. | `resume.ts:36-40` | « Découvert bancaire : semaines 14 à 21 (8 semaines) ». |
| 14 | P3 | coherence-DESIGN | Liens « Comprendre » d'alignement incohérent : centrés et coupés dans Stock, à gauche ailleurs. | `parcours2/b-scroll-clair/04-wait.png` ; `TableauDeBord.tsx:10,40` | `text-left` sur `LIEN_COMPRENDRE`, libellés courts (« Rotation », « Taux de service »). |
| 15 | P3 | contenu | Jour férié (lundi de Pâques) affiché comme une barre vide, sans mention. | `parcours2/a-scroll-clair/15-wait.png` ; `Graphiques.tsx:64-70` | Initiale barrée ou mention « férié » sous la barre, dans le libellé accessible aussi. |
| 16 | P3 | ux | Barres de jours sans aucune valeur visible : le montant d'un jour n'est accessible qu'au lecteur d'écran. | `parcours2/b-scroll-clair/06-wait.png` ; `Graphiques.tsx:56-74` | Afficher la valeur du meilleur et du pire jour, ou un montant en petit au-dessus de chaque barre. |
| 17 | P3 | contenu | Le résumé sous les courbes est une phrase continue (2 dates, 4 montants) difficile à scanner. | `parcours2/b-scroll-clair/06-wait.png` ; `Graphiques.tsx:37,45-47` | Deux lignes : « 4 janv. → 4 oct. : 54 176 € → 43 894 € » / « min 29 210 € · max 54 176 € ». |
| 18 | P3 | ux | « +13 semaines » passe seul sur une 2e ligne à 390 px. Les commandes de jeu sont en haut, hors zone du pouce. | `parcours/b-clair/03-screenshot.png` ; `PartieView.tsx:191-201` | Rangée de 3 boutons de même largeur (`grid-cols-3`), libellés « +1 / +4 / +13 sem. ». |
| 19 | P3 | contenu | Une réforme est listée dans « À retenir » et dans son propre bloc la même semaine (doublon, vu dans le code uniquement). | `moteur/semaine.ts:277` ; `TableauDeBord.tsx:176-199` | Filtrer « Réforme en vigueur » de « À retenir » quand le bloc de la réforme est affiché. |
| 20 | P3 | visuel | Tailles de texte secondaire mélangées : `text-body` pour l'introduction du départ et le CA cumulé, `metaText` ailleurs. | `TableauDeBord.tsx:67,101,180` | Harmoniser : `text-body text-ink-2` pour les phrases, `metaText` pour les aides. |

## Ce qui est solide

- Conformité au système de design (One Accent Rule, teinte officine passive, Sora/Inter, rayons, ombres) en clair comme en sombre.
- Courbes et barres accessibles (`role="img"` avec résumé chiffré), échelle depuis zéro, valeurs écrites.
- Écart signé à la semaine précédente, jours d'ouverture indiqués, alerte rouge seulement pour une trésorerie négative.
- Les liens vers le glossaire ouvrent la bonne notion dépliée, sourcée et notée par niveau de confiance.
- Le Bord en cours de calcul est atténué et marqué `aria-busy`, les clics répétés sont ignorés, aucune erreur console propre à l'app.

## Non vérifié (et pourquoi)

- Un état d'alerte réel dans la semaine affichée (découvert, stock bas) : aucune des semaines jouées n'en a produit sur la dernière semaine. Le rendu de `text-alert` sur la tuile Trésorerie n'a pas été vu.
- Le doublon réforme / « À retenir » (constat 19) : déduit du code, la semaine de la réforme n'était pas la dernière semaine affichée.
- Lecteur d'écran réel (VoiceOver/NVDA) et navigation au clavier : non testés, l'analyse a11y se fonde sur le code.
- Comportement à 360 px et avec un zoom de 200 % : non capturés, seule la largeur de 390 px a été testée.
- Le détecteur `impeccable detect` n'a pas été lancé : c'est le rôle de l'agent B.
