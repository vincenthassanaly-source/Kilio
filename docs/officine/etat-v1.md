# Module Officine — État de la v1

Bilan de fin de jalon 8 (2026-11-30). Plan : `plan-v1.md`. Sources et chiffres : `recherche-v1.md`.

## Livré par jalon

| # | Jalon | Livré |
|---|---|---|
| 0 | Fondations | Argent en centimes, aléa déterministe (graine), calendrier de jeu, règles datées et sourcées (MDL, honoraires, TVA, plafonds de remise, cotisations, salaires, impôts, réformes) |
| 1 | Catalogue | Migration `officine_catalogue`, import BDPM, sélection, familles agrégées (OTC, parapharmacie), cohérence des prix publics |
| 2 | Compta | Plan comptable, générateurs d'écritures, états (compte de résultat, bilan, balance, trésorerie), invariants d'équilibre |
| 3 | Reprise | `genererOfficine`, bilan d'ouverture, prêt, 4 typologies calibrées sur les ratios CGP |
| 4 | Boucle hebdomadaire | Demande, ventes, achats, stock, tiers payant, charges, clôtures, tables `officine_*` et fonctions SQL d'avancement, de retour en arrière et de copie |
| 5 | Interface | Accueil, création, tableau de bord, réglages, comptabilité, entrée du menu Plus |
| 6 | Fournisseurs | Trois laboratoires, remises contre engagement, délai de renégociation, plafonds légaux |
| 7 | Pédagogie | Débrief, indicateurs expliqués avec règle et source, glossaire, comparaison au secteur |
| 8 | Durcissement | Audit du module, correctif de la relecture d'un état illisible, `PRODUCT.md`, `GLOSSARY.md`, `DESIGN.md`, ce fichier |

## Refonte (décembre 2026)

- **Étape 1** : trois onglets, chiffres en clair, explications dans une feuille.
- **Étape 2** : missions guidées et accueil « missions d'abord ». Code dans `src/lib/officine/missions/` (définitions, scénario, évaluation, progression) et `src/app/(app)/officine/missions/`.
- **Étape 3** : missions 4 à 6 (tiers payant, prix de la vente libre, remises des labos) et correction du moteur (prix de la vente libre, ci-dessous). Ajouter une mission = ajouter son entrée dans `MISSIONS` et ses stratégies dans `missions.test.ts`.

**Où est la progression.** Aucune table à part et aucune migration : l'état d'une partie de mission porte une marque (`etat.mission = { id, issue }`) que le moteur recopie sans la lire. Le verdict est écrit avec la dernière semaine. Une mission est réussie tant qu'une partie porte ce verdict : la dernière partie réussie de chaque mission n'est donc jamais supprimée. **Ne pas changer l'identifiant d'une mission** (`marge`, `stock`, `tresorerie`…) : il est enregistré.

**Calibrage observé** (moteur du 2026-12-25 ; `missions.test.ts` échoue si une modification du moteur rend une mission ingagnable ou imperdable) :

| Mission | But | Sans rien faire | Bon choix | Mauvais choix |
|---|---|---|---|---|
| 1 Marge | 95 000 € de marge en 8 semaines | 90 054 € | prix de référence : 99 452 € | −15 % : sous l'objectif ; achat direct seul : 92 300 € environ |
| 2 Stock | 98 % de demandes servies à la semaine 10, jamais à découvert | 90,9 % | 44 jours : 99,5 %, 44 500 € en banque | 30 jours : 95,2 % ; 60 jours et plus : à découvert |
| 3 Trésorerie | 100 000 € en banque à la semaine 10, 98 % de demandes servies | −5 000 € | 44 jours : 125 900 € | 60 jours : 69 400 € ; 25 jours : 96,1 % servies ; promotion −15 % : −11 900 € |
| 4 Tiers payant | 20 000 € en banque à la semaine 10, 98 % de demandes servies | 660 €, à découvert en semaine 9 | 44 jours : 26 600 € ; 40 jours : 43 800 € | 48 jours : 9 300 € ; 34 jours : 97,6 % servies ; réagir au rejet (semaine 6) : 660 € |
| 5 Vente libre | 150 000 € de marge en 8 semaines | 143 200 € (+25 %) | +10 % : 152 600 € (gagné de +3 à +17 %) | prix de référence : 148 000 € ; +20 % : 148 000 € ; −15 % : 129 600 € |
| 6 Labos | 182 000 € de marge en 10 semaines | 174 600 € | tout en direct, promis aux trois : 185 600 € | direct sans négocier : 177 900 € ; un seul labo : 180 900 € ; promettre 100 % sans tenir : 178 500 €, dont 3 900 € à rendre |

**Prix de la vente libre : ce qui a changé dans le moteur (étape 3).** Avant, l'élasticité était constante (−1,5) : avec une marge d'environ 30 %, monter le prix rapportait toujours plus, jusqu'à la borne de +25 %. Désormais, les départs s'accélèrent au-dessus du prix de référence : boîtes vendues = prix^−1,5 × e^(−6 × écart²), l'écart étant compté au-dessus de la référence (`volumeVenteLibre`). Rien ne change jusqu'à la référence, et il n'y a pas de saut au passage. +10 % fait perdre 18 % des boîtes (13 % avant), +25 % la moitié (28 % avant). La marge est la plus haute vers +9 ou +10 % dans les quatre types d'officine, et à +25 % elle passe sous celle du prix de référence. **Aucune source** : ni le dossier de recherche ni les règles du jeu ne chiffrent la sensibilité des clients au prix ; c'est une hypothèse de jeu (N), dite au bilan des missions 1 et 5. L'état stocké ne change pas de forme : une partie existante continue, et une partie libre dont le prix est au-dessus de la référence vend moins à partir de sa prochaine semaine (les semaines déjà jouées restent telles quelles).

**Tiers payant.** Aucun réglage du jeu n'agit sur les délais des caisses. La mission 4 fait donc agir sur le stock, avant les rejets. Sa graine (49) donne deux rejets de suite, semaines 6 et 7 ; un test prouve que, sans eux, ne rien changer suffisait, et qu'ils ne coûtent aucune marge.

**Remises des labos.** Le moteur ne réclame la remise perçue en trop qu'au bilan annuel, hors de portée d'une mission de 10 semaines. La marge d'une mission en retire donc tout de suite le montant (`remiseARendre`), et l'écran le dit. La sanction du bilan annuel (3 points de moins, relation abîmée) n'est pas jouée dans la mission.

**Ce que les missions apprennent et qui repose sur une hypothèse (N)** : la réaction des clients au prix de la vente libre, la perte de 0,4 point de service par jour de stock sous 40, la fréquence et la taille des rejets de tiers payant (une semaine sur 25, toutes les complémentaires d'un coup), les trois laboratoires et leurs barèmes. Chaque bilan le dit (« Ce que le jeu simplifie »).

## Hypothèses non sourcées (niveau N) à faire relire par un expert

- **Plan comptable** : inspiré du PCG, pas validé par un expert-comptable (comptes 609 pour les remises, 644/646 pour le titulaire, répartition 4111/4112 du tiers payant).
- **Prestations hors TVA** : traitement des honoraires et autres prestations.
- **Loyer par zone** : niveaux de loyer par type d'implantation.
- **Saisonnalité stylisée** : profil annuel de la demande (hiver, allergies, vacances), non issu de données de vente.
- **Clients de la vente libre selon le prix** : élasticité −1,5 jusqu'au prix de référence, départs accélérés au-delà (`moteur/semaine.ts`).
- **Seuils des verdicts pédagogiques** : bornes qui font passer un indicateur de « confortable » à « fragile » (glossaire et indicateurs).
- **Remises de 25 à 30 % et ROSP** : ordres de grandeur du dossier de recherche (`recherche-v1.md`), à recouper ; la remise reste plafonnée par la loi (règle sourcée).
- Voir aussi `catalogue/familles.ts` (familles agrégées « médication familiale », « dispositifs médicaux et matériel », « compléments alimentaires ») et les notions du glossaire marquées N : taux de service, démarque, capacité d'autofinancement.

## Limites connues

- **Catalogue BDPM non migré en base** : le moteur travaille sur des agrégats par segment, pas sur les ~3 000 références. L'import existe (`scripts/import-bdpm.ts`) et la table de la migration catalogue est prête.
- **Open Medic optionnel** : les volumes par référence ne sont pas indispensables ; repli par classe.
- **Script d'import** : à lancer avec `npx tsx scripts/import-bdpm.ts`, car `tsx` n'est pas une dépendance du projet.
- **Pas de simulation de la ROSP** : expliquée dans le glossaire, jamais versée dans le jeu.
- **Pas d'IA en v1** : textes déterministes ; point d'extension prévu pour Gemini (dialogues des laboratoires, habillage des débriefs).
- **Concurrence** : l'avancement d'une semaine est protégé en base (semaine attendue). Les réglages et la négociation relisent puis réécrivent l'état sans verrou de contenu : deux onglets modifiant en même temps peuvent écraser l'un l'autre (usage mono-utilisateur).
- **Mono-utilisateur** : comme le reste de Kilio, aucune authentification ; les tables sont en RLS sans politique, accessibles par la clé de service côté serveur uniquement.

## Pistes pour la v2

- Scénarios de création d'officine, d'adjoint qui s'installe, d'officine en difficulté ; statuts EI/IR et SPFPL.
- Catalogue réel en base, lots et péremptions, ruptures BDPM par référence, Open Medic.
- RH (recrutement, plannings), aléas d'exploitation, contrôles.
- Simulation de la ROSP et des nouvelles missions (vaccination, TROD).
- Gemini pour habiller les dialogues et les débriefs, sans toucher au moteur déterministe.
- Verrou optimiste sur les réglages et la négociation (numéro de version de l'état).
