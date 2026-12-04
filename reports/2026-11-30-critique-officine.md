# Critique impeccable n° 2 du module officine (dual-agent)

Method: dual-agent (A : 8 agents Opus de revue de design · B : 8 agents Opus de détecteur et d'usage réel), un couple A/B isolé par zone, orchestré depuis la session principale. Aucune critique en mode dégradé cette fois.

Date : 2026-11-30. Rapports détaillés : `reports/audit/officine/critique-2/<zone>/A.md` et `B.md`. Brief commun : `reports/audit/officine/critique-2/BRIEF.md`. Captures : hors dépôt, jamais commitées.
Cette critique complète l'audit n° 1 (`reports/2026-11-30-audit-officine.md`, critiques alors dégradées) et a été menée sur le code **après** les lots 1 à 6.

## 1. Méthode et limites

- **Isolation** : chaque agent avait interdiction de lire l'ancien audit et le rapport de son pendant (A ne voit pas B, et inversement). La synthèse n'a lu les deux qu'ensuite.
- **Pile de test** : faux Supabase jetable et app buildée, mobile 390 px, clair et sombre, parties A (semaine 0) et B (semaine 40).
- **Détecteur** (`impeccable detect`) : 0 constat sur le source des 8 zones. Sur les pages, il ne relève que deux faux positifs voulus par `DESIGN.md` (`overused-font` pour Inter, `cream-palette`) et un vrai constat (`nested-cards`, P2, dans le Bord).
- **Deux interruptions** : la limite d'usage a coupé 8 agents en cours de route ; ils ont été relancés (les A interrompus avaient déjà écrit un rapport complet, les B ont été refaits).
- **Non vérifié par aucun agent** : lecteur d'écran réel, appareil tactile physique, clavier virtuel, trésorerie négative, partie de plus de 52 semaines, échec serveur pendant une négociation. Les temps mesurés sont gonflés par la latence artificielle de 400 ms du faux Supabase.
- **Les P0/P1 ci-dessous reposent sur les rapports** : chacun cite une capture ou un `fichier:ligne`. Avant correction, l'agent correcteur doit **rejouer** le défaut (leçon de l'audit n° 1, 1.1).

## 2. Scores de design (heuristiques de Nielsen, agent A, sur 40)

| Zone | Score | Charge cognitive |
|---|---|---|
| Accueil | 25 | modérée (2 échecs sur 8) |
| Cadre de partie | 26 | n. c. |
| Bord | 25 | n. c. |
| Graphiques | 23 | n. c. |
| Savoir | 25 | élevée (4 sur 8) |
| Réglages | 24 | n. c. |
| Labos | 24 | élevée (4 sur 8) |
| Compta | 21 | élevée (4 sur 8) |

Verdict commun : le **fond** est très spécifique à l'officine (règles datées, sources, confiance A/B/C/N), la **forme** reste souvent générique et peu explicative. Détecteur propre, contrastes et zones tactiles conformes : les défauts sont de fiabilité d'état et de contenu, pas d'hygiène visuelle.

## 3. Constats P0 et P1 (regroupés par cause)

| # | Gravité | Problème | Zones (agent) |
|---|---|---|---|
| C1 | **P0** | **Réglage perdu ou écrasé en silence.** Curseur bougé puis changement d'onglet en moins de 500 ms : la valeur est enregistrée mais le cache n'est pas invalidé ; l'onglet affiche l'ancienne valeur et le curseur suivant la réécrit en base (stock 90 j → 49 j, vérifié après rechargement). Rechargement dans les 500 ms : réglage perdu. `Reglages.tsx:96,102,113-119` | Réglages (A, B) |
| C2 | P1 | **« Semaine jouée » annoncé avant l'affichage.** `jouer()` annonce, réactive les boutons puis seulement ensuite invalide le cache : ~1,2 à 3,4 s d'écran périmé, on peut rejouer dessus ; le résumé de période est faux (« 5 semaines » après +4) ; après « Accepter » (Labos) la carte garde l'ancienne remise et un second « Voir sa proposition » donne une offre incohérente. `PartieView.tsx:79-88` | Cadre (A), Compta (B), Labos (B), Graphiques (B) |
| C3 | P1 | **Un « +13 » interrompu laisse la partie à mi-chemin** sans indication ; après rechargement, les courbes dépassent la semaine de l'en-tête (51 semaines tracées, en-tête à la 49). `PartieView.tsx`, `officine.ts:153-158,197-216` | Cadre (A), Graphiques (A) |
| C4 | P1 | **Onglet et adresse désynchronisés** après toute action serveur (rechargement rouvre le mauvais onglet). `PartieView.tsx:43-50` | Cadre (B) |
| C5 | P1 | **« Partie introuvable » en impasse** : pas de titre, pas de lien vers la liste, « Réessayer » ne peut pas aboutir. `PartieView.tsx:103` | Cadre (A, B) |
| C6 | P1 | **Savoir : lien mort, focus perdu, état de lecture perdu, glossaire trop bas.** « Voir le chiffre dans le jeu » ne fait rien avant 8 semaines (EBE, CAF) ; le focus ne suit pas le saut ; jouer une semaine vide la recherche et referme les notions (`key` contenant `partie.semaine`, `PartieView.tsx:167`) ; recherche à 3-4 écrans. `Comprendre.tsx:208-237,336` | Savoir (A, B) |
| C7 | P1 | **Bord : un « Comprendre » saute de 326 px** quand les données comptables arrivent (~0,8 s plus tard) ; le retour quitte la partie. Variation forte de trésorerie sans explication ; résumé de période qui compare deux semaines isolées (fériée = −38 %) et sans point de départ après +13 depuis la semaine 0. `Comprendre.tsx:208-226`, `resume.ts:31,47-51`, `PartieView.tsx:119-126` | Bord (A, B) |
| C8 | P1 | **Compta : sélecteur d'exercice qui disparaît à chaque chargement, erreur en anglais bloquante** (`Failed to fetch`). `Comptabilite.tsx:164-187` | Compta (B) |
| C9 | P1 | **Compta : contenu comptable incomplet.** Compte de résultat sans ventes/honoraires/achats/coût d'achat (MBG 476 k€ > marge commerciale 266 k€ sans explication) ; journal inversé ligne par ligne, crédit avant débit, non regroupé par pièce, coupé à 80 lignes ; balance de ~35 comptes à plat sans total ; aucun « Comprendre » ; en-tête de 510 px avant la première donnée. `Comptabilite.tsx:62-136`, `etats.ts:83-99`, `officine.ts:332` | Compta (A) |
| C10 | P1 | **Labos : « Accepter » reste un gros bouton vert sous une promesse intenable** ; l'engagement, le blocage de 13 semaines et la date du bilan ne sont pas annoncés avant le tap ; **sur-promettre est rentable** (28 → 35,1 → 32,1 % après sanction, remise moyenne 29,8 % > 28 %). `Fournisseurs.tsx:57-65,132-166`, `fournisseurs.ts:141-145` | Labos (A, B) |
| C11 | P1 | **Graphiques : barres identiques chaque semaine** (poids de jours fixes `semaine.ts:51`), aucune valeur visible, courbe plate en début de partie sans ligne de base ni « 0 € ». `Graphiques.tsx:26-67` | Graphiques (A) |
| C12 | P1 | **Réglages : statut d'enregistrement hors de vue, curseurs sans repères (bornes, médiane CGP), aucune conséquence chiffrée, aucun avertissement sous un engagement pris chez un labo.** `Reglages.tsx:23-45,85-88,186-205` | Réglages (A) |
| C13 | P1 | **Accueil : radios non cochées en disques blancs pleins en sombre** (aucun `color-scheme` dans l'app) ; type d'officine, seule décision irréversible, sans donnée (sous-titres tautologiques ou contradictoires). `OfficineAccueil.tsx:74`, `typologies.ts:31-49`, `globals.css` | Accueil (A, B) |

Points d'accord A/B (confiance maximale) : C1, C2, C5, C6, C13. Défauts vus par un seul agent et donc à rejouer avant correction : C3 (partiel), C7 (saut de 326 px), C9, C10 (rentabilité de la sanction : décision de règle de jeu, voir 5).

## 4. Plan de corrections (un lot, une PR, relue par un agent Opus)

| Lot | Contenu | Constats |
|---|---|---|
| 7 | **Fiabilité de l'état** (fichiers partagés, en premier) : ordre annonce/invalidation, enregistrement des réglages au démontage et à `pagehide`, résumé de période, adresse/onglet, partie introuvable, `key` de Savoir, lien mort EBE, focus, saut du « Comprendre », exercice Compta, courbes bornées | C1 à C8 |
| 8 | Accueil : `color-scheme`, type d'officine, graine | C13 |
| 9 | Labos : bouton et récapitulatif d'engagement ; règle de sanction | C10 |
| 10 | Compta : cascade du résultat, journal par pièce, balance par classe, en-tête, « Comprendre » | C9 |
| 11 | Bord et graphiques : valeurs et base zéro, variation de trésorerie, résumé par moyennes | C7, C11 |
| 12 | Réglages : statut par curseur, repères, effet chiffré, avertissement d'engagement | C12 |

Les lots 8 à 12 touchent des fichiers distincts et partent en parallèle une fois le lot 7 fusionné.

## 5. Décisions de règle de jeu laissées explicites

- **C10, sanction rentable** et **C11, poids de jours fixes** : ce sont des choix de moteur. Le cadrage autorise le moteur, mais l'agent correcteur ne le modifie que si le défaut est démontré par un test ; sinon il corrige l'interface et consigne la décision ici.
- **Migrations** : aucune n'est prévue par ce plan. S'il en faut une, elle suit les trois conditions convenues (script de retour arrière, application après la relecture du lot, vérification en lecture seule).

## 6. Backlog (P2 et P3, non traités dans cette passe)

Voir les tableaux de chaque `A.md` et `B.md` : jargon (BFR, D/C, Confiance), pastille « + » de la carte d'ajout, retour tactile des cartes de partie, `nested-cards` du Bord, recherche Savoir (singulier, tri alphabétique), grand livre relu à chaque requête, zones tactiles qui se recouvrent sur la carte Stock, etc.

## 7. État des corrections

Tous les lots sont fusionnés dans `kiliomain`, chacun relu par un agent Opus indépendant, CI verte (e2e et verifier). **Aucune migration Supabase n'a été nécessaire ni appliquée.**

| Lot | PR | Constats | Résultat |
|---|---|---|---|
| 7 | #382 | C1 à C8 | File d'écritures ordonnée des réglages, enregistrement au relâchement/démontage/`pagehide`, annonce après relecture, série interrompue signalée, adresse/onglet, « Partie introuvable », Savoir (focus, lien mort, retour), exercice Compta |
| 8 | #384 | C13 | `color-scheme`, cartes de type d'officine avec données, graine repliée et validée |
| 9 | #385 | C10 | Bouton « Accepter quand même », récapitulatif d'engagement, gradation d'alerte ; moteur inchangé (`engagementTenu` extrait) |
| 10 | #383 | C9 | Cascade du résultat, journal par pièce, balance par classe, « Comprendre », exercice dans l'adresse |
| 11 | #386 | C7, C11 | Décomposition de la trésorerie, résumé par moyennes, valeurs et base zéro des graphiques, chiffres adaptés à 320 px |
| 12 | #387 | C12 | Statut par curseur, repères, effet chiffré (rejeu de 13 semaines), avertissement d'engagement aligné sur le moteur |
| 14 | #389 | tu/vous | Tutoiement partout dans le module (84 substitutions), test de garde `tutoiement.test.ts` |
| 13 | #390 | C10, C11 | Moteur : sanction, tolérance de 10 points, ventes du 31/12, phrase des jours (décisions ci-dessous) |
| 15 | #391 | backlog P2/P3 | Recherche Savoir, « Confiance » en mots clairs, `nested-cards` supprimé, débit/crédit, grand livre lu une fois, liens Comprendre du Bord, retour tactile des cartes, titre du document côté serveur, `pile-isolee.sh` (code de sortie) |

### Décisions de règle de jeu tranchées par le propriétaire (lot 13, moteur)

Elles s'appliquent aux semaines jouées après le déploiement ; l'historique déjà écrit n'est pas réécrit, sans migration (champs facultatifs dans l'état JSON).

- **Sanction (C10)** : après un engagement non tenu, la remise retombe à celle que le labo accorde (sans hasard) pour la part réellement tenue, moins 3 points (plancher 20 %), relation −15, le nouvel accord porte sur la part tenue et le labo refuse de renégocier pendant 13 semaines après le bilan (sinon une renégociation immédiate effaçait la pénalité). Régularisation : chaque semaine où l'engagement n'est pas tenu, l'écart entre la remise accordée et celle de la part tenue s'accumule (`tropPercu`) ; le labo le refacture au bilan (débit 609, TVA déductible, dette 401), même si la part est relevée la dernière semaine. Promesse 100 % pour 50 % tenus : remise moyenne 32,2 % → 27,7 % après le bilan (32,0 % pour le maximum honnête) ; remises nettes sur un an 61 444 € contre 63 669 €, sur deux ans 118 064 € contre 127 579 €.
- **Tolérance** : tenu si l'écart est d'au plus 10 points, bornes comprises (40/30, 55/45, 60/50, 80/70), comparaison arrondie au millionième dans `engagementTenu`.
- **Ventes à cheval sur le 31/12** : ventes, achats et stock de la semaine sont répartis entre les deux exercices au prorata des jours ouvrés ; la part de l'ancien exercice est datée de son dernier jour ouvré et passée avant la clôture, l'autre après.
- **Barres de jours (C11)** : variante B, une phrase les semaines ordinaires, les barres seulement quand un jour du lundi au samedi est fermé.
- **Tu/vous** : fait au lot 14 (#389). Les alertes déjà enregistrées dans l'historique des parties existantes restent au vouvoiement (données, non réécrites).
- **Limite connue** : `pagehide` ne garantit pas la fin d'une écriture (pas de `keepalive` côté action serveur).
- **Backlog P2/P3** : traité au lot 15 (#391). Reporté faute de rapport coût/bénéfice : espace insécable avant « % » (16 tests en dépendent), grand livre par compte, N-1, structure du Bilan, menu « … », interactions sur les courbes, zone de 44 px des liens de source.
- **Test intermittent** : « réglage enregistré tout seul, renommage… » (e2e desktop) a échoué une fois sur la branche du lot 13, puis 4 fois sur 4 vert une fois rejoué seul ; à surveiller.
