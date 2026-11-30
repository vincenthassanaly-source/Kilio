# Critique n° 2, zone « Labos » (onglet Fournisseurs) : Assessment A (revue de design)

Agent A, isolé (aucune lecture du rapport B ni des audits précédents). Mode « Operate ». Mobile 390 px, clair et sombre.

**Sources lues** : `src/app/(app)/officine/[partieId]/Fournisseurs.tsx` (composant entier de la zone), `PartieView.tsx` (intégration de l'onglet),
`src/lib/officine/moteur/fournisseurs.ts` (proposition, acceptation, bilan annuel), `src/app/actions/officine.ts:262-290` (`negocier`),
`src/lib/ui.ts`, `src/lib/officine/pedagogie/glossaire.ts`, `PRODUCT.md`, `DESIGN.md`.

**Captures** (hors dépôt) : `$CAPT = /tmp/claude-0/-home-user-Kilio/8802f755-fac7-5efe-abd9-7d76e0c4d714/scratchpad/captures/labos/A`
- `a-clair/` : partie A, proposition à 50 %, 100 %, 0 %, acceptation à 60 %, rechargement (22 étapes).
- `a-sombre/` : même écran en sombre (l'état de `a-clair` était conservé : les 3 scénarios du premier lot ont tourné dans la même pile).
- `b-clair/` : partie B (semaine 40) au repos.
- `b-sanction/` (sombre) et `b-sanction2/` (clair) : partie B, promesse de 100 % acceptée alors que la part directe est à 50 %, puis « +13 semaines » jusqu'au bilan annuel : palier perdu, puis onglet Bord.
- Scénarios : `$CAPT/scenarios/` et `$CAPT/scenarios2/`.

---

## 1. Verdict de spécificité du design

**Spécifique au fond, générique dans la forme.** Le contenu est très propre au domaine : trois génériqueurs avec un profil
(« très ferme sur les prix mais attaché aux gros volumes »), une remise bornée par le plafond légal, un engagement de volume,
un bilan annuel avec une sanction chiffrée, un délai de 13 semaines avant de renégocier. Les messages sont chiffrés et datés
dans le temps du jeu (« Année 1 · semaine 51 »), ce qui est le bon niveau pour un outil d'apprentissage.

La composition, elle, pourrait servir à n'importe quel comparateur : trois cartes **identiques** empilées (titre, profil,
3 chiffres, curseur, phrase d'aide, bouton), sans rien qui dise laquelle compte le plus (Générika pèse 45 % des achats, Biopharm 22 %,
`fournisseurs.ts:28-30`, mais ce poids n'est affiché nulle part) ni qu'on négocie en fait **une seule variable** (la part directe globale)
répétée trois fois. La négociation, cœur pédagogique de la zone, se réduit à « curseur, bouton, phrase » : pas de comparaison
avant / après ni de projection sur l'année (gain en euros, risque de sanction), alors que le Bord, lui, affiche des euros.

---

## 2. Heuristiques de Nielsen (0-4)

| # | Heuristique | Note | Justification |
|---|---|---|---|
| 1 | Visibilité de l'état du système | 3 | Confirmation après acceptation, état « ne renégociera qu'à partir de… », alerte de palier en danger et de palier perdu sur la carte (`a-clair/18-wait.png`, `b-sanction2/11-scroll.png`). Pendant la requête, seul `disabled` (opacité) signale l'attente (`Fournisseurs.tsx:147,164`). |
| 2 | Correspondance avec le monde réel | 3 | Vocabulaire de l'officine (remise sur prix fabricant, plafond légal, génériqueur, engagement de volume). La « Relation 50/100 » est une jauge de jeu, expliquée en prose. |
| 3 | Contrôle et liberté | 2 | « Accepter » engage 13 semaines sans récapitulatif ni annulation ; le délai n'est annoncé avant l'acceptation que pour une offre perdante (`Fournisseurs.tsx:159-162`), sinon seulement après (`a-clair/04-wait.png` vs `18-wait.png`). Seul recours : revenir en arrière dans Réglages. |
| 4 | Cohérence et standards | 2 | Même bilan daté « Année 1 · semaine 51 » dans Labos et « Année 2 · semaine 0 » dans Bord (`b-sanction2/11-scroll.png` vs `15-scroll.png`) ; pas de lien « Comprendre » alors que Bord en a ; rouge pour un risque réparable comme pour une sanction tombée ; surcharge `min-h-0` sans effet (constat 6). |
| 5 | Prévention des erreurs | 2 | Bonne idée : l'offre perdante passe en bouton secondaire « Accepter quand même » avec la perte chiffrée (`a-clair/12-wait.png`). Mais une promesse intenable garde un **gros bouton vert « Accepter 34,6 % »** sous l'avertissement (`a-clair/08-wait.png`), et l'acceptation produit immédiatement l'alerte « vous perdrez le palier » (`b-sanction/12-scroll.png`). |
| 6 | Reconnaissance plutôt que rappel | 3 | La part directe actuelle n'est écrite que dans la carte d'intro (et dans l'avertissement) : en bas de la 3ᵉ carte, il faut s'en souvenir pour régler le curseur. Le bilan annuel n'est daté que lorsqu'un palier est en danger. |
| 7 | Flexibilité et efficacité | 2 | Trois négociations séparées pour une même promesse globale (« la même pour les trois laboratoires », `Fournisseurs.tsx:131`) : trois curseurs, trois « Voir sa proposition », aucune vue comparée des trois offres. |
| 8 | Esthétique et minimalisme | 2 | Carte d'intro de trois paragraphes (règles de la relation comprises) affichée en permanence au-dessus de l'action ; la même phrase d'aide répétée sous chaque curseur ; deux paragraphes rouges qui disent la même chose après une sanction (`b-sanction2/11-scroll.png`). |
| 9 | Diagnostiquer et réparer une erreur | 3 | Le palier perdu est expliqué (date, effet −3 points / −15, que faire) avec un bouton « Ouvrir les réglages ». Mais le curseur reste prérempli sur la promesse intenable (100 %), ce qui invite à répéter l'erreur. |
| 10 | Aide et documentation | 2 | Règles en prose, mais ni source ni lien vers le glossaire (qui a pourtant l'indicateur `remiseGeneriques` et sa source, `glossaire.ts:75-85,134`) ; « plafond légal : 40 % » écrit en dur (`Fournisseurs.tsx:183`), contraire à la promesse de PRODUCT.md (« la règle et sa source affichées à chaque indicateur clé »). |
| | **Total** | **24 / 40** | Correct, solide sur le fond, fragile sur la prévention et la cohérence. |

---

## 3. Charge cognitive

Checklist (8 items) : **4 échecs → charge élevée** pour une zone qui ne contient qu'une décision.

- **Single focus : échec.** Trois cartes au même poids visuel pour une même variable ; la carte d'intro (texte `text-body`) domine l'écran à l'ouverture (`a-clair/01-goto.png`) : aucun chiffre des labos n'est visible sans défiler.
- **Chunking : OK** (3 chiffres par carte).
- **Grouping : OK** (une carte par labo).
- **Visual hierarchy : échec.** À l'ouverture, le plus gros bloc est un paragraphe de règles ; le seul chiffre en gras est la remise moyenne, dans le texte.
- **One thing at a time : OK** (proposition puis acceptation).
- **Minimal choices : OK au point de décision** (curseur + 1 bouton ; 2 boutons après une proposition). Mais l'écran entier expose 3 boutons de jeu + 5 onglets + 3 curseurs + 3 « Voir sa proposition » + 1 à 4 liens.
- **Working memory : échec.** La part directe (50 %) est lue en haut, le curseur est réglé 2 à 3 écrans plus bas ; l'échéance du bilan (semaine 51) n'est jamais rappelée tant qu'on n'est pas en danger ; le poids de chaque labo dans la remise moyenne est caché.
- **Progressive disclosure : échec.** Les règles de la relation (+3, +5, −15) sont toujours visibles ; la conséquence d'un accord (13 semaines de blocage) n'apparaît qu'après coup.

Décisions à plus de 4 options : le curseur offre **21 valeurs** (0 à 100 par pas de 5), sans repère de la part directe actuelle ni de la zone « tenable » (±10 points) sur la piste.

---

## 4. Parcours émotionnel

1. **Arrivée** : un mur de texte, ton de manuel (`a-clair/01-goto.png`). Neutre, un peu lourd.
2. **Proposition** : petit moment de satisfaction, la phrase du labo est claire et le bouton vert affiche le taux (`a-clair/04-wait.png`). Bon pic.
3. **Exploration** : monter le curseur à 100 % fait grimper l'offre (34,6 %) et le bouton reste vert et engageant malgré le rouge au-dessus (`08-wait.png`) : message contradictoire, tentation.
4. **Acceptation** : la confirmation est sobre, mais à 100 % elle cohabite avec « Attention… vous perdrez le palier » (`b-sanction/12-scroll.png`) : on vient d'être félicité et averti dans le même geste. Creux émotionnel évitable.
5. **Bilan** : la sanction est annoncée dans la carte, en rouge, deux fois (`b-sanction2/11-scroll.png`). Fin du parcours sur une note anxiogène, alors que **la remise après sanction (32,1 %) reste au-dessus de la remise de départ (28 %)** : l'émotion (échec) contredit le chiffre (gain). Règle du pic-fin : le joueur retient « j'ai été puni » ou « tricher paie », pas le mécanisme.

---

## 5. Forces

1. **Les garde-fous sont chiffrés, datés et contextualisés** : offre perdante avec la perte en points et le blocage de 13 semaines (`a-clair/12-wait.png`), promesse intenable avec l'écart (`08-wait.png`), palier en danger avec le nombre de semaines avant le bilan (`b-sanction/12-scroll.png`), palier perdu repris sur la carte même quand on a joué « +13 » (`Fournisseurs.tsx:41-43`).
2. **Respect du système de design** : curseur en teinte officine avec anneau de focus Kcal et zone tactile de 44 px (`Fournisseurs.tsx:128-129`), bouton primaire Kcal, offre perdante rétrogradée en bouton secondaire, chiffres en Sora `tabular-nums`, région `role="status"` permanente pour la proposition. Lisible en sombre (`a-sombre/02-scroll.png`).
3. **État de verrouillage clair** : après un accord, le curseur disparaît et la carte dit jusqu'à quand (`a-clair/22-scroll.png`) ; l'état survit au rechargement.

---

## 6. Problèmes prioritaires

1. **[P1] Une promesse intenable reste l'action la plus attirante.** Avec 100 % promis contre 50 % achetés, l'avertissement rouge est au-dessus du curseur, puis vient « Voir sa proposition », puis un bouton **vert plein « Accepter 34,6 % »** (`a-clair/08-wait.png`, `Fournisseurs.tsx:132-145,164`). Le style du bouton ne dépend que de `offrePerdante`, jamais de `promesseIntenable`. *Correction* : traiter la promesse intenable comme l'offre perdante (bouton secondaire « Accepter quand même », rappel de la sanction juste au-dessus du bouton, dans la région `role="status"`).
2. **[P1] Le mécanisme enseigné est contredit par les chiffres.** Promettre 100 % sans le tenir fait passer Générika de 28,0 % à 35,1 % ; après la sanction, 32,1 % (`b-sanction2/11-scroll.png`), et la remise moyenne finit à 29,8 % contre 28 % au départ (`b-sanction2/10-screenshot.png`). Sur-promettre est rentable : l'interface dit « perdu », le résultat dit « gagné ». C'est un problème de contenu/simulation qui touche directement l'objectif pédagogique de PRODUCT.md. *Correction* : soit une sanction proportionnée (retour au moins à la remise d'avant l'accord), soit l'afficher franchement (« vous gardez quand même +4,1 points »), et faire relire l'hypothèse (`fournisseurs.ts:141-145`).
3. **[P1] L'acceptation n'annonce pas ce qu'elle engage.** Le bouton dit « Accepter 30,1 % » : ni l'engagement promis, ni le blocage de 13 semaines, ni la date du bilan (`a-clair/04-wait.png`). Le délai n'est écrit qu'après coup (`18-wait.png`). *Correction* : une ligne de récapitulatif avant le bouton (« Engagement 60 % jusqu'au bilan de la semaine 51 ; pas de renégociation avant la semaine 13 ») et un libellé « Accepter 30,1 % contre 60 % ».
4. **[P2] Trois négociations pour une seule variable, sans vue d'ensemble.** La part promise est « la même pour les trois laboratoires » (`Fournisseurs.tsx:131`) mais chaque carte a son curseur, prérempli indépendamment ; le poids de chaque labo dans la remise moyenne n'est pas affiché. *Correction* : afficher la part de marché de chaque labo (« 45 % de vos génériques ») et la remise moyenne qui résulterait de l'offre ; envisager un curseur commun en tête avec les trois offres en regard.
5. **[P2] Après une sanction, deux paragraphes rouges disent la même chose et le curseur repropose l'erreur.** `palierPerdu` puis `promesseIntenable` s'affichent l'un sous l'autre (`b-sanction2/11-scroll.png`) car le curseur est initialisé sur l'engagement en cours, 100 % (`Fournisseurs.tsx:29`). *Correction* : ne garder que le message du palier perdu et initialiser le curseur sur la part directe actuelle quand l'engagement est intenable.

---

## 7. Alertes par persona

**Vincent, apprenti titulaire (persona projet, PRODUCT.md : seul utilisateur, sur téléphone, apprend en jouant)**
- Cherche « qu'est-ce que ça me rapporte ? » : aucun euro dans l'onglet, uniquement des pourcentages ; le lien avec la marge du Bord est à faire de tête.
- Tombe sur la stratégie gagnante « promettre 100 % et encaisser la sanction » (problème 2) : il apprend le mauvais réflexe.
- Ne trouve ni source ni lien « Comprendre » pour la remise ou le plafond légal, contrairement au Bord (`b-sanction2/15-scroll.png` montre des liens « Comprendre » côté Bord ; aucun dans `Fournisseurs.tsx`).

**Jordan (première fois)**
- L'écran s'ouvre sur un paragraphe de règles ; « palier », « engagement », « relation » arrivent avant tout exemple chiffré.
- Ne comprend pas pourquoi trois curseurs s'il n'y a qu'une seule part directe ; peut accepter trois promesses différentes pour une même réalité.

**Casey (mobile, distrait)**
- La proposition et le bouton « Accepter » arrivent sous la barre de navigation flottante et demandent un défilement (`a-clair/08-wait.png`, bouton à moitié caché).
- Le lien « Modifier dans Réglages » / « Ouvrir les réglages » est inséré au milieu d'une phrase avec un grand saut de ligne (`a-clair/01-goto.png`, `08-wait.png`).

**Sam (lecteur d'écran)**
- Le bouton « Accepter » vit dans la région `role="status"` (`Fournisseurs.tsx:154-170`) : l'annonce inclut un contrôle, et l'avertissement de promesse intenable, hors de cette région, n'est pas annoncé au moment où l'offre arrive.
- Rien n'annonce l'attente pendant la requête (bouton seulement désactivé).

---

## 8. Observations mineures

- Le saut de ligne « …en ce / moment : 50 % » vient du lien inline : `textButton` porte `min-h-11` et la surcharge `min-h-0` ne l'emporte vraisemblablement pas (deux utilitaires concurrents, le plus haut gagne dans la feuille), la ligne mesure donc 44 px (`a-clair/01-goto.png`, `Fournisseurs.tsx:139,195`, `ui.ts:74`).
- Confirmation redondante : « Ce laboratoire ne renégociera qu'à partir de… » et « Vous pourrez renégocier dans 13 semaines » se suivent (`a-clair/18-wait.png`).
- Le danger (réparable) et la sanction (tombée) ont exactement le même traitement rouge `text-body` (`Fournisseurs.tsx:90,96`) ; l'esprit de la Graduated Alert Rule de DESIGN.md voudrait l'ambre pour le premier.
- « Engagement — » : le tiret cadratin seul ne dit pas « aucun engagement » à l'écoute ni au premier regard.
- Le texte du curseur (« 50 % ») est en `ink-2` alors que c'est la valeur décidée : il pèse moins que son libellé.
- À 60 % promis pour 50 % achetés (limite exacte de la tolérance), aucun signal : la moindre baisse dans Réglages fera basculer en danger (`a-clair/16-wait.png`). Un repère « marge de tolérance : 0 point » aiderait.
- Une confirmation d'accord persiste (état local) jusqu'au rechargement, même après avoir joué des semaines.
- Pas de lien de l'alerte « Palier perdu » du Bord vers l'onglet Labos (`b-sanction2/15-scroll.png`).

---

## 9. Tableau des constats

| # | Gravité | Type | Constat | Preuve | Piste de correction |
|---|---|---|---|---|---|
| 1 | P1 | ux | Promesse intenable : l'avertissement est au-dessus du curseur, mais le bouton reste vert plein « Accepter 34,6 % » | `a-clair/08-wait.png` ; `Fournisseurs.tsx:132-145,164` | Bouton secondaire « Accepter quand même » quand `promesseIntenable`, rappel de la sanction juste au-dessus du bouton |
| 2 | P1 | contenu | Sur-promettre est rentable : 28,0 → 35,1 → 32,1 % après sanction ; remise moyenne 29,8 % contre 28 % ; l'interface dit « perdu » | `b-sanction2/11-scroll.png`, `10-screenshot.png` ; `fournisseurs.ts:141-145` | Sanction proportionnée (retour sous la remise d'avant l'accord) ou gain net affiché ; faire relire l'hypothèse |
| 3 | P1 | ux | « Accepter X % » n'annonce ni l'engagement, ni le blocage de 13 semaines, ni la date du bilan (sauf offre perdante) | `a-clair/04-wait.png`, `16-wait.png` vs `18-wait.png` ; `Fournisseurs.tsx:157-166` | Récapitulatif avant le bouton ; libellé « Accepter 30,1 % contre 60 % » |
| 4 | P2 | ux | Une seule variable (part directe globale) négociée par trois curseurs indépendants, sans vue comparée | `a-clair/09-scroll.png` ; `Fournisseurs.tsx:29,131` | Curseur commun ou valeur synchronisée ; les trois offres en regard |
| 5 | P2 | contenu | Le poids de chaque labo dans la remise moyenne (45/33/22 %) n'est affiché nulle part ; aucun euro dans l'onglet | `fournisseurs.ts:28-30,55-57` ; `a-clair/02-scroll.png` | « 45 % de vos génériques » sur chaque carte ; effet de l'offre sur la remise moyenne et en euros par an |
| 6 | P2 | visuel | Lien inline dans une phrase : saut de ligne de 44 px (« en ce / moment »), la surcharge `min-h-0` ne s'applique pas | `a-clair/01-goto.png`, `08-wait.png` ; `Fournisseurs.tsx:139,195` ; `ui.ts:74` | Lien hors de la phrase (ligne à part) ou variante de `textButton` sans `min-h-11` avec zone de tap par pseudo-élément |
| 7 | P2 | ux | Après un palier perdu, deux paragraphes rouges redondants ; curseur prérempli sur la promesse intenable | `b-sanction2/11-scroll.png` ; `Fournisseurs.tsx:29,89-94,132` | Un seul message ; curseur initialisé sur la part directe actuelle |
| 8 | P2 | coherence-DESIGN | Même bilan daté « Année 1 · semaine 51 » dans Labos et « Année 2 · semaine 0 » dans Bord | `b-sanction2/11-scroll.png` vs `15-scroll.png` ; `Fournisseurs.tsx:91` | Une seule convention de date pour un événement de bilan |
| 9 | P2 | contenu | « plafond légal : 40 % » écrit en dur, sans source ni lien « Comprendre » (le glossaire a `remiseGeneriques` et sa source) ; contraire à PRODUCT.md | `Fournisseurs.tsx:183` ; `glossaire.ts:75-85,111,134` | Lire le plafond depuis `regleCourante(PLAFONDS_REMISES.generique)`, lien « Comprendre » vers la notion |
| 10 | P2 | coherence-DESIGN | Danger réparable et sanction tombée ont le même rouge plein `text-body` | `Fournisseurs.tsx:90,96` ; `b-sanction/12-scroll.png` | Ambre (`--accent-warning`) pour le danger, rouge pour la sanction, plus un marqueur textuel |
| 11 | P2 | ux | Écran ouvert sur un paragraphe de règles ; aucun chiffre de labo visible sans défiler | `a-clair/01-goto.png` | Résumé chiffré en tête, règles de la relation repliées (« Comment ça marche ») |
| 12 | P2 | a11y | Le bouton « Accepter » est dans la région `role="status"` ; l'avertissement de promesse intenable n'est pas dans la région annoncée | `Fournisseurs.tsx:132,154-170` | Région live limitée au texte ; avertissement repris dans le texte annoncé |
| 13 | P3 | ux | Confirmation redondante avec la ligne « ne renégociera qu'à partir de… » | `a-clair/18-wait.png` | Fusionner en une phrase |
| 14 | P3 | visuel | Valeur choisie du curseur en `ink-2`, moins visible que son libellé | `a-clair/02-scroll.png` ; `Fournisseurs.tsx:114` | Valeur en `ink` semi-gras |
| 15 | P3 | ux | Aucun repère de la part directe actuelle ni de la zone tolérée (±10 points) sur la piste du curseur ; à 60 % pour 50 %, aucun signal de limite | `a-clair/16-wait.png` | Graduation « part actuelle » sur la piste, mention « à la limite » |
| 16 | P3 | a11y | Pendant la requête, seul `disabled` (opacité) signale l'attente, rien n'est annoncé | `Fournisseurs.tsx:147,164` | Libellé « Demande en cours… » ou `aria-busy` |
| 17 | P3 | contenu | « Engagement — » ne dit pas « aucun » | `a-clair/02-scroll.png` ; `Fournisseurs.tsx:85` | « Aucun » |
| 18 | P3 | ux | L'alerte « Palier perdu » du Bord ne mène pas à l'onglet Labos | `b-sanction2/15-scroll.png` | Lien « Voir les labos » |
| 19 | P3 | ux | Proposition et bouton « Accepter » arrivent sous la barre flottante (défilement nécessaire) | `a-clair/08-wait.png` | Faire défiler la proposition dans la vue à son arrivée (`scrollIntoView` doux) |

---

## Ce qui est solide

- La logique d'avertissement est riche et juste dans ses calculs (écart, tolérance, semaines avant le bilan, sanction reprise après « +13 »).
- Le respect du système de design (One Accent Rule, teinte officine réservée à la donnée et au curseur, zone tactile de 44 px du curseur, primaire Kcal, offre perdante rétrogradée) et le rendu en sombre.
- L'état verrouillé après accord, clair et persistant au rechargement.
- Aucune erreur fonctionnelle observée dans les parcours (seule anomalie console : `/_vercel/speed-insights/script.js` en 404, propre à l'environnement de test).

## Ce que je n'ai pas pu vérifier

- **Offre « maintient » et offre plafonnée à 40 %** : jamais déclenchées avec les données de test (même à 100 % promis, l'offre plafonne à 34,6-35,1 %). Les textes existent (`fournisseurs.ts:95-103`) ; je n'ai pas vu le style du bouton dans le cas « maintient » (égalité : bouton vert « Accepter 28,0 % » qui bloquerait 13 semaines pour rien, d'après le code, non observé).
- **Échec de l'action `negocier`** (toast de `runAction`) : non provoqué.
- **Lecteur d'écran réel et clavier** : déductions tirées du code, pas d'écoute réelle.
- **360 px** : non testé, seulement 390 px.
- Le parcours sombre du premier lot (`a-sombre`) a échoué à l'étape 3 parce que l'état de `a-clair` persistait (Générika déjà verrouillé) ; le sombre a été couvert ensuite par `b-sanction`.
