# Critique impeccable n° 2 : zone « graphiques », Agent B (détecteur + navigateur)

Périmètre : `src/app/(app)/officine/[partieId]/Graphiques.tsx` (`Sparkline`, `BarresJours`) et son seul usage,
`TableauDeBord.tsx:200-236` (blocs « Ventes de la semaine » et « Sur les N dernières semaines / Évolution »).
Aucun autre graphique dans le module : la recherche de `svg`, `role="img"` et de `style={{ height|width }}` ne renvoie que ces
deux composants (le `svg` de `Comprendre.tsx:33` est un chevron décoratif `aria-hidden`).

Captures et mesures : `$CAPT = /tmp/claude-0/-home-user-Kilio/8802f755-fac7-5efe-abd9-7d76e0c4d714/scratchpad/captures/graphiques/B`
(`mesures/` : captures + `mesures.json` ; `decalage/` : captures + `decalage.json` ; scripts dans `scripts/`).

## 1. Détecteur

`impeccable detect --json Graphiques.tsx TableauDeBord.tsx` : `[]`, code de sortie 0. **Aucun constat, aucune règle déclenchée.**
Pas de faux positif à écarter. Le détecteur ne voit ni l'échelle, ni le contenu, ni le comportement ; tous les constats ci-dessous
viennent du navigateur et de la lecture du code.

## 2. Preuves navigateur et usage réel

Outil : script Playwright dédié (`scripts/mesure.mjs`, `scripts/decalage.mjs`) lancé via `e2e/pile-isolee.sh`, mobile tactile,
DPR 2, `fr-FR`. Parcours joués :

| Parcours | Résultat |
|---|---|
| Partie B (sem. 40), Bord, 390 px clair puis sombre | 7 barres + 2 courbes à 40 points ; pas de débordement ; captures `B-light-*`, `B-dark-*` |
| Partie B, 320 px, puis racine à 200 % | pas de débordement ; barres de 29 px puis 13 px de large ; résumé sur 3 puis 4 lignes (`B-320-*`, `B-320-zoom200-*`) |
| Partie B, tap sur la barre de mercredi | rien ne se passe ; aucun élément focusable dans la section (`B-light-ventes-apres-tap.png`) |
| Partie B, 40 × Tab | le focus saute les graphiques (attendu : images non interactives) ; ordre logique |
| Partie A (sem. 0) → Semaine suivante → Semaine suivante → +4 semaines | état de départ sans graphique, puis « Évolution » vide, puis courbes à 2 puis 6 points (`A-s*`) |
| Partie B : horodatage statut / graphiques après « Semaine suivante » | décalage de 1,2 s mesuré (voir constat 1) |

« +13 semaines » non joué (consigne : trop long avec la latence du faux Supabase).

**Console / réseau** : seule erreur = `/_vercel/speed-insights/script.js` en 404 (+ refus MIME), artefact de l'environnement
(script Vercel absent hors hébergement). Aucune exception, aucune requête applicative en échec.

**Contrastes mesurés** (couleur rendue sur le fond de carte, `mesures.json`) :

| Élément | Clair | Sombre | Seuil |
|---|---|---|---|
| Barre (accent officine) | 4,69:1 | 7,5:1 | 3:1 objet graphique : OK |
| Barre « fermé » (dimanche, opacité 0,25) | **1,41:1** | **1,6:1** | 3:1 : sous le seuil (voir constat 6) |
| Trait de courbe (1,8 px) | 4,69:1 | 7,5:1 | OK |
| Initiales des jours (12 px, `ink-3`) | 5,41:1 | 5,65:1 | 4,5:1 : OK |
| Résumé sous la courbe (13 px, `ink-2`) | 8,26:1 | 7,05:1 | OK |

**Zones tactiles** : aucune cible dans la zone (graphiques non interactifs), donc rien sous 44 px ; mais c'est aussi le problème
(constat 3). **Focus** : rien à focaliser dans la zone. **Débordements** : aucun à 390 et 320 px, ni à 200 %.

**Arbre d'accessibilité** (Playwright `ariaSnapshot`) : `list "Chiffre d'affaires par jour"` → 7 `img` nommés
« lundi 4 octobre 2027 : 8 086 € » … « dimanche 10 octobre 2027 : fermé » ; initiales en `aria-hidden`. Courbes : `img`
« Évolution du chiffre d'affaires hebdomadaire. semaine du 4 janv. : 54 176 € → … · plus bas … · plus haut … », texte visible
correspondant en `aria-hidden` (pas de double lecture du résumé). Conforme à la règle Officine de `DESIGN.md` (`role="img"` +
`aria-label`, jamais la couleur seule).

**Cohérence des valeurs** : somme des barres de la semaine B (8 086 + 7 219 + 7 219 + 7 075 + 7 797 + 6 497 = 43 893 €) = tuile
« Chiffre d'affaires 43 894 € » à l'arrondi près ; dernier point de la courbe CA = 43 894 €, dernier point trésorerie = tuile
116 749 €. Les graphiques ne contredisent pas les tuiles.

## 3. Constats

| # | Gravité | Type | Constat | Preuve | Piste de correction |
|---|---|---|---|---|---|
| 1 | P2 | bug-usage | Après « Semaine suivante », le statut annonce « Semaine jouée. » et réactive les boutons **avant** que le Bord (barres, courbes, titre) soit rechargé : pendant ~1,2 s on lit « Semaine jouée. » au-dessus de la semaine précédente (« semaine 40 », « Semaine du 4 oct. », « Sur les 40 dernières semaines »). Un lecteur d'écran annonce la fin alors que les graphiques sont périmés. La latence est grossie par le faux Supabase, mais l'ordre est dans le code. | `decalage.json` (t=1297 ms statut + boutons actifs, t=2523 ms nouvelle semaine) ; `decalage/decalage-au-statut.png` ; `PartieView.tsx:83-88` (`setEnCours(false)` et `setAnnonce` avant `await invalidateQueries`) | Attendre `invalidateQueries` (ou `refetchQueries`) avant `setEnCours(false)` et l'annonce |
| 2 | P2 | contenu | Le graphique « Ventes de la semaine » a **toujours la même forme** : la répartition par jour est un jeu de poids fixes (L 1,12 · M 1 · M 1 · J 0,98 · V 1,08 · S 0,9 · D 0). Hauteurs mesurées identiques au dixième de pixel en semaines 1, 2 et 40 de deux pharmacies différentes (90 / 80,3 / 80,3 / 78,8 / 86,8 / 72,3 / 1,8) ; mardi = mercredi au centime. Seuls les jours fériés le font varier. 112 px d'écran pour une information constante. | `mesures.json` (`B-light`, `A-s2`, `A-s6`) ; `B-light-ventes.png` vs `A-s6-ventes.png` ; `moteur/semaine.ts:51,283` | Soit rendre la répartition vivante (bruit, météo, épidémie, ferié), soit remplacer le graphique par une ligne de texte (« 6 jours ouverts, lundi le plus fort ») et ne montrer les barres que si un jour sort du profil |
| 3 | P2 | a11y | Aucun montant visible sur les barres : les valeurs ne sont que dans les `aria-label`. Un utilisateur voyant ne peut lire ni le CA d'un jour ni l'échelle (pas d'axe, pas de maximum) ; toucher une barre ne fait rien. | `mesures.json` (`valeursVisibles: false`, `focusablesDansSection: 0`) ; `B-light-ventes-apres-tap.png` ; `Graphiques.tsx:61-71` | Écrire le montant du jour le plus fort (ou de chaque jour en petit) ou rendre la barre touchable avec une info-bulle ; au minimum afficher le max |
| 4 | P2 | ux | Échelle « honnête » (zéro dans le cadre) sans aucun repère : la courbe CA occupe le haut du cadre (y 1 à 13 sur 27) et laisse une bande vide d'environ 28 px qui se lit comme un trou de mise en page, pas comme « la base est zéro ». Sur la partie A, +7 % de CA (48 988 → 52 320 €) se dessine comme une ligne plate (y 1 à 2,7). Le lecteur ne peut pas savoir que le bas du cadre vaut 0 €. | `B-light-evolution.png`, `B-dark-evolution.png`, `A-s6-evolution.png` ; `mesures.json` (`ys`) ; `Graphiques.tsx:26-29` | Tracer une ligne de base « 0 € » discrète (même pointillé que le zéro négatif) ou un libellé d'échelle ; envisager une aire légère sous la courbe pour ancrer la base |
| 5 | P2 | contenu | Résumé sous la courbe dense et long : « semaine du 4 janv. : 54 176 € → semaine du 4 oct. : 43 894 € · plus bas 29 210 € · plus haut 54 176 € » = 2 lignes à 390 px, 3 à 320 px, 4 à 200 %. Le plus bas / plus haut ne sont pas datés et rien ne les repère sur la courbe (ni point final, ni marqueur min/max). Phrase commençant par une minuscule. | `B-light-evolution.png`, `B-320-evolution.png`, `B-320-zoom200-evolution.png` ; `mesures.json` (`resumeLignes`) ; `Graphiques.tsx:36-37` | Deux lignes courtes : « Aujourd'hui 43 894 € (−19 % depuis janv.) » puis « Plus bas 29 210 € (sem. du …) » ; marquer d'un point le dernier relevé et le minimum |
| 6 | P3 | visuel | Le dimanche « fermé » est une barre de 1,8 px à 25 % d'opacité (contraste 1,41:1 clair, 1,6:1 sombre) : la fermeture n'est dite qu'au lecteur d'écran ; à l'œil on voit une miette sous « D ». | `B-light-ventes.png` ; `mesures.json` ; `Graphiques.tsx:66` | Écrire « fermé » (ou un tiret) à la place de la barre, en `ink-3` |
| 7 | P3 | ux | En semaine 1, le bloc « Évolution » affiche deux fois « Pas encore assez de semaines jouées. » (une sous chaque sous-titre) : bloc entier pour un message vide répété. | `mesures.json` `A-s2` (`titres: … "Évolution"`, `vide: 2`) ; `Graphiques.tsx:25`, `TableauDeBord.tsx:213-235` | Masquer le bloc, ou un seul message dans le bloc quand `historique.length < 2` |
| 8 | P3 | a11y | Double nommage de chaque courbe : paragraphe « Chiffre d'affaires hebdomadaire » puis image « Évolution du chiffre d'affaires hebdomadaire. … » ; le sous-titre n'est pas relié à l'image (pas d'`aria-labelledby`, pas de `figure/figcaption`). | `ariaSnapshot` `B-light.ariaEvolution` (`mesures.json`) ; `TableauDeBord.tsx:217-233` | `figure` + `figcaption`, ou `aria-labelledby` vers le sous-titre et un `aria-label` réduit au résumé |
| 9 | P3 | a11y | Les textes du graphique sont en px fixes (`text-caption` 12 px, `metaText` 13 px) alors que la hauteur des barres est en rem : à racine 200 % les barres doublent (224 px) mais les initiales restent à 12 px. Jeton global, hors zone, mais visible ici. | `mesures.json` `B-320-zoom200` (`initialeTaille: 12px`, `ulBox.height: 224`) ; `B-320-zoom200-ventes.png` | Jetons de taille en rem (décision globale `DESIGN.md`) |
| 10 | P3 | perf | Pour tracer deux courbes, `chargerPartie` lit le JSON `rapport` complet des 52 dernières semaines puis n'en garde que 5 champs. | `src/app/actions/officine.ts:158-172` | Sélectionner les chemins JSON utiles (`rapport->chiffreAffaires`, etc.) ou une vue dédiée |

## 4. Étapes sautées ou échouées

- **« +13 semaines »** : non joué (consigne, calcul trop long avec la latence du faux Supabase). L'historique long est couvert par la partie B (40 semaines).
- **Surimpression `detect.js` dans la page (live-server)** : non faite ; le brief impose `parcours.mjs` / pile isolée sans port à choisir. Le détecteur CLI a tourné sur les sources.
- **Série négative (ligne pointillée du zéro)** : non observée en navigateur, aucune partie de test n'a de trésorerie négative ; couverte seulement par `Graphiques.test.tsx:29-34`.
- **Semaine avec jour férié en semaine** (barre « fermé » hors dimanche) : non rencontrée dans les semaines jouées.
- **Capture de l'état « Pas encore assez »** : mesuré (`mesures.json` `A-s2`) mais la capture a été prise après le rechargement des données (à cause du décalage du constat 1), elle montre déjà 2 semaines.
- **Plein écran** : `fullPage` ne défile pas (le `body` est en `overflow-hidden`, le défilement est interne) ; captures par section à la place. La barre du bas recouvre le bas des captures de section, c'est un effet de `scrollIntoView`, pas un constat.

## 5. Ce qui est solide

- Nom accessible complet et exact sur chaque barre (jour en toutes lettres, montant, « fermé ») et sur chaque courbe (début, fin, min, max datés), sans double lecture du résumé visible.
- Échelle qui part de zéro (pas d'envolée trompeuse), valeurs cohérentes avec les tuiles au centime près.
- Contrastes des marques et des textes conformes en clair et en sombre ; teinte officine réservée aux données, conforme à l'exception Officine de `DESIGN.md`.
- Aucun débordement à 390, 320 px ni à 200 % ; aucune erreur console applicative ; détecteur propre.

## 6. Non vérifié

- Comportement avec un vrai Supabase (latence réelle du constat 1) : seule la pile isolée était disponible.
- Lecteur d'écran réel (VoiceOver / TalkBack) : seul l'arbre d'accessibilité Playwright a été lu.
- Rendu avec les polices réelles (Sora / Inter absentes hors réseau) : largeurs de texte approchées.
- Historique au-delà de 52 semaines (titre plafonné, `limit(52)`) : aucune partie de test assez longue.
