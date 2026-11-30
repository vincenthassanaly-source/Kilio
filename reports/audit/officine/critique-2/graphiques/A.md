# Critique impeccable n° 2, module officine : zone « graphiques », Assessment A (revue de design)

Périmètre : `src/app/(app)/officine/[partieId]/Graphiques.tsx` (`Sparkline`, `BarresJours`) et leurs usages dans
`TableauDeBord.tsx` (blocs « Ventes de la semaine » et « Sur les N dernières semaines » / « Évolution »). Aucun autre
graphique dans le module : `Comprendre.tsx` n'a qu'un chevron SVG, Compta, Labos et Savoir n'ont aucun graphique
(recherche de `svg`, `role="img"` et de hauteurs en `style` sur `src/app/(app)/officine/`).

Mode « Operate », mobile 390 px (et 360 px), clair puis sombre. Captures dans
`$CAPT = /tmp/claude-0/-home-user-Kilio/8802f755-fac7-5efe-abd9-7d76e0c4d714/scratchpad/captures/graphiques/A/`
(`mesures/` : partie B au repos en clair, en sombre et à 360 px, partie A jouée 0, 1, 2 puis 13 semaines ; `mesures2/` :
+13 semaines sur A et B, rechargement pendant le calcul ; chaque `*.json` donne les tailles, couleurs et noms
accessibles mesurés dans la page).

---

## Verdict de spécificité du design

**Correct mais générique.** Les deux graphiques sont propres, sobres et conformes à `DESIGN.md` (teinte
`--accent-officine` réservée à la donnée, `role="img"` et `aria-label`, jamais la couleur seule, échelle qui part de
zéro). Ils pourraient pourtant être posés tels quels dans n'importe quelle application de finances : rien n'y parle
d'officine. Pas de repère métier (seuil de trésorerie négative, mensualité du prêt, mois où tombe une réforme, jour
férié nommé), pas de lien « Comprendre » comme sur les cartes chiffrées juste au-dessus. Le graphique en barres montre
en plus **toujours le même profil** (poids fixes par jour dans le moteur), donc il ne raconte rien d'une semaine à
l'autre. Pour un module dont le but est « voir l'effet de ses décisions », ces graphiques constatent sans expliquer.

## Heuristiques de Nielsen (0-4)

| # | Heuristique | Note | Constat clé |
|---|---|---|---|
| 1 | Visibilité de l'état du système | 3 | Valeurs de début, fin, plus bas et plus haut écrites, état vide clair. Mais si la page est rechargée pendant une partie jouée par lots, les courbes vont plus loin que la semaine affichée en tête (`mesures2/B13-reload.json`). |
| 2 | Correspondance avec le monde réel | 2 | Dates sans année (« semaine du 4 janv. ») alors que l'historique couvre jusqu'à 52 semaines. Le profil des ventes par jour est toujours identique (mardi = mercredi au centime près). Le résumé est une phrase, pas une lecture de graphique. |
| 3 | Contrôle et liberté | 2 | Fenêtre imposée (jusqu'à 52 semaines), aucune manière de zoomer sur une période ou de choisir l'indicateur. |
| 4 | Cohérence et standards | 2 | La courbe écrit ses valeurs, les barres n'en écrivent aucune. Le titre du graphique (`eyebrow`, ink-3) est plus pâle que la phrase de données (ink-2). Le bloc s'appelle « Évolution » ou « Sur les N dernières semaines » selon le cas. |
| 5 | Prévention des erreurs (de lecture) | 3 | L'échelle qui part de zéro évite de faire passer +1 % pour une envolée (choix assumé). Effet inverse : +7 % en une semaine donne une ligne plate (`mesures/A-s2-derni_res_semaines.png`). |
| 6 | Reconnaissance plutôt que rappel | 2 | « Plus bas 29 210 € » sans dire quand. Les montants par jour n'existent que dans `aria-label`, donc l'utilisateur voyant ne peut pas les lire. |
| 7 | Flexibilité et efficacité | 1 | Aucune interaction : toucher une barre ou un point ne fait rien (`mesures/B-light-390-tap-barre.png`). Pas de détail par semaine, pas de lien vers le rapport de la semaine du creux. |
| 8 | Esthétique et minimalisme | 3 | Sobre, bien aligné, bon en sombre. Mais une bande vide d'environ 25 px sous chaque courbe et un résumé en prose de 2 à 3 lignes alourdissent la carte. |
| 9 | Reconnaître et corriger les erreurs | 3 | « Pas encore assez de semaines jouées. » s'affiche proprement avant 2 semaines (`mesures/A-s1-_volution.png`). Rien n'est prévu pour une série incohérente (décalage avec l'en-tête). |
| 10 | Aide et documentation | 2 | Les cartes chiffrées ont « Comprendre », les graphiques non. La trésorerie (notion clé du module) n'a pas d'explication à côté de sa courbe. |
| **Total** | | **23/40** | **Correct, mais à revoir sur la lecture** |

## Charge cognitive

Échecs de la checklist (3/8, charge **modérée**) :
- **Hiérarchie visuelle** : le nom de la courbe (`eyebrow` = `text-small text-ink-3`, `src/lib/ui.ts:26`) est plus
  discret que la phrase de valeurs (`metaText` = `text-small text-ink-2`, `src/lib/ui.ts:118`). L'œil lit d'abord les chiffres sans
  savoir à quoi ils se rapportent.
- **Découpage** : quatre valeurs et deux dates dans une seule phrase (« semaine du 4 janv. : 54 176 € → semaine du 4 oct. :
  43 894 € · plus bas 29 210 € · plus haut 54 176 € »), 2 à 3 lignes à 390 px. Il faut l'analyser comme une phrase.
- **Mémoire de travail** : pour situer le « plus bas », il faut repérer le creux sur la courbe et deviner sa date, rien ne
  les relie. Pour connaître le chiffre d'affaires d'un jour, il faut un lecteur d'écran.

Décisions à plus de 4 options : aucune dans la zone (les graphiques n'offrent aucune action). Les boutons de jeu voisins
sont 3.

## Parcours émotionnel

- **Partie neuve** : avant 2 semaines, deux fois « Pas encore assez de semaines jouées. ». C'est neutre, sans promesse de ce
  qui viendra (`mesures/A-s1-_volution.png`).
- **Semaines 2 à 11** : les courbes sont presque plates en haut du cadre. On ressent « il ne se passe rien », alors que la
  trésorerie a pris +22 000 € en une semaine (`mesures/A-s2-derni_res_semaines.png`). C'est le creux du parcours : le
  joueur ne voit pas l'effet de ses décisions, qui est pourtant l'objectif annoncé du module.
- **Partie avancée (40 semaines)** : la trésorerie devient lisible et satisfaisante. Le creux du chiffre d'affaires
  (29 210 €) intrigue, mais rien ne permet d'aller voir pourquoi (`mesures/B-light-390-derni_res_semaines.png`). La
  curiosité qui pourrait être le meilleur moment du parcours retombe faute de suite.
- **Fin de parcours** : un « +13 semaines » se termine sur un résumé chiffré correct, mais si on recharge pendant le
  calcul, les courbes et l'en-tête ne racontent plus la même semaine. Cela entame la confiance.

## Forces

1. **Honnêteté de l'échelle et texte alternatif complet** : le zéro est toujours dans le cadre, une ligne pointillée
   apparaît sous zéro, et le nom accessible reprend les quatre valeurs clés (`Graphiques.tsx:26-41`). Le résumé visible est
   `aria-hidden` pour ne pas être lu deux fois (`:45`). Peu d'applications vont aussi loin.
2. **Conformité à `DESIGN.md`** : la teinte officine ne colore que la donnée, contraste net en clair (barre L≈46 sur surface
   L≈99) comme en sombre (L≈69 sur L≈9) (`mesures/B-light-390.json`, `mesures/B-dark-390.json`), chiffres en
   `tabular-nums`, pas de 3e police, aucun débordement à 360 px.
3. **Robustesse de rendu** : `vectorEffect="non-scaling-stroke"` garde un trait de 1,8 px quelle que soit la largeur, et la
   colonne des barres est correctement mesurée (commentaire `:59-60`). Rendu identique de 2 à 51 points.

## Problèmes prioritaires

1. **Le graphique « Ventes de la semaine » ne transmet presque rien.** Les poids par jour sont fixes dans le moteur
   (`src/lib/officine/moteur/semaine.ts:51`, `POIDS_JOURS = [1.12, 1, 1, 0.98, 1.08, 0.9, 0]`), donc la forme est la même
   chaque semaine (comparer `mesures/B-light-390-Ventes_de_la_semaine.png`, semaine du 4 oct., et
   `mesures/A-s15-reload-Ventes_de_la_semaine.png`, semaine du 1er mars). Aucune valeur n'est écrite et le toucher ne fait
   rien. Seuls un jour férié ou la fermeture du dimanche changent l'image.
2. **Ligne plate en début de partie** : avec le zéro inclus dans une hauteur de 56 px (`h-14`, viewBox 100×28,
   `Graphiques.tsx:29,41`), une variation de 10 à 20 % n'occupe que quelques pixels et le bas du cadre est vide, sans
   repère de zéro (la ligne zéro n'existe que si la série passe sous zéro, `:42`). Le choix de l'échelle est assumé
   (PRODUCT.md), mais sans ligne de base ni étiquette « 0 € », le vide ne se lit pas comme « distance à zéro ».
3. **Le « plus bas » et le « plus haut » n'ont ni date ni repère sur la courbe** (`Graphiques.tsx:34-37`). On voit un creux,
   on lit un montant, sans pouvoir relier l'un à l'autre ni à une semaine.
4. **Courbes et en-tête en désaccord si on recharge pendant un jeu par lots** : après rechargement pendant
   « +13 semaines », l'en-tête affiche « semaine 49 · Semaine du 6 déc. au 12 déc. » mais les courbes vont jusqu'à « semaine
   du 20 déc. » et le titre dit « Sur les 51 dernières semaines » (`mesures2/B13-reload.json`, reproduit sur A :
   `mesures2/A13-reload.json`, semaine 8 contre courbe jusqu'au 8 mars). Cause probable : `chargerPartie` lit la partie puis
   l'historique en deux temps, sans instantané commun (`src/app/actions/officine.ts:153-158`). La latence du faux
   Supabase élargit la fenêtre, mais l'écart vient de l'ordre des lectures.
5. **Pas de lien vers la pédagogie** : les cartes chiffrées proposent « Comprendre » (`TableauDeBord.tsx:29-43`), les blocs
   graphiques non (`:201-237`). La courbe de trésorerie, la plus parlante, n'a aucune explication de ce qui la fait
   bouger (mensualités, délais de paiement du tiers payant, stock).

## Alertes par persona

- **Alex (utilisateur expert, efficacité)** : voudrait toucher le creux pour voir la semaine concernée et ses alertes.
  Rien ne se passe (`mesures/B-light-390-tap-barre.png`). Aucun choix de fenêtre (13, 26 ou 52 semaines), et la marge
  brute, pourtant dans l'historique (`PointHistorique.margeBruteGlobale`), n'a pas de courbe.
- **Sam (accessibilité)** : bon traitement d'ensemble, avec un nom accessible riche et des barres annoncées une à une
  (« lundi 4 octobre 2027 : 8 086 € »). Deux limites : les initiales de jours en 12 px `text-ink-3` (`:69`) sont le seul
  repère visible, et le dimanche « fermé » n'est rendu que par une barre de 1,8 px à 25 % d'opacité, quasi invisible
  (`mesures/B-light-390.json`, `Graphiques.tsx:66`).
- **Casey (mobile, distrait)** : à 390 px, la phrase de valeurs fait 2 à 3 lignes et se coupe mal : « semaine du 20 déc. »
  puis « : 39 471 € » au début de la ligne suivante (`mesures2/B13-reload-derni_res_semaines.png`, espace normale avant
  « : » à `Graphiques.tsx:37`). Une lecture d'un coup d'œil en pâtit.
- **Vincent, apprenti gestionnaire (persona du projet, PRODUCT.md : apprendre en jouant comment une officine gagne de
  l'argent)** : cherche le lien de cause à effet entre une décision (réglages, négociation labo) et la courbe. Il n'y a
  aucun marqueur de décision ni de réforme sur la courbe, et aucun « pourquoi ce creux ? ». Le graphique montre un
  résultat sans l'expliquer, ce qui va contre la promesse « voir leurs effets ».

## Observations mineures

- Avec 2 semaines, « plus bas » et « plus haut » répètent le début et la fin (`mesures/A-s2-derni_res_semaines.png`). Le
  « plus haut 54 176 € » de la partie B répète aussi le début.
- Dates courtes sans année (`src/lib/officine/format.ts:23`) alors que l'historique remonte jusqu'à 52 semaines
  (`officine.ts:158`, `.limit(52)`). Au-delà d'un an, « semaine du 11 janv. → semaine du 3 janv. » devient ambigu (déduit
  du code, pas observé : partie B arrêtée en semaine 49).
- Initiales « M M » pour mardi et mercredi (`Graphiques.tsx:4`) : c'est la convention, mais deux barres du même montant
  (7 219 € et 7 219 €) côte à côte sous la même lettre font croire à un doublon.
- Pas de marqueur sur le dernier point (la semaine affichée au-dessus). Le lien entre la carte « Trésorerie 116 749 € »
  et la fin de la courbe reste implicite.
- Le titre du bloc change entre « Évolution » (moins de 2 semaines) et « Sur les N dernières semaines », et le nombre N
  plafonne silencieusement à 52.
- Le bloc « Ventes de la semaine » ne rappelle pas de quelle semaine il s'agit. Ce n'est lisible qu'en remontant au bloc
  de tête.

## Tableau des constats

| # | Gravité | Type | Constat | Preuve | Piste de correction |
|---|---|---|---|---|---|
| 1 | P1 | contenu | Le profil des ventes par jour est fixe (poids constants) : le graphique en barres est identique chaque semaine et n'apprend rien. | `src/lib/officine/moteur/semaine.ts:51,283` ; `mesures/B-light-390-Ventes_de_la_semaine.png` contre `mesures/A-s15-reload-Ventes_de_la_semaine.png` | Introduire une variabilité réelle (aléa, jours fériés nommés, effet de la vente libre), ou remplacer ce graphique par une donnée qui change (CA de la semaine contre la moyenne, part remboursable/vente libre). |
| 2 | P1 | ux | Aucune valeur visible sur les barres : les montants par jour ne sont accessibles qu'au lecteur d'écran, et le toucher ne fait rien. | `Graphiques.tsx:62-67` ; `mesures/B-light-390-tap-barre.png` | Écrire le montant (en k€) au-dessus de la barre la plus haute et de la plus basse, ou afficher le montant au toucher dans une légende fixe sous le graphique. |
| 3 | P1 | ux | Courbe quasi plate en début de partie : zéro inclus dans 56 px, bande vide sans ligne de base ni « 0 € ». +7 % en une semaine ne se voit pas. | `Graphiques.tsx:26-29,41-42` ; `mesures/A-s2-derni_res_semaines.png`, `mesures/A-s15-reload-derni_res_semaines.png` | Garder le zéro (décision produit) mais tracer la ligne de base à 0 avec une étiquette « 0 € », une graduation haute étiquetée, et augmenter la hauteur (h-20). |
| 4 | P1 | bug-usage | Si on recharge pendant un jeu par lots, les courbes dépassent la semaine affichée en tête (51 semaines tracées, en-tête en semaine 49). | `mesures2/B13-reload.json`, `mesures2/A13-reload.json` ; `src/app/actions/officine.ts:153-158` | Borner l'historique à `semaine <= partie.semaine` dans la requête (`.lte("semaine", charge.partie.semaine)`). |
| 5 | P2 | ux | « Plus bas » et « plus haut » sans date ni repère sur la courbe : impossible de relier le creux à une semaine. | `Graphiques.tsx:34-37` ; `mesures/B-light-390-derni_res_semaines.png` | Ajouter la semaine (« plus bas 29 210 €, sem. du 12 juil. ») et un point marqué sur le min, le max et le dernier point. |
| 6 | P2 | ux | Aucune interaction sur la courbe : pas de lecture d'un point, pas d'accès au rapport de la semaine. | `Graphiques.tsx:41-44` ; `mesures/B-light-390-tap-barre.png` | Toucher et glisser pour afficher la semaine et la valeur dans une ligne fixe sous la courbe (zone tactile = hauteur de la carte). |
| 7 | P2 | visuel | Hiérarchie inversée : le nom de la courbe (`eyebrow`, ink-3) est plus pâle que la phrase de valeurs (`metaText`, ink-2). | `TableauDeBord.tsx:218,227` ; `src/lib/ui.ts:26,118` ; `mesures/B-light-390-derni_res_semaines.png` | Nom de courbe en `text-label font-medium text-ink`, et valeurs clés (fin et écart) sur la même ligne que le nom. |
| 8 | P2 | contenu | Le résumé est une phrase de 2 à 3 lignes et répète des valeurs (plus haut = début, et avec 2 points min et max = début et fin). | `Graphiques.tsx:37` ; `mesures/A-s2-derni_res_semaines.png` | Grille de 2×2 valeurs étiquetées (Début, Aujourd'hui, Plus bas, Plus haut), en masquant celles qui doublonnent. |
| 9 | P2 | a11y | Le dimanche « fermé » n'est signalé que par une barre de 1,8 px à 25 % d'opacité (contraste non textuel bien inférieur à 3:1). « Fermé » n'est pas écrit. | `Graphiques.tsx:64-66` ; `mesures/B-light-390.json` | Écrire « fermé » (11 px) à la place de la barre, ou un trait pointillé à pleine opacité. |
| 10 | P2 | contenu | Pas de lien « Comprendre » ni d'explication sur les graphiques, alors que les cartes chiffrées en ont. La trésorerie est la notion la plus parlante du module. | `TableauDeBord.tsx:201-237` contre `:29-43` | Ajouter « Comprendre » (notions trésorerie et BFR) sous la courbe de trésorerie et une phrase « ce qui l'a fait bouger » (mensualité, tiers payant). |
| 11 | P2 | ux | Aucun marqueur des décisions, réformes ou alertes sur la courbe : on ne voit pas l'effet d'un choix, qui est l'objectif du module. | `TableauDeBord.tsx:213-237` ; PRODUCT.md (Officine, « Objectif ») | Petits repères (points ou traits) aux semaines de réforme ou d'alerte, avec la liste en dessous. |
| 12 | P3 | contenu | Coupure de ligne avant « : » (espace normale au lieu d'une espace fine insécable). | `Graphiques.tsx:36-37` ; `mesures2/B13-reload-derni_res_semaines.png` | Utiliser ` :` (ou ` :`) dans le gabarit du résumé. |
| 13 | P3 | contenu | Dates sans année alors que la fenêtre va jusqu'à 52 semaines : ambiguïté au-delà d'un an (déduit du code). | `src/lib/officine/format.ts:23` ; `officine.ts:158` | Ajouter l'année quand la série change d'année. |
| 14 | P3 | ux | La marge brute est dans l'historique mais n'a pas de courbe, alors que c'est l'indicateur pédagogique central. | `src/app/actions/officine.ts:169` ; `TableauDeBord.tsx:213-237` | Ajouter une courbe de taux de marge (%) ou un sélecteur CA / Marge / Trésorerie. |
| 15 | P3 | visuel | Pas de marqueur sur le dernier point, donc pas de lien visuel avec la carte chiffrée de la semaine. | `Graphiques.tsx:43` | Point plein de 4 px sur la dernière valeur. |
| 16 | P3 | contenu | Le bloc « Ventes de la semaine » ne dit pas de quelle semaine il s'agit et le titre « Sur les N dernières semaines » plafonne en silence à 52. | `TableauDeBord.tsx:202,214` | « Ventes du 4 au 10 oct. » ; « Sur les 52 dernières semaines (max.) ». |

## Ce qui est solide

- Le texte alternatif est exemplaire pour la courbe (valeurs et dates dans le nom accessible, résumé visible masqué au
  lecteur d'écran) et correct pour les barres (une image par jour, avec la date longue).
- La conformité à `DESIGN.md` est complète (teinte officine sur la donnée seule, jamais la couleur seule, tailles
  ≥ 11 px, `tabular-nums`) et le rendu est bon en clair, en sombre et à 360 px sans débordement.
- L'échelle honnête est cohérente avec la décision produit.
- L'état vide est clair et le rendu stable de 2 à 51 points.

## Ce que je n'ai pas pu vérifier

- **Trésorerie négative** (ligne pointillée du zéro, `Graphiques.tsx:42`) : aucune partie de test ne passe sous zéro et
  je n'ai pas forcé ce cas. Lu dans le code seulement : la ligne n'a pas d'étiquette.
- **Historique de plus de 52 semaines et changement d'année** : le jeu « +13 semaines » sur la partie B a été rechargé en
  cours de calcul (semaine 49 atteinte). L'ambiguïté des dates sans année est déduite du code.
- **Fin propre d'un « +13 semaines » sans rechargement** : le calcul dépasse plusieurs minutes avec la latence du faux
  Supabase et mon attente s'est arrêtée trop tôt (`mesures2/A13.json` est encore en semaine 0). La carte « Pendant ces N
  semaines » n'a donc pas été capturée par moi.
- Je n'ai pas lancé le détecteur `impeccable detect`, qui relève de l'Assessment B, ni testé un vrai lecteur d'écran :
  les noms accessibles ont été lus dans le DOM.
