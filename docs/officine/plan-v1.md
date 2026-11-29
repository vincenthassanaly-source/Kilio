# Module Officine — Plan technique de la v1

> Statut : **proposition à valider.** Aucun code n'est écrit. S'appuie sur `recherche-v1.md` (règles et chiffres sourcés) et sur les décisions de cadrage prises avec Vincent.
> Date : 29 novembre 2026.

## 1. Périmètre de la v1

**Inclus** (décidé) : création de partie et scénario de reprise, boucle hebdomadaire (ventes, achats grossiste, stock), compta en partie double et trésorerie, fournisseurs/labos et négociation, débrief pédagogique, glossaire, comparaison aux ratios du secteur.

**Précisions de périmètre proposées** (à valider, voir §12) :

| Sujet | Choix v1 | Reporté |
|---|---|---|
| Types d'officines | Les 4 types jouables (simple jeu de paramètres) | — |
| Scénario | Reprise uniquement | Création, adjoint qui s'installe, officine en difficulté |
| Statut juridique | SEL à l'IS (76 % de l'échantillon CGP), titulaire gérant TNS | EI/IR, SPFPL |
| Catalogue | Remboursables réels (BDPM, ~3 000 références clés) + familles agrégées pour OTC/parapharmacie | Catalogue complet |
| Stock | Quantité par référence, démarque pour péremption en taux | Lots et dates de péremption |
| RH | Effectif et masse salariale par grille 2026 | Recrutement, plannings, turnover |
| Événements | Saisonnalité, 3 réformes datées, ruptures BDPM, tiers payant | Aléas d'exploitation riches, contrôles |
| IA | Aucune en v1 (textes déterministes) | Gemini pour habiller dialogues et débriefs |
| Hors ligne | Non (la simulation tourne côté serveur) | — |

## 2. Principes d'architecture

1. **Moteur pur et déterministe** : `avancerSemaine(etat, decisions, contexte) → { etat, ecritures, evenements, rapport }`, sans accès réseau, base ni horloge. Même graine + mêmes décisions = même résultat, au bit près. Aucun `Date.now()` ni `Math.random()` dans le moteur.
2. **Montants en centimes entiers** partout (`number` côté TS, `bigint` côté Postgres). Une seule fonction d'arrondi, testée.
3. **Règles réglementaires en TypeScript typé**, versionnées par date d'effet, avec `source` et `confiance`. Elles voyagent avec le code (testables, relues en PR) plutôt que dans des tables Postgres. Cela précise le §9 du dossier de recherche : « tables versionnées » reste vrai conceptuellement, l'implémentation est un module.
4. **La base ne contient que l'état des parties** et le catalogue importé. Le moteur ne lit jamais la base : les actions serveur chargent, appellent le moteur, puis écrivent.
5. **Pédagogie intégrée au calcul** : chaque chiffre important est produit avec son explication structurée (formule, valeurs, règle utilisée, source), pas reconstitué après coup.
6. **Conventions Kilio respectées** : app mono-utilisateur (pas de `user_id`, RLS activée sans politique, clé service role dans les Server Actions), `ActionResult`/`fail`/`ok`, TanStack Query, textes en français, vocabulaire de `GLOSSARY.md`, tests Vitest colocalisés.

## 3. Arborescence prévue

```
src/lib/officine/
  argent.ts            centimes, arrondi, formatage €
  alea.ts              générateur pseudo-aléatoire à graine (mulberry32) + lois (Poisson, normale)
  calendrier.ts        semaines, jours ouvrés, fériés, mois, exercice comptable
  regles/
    types.ts           RegleDatee<T>, source, confiance
    donnees.ts         barèmes (MDL, honoraires, TVA, plafonds de remises, grossiste, cotisations, salaires, IS)
    resoudre.ts        regle(cle, date) → valeur applicable ce jour-là
    marge.ts           margeOfficine(pfht, date), prixPublic(...), tests contre exemples chiffrés
    reformes.ts        réformes datées activées pendant la partie
  catalogue/
    types.ts           Produit, Categorie, GroupeGenerique
    selection.ts       choix des ~3 000 références clés + poids de demande
    familles.ts        familles agrégées OTC / parapharmacie / dispositifs
  scenarios/
    typologies.ts      4 jeux de paramètres (urbain, rural, petite ville, centre commercial)
    reprise.ts         genererOfficine(typologie, taille, graine) → état initial + bilan d'ouverture + prêt
  moteur/
    etat.ts            types de l'état d'une partie
    demande.ts         demande hebdomadaire par segment (saisonnalité × zone × leviers × bruit)
    ventes.ts          ventes, panier, marge par famille, honoraires, tiers payant
    achats.ts          commandes, réceptions, ruptures, remises, démarque
    fournisseurs.ts    conditions, paliers, relation, négociation
    rh.ts              effectif, masse salariale, charges
    finances.ts        emprunt, trésorerie, TVA, échéances
    semaine.ts         avancerSemaine : orchestre l'ordre des étapes (§6)
    cloture.ts         clôture mensuelle et annuelle
  compta/
    plan.ts            plan comptable inspiré du PCG
    ecritures.ts       générateurs d'écritures par opération
    etats.ts           balance, grand livre, bilan, compte de résultat, SIG, trésorerie prévisionnelle
    invariants.ts      contrôles (débit = crédit, bilan équilibré)
  pedagogie/
    explications.ts    ExplicationChiffre, journal des règles utilisées
    glossaire.ts       fiches de notions (TFR, MDL, ROSP, BFR…), liées aux sources
    secteur.ts         comparaison aux ratios CGP 2024
src/app/actions/officine.ts           actions serveur (parties, décisions, avancer, lecture)
src/app/(app)/officine/               écrans (voir §8)
scripts/import-bdpm.mjs               import du catalogue (exécuté hors application)
scripts/migration-officine-AAAA-MM-JJ.sql (+ -revert.sql)
docs/officine/                        recherche, plan, fiches de règles
```

## 4. Modèle de données (Supabase)

Préfixe `officine_`. RLS activée sans politique. Clés étrangères en `on delete cascade` vers la partie.

| Table | Rôle | Colonnes clés |
|---|---|---|
| `officine_parties` | Une carrière | `id`, `nom`, `scenario`, `typologie`, `graine` bigint, `version_moteur` int, `semaine` int, `date_jeu` date, `statut`, `parent_id` (fork), `created_at`, `updated_at` |
| `officine_etats` | Photo de l'état à chaque semaine | `partie_id`, `semaine`, `etat` jsonb, `hash` text ; PK (`partie_id`, `semaine`) |
| `officine_decisions` | Décisions du joueur par semaine | `partie_id`, `semaine`, `decisions` jsonb |
| `officine_ecritures` | Journal comptable | `id` bigserial, `partie_id`, `semaine`, `date`, `journal`, `piece`, `compte`, `libelle`, `debit_cts` bigint, `credit_cts` bigint ; index (`partie_id`, `compte`, `date`) |
| `officine_rapports` | Rapport et explications de la semaine | `partie_id`, `semaine`, `rapport` jsonb |
| `officine_evenements` | Journal des événements et réformes | `partie_id`, `semaine`, `type`, `payload` jsonb |
| `officine_catalogue_produits` | Catalogue **global** importé de la BDPM | `cip13` PK, `cis`, `libelle`, `titulaire`, `pfht_cts`, `prix_public_cts`, `honoraire_cts`, `taux_remboursement`, `groupe_generique`, `type_generique`, `statut_marche`, `categorie`, `poids_demande` real |
| `officine_catalogue_meta` | Traçabilité de l'import | `version`, `date_bdpm`, `nb_produits`, `importe_le` |

Décisions de modélisation :

- **Rejouer / comparer des stratégies** : revenir à la semaine N = supprimer les états, écritures et rapports postérieurs ; **forker** = copier la partie jusqu'à N dans une nouvelle partie (`parent_id`). Aucun mécanisme d'annulation fin.
- **Photos hebdomadaires** de l'état (jsonb compressé automatiquement par Postgres), avec rétention possible plus tard (garder toutes les semaines de l'année en cours, puis fin de mois). Le moteur déterministe permet aussi de reconstruire une semaine à partir de la précédente et des décisions.
- **Atomicité** : une fonction SQL `officine_avancer_semaine(partie_id, semaine_attendue, payload jsonb)` insère état, écritures, rapport et événements dans une même transaction, et refuse si `semaine` a bougé (idempotence en cas de double clic ou de rejeu). Supabase JS n'offre pas de transaction multi-requêtes.
- **Intégrité comptable** vérifiée à deux endroits : dans le moteur (`invariants.ts`) et dans la fonction SQL (somme des débits = somme des crédits par pièce).
- Types TypeScript de `src/lib/supabase/types.ts` mis à jour comme pour Wishlist. Migration en `scripts/migration-officine-AAAA-MM-JJ.sql` avec son fichier `-revert.sql`, dans une transaction (`begin; … commit;`).

## 5. Catalogue et chaîne de prix

**Import** : `scripts/import-bdpm.mjs`, exécuté à la main (le réseau de ce conteneur n'est pas garanti), qui télécharge `CIS_bdpm`, `CIS_CIP_bdpm`, `CIS_GENER`, `CIS_CPD`, `CIS_CIP_Dispo_Spec`, `CIS_MITM`, les analyse (tabulations, sans en-tête, jointure par CIS), sélectionne les références et les charge dans `officine_catalogue_produits`. Mention de la source et de la date conservée (obligation de licence), données non altérées.

**Sélection des ~3 000 références** : la BDPM ne donne pas de volumes de vente. Il faut une source de poids de demande par référence. **Source retenue : Open Medic** (Assurance maladie, licence ouverte, séries 2014-2025, nombre de boîtes délivrées par CIP13). Ses archives annuelles sont volumineuses : l'importeur accepte le CSV décompressé (`--open-medic`) et lit les colonnes `CIP13` et `BOITES` par leur nom (format non vérifié sur un fichier réel). À défaut, repli sur une pondération estimée (type de médicament, tranche de prix, au plus 3 boîtes par groupe générique), toujours signalée `estime`.

**Chaîne de prix d'une boîte remboursable** (formule à valider contre la BDPM, voir tests) :

```
prix_medicament_ttc = (PFHT + marge_grossiste(PFHT) + marge_officine(PFHT)) × (1 + TVA)   // « prix du médicament » de la BDPM
prix_public_ttc     = prix_medicament_ttc + honoraire_boîte_ttc                           // 1,02 € par boîte
marge_officine(PFHT) = Σ tranches (barème MDL)         // arrêté du 12 nov. 2018
coût_achat_officine  = PFHT × (1 − remise_effective)    // remise ≤ plafond légal de la catégorie
```

Exemples chiffrés pour les tests de la marge officine : PFHT 10 € → 0,757 € ; PFHT 100 € → 5,9008 € ; PFHT 2 000 € → 97,6508 €. La règle d'arrondi au centime n'est pas documentée dans mes sources : elle sera fixée et tracée au premier test contre les prix publics BDPM.

**Test de cohérence (réalisé au jalon 1)** : la BDPM ne publie pas le PFHT, seulement un prix TTC. Le test retenu inverse donc la chaîne : chaque prix réel doit être atteignable par un PFHT au centime près. Résultat sur 13 652 boîtes remboursables : **100 % à ±1 centime** (95,4 % à l'identique) ; toute règle fausse (plancher grossiste, plafond, TVA, arrondis) dégraderait nettement ce score. Un écart d'un centime sur 4,6 % des boîtes subsiste (convention d'arrondi du régulateur inconnue), d'où une tolérance de 1 centime.

**Non remboursables, OTC, parapharmacie, dispositifs** : absents de la BDPM (prix libres). Modélisés par **familles agrégées** avec prix moyen, marge et TVA par famille, calibrés sur les ratios du dossier (parapharmacie ≈ 8 % du CA à 35–45 % de marge, confiance faible).

## 6. Boucle hebdomadaire

`avancerSemaine` exécute toujours les mêmes étapes, dans cet ordre :

1. **Calendrier** : jour de la semaine, fériés, début de mois ou d'exercice ; application des **réformes datées** (grossiste 20 janv. 2027, etc.) et journalisation.
2. **Demande** : par segment (remboursable chronique, aigu saisonnier, OTC, parapharmacie, services), `espérance = base_zone × indice_saisonnier × leviers_joueur × concurrence`, puis tirage avec bruit (graine).
3. **Réceptions** des commandes arrivées ; **ruptures** (taux issu des fichiers BDPM) qui limitent l'offre ; substitution générique ou princeps.
4. **Ventes** jour par jour (agrégées par référence et famille) : chiffre d'affaires, TVA, marge réglementée, honoraires, services.
5. **Encaissements** : comptoir immédiat, tiers payant à environ 8 jours, risque de rejet.
6. **Achats** : commandes selon les paramètres de stock cible du joueur, remises appliquées selon les conditions, plafonds légaux respectés.
7. **Décaissements** : fournisseurs (crédit moyen ≈ 39 jours), loyers, charges, échéance d'emprunt.
8. **Fin de mois** : paie et cotisations, amortissements, variation de stock, TVA, clôture mensuelle ; **fin d'année** : clôture annuelle, IS (15 % / 25 %), bilan.
9. **Écritures** générées pour chaque opération, **contrôle des invariants**.
10. **Rapport** : indicateurs, comparaison au secteur, explications, alertes.

**Zoom sur les jours** : le rapport montre le fil des 7 jours (ventes, ruptures, livraisons). Le joueur ne décide qu'à la semaine en v1.

**Calibrage (critère d'acceptation central)** : sur une année simulée sans décisions du joueur, l'officine de référence doit retomber sur les ratios CGP (marge brute globale ≈ 28,3 %, personnel ≈ 11 %, loyer ≈ 1,3 %, EBE ≈ 10 %, stock ≈ 44 jours) à ±5 % relatifs. Un test automatisé le vérifie pour chaque type d'officine.

## 7. Comptabilité

- **Plan comptable** inspiré du PCG (marqué non sourcé, relecture ultérieure par un expert-comptable), implémenté au jalon 2 dans `src/lib/officine/compta/plan.ts` : stocks de marchandises 37, achats 6071 (remboursables) / 6072 / 6073 avec variation de stock 6037 et **remises obtenues en 609** (remises génériques), ventes 7071 / 7072 / 7073 par régime de TVA, **honoraires de dispensation 7061** et autres prestations 7062, tiers payant en **4111 (assurance maladie) et 4112 (complémentaires)**, fournisseurs 401, TVA 44571 / 44566 / 44562 / 44567 / 44551, personnel 641 / 645, **rémunération de l'exploitant 644 et cotisations personnelles 646** (hors EBE et frais de personnel, pour rester comparable aux statistiques CGP qui sont « avant rémunération du titulaire »), loyers 613, dotations 681, emprunts 164, fonds commercial 207, banque 512, impôt 695 / 444.
- **Hypothèses comptables à valider** : les prestations (7062 : vaccination, tests, entretiens) sont supposées hors TVA ; les honoraires de dispensation portent la TVA à 2,1 % (déduite des tarifs ameli) ; l'exercice est l'année civile ; la TVA est calculée par ligne de vente ou d'achat, après remise.
- **Journaux** : achats, ventes, banque, paie, opérations diverses. Chaque opération du moteur appelle un générateur d'écritures unique.
- **États** calculés par fonctions pures à partir des écritures : balance, grand livre, compte de résultat, bilan, soldes intermédiaires de gestion (marge brute globale, valeur ajoutée, EBE), tableau de trésorerie et prévision à 13 semaines.
- **Cotisations du titulaire** : barème 2026 du dossier (maladie progressive, retraite de base 8,73 %/1,87 %, complémentaire par classe, CSG/CRDS), avec les deux sources divergentes signalées.
- **Invariants testés** : débit = crédit par pièce, bilan équilibré à chaque clôture, trésorerie du bilan = solde bancaire de l'état.

## 8. Écrans (mobile d'abord, design Kilio)

Route `/officine`, couleur `module-officine` ajoutée à `DESIGN.md` et `globals.css`, composants maison existants (Modal, SegmentedControl, toast, skeletons). Libellés selon `GLOSSARY.md` (« Ajouter », « Enregistrer », « Modifier », « Supprimer »).

| Écran | Contenu |
|---|---|
| Accueil | Liste des parties (nom, type, semaine, trésorerie), « Ajouter une partie » |
| Création de partie | Type d'officine, taille, graine facultative, plan de financement de la reprise |
| Tableau de bord | Semaine en cours, indicateurs (CA, marge, EBE, trésorerie, jours de stock), alertes, bouton « Semaine suivante » |
| Rapport de semaine | Fil des 7 jours, marge par famille, ruptures, encaissements, explications |
| Achats et stock | Cibles de stock, commandes, réceptions, ruptures, démarque |
| Fournisseurs et labos | Fiches, conditions, relation, rendez-vous de négociation |
| Comptabilité | Journal, balance, compte de résultat, bilan, trésorerie |
| Débrief et glossaire | Explications des chiffres (règle, formule, source), fiches de notions, comparaison au secteur |
| Réglages de partie | Revenir à une semaine, forker, supprimer |

Règles d'interface : navigation par onglets, états de chargement par skeleton, aucun écran bloqué pendant le calcul (la semaine se calcule côté serveur en quelques dizaines de millisecondes, voir §10), toasts d'erreur via `ActionResult`.

## 9. Fournisseurs et négociation (déterministes)

- **PNJ nommés** : grossistes-répartiteurs, labos génériqueurs, labos princeps, avec personnalité (fermeté, appétence au volume, sensibilité au délai de paiement).
- **Conditions** par fournisseur et gamme : remise de base, paliers de volume et de part de mix, délai de paiement, objectif annuel, pénalité si l'objectif n'est pas tenu (palier perdu).
- **Plafonds légaux** appliqués à toute remise (40 % / 20 % / 2,5 % selon la catégorie) ; le moteur signale quand une négociation heurte le plafond.
- **Négociation** : le joueur propose volume, mix et délai ; le résultat dépend d'une fonction déterministe (levier du joueur contre fermeté du PNJ, état de la relation), avec une part de hasard à graine. Le texte affiché est issu de modèles, sans IA en v1. Un point d'extension prévoit Gemini pour reformuler les dialogues plus tard, sans jamais changer un chiffre.
- **Réforme possible** (hors v1 par défaut) : remplacement des remises génériques par appels d'offres, évoqué par le rapport IGAS-IGF.

## 10. Performance, sécurité, qualité

- **Performance** : la demande est calculée par référence et par semaine (pas par client ni par jour et référence). Avec ~3 000 références, quelques millions d'opérations élémentaires par semaine : très largement sous la seconde. À mesurer dès le jalon 4 ; si besoin, regrouper les références de faible poids par famille.
- **Sécurité** : même modèle que le reste de Kilio (service role côté serveur, RLS sans politique). Les entrées des actions sont validées (identifiants, semaine attendue, bornes de chaque décision) avant d'appeler le moteur. Aucune donnée personnelle dans le catalogue ni dans les parties.
- **Tests** (Vitest, colocalisés) : règles et barèmes avec exemples chiffrés, chaîne de prix, invariants comptables, **rejeu déterministe** (même graine + décisions = même hash d'état), **calibrage sur les ratios CGP**, tests d'actions comme les autres modules. E2E : ajout des routes à `e2e/routes.ts` pour le rig d'instant-nav. Aucune nouvelle dépendance (le générateur à graine est écrit à la main) pour ne pas fâcher `knip`.
- **CI existante** : lint, typegen, typecheck, Vitest, rig e2e sur faux Supabase. Chaque jalon doit passer avant fusion.

## 11. Jalons et livraison

Chaque jalon est une PR autonome, fusionnée vers `kiliomain` selon `CLAUDE.md`. **L'entrée de menu du module n'est ajoutée qu'au jalon 5**, pour ne pas exposer un module à moitié construit en production (la fusion déploie immédiatement).

| # | Jalon | Contenu | Critère d'acceptation |
|---|---|---|---|
| 0 | Fondations | `npm ci`, lecture des guides Next.js de `node_modules/next/dist/docs/` (exigée par `AGENTS.md`), `argent`, `alea`, `calendrier`, `regles/*` (MDL, honoraires, TVA, plafonds, cotisations, salaires), tests | Exemples chiffrés du §5 verts, rejeu déterministe de l'aléa |
| 1 | Catalogue | Migration SQL, `import-bdpm.mjs`, sélection, familles agrégées | Import réussi, test de cohérence des prix publics BDPM |
| 2 | Compta | Plan, générateurs d'écritures, états, invariants | Journal équilibré, bilan équilibré sur scénarios de test |
| 3 | Reprise | `genererOfficine`, bilan d'ouverture, prêt, 4 typologies | État initial équilibré et conforme aux ratios CGP |
| 4 | Boucle hebdo | Demande, ventes, achats, stock, tiers payant, charges, clôtures, fonction SQL d'avancement | **Calibrage ±5 % sur ratios CGP** pour les 4 types, une année rejouable |
| 5 | Interface | Accueil, création, tableau de bord, rapport, comptabilité, **entrée de menu** | Parcours création → 52 semaines sans erreur, e2e vert |
| 6 | Fournisseurs | PNJ, conditions, négociation, paliers de mix | Effet mesurable sur la marge, plafonds légaux respectés |
| 7 | Pédagogie | Explications structurées, glossaire, comparaison au secteur | Chaque indicateur clé affiche règle et source |
| 8 | Durcissement | Audit du module (skill `kilio-audit-module`), passe de finition d'interface, `PRODUCT.md` et `GLOSSARY.md` à jour | Audit sans point bloquant, CI verte |

## 12. Risques et décisions à valider

**Risques**

| Risque | Parade |
|---|---|
| Réalisme insuffisant malgré des ratios justes | Calibrage automatisé (§6), explications sourcées, niveaux de confiance affichés |
| Poids de demande par référence introuvable | Piste Assurance maladie à vérifier ; repli par classe thérapeutique, signalé |
| Import BDPM impossible depuis le conteneur | Script exécutable à la main ou en CI ; jeu d'échantillon figé pour les tests |
| Convention d'arrondi du régulateur inconnue | Tolérance de 1 centime, validée sur 100 % des prix BDPM réels |
| Évolution du moteur qui invalide d'anciennes parties | `version_moteur` enregistrée ; pas de garantie de compatibilité tant que le module n'est pas marqué stable |
| Périmètre qui enfle | Le tableau du §1 fait foi ; tout ajout passe par une décision explicite |

**Décisions que je te propose de valider**

1. **Règles en TypeScript** (et non en tables Postgres) : plus simple à tester et à relire, évolution par déploiement. *Recommandé.*
2. **Photos hebdomadaires de l'état** avec fork pour comparer des stratégies. *Recommandé.*
3. **Date de départ des parties** : lundi 4 janvier 2027 par défaut, ce qui place le changement de marge des grossistes (20 janvier 2027) à la troisième semaine, un événement pédagogique naturel. *Recommandé.*
4. **Entrée de menu masquée** jusqu'au jalon 5. *Recommandé.*
5. **Poids de demande** : accepter une passe de recherche supplémentaire (jalon 1) pour la source de volumes par référence, avec repli par classe si elle échoue. *Recommandé.*
