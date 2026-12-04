# Critique impeccable n° 3 du module officine

⚠️ DEGRADED: single-context (critique menée seul et en séquence, demandé explicitement : pas de sous-agents A/B isolés).

Date : 2026-12-04. Code après les lots 1 à 15 et la refonte #393. Captures : mobile 390 px, clair et sombre, partie A (semaine 0) et partie B (semaine 40), pile isolée (`e2e/pile-isolee.sh`), hors dépôt.

## 1. Détecteur et mesures

- `impeccable detect` sur `src/app/(app)/officine` : **0 constat**.
- Aucun débordement horizontal (scrollWidth = 390 sur les 15 vues).
- Cibles tactiles : les liens « Comprendre » mesurent 21 px mais portent une zone de toucher de 44 px (débord de 12 px, voulu, voir `TableauDeBord.tsx`). Aucune autre cible trop petite.
- Erreurs console : uniquement `/_vercel/speed-insights/script.js` 404 (artefact de l'environnement isolé).

## 2. Score (heuristiques de Nielsen, jugement unique)

| Heuristique | Score | Remarque |
|---|---|---|
| 1 Visibilité de l'état | 3 | annonce `role=status`, enregistrement automatique dit |
| 2 Langage du monde réel | 3 | vocabulaire d'officine juste, sigles expliqués |
| 3 Contrôle et liberté | 3 | revenir en arrière, copier |
| 4 Cohérence | 3 | langage éditorial homogène depuis #393 |
| 5 Prévention des erreurs | 3 | promesse intenable signalée avant d'accepter |
| 6 Reconnaissance | 3 | |
| 7 Flexibilité | 2 | 13 liens « Comprendre » identiques, pas de raccourci |
| 8 Minimalisme | 2 | blocs de texte longs (Labos, Réglages, Bord) |
| 9 Récupération d'erreur | 3 | |
| 10 Aide | 3 | glossaire, règle et source |
| **Total** | **28/40** | Bon : fond solide, forme à alléger |

## 3. Constats

| # | Gravité | Zone | Constat | Lot |
|---|---|---|---|---|
| D1 | P1 | Labos | Dix lignes de règle en corps 15 px avant toute action : sanction, plancher, refacturation et relation dits d'un coup, puis deux liens « Comprendre : … » et deux paragraphes méta. La carte du premier laboratoire n'apparaît qu'à 640 px. | 17 |
| D2 | P1 | Labos | Le curseur « Part des génériques que tu promets en direct » est suivi d'une phrase qui parle de la part **réelle** (« globale, la même pour les trois laboratoires »). On lit trois curseurs qui commandent une seule valeur ; en fait c'est une promesse par laboratoire, et la part réelle se règle dans Réglages. | 17 |
| D3 | P1 | Savoir, Bord | Un « % » ou un « : » part seul à la ligne (« 27,6 / % sur les 40 dernières semaines », « semaine du 4 oct. / : 43 894 € »). Espaces ordinaires dans les phrases fabriquées par le moteur de textes. | 16 |
| D4 | P2 | Bord | « Semaine ordinaire : le chiffre d'affaires suit le profil habituel… » s'affiche chaque semaine ordinaire, en corps 15 px, sur quatre lignes, pour dire qu'il n'y a rien à voir. | 18 |
| D5 | P2 | Cadre de partie | Un vide de 40 px sépare les boutons de jeu des onglets (ligne `role=status` vide gardée à 20 px, plus deux écarts), sur chaque onglet. | 18 |
| D6 | P2 | Bord | Légende des courbes : deux paragraphes denses (début → fin, plus bas · plus haut), sans structure ; la date « 4 oct. » se coupait entre le jour et le mois. | 18 (coupes de ligne seulement : la structure est figée par les tests et l'aria-label, laissée) |
| D7 | P2 | Bord | Cinq liens « Comprendre » identiques sur un panneau de six lignes : le teal répété fait du bruit. | non traité |
| D8 | P3 | Compta | Lignes « Secteur : … » décalées de 8 px par rapport au libellé qu'elles commentent ; « 100 % » et « 88,0 % » avec deux précisions. | non traité |
| D9 | P3 | Savoir | Pastilles de confiance (« Hypothèse du jeu », « À recouper ») en jargon, suivies d'une pastille « Proche » : deux niveaux de pastilles dans un bloc. | non traité |
| D10 | P3 | Réglages | Trois niveaux de texte sous chaque curseur (effet chiffré, explication, moyenne) : juste mais long. | non traité |

## 4. Direction (DESIGN.md)

Aucune remise en cause justifiée : le détecteur ne relève que les faux positifs assumés (Inter, crème), le dark mode tient (contrastes, radios, curseurs), la hiérarchie par taille de chiffres et filets de #393 fonctionne. Pas de changement de `DESIGN.md`, ni du moteur de jeu : aucun défaut de règle vu dans cette passe.

## 5. Périmètre

Trois lots : 16 (D3, PR #394), 17 (D1, D2, PR #396), 18 (D4, D5 et les coupes de ligne de D6). D7 à D10 sont du polish à faible gain, laissés au prochain passage.

## 6. Non vérifié

Lecteur d'écran réel, appareil tactile physique, négociation chez un laboratoire (lue dans le code, pas rejouée), partie de plus de 52 semaines, série de 13 semaines jouée.

## 7. Après coup

Lot 18 : la phrase des semaines ordinaires passe en texte secondaire et perd sa seconde moitié ; le message d'état du jeu se range sous les boutons (écart de 6 px) au lieu d'un vide de 52 px avant les onglets (42 px après, la place du message reste réservée pour ne pas décaler les onglets quand il apparaît).
