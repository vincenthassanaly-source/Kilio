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
- **Étape 3, à faire** : missions 4 à 6 (tiers payant, prix de la vente libre, remises des labos). Ajouter une mission = compléter son entrée dans `MISSIONS` et ses stratégies dans `missions.test.ts`.

**Où est la progression.** Aucune table à part et aucune migration : l'état d'une partie de mission porte une marque (`etat.mission = { id, issue }`) que le moteur recopie sans la lire. Le verdict est écrit avec la dernière semaine. Une mission est réussie tant qu'une partie porte ce verdict : la dernière partie réussie de chaque mission n'est donc jamais supprimée. **Ne pas changer l'identifiant d'une mission** (`marge`, `stock`, `tresorerie`…) : il est enregistré.

**Calibrage observé** (moteur du 2026-12-25 ; `missions.test.ts` échoue si une modification du moteur rend une mission ingagnable ou imperdable) :

| Mission | But | Sans rien faire | Bon choix | Mauvais choix |
|---|---|---|---|---|
| 1 Marge | 95 000 € de marge en 8 semaines | 90 054 € | prix de référence : 99 452 € | −15 % : sous l'objectif ; achat direct seul : 92 300 € environ |
| 2 Stock | 98 % de demandes servies à la semaine 10, jamais à découvert | 90,9 % | 44 jours : 99,5 %, 44 500 € en banque | 30 jours : 95,2 % ; 60 jours et plus : à découvert |
| 3 Trésorerie | 100 000 € en banque à la semaine 10, 98 % de demandes servies | −5 000 € | 44 jours : 125 900 € | 60 jours : 69 400 € ; 25 jours : 96,1 % servies ; promotion −15 % : −11 900 € |

**Ce que les missions apprennent et qui repose sur une hypothèse (N)** : l'élasticité de la vente libre (−1,5), sous laquelle monter les prix rapporte toujours, et la perte de 0,4 point de service par jour de stock sous 40. Chaque bilan le dit (« Ce que le jeu simplifie »). La mission 5 (« jusqu'où monter ») n'a pas de plafond naturel dans le moteur actuel : il faudra une élasticité qui se durcit avec l'écart de prix, ou un autre cadrage.

## Hypothèses non sourcées (niveau N) à faire relire par un expert

- **Plan comptable** : inspiré du PCG, pas validé par un expert-comptable (comptes 609 pour les remises, 644/646 pour le titulaire, répartition 4111/4112 du tiers payant).
- **Prestations hors TVA** : traitement des honoraires et autres prestations.
- **Loyer par zone** : niveaux de loyer par type d'implantation.
- **Saisonnalité stylisée** : profil annuel de la demande (hiver, allergies, vacances), non issu de données de vente.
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
