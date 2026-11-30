# Critique n° 2 de l'officine, zone « Savoir » : Assessment A (revue de design)

Agent A, regard neuf, sans voir le détecteur ni l'agent B. Mobile 390 px, clair et sombre, pile isolée (faux Supabase).
Captures (hors dépôt) : `$CAPT = /tmp/claude-0/-home-user-Kilio/8802f755-fac7-5efe-abd9-7d76e0c4d714/scratchpad/captures/savoir/A/parcours/`
(sous-dossiers `b-clair/`, `b-sombre/`, `b-recherche/`, `a-debut/`, planche `index.html`). Dans la suite, `b-clair/04` désigne `b-clair/04-scroll.png`, etc.
Code lu : `src/app/(app)/officine/[partieId]/Comprendre.tsx`, `PartieView.tsx`, `src/lib/officine/pedagogie/glossaire.ts` et `indicateurs.ts`.

Parcours joués (4 scénarios, 75 étapes, aucune étape en échec ; la seule anomalie relevée est le 404 de `/_vercel/speed-insights`, un artefact de l'environnement) :
- **b-clair / b-sombre** (partie B, semaine 40) : arrivée sur Savoir, défilement du débrief et des indicateurs, dépliage « Règle et source » de l'EBE, « Voir la notion », « Voir le chiffre dans le jeu », recherches « trésorerie », « zzz » et « ROSP », légende Confiance, rechargement.
- **b-recherche** : recherches « trésorerie », « marge », « chiffre d'affaires » et « zzz » avec défilement vers les résultats, puis « Voir la notion » depuis la carte Trésorerie alors qu'un filtre est actif, suivi de deux Tab.
- **a-debut** (partie A, semaine 0) : état vide, « Voir le chiffre dans le jeu » de l'EBE, « Semaine suivante » joué depuis Savoir, le même lien en semaine 1, puis retour par Bord et le lien « Comprendre ».

## Verdict de spécificité du design

**Le contenu est très spécifique, la forme reste générique.** Le fond est propre à l'officine française et difficile à transposer : règles datées, source citée sur chaque chiffre, niveaux de confiance A/B/C/N, comparaison aux moyennes CGP 2024, débrief chiffré de la semaine (`b-clair/02`, `b-clair/10`). La composition, elle, est celle d'une FAQ quelconque : une carte de texte, une grille de cartes, une liste en accordéon et un champ de recherche. Rien dans la mise en page ne relie visuellement un chiffre à sa notion ni à sa source : le lien entre un indicateur et le glossaire n'existe que par deux boutons texte qui font sauter l'écran de plusieurs pages. Le seul élément qui porte l'identité du module est le badge « Confiance X », mais il est neutre (pastille `surface-alt` de 11 px) et son sens est rangé dans un repli éloigné.

## Heuristiques de Nielsen (0-4)

| # | Heuristique | Note | Justification |
|---|---|---|---|
| 1 | Visibilité de l'état du système | 3 | Compteur « N notions sur 18 » en `role="status"`, « Calcul de l'EBE en cours », « Semaine jouée. » après avoir joué depuis Savoir (`a-debut/08`). En revanche, après un saut vers une notion ou une carte, rien ne signale la cible : pas de surlignage et pas de focus (`b-recherche/13`). |
| 2 | Correspondance avec le monde réel | 3 | Français clair, définitions et rubrique « Pourquoi c'est important » bien écrites (`b-clair/07`). Mais « CGP » revient dans presque chaque verdict (« moyenne CGP 2024 ») sans jamais être défini, et ce n'est pas une notion du glossaire (`glossaire.ts:128-322`). |
| 3 | Contrôle et liberté | 2 | Les sauts (« Voir la notion », « Voir le chiffre dans le jeu ») vont dans un seul sens : aucun retour vers le point de départ, qui se trouve trois à quatre écrans plus haut ou plus bas. L'onglet survit au rechargement (`b-clair/21`). |
| 4 | Cohérence et standards | 2 | Deux motifs de repli dans le même écran : un `<details>` natif avec triangle ▶ et des accordéons à chevron (`b-clair/19` contre `b-clair/09`). Arrondis différents dans une même carte (10,0 % et 9,99 %). Confiance C sur la carte EBE contre B sur la notion EBE. Libellés de liens hétérogènes. L'onglet s'appelle « Savoir » mais l'adresse dit `?onglet=comprendre`. |
| 5 | Prévention des erreurs | 2 | L'écran est en lecture seule, mais il propose des actions qui ne font rien : « Voir le chiffre dans le jeu » de l'EBE avant la semaine 8 (`a-debut/12`). |
| 6 | Reconnaissance plutôt que rappel | 2 | Le sens des lettres de confiance tient dans un repli fermé, placé loin des badges, et toucher un badge n'affiche rien (seulement un `title` et un `sr-only`, `Comprendre.tsx:48-56`). Le glossaire est en bas de page, sans raccourci pour y aller. |
| 7 | Souplesse et efficacité | 2 | La recherche ignore accents et casse et cherche aussi dans les explications ; il existe un lien direct depuis le Bord. Mais il n'y a ni ancre « Aller au glossaire », ni lien partageable vers une notion, et le résultat de recherche n'apparaît pas tant qu'on n'a pas fait défiler la page. |
| 8 | Esthétique et minimalisme | 3 | L'écran est propre et calme, en clair comme en sombre (`b-sombre/04`). Il reste des redondances : la pastille « Proche » suivie de la phrase « Proche de la moyenne… », et « Formule » qui répète la première règle appliquée (`b-clair/10`). Les cartes sont imbriquées dans une carte. |
| 9 | Diagnostic et récupération d'erreur | 3 | L'EBE en erreur propose « Réessayer » (`Comprendre.tsx:297-303`). La recherche vide affiche un message propre, sans suggestion ni bouton pour effacer (`b-recherche/10`). |
| 10 | Aide et documentation | 3 | L'onglet sert lui-même d'aide : il est cherchable, sourcé et contextuel depuis le Bord. Mais il est relégué en fin d'écran et la légende est séparée de ce qu'elle explique. |
| | **Total** | **25/40** | Correct, en dessous de ce qu'un onglet pédagogique devrait viser. |

## Charge cognitive

Échecs de la checklist (4 sur 8, charge **élevée, à la limite**) :
- **Focus unique** : sur un onglet de lecture, la moitié haute du premier écran est occupée par l'en-tête de la partie, trois boutons pour jouer et la barre d'onglets. Le contenu de Savoir commence vers 405 px sur 844 (`b-clair/02`).
- **Découpage** : 18 notions en liste plate alphabétique, sans regroupement (prix et marges, trésorerie, stock, fiscalité), et 7 cartes d'indicateurs empilées en une colonne, soit environ 2 000 px de défilement avant le glossaire (`b-clair/03` à `b-clair/13`).
- **Choix minimaux** : 8 actions au-dessus de la ligne de flottaison (3 boutons pour jouer et 5 onglets).
- **Mémoire de travail** : la légende A/B/C/N est entre le débrief et les indicateurs, repliée. Pour lire un badge du glossaire, il faut se souvenir d'une légende située quatre écrans plus haut.

Points de décision à plus de 4 options : la barre d'onglets (5), les actions du premier écran (8) et le glossaire non filtré (18).

## Parcours émotionnel

- **Arrivée (semaine 0)** : l'état vide « Rien à expliquer pour l'instant » est rassurant et dit où est le glossaire (`a-debut/02`). C'est un bon début.
- **Arrivée (semaine 40)** : le débrief se termine par « Conseil : rien d'urgent cette semaine », un ton calme et utile (`b-clair/19`). C'est le meilleur moment de l'onglet.
- **Creux** : l'élan « je veux comprendre ce chiffre » se perd dans de longs sauts de page. Après « Voir la notion », on atterrit sans repère au milieu du glossaire. Après « Voir le chiffre dans le jeu » en semaine 1, il ne se passe rien (`a-debut/12`) : la curiosité est punie.
- **Fin** : aucun « retour au chiffre » après une lecture, et la page se termine sur la dernière ligne de l'accordéon, sans rien pour conclure. La règle pic-fin joue contre l'onglet : le meilleur moment (le débrief) est au début.

## Forces

1. **Traçabilité exemplaire** : chaque chiffre a sa formule, ses règles, la source cliquable et un niveau de confiance, et l'onglet explique que la confiance affichée est « celle de la règle la moins sûre » (`b-clair/03`, `b-clair/10`). C'est rare et cela sert directement l'objectif de PRODUCT.md (« la règle et sa source affichées »).
2. **Recherche tolérante** : « trésorerie », qui n'est pas une notion, renvoie 5 notions qui en parlent au lieu d'un résultat vide (`b-recherche/04`, `glossaire.ts:343-356`). Accents et casse sont ignorés, et le compteur est annoncé.
3. **Rédaction et états** : un état vide qui guide, un débrief chiffré en phrases simples, un repli correct quand l'EBE n'est pas encore significatif (texte explicatif et « Réessayer »), et un thème sombre propre (`b-sombre/04`, `b-sombre/07`).

## Problèmes prioritaires

1. **Le lien « Voir le chiffre dans le jeu » ne mène nulle part** quand l'indicateur visé n'est pas affiché. C'est le cas de l'EBE avant 8 semaines (`JOURS_MIN_EBE = 56`), puisque la cible `indicateur-ebe` n'existe pas : `scrollIntoView` ne trouve rien et le tap ne produit rien (`a-debut/12`, `Comprendre.tsx:336`, `indicateurs.ts:290-291`). En semaine 0, il remonte vers l'état vide, ce qui est cohérent mais n'apprend rien (`a-debut/05`).
2. **Les sauts sont orientés pour le défilement, pas pour l'humain** : le focus reste sur le bouton d'origine. Après « Voir la notion », deux Tab ramènent l'écran à la carte de départ (`b-recherche/13` puis `b-recherche/16`, `Comprendre.tsx:224-237`). Aucun surlignage n'indique la cible et aucun lien ne permet de revenir.
3. **Le glossaire et sa recherche sont enterrés** sous le débrief et 7 cartes, à environ 3 à 4 écrans du haut. Pendant la frappe, les résultats sont sous la ligne de flottaison : avec le clavier ouvert, l'utilisateur ne les voit pas (`b-recherche/03` : champ au bas de l'écran, résultats invisibles ; il faut défiler pour les voir en `b-recherche/04`).
4. **Le sens de la confiance est loin des badges** : la légende est un `<details>` replié, placé entre le débrief et les indicateurs, et les badges ne réagissent pas au toucher (`b-clair/19`, `Comprendre.tsx:48-56` et `274-283`). Le même concept affiche C sur la carte EBE et B sur la notion EBE, sans que l'écran fasse le lien (`b-clair/04` contre `b-clair/07`).
5. **Incohérences de chiffres et de motifs dans un même écran** : « 10,0 % du chiffre d'affaires » et « 9,99 % depuis le début de l'exercice » dans la même carte EBE (`b-clair/04`, `indicateurs.ts:311` avec `pourcentage(part)` contre `indicateurs.ts:319` avec `pourcentage(v, 2)`). On trouve aussi deux styles d'accordéon (▶ natif contre chevron) et deux alignements du même lien (centré quand il passe sur deux lignes, `b-recherche/16`, contre aligné à gauche, `b-clair/07`).

## Alertes par persona

- **Vincent, joueur qui apprend (projet)** : il veut comprendre pourquoi un chiffre bouge. Le débrief le lui dit, mais il ne contient aucun lien vers les notions qu'il cite (trésorerie, tiers payant, marge). Il doit donc chercher lui-même plus bas. « CGP », le repère de tous les verdicts, n'est jamais expliqué. Le lien EBE muet en début de partie, justement quand il découvre le jeu, est un coup dur.
- **Jordan, débutant** : il lit « Confiance N » sur le chiffre d'affaires, le chiffre le plus central, sans explication sur place (`b-clair/03`). « Que veut dire… » est un petit texte de 13 px à triangle natif, facile à manquer. Le verdict « Proche » sur la pastille suivi de « Proche de… » dans la phrase double la lecture sans rien ajouter.
- **Sam, accessibilité** : le focus n'est pas déplacé au saut, ce qui est confirmé par le Tab (`b-recherche/16`). Le `summary` de la légende n'a pas de hauteur minimale de 44 px (`Comprendre.tsx:275`, alors que `BOUTON_DEPLIANT` a `min-h-11`). Les badges reposent sur `title`, qui n'est pas lu au toucher ; c'est compensé par un `sr-only`, ce qui est un bon point.
- **Casey, mobile à une main** : la recherche est en bas d'une très longue page, et tout ce qui se trouve en haut (onglets, boutons pour jouer) est hors de portée du pouce. Après un saut, le seul retour possible est un long défilement.

## Observations mineures

- « Formule » et la première « Règle appliquée » de l'EBE disent presque la même chose (`b-clair/10`).
- Les liens de « Voir le chiffre dans le jeu » sont approximatifs : CAF renvoie à la carte EBE, Tiers payant, Fonds de roulement et BFR renvoient à Trésorerie, Démarque renvoie à Jours de stock (`glossaire.ts:212,296,308,285`). Le libellé promet « le chiffre » de la notion, mais il en montre un voisin. Le lien mène aussi à Savoir et non au Bord, alors que « dans le jeu » évoque le Bord.
- Dans les résultats de secours de la recherche (« trésorerie »), rien ne dit pourquoi « Taux de service » ou « Tiers payant » apparaissent (`b-recherche/04`).
- La recherche vide « Aucune notion ne correspond » ne propose ni suggestion ni bouton pour effacer, hors de la croix native (`b-recherche/10`).
- Une notion dépliée n'a presque pas d'espace entre son titre sur deux lignes et sa définition (ROSP, `b-clair/16`).
- Après « Semaine suivante » joué depuis Savoir, les notions ouvertes se referment, parce que le composant est remonté avec la clé `semaine` (`PartieView.tsx:167`, `a-debut/08`). Ce n'est pas grave, mais c'est surprenant.
- Le lien « Comprendre » du Bord pointe vers Savoir, mais les deux cartes du Bord le libellent différemment (« Comprendre » et « Rotation et jours de stock », `a-debut/14`).

## Tableau des constats

| # | Gravité | Type | Constat | Preuve | Piste de correction |
|---|---|---|---|---|---|
| 1 | P1 | bug-usage | « Voir le chiffre dans le jeu » (EBE et CAF) ne fait rien tant que la carte EBE n'existe pas (avant 8 semaines) : tap sans effet. | `a-debut/12` ; `Comprendre.tsx:336` ; `indicateurs.ts:290-291` | Ne pas afficher le lien si la cible est absente, ou le remplacer par « L'EBE s'affiche après 8 semaines ». |
| 2 | P1 | a11y | Au saut vers une notion ou une carte, le focus reste sur le bouton d'origine : Tab ramène l'écran au point de départ, et un lecteur d'écran n'entend rien. | `b-recherche/13`, `b-recherche/16` ; `Comprendre.tsx:224-237` | Déplacer le focus vers la cible (`tabIndex=-1` puis `focus()`) avec `scroll-margin-top`, et un bref surlignage (fondu respectant reduced-motion). |
| 3 | P1 | ux | Le glossaire et sa recherche sont à environ 3 à 4 écrans du haut ; pendant la frappe, les résultats sont sous la ligne de flottaison. | `b-clair/13`, `b-recherche/03`, `b-recherche/04` | Ajouter une ancre ou un champ « Chercher une notion » en tête de l'onglet, ou un sous-segment Débrief / Indicateurs / Glossaire ; faire défiler les résultats sous le champ dès la frappe. |
| 4 | P2 | ux | Les sauts n'ont pas de retour : après « Voir la notion », aucun « Revenir au chiffre », et inversement. | `b-clair/07`, `b-recherche/13` | Mémoriser l'origine et afficher un lien « ← Revenir à <carte> » dans la notion ouverte par saut. |
| 5 | P2 | ux | Le sens de « Confiance A/B/C/N » est dans un repli éloigné des badges ; les badges ne réagissent pas au toucher. | `b-clair/03`, `b-clair/19` ; `Comprendre.tsx:48-56`, `274-283` | Rendre le badge touchable (infobulle ou feuille avec la phrase de `LIBELLES_CONFIANCE`), ou répéter la phrase dans « Règle et source ». |
| 6 | P2 | contenu | Arrondis incohérents dans la carte EBE : « 10,0 % du chiffre d'affaires » contre « 9,99 % depuis le début de l'exercice ». | `b-clair/04` ; `indicateurs.ts:311` et `319` | Même précision dans `complement` et dans `comparaison` (deux décimales partout pour ce ratio). |
| 7 | P2 | contenu | « CGP », la référence de tous les verdicts, n'est défini nulle part ; ce n'est pas une notion du glossaire. | `b-clair/03`, `b-clair/04` ; `glossaire.ts:127-323` | Ajouter une notion « Statistiques CGP » (qui, quoi, échantillon de 1 853 officines) et y renvoyer. |
| 8 | P2 | contenu | Même notion, deux confiances sans explication : la carte EBE affiche C et la notion EBE affiche B. | `b-clair/04`, `b-clair/07` | Dans la notion, préciser « confiance de la définition », ou montrer la confiance minimale du chiffre à côté. |
| 9 | P2 | coherence-DESIGN | Deux motifs de repli dans un même écran : `<details>` à triangle ▶ natif pour la légende, chevron `BOUTON_DEPLIANT` partout ailleurs. | `b-clair/19` contre `b-clair/09` ; `Comprendre.tsx:274-276` | Réutiliser `BOUTON_DEPLIANT` et `Chevron` pour la légende. |
| 10 | P2 | a11y | Le `summary` de la légende n'a pas de hauteur minimale : la zone tactile est d'environ 20 px de haut (texte de 13 px). | `b-clair/03` ; `Comprendre.tsx:275` | `min-h-11 flex items-center` (même gabarit que les accordéons). |
| 11 | P2 | visuel | Cartes d'indicateurs (bordure et `shadow-card`) imbriquées dans la carte « Indicateurs clés » (bordure et `shadow-card`) : double cadre et double ombre, colonne étroite. | `b-clair/03`, `b-clair/04` ; `Comprendre.tsx:92`, `286` | Retirer la carte englobante (titre de section nu) ou passer les cartes intérieures en `surface-alt` sans ombre. |
| 12 | P2 | ux | Sur un onglet de lecture, l'en-tête et les 3 boutons pour jouer occupent la moitié du premier écran : 8 actions avant le contenu. | `b-clair/02`, `a-debut/02` | Réduire l'en-tête des onglets autres que Bord (boutons pour jouer réunis en une ligne ou repliés). |
| 13 | P2 | contenu | Le débrief nomme des notions (trésorerie, tiers payant, marge brute globale) sans lien vers le glossaire. | `b-clair/02` | Rendre les notions citées touchables (« Comprendre ») comme sur le Bord. |
| 14 | P2 | contenu | « Voir le chiffre dans le jeu » montre un chiffre voisin (CAF vers EBE, BFR, tiers payant et fonds de roulement vers Trésorerie, démarque vers Jours de stock) et mène à Savoir, pas au Bord. | `glossaire.ts:212,285,296,308` ; `b-recherche/13` | Libellé honnête (« Voir l'indicateur lié : Trésorerie ») ; retirer le lien quand la relation est lâche. |
| 15 | P3 | contenu | Le verdict est dit deux fois : la pastille « Proche » puis la phrase « Proche de la moyenne… ». | `b-clair/04` | Garder la pastille et commencer la phrase par la référence (« Moyenne CGP 2024 : 28,3 % ; vous : 27,6 % »). |
| 16 | P3 | contenu | « Formule » répète presque mot pour mot la première règle appliquée (EBE). | `b-clair/10` | Garder une formule symbolique courte (« MBG − charges externes − … ») et laisser la règle porter la phrase. |
| 17 | P3 | contenu | Les résultats de secours de la recherche (« trésorerie ») ne disent pas pourquoi ils apparaissent. | `b-recherche/04` ; `glossaire.ts:350-356` | Ajouter une ligne « Aucune notion nommée ainsi ; notions qui en parlent : ». |
| 18 | P3 | ux | La recherche vide ne propose ni suggestion ni bouton pour effacer. | `b-recherche/10` | Bouton « Tout afficher » et deux ou trois notions suggérées. |
| 19 | P3 | visuel | « Voir la notion : Besoin en fonds de roulement » passe sur deux lignes et se centre, alors que l'autre lien du même type est aligné à gauche. | `b-recherche/16` contre `b-clair/07` ; `Comprendre.tsx:29` | Ajouter `text-left` à `LIEN_NOTION`. |
| 20 | P3 | coherence-DESIGN | « Voir le chiffre dans le jeu » est en teinte officine, alors que DESIGN.md ne l'autorise que pour les liens « Comprendre » vers le glossaire ; les autres liens sont en vert Kcal (One Accent Rule). | `b-clair/07` ; `Comprendre.tsx:29`, `183` ; DESIGN.md §Exceptions « Officine » | Utiliser `linkButton` (kcal) pour le lien inverse, ou étendre l'exception dans DESIGN.md. |
| 21 | P3 | visuel | Une notion dépliée sur deux lignes (ROSP) n'a presque pas d'espace entre le titre et la définition. | `b-clair/16` ; `Comprendre.tsx:171` | Ajouter `pt-1` ou `gap` au bloc de détail. |
| 22 | P3 | coherence-DESIGN | L'onglet s'appelle « Savoir », mais l'adresse dit `?onglet=comprendre` et le composant s'appelle `Comprendre`. | `PartieView.tsx:28` ; URL de `b-clair/02` | Aligner la valeur d'adresse sur `savoir` (en gardant `comprendre` comme alias). |
| 23 | P3 | ux | Jouer une semaine depuis Savoir referme les notions ouvertes (composant remonté avec la clé `semaine`). | `a-debut/08` ; `PartieView.tsx:167` | Garder les notions ouvertes hors de la clé, ou accepter et ne rien faire. |

## Ce qui est solide

- La traçabilité règle → source → confiance sur chaque indicateur, cohérente en clair et en sombre.
- La recherche (normalisation, repli sur les explications, compteur annoncé) et l'état vide de la semaine 0.
- La persistance de l'onglet au rechargement (`b-clair/21`), le saut depuis le Bord (« Comprendre » ouvre la bonne notion dépliée, `a-debut/17`) et le nettoyage du filtre de recherche avant un saut vers une notion (`b-recherche/13`).
- Les accordéons ont `aria-expanded` et `aria-controls`, une zone tactile de 44 px et un anneau de focus visible (`b-recherche/16`).

## Non vérifié (et pourquoi)

- **Clavier virtuel réel** : Playwright n'ouvre pas de clavier logiciel. Le masquage des résultats pendant la frappe est déduit de la position du champ (`b-recherche/03`).
- **Lecteur d'écran** : la réalité de l'annonce du compteur et des sauts n'a pas été écoutée ; seul le comportement du focus a été observé.
- **Contrastes mesurés** (teinte officine des liens, `ink-3` des sigles) : estimés à l'œil seulement, la mesure relève de l'agent B.
- **Erreur de chargement de la comptabilité** (« L'EBE n'a pas pu être calculé. Réessayer ») : branche lue dans le code mais non provoquée, le faux Supabase répondant correctement.
- **Polices** : Sora et Inter externes absentes dans la pile isolée, donc les chiffres s'affichent en police de repli. La typographie réelle n'est pas jugée.
