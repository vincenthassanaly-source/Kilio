# Module Officine — Dossier de recherche (v0, brouillon à valider)

> Statut : **brouillon, passe 1 sur 2.** Rien n'est encore codé. Ce dossier sert à paramétrer le moteur de simulation.
> Date de collecte : 29 novembre 2026. Les règles sont figées à cette date (décision de cadrage), les réformes à venir sont listées comme événements.

## Légende des niveaux de confiance

- **A** : source officielle primaire (ameli, Légifrance, BDPM) lue directement.
- **B** : source sectorielle fiable (presse professionnelle, syndicats, études GERS/IQVIA/Interfimo/CGP), ou source primaire seulement citée par un tiers.
- **C** : blog de cabinet ou de courtier à but commercial, ou chiffre isolé. À recouper avant usage.
- **⚠** : sources contradictoires, à trancher.

---

## 1. Rémunération réglementée de l'officine

### 1.1 Marge dégressive lissée (MDL) sur médicaments remboursables — confiance B

Barème par tranche de prix fabricant HT (PFHT), en vigueur depuis le 1er janvier 2020 (arrêté du 12 novembre 2018 modifiant l'arrêté du 4 août 1987) :

| Tranche de PFHT | Taux de marge |
|---|---|
| 0 à 1,91 € | 10 % |
| 1,92 à 22,90 € | 7 % |
| 22,91 à 150,00 € | 5,5 % |
| 150,01 à 1 930,00 € | 5 % |
| au-delà de 1 930 € | 0 % |

- Source : hayot-expertise.fr (cite Légifrance JORFTEXT000037611571). **À recouper sur le texte Légifrance** avant de coder.
- ⚠ Persée Pharma évoque un « taux effectif de 6,93 % avec plancher de 0,30 € et plafond de 32,50 € ». Le Moniteur des pharmacies attribue ces chiffres (6,93 %, plancher 0,22 €, plafond 32,50 €, seuil 468,97 €) au **barème des grossistes-répartiteurs** (§1.4). Persée semble avoir mélangé les deux. Ne pas retenir sa version.
- Taux de TVA : 2,1 % remboursables, 10 % non remboursables avec AMM, 20 % parapharmacie et autres (confiance B).

### 1.2 Honoraires de dispensation — confiance A (ameli.fr)

| Code | Libellé | HT | TTC (métropole) |
|---|---|---|---|
| HDR | Honoraire à l'ordonnance | 0,60 € | 0,61 € |
| HDA | Ordonnance, enfant < 3 ans ou patient > 70 ans | 1,65 € (depuis le 1er janv. 2026, 1,55 € avant) | 1,68 € |
| HDE | Médicaments dits spécifiques | 3,50 € | 3,57 € |
| HC | Ordonnance complexe | 0,30 € | 0,31 € |
| HG | Conditionnement trimestriel | 2,70 € | 2,76 € |

- Garde (avenant 1, Légifrance) : nuit profonde 0 h–6 h : 20 € TTC ; nuit 20 h–0 h et 6 h–8 h : 10 € TTC ; dimanche et jours fériés : 6 € TTC ; hors horaires d'ouverture en journée : 2 € TTC, par ordonnance.
- Majorations DROM existent (hors périmètre, métropole seulement).
- **À vérifier** (confiance C) : honoraire « par boîte » de 1,02 € cité par deux blogs, absent de l'extrait ameli lu.

### 1.3 Autres revenus conventionnels — confiance B

- Entretiens pharmaceutiques : de 5 € à 50 € selon le thème. Antalgique palier II : 5 €. Séquence 15 € + 15 € + 30 € ou 50 €. Bilan de médication : 65 € la première année.
- TROD angine : 15 € si le patient est pris en charge directement avec délivrance d'antibiotique. Cystite : 10 € si le patient est orienté par le médecin.
- Bilan de prévention : 30 €.
- Vaccination : 7,50 € l'honoraire de prescription en 2026. Cumul prescription + administration : 9,60 € aujourd'hui, 15 € prévus en 2027 (smart-rx, confiance C).
- ROSP « bon usage » : indicateur de stabilité du générique, jusqu'à 400 € par indicateur. Valeur du point = 400 € / nombre maximum de points atteignables. Pénalité de 20 % si le recours au motif « urgence » est supérieur à celui de 2019 (convention 2022, Légifrance).
- Vaccination grippe : près de 8 millions d'actes en officine sur la saison 2025-2026 (IQVIA).

### 1.4 Marge des grossistes-répartiteurs — confiance B

- Arrêté du 3 août 2026 (JO du 11 août), **application le 20 janvier 2027** : 6,93 % du PFHT jusqu'à 468,97 €, minimum 0,22 €, plafond 32,50 € par boîte.
- Coût estimé pour les officines : environ 100 M€ (Moniteur des pharmacies). Les grossistes redistribuent une partie de leur marge en remises, compensés par des contrats de prestation avec les fabricants.
- UPGF : impact de 7 900 € pour l'officine médiane (3 700 à 10 800 €), soit 3,1 % de sa rémunération réglementée. Le périmètre exact (arrêté seul ou PLFSS cumulé) est à confirmer.

### 1.5 Remises commerciales : plafonds légaux — confiance B

- **LFSS 2026, article 37**, depuis le 1er janvier 2026 : **40 %** du PFHT pour les génériques, hybrides substituables, princeps au même prix que leurs génériques et spécialités sous TFR ; **20 %** pour les biosimilaires substituables ; **2,5 %** pour les autres spécialités remboursables. Plafond par année civile et par ligne de produits, pour chaque officine.
- Historique à garder comme scénario de réforme : l'arrêté du 4 août 2025 prévoyait 30 % (2025), 25 % (2026), 20 % (2027). Il a été suspendu par l'arrêté du 6 octobre 2025 (retour à 40 %), puis la loi a fixé les taux. Toute baisse exige désormais un vote du Parlement.
- Poids économique : remises génériques moyennes de 55 000 € par officine et par an, plus de la moitié de l'EBE médian (rapport IGAS-IGF de mai 2026, cité par Extencia, confiance C). Ce rapport propose de remplacer les remises par des appels d'offres : à retenir comme **événement de réforme possible**.
- Remises réellement négociées : 25 à 30 % en moyenne selon Persée Pharma (confiance C). **À confirmer par une source indépendante.**

---

## 2. Économie réelle d'une officine (calibrage des scénarios)

Moyennes nationales 2025 :

| Indicateur | Valeur | Source | Conf. |
|---|---|---|---|
| CA HT moyen | 2 656 100 € (+5,6 %) | PharmaPex, Extencia, panel comptable | B |
| Marge brute moyenne | 671 K€, soit 28,1 % du CA (contre 29 % un an plus tôt) | Le Moniteur | B |
| Marge brute globale 2024 | 28,30 % du CA HT (29,38 % en 2023) | CGP | B |
| EBE moyen | 267 100 €, soit 10,06 % du CA | Extencia | B |
| Frais de personnel | environ 11 % du CA ; 39,4 % de la marge brute | Le Moniteur, Extencia | B |
| Effectif moyen | 5,2 salariés hors titulaire | Le Moniteur | B |
| Équipement en robot | 19 % des officines | Le Moniteur | B |
| Marché officinal | 48,4 Md€ en 2025 (GERS) ; record de 49 Md€ à fin mai 2026 | GERS, Le Moniteur | B |

- Structure type (CGP 2024) : les frais généraux consomment environ 18 % de la marge, l'EBE représente environ 36 % de la marge brute.
- Rémunération nette type du titulaire : de 4 500 à 15 000 € par mois selon la pharmacie (cap-titulaire.com, confiance C). Un chiffre CGP évoque environ 3 500 € nets par mois pour un acquéreur sur le prévisionnel. À préciser par tranche de CA.
- Tendance : le CA progresse mais la marge s'érode (effet de ciseaux, baisses de prix, honoraires et nouvelles missions qui compensent partiellement). C'est le moteur narratif de la simulation.

---

## 3. Valorisation et financement d'une reprise

| Indicateur | 2024 (CGP, 143 cessions) | 2025 (Cohésio) |
|---|---|---|
| Prix moyen | 1 783 K€ | 1 661 K€ |
| En multiple d'EBE retraité | 7,10 | 7,24 |
| En multiple de marge brute globale | 2,64 | 2,61 |
| En % du CA HT | 78 % | n.c. |
| Apport personnel | 305 K€ (17 %) | n.c. |

Multiples par taille (CGP 2024) :

| CA | Multiple EBE | Multiple MBG | % du CA |
|---|---|---|---|
| < 1 M€ | 5,63 | 1,80 | 51 % |
| 1 à 2 M€ | 6,93 | 2,40 | 71 % |
| 2 à 3 M€ | 7,17 | 2,72 | 80 % |
| > 3 M€ | 7,24 | 2,81 | 84 % |

- L'EBE retraité représente environ 9 à 10 % du CA (Le Quotidien du pharmacien). La valorisation se fait désormais sur la marge et l'EBE plutôt que sur le seul CA.
- Marché 2025 (Interfimo) : 57 % de cessions de fonds, 43 % de cessions de titres.
- **Manquent** : taux d'emprunt actuels, durée type, garanties, frais d'acquisition, droits d'enregistrement, valorisation du stock, ventilation incorporel/corporel et amortissements associés.

---

## 4. Catalogue produits : base BDPM — confiance A

- Source : base-donnees-publique.medicaments.gouv.fr/telechargement. **Mise à jour mensuelle**, fichiers texte séparés par tabulation, licence ouverte.
- Obligations de licence : mentionner la source et la date de mise à jour, ne pas altérer les données ni en dénaturer le sens.
- Fichiers utiles : spécialités (`CIS_bdpm`), présentations (`CIS_CIP_bdpm`, avec prix et remboursement), compositions, groupes génériques (`CIS_GENER`), conditions de prescription et de délivrance (`CIS_CPD`), ruptures (`CIS_CIP_Dispo_Spec`), médicaments d'intérêt thérapeutique majeur (`CIS_MITM`), avis SMR et ASMR. Dictionnaire des colonnes : « Contenu et format des fichiers téléchargeables v5 » (PDF).
- **Limite structurante** : la BDPM ne contient que les médicaments commercialisés ou retirés depuis moins de deux ans. Elle ne donne **ni remises, ni conditions commerciales, ni marges de parapharmacie**. Ces paramètres seront modélisés par catégorie.
- À faire : télécharger les fichiers, vérifier les colonnes réelles (prix fabricant, prix public, honoraires inclus, taux de remboursement) et la taille d'un échantillon de « quelques milliers de références clés ».

---

## 5. RH, fiscalité et statuts : à approfondir

Éléments trouvés (confiance B/C) :

- Salaires conventionnels : nouvelle grille 2025 où les préparateurs débutent au coefficient 250 avec statut assimilé cadre. Salaire minimum de 1 801,80 € au 1er mai 2025, valeur du point 5,215 (pharmechange). **Mise à jour 2026 à récupérer.**
- Statuts : EI/BNC, SELARL, SELAS. À compter de la déclaration 2025 (revenus 2024), les rémunérations des associés de SEL changent de régime fiscal (Le Pharmacien de France). Cession d'officine exploitée à l'IR : plus-values soumises à une double taxation (Auxipharma). Un simulateur URSSAF BNC pour pharmacien existe (mon-entreprise.urssaf.fr).
- **Tout reste à faire** : barème IR/IS 2026, taux de cotisations TNS et salariés, charges patronales réelles, plan comptable d'officine (comptes 607, 707, 603, TVA par taux), amortissements, provisions, calendrier de clôture.

---

## 6. Saisonnalité, ruptures, aléas : lacunes

- Trouvé : 8 M d'actes de vaccination grippe en officine (saison 2025-2026) ; marché de la vente libre d'environ 17 Md€ en 2025 (IQVIA).
- **Courbes mensuelles de demande par catégorie (grippe, rhinite, bronchiolite, solaires, rentrée)** : non trouvées en accès libre. Pistes : GERS « chiffres clés » mensuels, IQVIA, Santé publique France (surveillance grippe/bronchiolite), Le Moniteur (tableaux de bord mensuels).
- Ruptures : le fichier BDPM de disponibilité et la liste MITM permettent de calibrer fréquence et durée. Statistiques ANSM à compléter.

---

## 7. Traduction en paramètres du moteur

Principe : toutes ces règles vivent dans des **tables versionnées par date d'effet** (`valable_du`, `valable_au`, `source`, `confiance`), jamais en dur dans le code. Cela permet :

- d'activer des réformes en cours de partie (marge grossiste au 20 janvier 2027, plafonds de remises, hausse des honoraires de vaccination en 2027) ;
- d'afficher la source et la date de chaque règle dans le débrief pédagogique ;
- de corriger un paramètre sans toucher à la logique.

Premières tables prévues : barème MDL, honoraires, plafonds de remises, barème grossiste, taux de TVA, multiples de valorisation par taille, ratios sectoriels de référence (pour la comparaison au secteur), grille de salaires.

---

## 8. Plan de la passe 2 (avant validation)

1. Vérifier sur **Légifrance** le barème MDL et l'arrêté grossiste, sur **ameli** l'honoraire par boîte.
2. Télécharger la BDPM et documenter les colonnes réelles.
3. Fiscalité et social 2026 (IR, IS, TNS, SEL), plan comptable officine, TVA, amortissements.
4. Grille de salaires 2026, charges patronales, temps de travail et plannings.
5. Saisonnalité (GERS, IQVIA, Santé publique France), ruptures, tiers payant (délais, impayés).
6. Financement : taux, durée, garanties, frais ; loyers et charges par typologie (urbain, rural, centre commercial, péri-urbain).
7. Parapharmacie et OTC : marges moyennes par famille, rotation de stock, jours de stock.
8. Convention collective, groupements et enseignes (cotisations), logiciels de gestion officinale.

**Décision attendue de ta part à la fin de la passe 2** : valider les paramètres par défaut de chaque scénario (urbain, rural, centre commercial, péri-urbain) avant de coder la v1.
