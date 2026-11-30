# Audit du module officine (UI/UX et usage réel)

> **Mise à jour** : une critique impeccable n° 2 en mode dual-agent (non dégradée) a été menée après les lots 1 à 6 : voir `reports/2026-11-30-critique-officine.md`.


Date : 2026-11-30. Méthode : 8 agents Opus en lecture seule, un par zone, chacun avec le skill
`impeccable` (audit puis critique), un usage réel sur mobile 390 px (clair et sombre) avec une capture par
action, sur un faux Supabase jetable alimenté par le vrai moteur (partie A : semaine 0 ; partie B : semaine 40).
Rapports détaillés et captures : `reports/audit/officine/<zone>/constats.md` (et `parcours/index.html`).

**132 constats bruts** : 1 P0, 31 P1, 61 P2, 39 P3. Après regroupement, 10 problèmes transversaux
couvrent la plupart des P1 (section 2). Aucun P0 n'est confirmé en usage réel (voir 1.1).

## 1. Réserves à connaître avant de lire

1. **Le P0 de l'accueil est CONFIRMÉ (correction d'une première analyse erronée).** L'agent « accueil »
   rapporte qu'après la création d'une partie on n'arrive jamais dessus et qu'un second tap crée un doublon.
   Cette synthèse avait d'abord rétrogradé ce constat en y voyant un artefact du badge « Hors ligne » de la pile
   isolée. **C'était faux** : l'agent de vérification (`reports/audit/officine/verification/constats.md`) a rejoué
   le parcours avec `navigator.onLine === true` et le défaut se reproduit à l'identique, en ligne comme hors
   ligne. Vraie cause : `useBackClose` (`OfficineAccueil.tsx`, hook posé sur la feuille) appelle `history.back()`
   au nettoyage de son effet quand `cacheComponents` masque l'écran, ce qui annule le `router.push`. L'URL passe
   à `/officine/<id>` puis revient sur `/officine` ~5 ms plus tard, la feuille reste ouverte, et un second tap
   crée une seconde partie. TanStack Query n'est pas en cause. **Corrigé** (fermeture de la feuille avant la
   navigation, bouton verrouillé jusqu'à la navigation), avec test e2e prouvé rouge sans le correctif.
2. **Un défaut de mon outillage a faussé deux zones, corrigé depuis.** Le faux Supabase ignorait `offset` :
   la lecture paginée de la compta de B (1 162 lignes) bouclait sans fin. Conséquences : l'agent « compta » a
   audité B avec une copie corrigée de l'outil, et l'agent « savoir » n'a pas pu voir la carte EBE
   (« Calcul de l'EBE en cours » sans fin). Corrigé dans `e2e/mock-supabase.mjs` (pagination vérifiée :
   1000, 162, 0 lignes). **La carte EBE de Savoir a depuis été vérifiée** (partie B, semaine 40 : 175 248 €, identique à la ligne EBE de
   Compta ; masquée en début d'année comme prévu). Les deux constats « squelette sans
   fin » (savoir 11, compta 17) viennent de ce défaut ; seul le manque de délai de repli est réel (P3).
3. **Toutes les critiques impeccable ont tourné en mode dégradé** (un seul contexte, aucun agent n'avait
   d'outil de sous-agent). Les scores (audit 14 à 17/20, critique 22 à 28/40) sont indicatifs.
4. **Non vérifié par aucun agent** : lecteur d'écran réel, appareil tactile physique, trésorerie négative (aucune fixture), partie de plus de 54 semaines, échec réseau en cours de « +13 ».
5. Je n'ai pas rejoué chaque constat moi-même ; cette synthèse repose sur les rapports (preuves citées :
   capture ou `fichier:ligne`). J'ai seulement regardé les captures de départ des deux écrans principaux.

## 2. Problèmes transversaux (à traiter d'un bloc)

| # | Gravité | Problème | Zones (n° du constat) | Piste |
|---|---|---|---|---|
| T1 | P1 | **Retour arrière destructif et réglages perdus.** « Revenir 4 semaines en arrière » efface sans confirmation états, rapports, écritures **et réglages enregistrés** ; on ne choisit pas la semaine cible. Des réglages non enregistrés sont jetés quand on joue une semaine ou change d'onglet, et « Enregistrer » est caché sous la barre du bas. | partieview 1, reglages 1, 2, 5, 6 | Confirmation avec la semaine cible ; Enregistrer visible (barre collante) ou enregistrement à la volée ; avertir avant de perdre un brouillon. |
| T2 | P1 | **Aucun retour d'information après une action.** « +13 semaines » dure ~7,6 s sans indicateur ; Enregistrer, Accepter (labos) et la création n'annoncent rien ; le focus tombe sur `body` ; pas de région live. | partieview 3, 4 ; bord 13 ; reglages 4 ; labos 6, 11 ; accueil 4 | `aria-busy` et libellé « Calcul… », toast ou région `role="status"` permanente, `aria-disabled` pour garder le focus. |
| T3 | P1 | **Barres et courbes illisibles.** Les six barres de ventes font toutes 90 px (bug de calcul, `Graphiques.tsx:24-29`) ; les courbes sont normalisées min-max (2 semaines = diagonale), sans valeur, date, unité ni zéro ; l'équivalent textuel est vide ; barres nommées par initiale (« M » = mardi et mercredi). | graphiques 1-6, 9-13 ; bord 4-6 | Corriger la hauteur des barres ; ancrer l'échelle ; afficher valeur actuelle/min/max/dates ; `aria-label` complets ; tableau de repli. |
| T4 | P1 | **Compta : périodes et totaux incohérents.** Bord = semaine, Compta = cumul depuis janvier, sans libellé (les deux semblent se contredire) ; le compte de résultat ne s'additionne pas (impôts, taxes et cotisations absents : 211 252 € contre un EBE de 175 248 €) ; au passage du 31 décembre, le résultat repart à zéro et le bilan additionne 2027 et 2028 ; la balance n'indique ni débit ni crédit. | compta 1-5 | Libeller chaque période ; afficher toutes les lignes du calcul de l'EBE ; garder l'exercice clos consultable ; sens D/C dans la balance. |
| T5 | P1 | **Labos : sanctions et offres trompeuses.** Offre perdante sous un gros bouton vert « Accepter » ; engagement de 100 % possible avec 50 % d'achat direct sans avertissement ; palier perdu jamais signalé dans Labos et sanction qui se répète chaque année ; numéro de semaine du délai faux (« 14 », « 54 »). | labos 1-5, 9, 10, 12 ; reglages 8 | Griser ou reformuler « Accepter » quand l'offre est moins bonne ; avertir sur l'écart engagement/part directe ; message « palier perdu » ; corriger `Fournisseurs.tsx:62` et `officine.ts:272`. |
| T6 | P1 | **Alertes et réformes des semaines sautées invisibles.** Après +4 ou +13, le Bord ne montre que la dernière semaine ; aucune comparaison avec la semaine précédente (« Rien à signaler » alors que la trésorerie double). | bord 1, 3 | Résumé de la période jouée ; variations par indicateur. |
| T7 | P1 | **Contraste insuffisant de la teinte officine en clair** : 4,17:1 pour le texte 14 px (seuil AA 4,5:1) sur les liens « Comprendre », « Voir la notion », « Voir le chiffre dans le jeu » ; 7,5:1 en sombre. | bord 2 ; savoir 3 | Assombrir le jeton `--accent-officine` pour le texte (une seule modification). |
| T8 | P2 | **L'onglet actif n'est pas dans l'URL** : rechargement et retour arrière ramènent au Bord ou font quitter la partie ; recherche et notions ouvertes perdues. | partieview 7 ; bord 10 ; savoir 6 ; compta 14 | `?onglet=` géré avec `router.replace`. |
| T9 | P2 | **Curseurs inutilisables au doigt et muets pour un lecteur d'écran** : 16 px de haut, 4,3 px par jour de stock, pas de champ numérique, pas d'`aria-valuetext` (« 1,05 » au lieu de « +5 % »), anneau de focus par défaut. | reglages 3, 7, 11, 12 ; labos 7, 8, 15 | Zone de 44 px, champ numérique en complément, `aria-valuetext`, anneau `focus-visible` de DESIGN.md. |
| T10 | P2/P3 | **Écarts à DESIGN.md et vocabulaire** : chiffres en `text-xl` (20 px, taille retirée) dans Bord, Labos, Savoir ; titre de partie à 17 px au lieu de `screenTitle` ; suppression sans `dangerButton` ; jargon non expliqué (Confiance A/B/C/N, Relation, BFR, D/C, « Disponibilités » vs « Trésorerie ») ; trois libellés pour « créer une partie ». | bord 14 ; savoir 1, 10, 15 ; labos 10, 13 ; compta 9, 11 ; partieview 8, 9, 11 ; accueil 10-12 | Passe de cohérence globale avec les jetons existants ; infobulle remplacée par un texte visible. |

## 3. Constats propres à une zone (P1 non couverts ci-dessus, puis P2 saillants)

- **Accueil** : création sans arrivée sur la partie, voir 1.1 (accueil 1-3) ; graine sans borne, message « entier positif » faux (5) ; nom long de 60 caractères sans espace déborde (7) ; boutons radio blancs en sombre, pas de `color-scheme` (8) ; carte du type choisi indiscernable (9).
- **Cadre de partie** : le renommage n'existe pas dans l'interface alors que PRODUCT.md l'annonce et que `renommerPartie` (`officine.ts:363`) n'est appelée nulle part (partieview 2) ; partie introuvable : impasse sans titre ni lien de retour, « Réessayer » échoue toujours (5) ; boutons de jeu et onglets non collants (6) ; « Année 2 · semaine 0 » après 52 semaines (15).
- **Bord** : montants à 7 chiffres qui débordent à 360 px, 8 chiffres dès 390 px (12) ; deux liens de la carte Stock aux zones tactiles qui se chevauchent (7) ; Trésorerie, CA et « À payer » sans lien « Comprendre » (9).
- **Savoir** : recherche aveugle (« trésorerie » trouve 0 notion sur 18, `glossaire.ts:346-351`) (2) ; marge comparée à 28,3 % national plutôt qu'à la tranche de CA (27,93 % pour B) (7) ; nom accessible « Comprendre » pour l'onglet « Savoir » (4).
- **Réglages** : aide du stock qui mélange jours d'achats et jours de CA (10) ; aucun repère de la situation réelle (9) ; validation serveur qui accepte un stock non entier et expose le nom interne du champ (13).
- **Compta** : montants non alignés, « D »/« C » séparé du montant (6, 7) ; journal du plus ancien au plus récent, 3 000 px à défiler (8) ; 12 lignes à « 0 € » en partie A sans état vide (10) ; recalcul complet du grand livre à chaque semaine (13).
- **Points solides signalés** : partie double juste et bilan équilibré (A, B et B+13), trésorerie identique entre Bord et Compta, double clic sans doublon, persistance au rechargement, bornes identiques côté interface et serveur, contrastes corrects en sombre, onglets à 44 px, aucun débordement de page à 390 px.

## 5. État des corrections (mis à jour après les lots 1 à 5)

| Lot | PR | Traité |
|---|---|---|
| 1 | #374 | P0 création de partie (réel, voir 1.1), barres des ventes, contraste du texte d'accent, retours d'information en jouant, semaine de renégociation fausse |
| 2 | #375 | T1 : réglages auto-enregistrés (vidés avant de jouer et au changement d'onglet), retour arrière confirmé avec semaine cible, renommage |
| 3a | #376 | T4 : Compta par exercice (clos lisible), EBE avec toutes ses lignes, bilan sans double compte, balance D/C |
| 3b | #377 | T6 : résumé de la période jouée sur le Bord, écart à la semaine précédente |
| 4 | #378 | T5 : Labos (offre perdante, promesse intenable, palier en danger puis perdu, confirmation) ; règle du moteur inchangée |
| 5 | #379 | T8 (onglet dans l'adresse, par `replaceState`), T9 (curseurs de 44 px, `aria-valuetext`, anneau de focus), noms accessibles des onglets, Savoir : légende de « Confiance » et recherche « trésorerie » |
| 6 | cette PR | T3 (courbes sur une échelle qui part de zéro, valeurs et dates écrites sous le trait et dans le nom accessible, titre « Sur les N dernières semaines »), T10 (chiffres à 22 px et titres de carte à 17 px selon DESIGN.md, titre de partie en `screenTitle`, `dangerButton` pour la confirmation de suppression), montants extrêmes qui coupent au lieu de déborder |

**Reste au backlog (non traité)**
- **Retour arrière du téléphone** : l'onglet est conservé au rechargement, mais `replaceState` n'ajoute pas d'étape à l'historique ; après « Comprendre », le retour quitte encore la partie.
- **Jargon** non expliqué hors « Confiance » (BFR, D/C dans le journal, « Disponibilités » vs « Trésorerie »), P3 et P2 isolés des rapports par zone.
- **Courbes** : le toucher sur une courbe ne montre toujours pas la valeur d'une semaine précise (les valeurs extrêmes sont écrites, pas les intermédiaires), et les semaines fériées à faible chiffre d'affaires ne sont pas signalées (graphiques 6 et 7).
- **Non vérifié en e2e** : l'annonce d'un palier perdu (exige de jouer jusqu'à la semaine 52 avec un engagement non tenu) et la liste d'alertes de la période (aucune alerte entre les semaines 41 et 53 de la partie de test).
- **Dossier d'audit** : 55 Mo de captures et 8 fichiers parasites restent dans l'historique (le garde-fou de l'environnement a refusé le nettoyage).

## 4. Ordre de traitement proposé

1. **Corrections courtes à fort effet** : T7 (un jeton), T3 (barres écrasées), T2 (retours d'information), `Fournisseurs.tsx:62` (semaine fausse).
2. **Risque de perte** : T1 (confirmation et réglages), puis reproduire le doublon de création en ligne (1.1).
3. **Fiabilité des chiffres** : T4 et T6.
4. **Lisibilité** : T3 (courbes), T5, T8, T9, puis T10.
