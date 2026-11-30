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
