# Module Officine — Dossier de recherche (v1, à valider)

> Statut : **passes 1 et 2 terminées.** Rien n'est codé. Ce dossier sert à paramétrer le moteur de simulation.
> Date de collecte : 29 novembre 2026. Règles figées à cette date (décision de cadrage) ; les réformes à venir sont des événements.
> Remplace `recherche-v0.md`.

## Légende des niveaux de confiance

- **A** : source officielle primaire lue directement (ameli, Légifrance, BDPM).
- **B** : source sectorielle fiable (presse professionnelle, syndicats, études CGP/GERS/IQVIA/Interfimo), ou source primaire seulement citée par un tiers.
- **C** : blog de cabinet ou de courtier à but commercial, ou chiffre isolé. À recouper avant usage.
- **⚠** : sources contradictoires ou information à trancher.
- **N** : non sourcé, connaissance générale ou hypothèse de modélisation, à valider.

---

## 1. Rémunération réglementée de l'officine

### 1.1 Marge dégressive lissée (MDL) — confiance **A** (vérifié sur Légifrance)

Arrêté du 12 novembre 2018 (JORF du 15 novembre 2018, annexe B, applicable depuis le 1er janvier 2020). Coefficient appliqué à **chaque tranche** du prix fabricant HT (PFHT) :

| Partie du PFHT comprise entre | Taux |
|---|---|
| 0 et 1,91 € | 10 % |
| 1,92 et 22,90 € | 7 % |
| 22,91 et 150,00 € | 5,5 % |
| 150,01 et 1 930,00 € | 5 % |
| au-delà de 1 930,00 € | 0 % |

Le barème 2019 (annexe A : 10 / 13 / 6 / 6 %, plafond à 1 600 €) est caduc. Les taux de TVA sont de 2,1 % (remboursables), 10 % (non remboursables avec AMM, certains dispositifs), 5,5 % (certains dispositifs) et 20 % (parapharmacie, autres) — confiance B.

### 1.2 Honoraires de dispensation — confiance **A** (ameli.fr, Légifrance avenant 1)

| Code | Libellé | HT | TTC |
|---|---|---|---|
| HDR | Honoraire à l'ordonnance | 0,60 € | 0,61 € |
| HDA | Ordonnance enfant < 3 ans ou patient > 70 ans | 1,65 € (depuis le 1er janv. 2026 ; 1,55 € avant) | 1,68 € |
| HDE | Médicaments dits spécifiques | 3,50 € | 3,57 € |
| HC | Ordonnance complexe | 0,30 € | 0,31 € |
| HG | Conditionnement trimestriel | 2,70 € | 2,76 € |

Garde (TTC par ordonnance) : nuit profonde 0 h–6 h 20 € ; nuit 20 h–0 h et 6 h–8 h 10 € ; dimanche et jours fériés 6 € ; hors horaires en journée 2 €.

**Honoraire « par boîte » (HB) : 1,00 € HT, soit 1,02 € TTC** — confiance **A**, vérifié sur les données réelles de la BDPM (novembre 2026) : 11 850 présentations à 1,02 € et 1 801 présentations en conditionnement trimestriel à 2,76 €, identique au code HG d'ameli.

### 1.3 Autres revenus conventionnels — confiance B

- Entretiens pharmaceutiques de 5 à 50 € selon le thème (antalgique palier II : 5 € ; séquence 15 + 15 + 30 ou 50 € ; bilan de médication : 65 € la première année).
- TROD angine 15 € (patient pris en charge directement), cystite 10 €, bilan de prévention 30 €.
- Vaccination : honoraire de prescription 7,50 € en 2026 ; cumul prescription + administration 9,60 € aujourd'hui, 15 € prévus en 2027 (confiance C).
- ROSP bon usage : jusqu'à 400 € par indicateur de stabilité du générique, pénalité de 20 % en cas de recours excessif au motif « urgence » (convention 2022, Légifrance).
- Ordres de grandeur CGP 2024 : « autres prestations » (vaccins, tests…) = 79,7 K€ par officine, en baisse de 14,7 %. Honoraires de dispensation 166,2 K€ et honoraires à l'ordonnance 62,2 K€ : les honoraires représentent environ 10 % du CA et **54 % de la rémunération du pharmacien sur le remboursable**.

### 1.4 Marge des grossistes-répartiteurs — confiance B

Barème : **6,93 % du PFHT, minimum par boîte, plafond de 32,50 €** (atteint à 468,97 €). L'arrêté du 3 août 2026 (JO du 11 août), **applicable le 20 janvier 2027**, ne change que le **plancher : 0,30 € → 0,22 €** (Le Pharmacien de France, Le Moniteur, confiance B). Le taux de 6,93 % et le plafond d'avant la réforme ne sont confirmés par aucun texte lu : ils sont retenus (confiance C) parce que ce modèle reproduit à ±1 centime les 13 652 prix publics remboursables de la BDPM.

Impact : les 8 centimes perdus par boîte à bas prix pèsent à 100 % sur le pharmacien qui achète en direct au laboratoire (génériques, paracétamol) ; la FSPF chiffre plus de 100 M€ pour le réseau (environ 70 M€ génériques, 37 M€ paracétamol). L'UPGF évalue 7 900 € pour l'officine médiane (3,1 % de sa rémunération réglementée), périmètre à confirmer. Le même arrêté relève de 0,63 € à 0,80 € un montant de l'article 2 de l'arrêté du 4 août 1987, dont la portée n'est pas établie. Candidat naturel d'événement de réforme.

**Correction de la v1 initiale** : le blog de Persée Pharma avait raison sur le barème d'avant (6,93 %, plancher de 0,30 €, plafond de 32,50 €) ; je l'avais écarté à tort comme un mélange avec le nouveau barème.

### 1.5 Remises commerciales : plafonds légaux — confiance B

- **LFSS 2026, art. 37**, depuis le 1er janvier 2026 : **40 %** du PFHT (génériques, hybrides substituables, princeps au même prix, spécialités sous TFR), **20 %** (biosimilaires substituables), **2,5 %** (autres remboursables). Plafond par année civile, par ligne de produits et par officine.
- Scénario de réforme à conserver : trajectoire de l'arrêté du 4 août 2025 (30 % en 2025, 25 % en 2026, 20 % en 2027), suspendue par l'arrêté du 6 octobre 2025. Toute baisse exige désormais un vote du Parlement.
- Rapport IGAS-IGF de mai 2026 : remises génériques moyennes de 55 000 € par officine et par an, plus de la moitié de l'EBE médian ; propose de remplacer les remises par des appels d'offres (confiance C pour le chiffre, B pour l'existence du rapport).
- Remises réellement négociées : 25 à 30 % en moyenne (confiance C, **non recoupé**).

---

## 2. Compte de résultat type d'une officine (CGP 2024, 1 853 officines, confiance B)

Source : *Statistiques professionnelles de la pharmacie, édition 2025*, bilans clos en 2024, résultats **avant rémunération du titulaire et avant fiscalité**. Échantillon : zone urbaine 35,63 %, zone rurale 31,04 %, gros bourg 25,60 %, centre commercial 7,76 % ; 76 % de SEL à l'IS.

| Poste | K€ | % du CA | % de la MBG |
|---|---|---|---|
| CA HT total (ventes + prestations) | 2 511,1 | 100 % | |
| dont ventes HT | 2 203,0 | 87,7 % | |
| dont honoraires de dispensation | 166,2 | 6,6 % | |
| dont honoraires à l'ordonnance | 62,2 | 2,5 % | |
| dont autres prestations | 79,7 | 3,2 % | |
| **Marge brute globale (MBG)** | **710,7** | **28,30 %** | 100 % |
| Charges externes | −127,5 | 5,08 % | 17,94 % |
| dont loyer | −33,3 | 1,32 % | 4,68 % |
| Valeur ajoutée | 583,2 | 23,22 % | 82,06 % |
| Impôts et taxes | −10,3 | 0,41 % | 1,45 % |
| Frais de personnel | −275,9 | 10,99 % | 38,82 % |
| Cotisations TNS | −42,6 | 1,70 % | 6,00 % |
| **EBE** | **254,4** | **10,13 %** | 35,79 % |
| Dotations aux amortissements | −24,8 | 0,99 % | |
| Résultat financier | −4,0 | | |
| Résultat net retraité | 240,0 | 9,56 % | |

Repères de structure :

- Marge brute 2023 : 29,38 % du CA ; 2024 : 28,30 %. La marge baisse en taux parce que les **médicaments chers (PFHT > 150 €)**, à marge d'environ 5 %, croissent de 13,83 % et pèsent 42,13 % de l'activité remboursable.
- Rémunération nette moyenne du titulaire : 60 500 € (2,41 % du CA), de 28 100 € sous 1 M€ de CA à 90 000 € pour les plus grandes. Le remboursement d'emprunt représente environ 27 % de la MBG.
- Loyer : 2,18 % du CA sous 1 M€, 1,23 % au-dessus de 2,5 M€.
- Moyennes 2025 (confiance B, panel comptable) : CA 2 656 100 €, EBE 267 100 € (10,06 %), marge brute 28,1 %, 5,2 salariés, 19 % de robots, marché officinal 48,4 Md€ (GERS).

Marge brute globale par tranche de CA (CGP 2024) :

| CA (K€) | MBG (K€) | Taux |
|---|---|---|
| < 1 000 | 226,7 | 29,46 % |
| 1 000–1 500 | 367,3 | 28,71 % |
| 1 500–2 000 | 495,7 | 28,33 % |
| 2 000–2 500 | 625,8 | 27,93 % |
| 2 500–4 000 | 862,5 | 27,87 % |
| ≥ 4 000 | 1 463,9 | 28,61 % |

EBE moyen par tranche : 70,2 K€ (< 1 M€), 165,9 K€ (1,5–2 M€), 321,1 K€ (2,5–4 M€), 542,8 K€ (≥ 4 M€).

### Bilan, stock et trésorerie (CGP 2024)

| Indicateur | Valeur |
|---|---|
| Stock moyen | 215,6 K€ (9,76 % du CA) |
| Rotation / jours de stock | 8,33 fois par an / 44 jours (43 en 2023, hausse liée aux ruptures) |
| Crédit clients (tiers payant) | 8 jours |
| Crédit fournisseurs | 39 jours |
| Endettement | 23,28 % du CA (25,70 % en 2023) |
| Fonds de roulement | 298,9 K€ |
| Trésorerie | 244,9 K€ |
| Autonomie financière | 59 % du bilan |
| MBG par équivalent temps plein | 105,6 K€ |

---

## 3. Les quatre types d'officines (CGP 2024, confiance B)

Correspondance avec tes choix : quartier urbain = « zone urbaine » ; rurale/bourg = « zone rurale » ; petite ville/péri-urbaine = « gros bourg » ; centre commercial = « centre commercial ».

| Type | Part des officines | CA moyen 2024 (K€) | Variation CA | Frais de personnel (% CA) | Variation EBE 2024 |
|---|---|---|---|---|---|
| Zone urbaine | 35,63 % | 2 194,1 | +4,11 % | 11,02 % | −5,42 % |
| Zone rurale | 31,04 % | 2 342,1 | +4,95 % | 10,34 % | −2,36 % |
| Gros bourg (petite ville) | 25,60 % | 2 763,3 | +4,89 % | 11,09 % | n.c. |
| Centre commercial | 7,76 % | 3 905,6 | +4,18 % | 11,96 % | −4,54 % |

Qualitatif (CGP) : loyers plus élevés en centre-ville et centre commercial, rentabilité plus résistante en zone rurale, fragilité des petites officines rurales sous 1 M€ de CA.

**Lacune** : loyer, marge et EBE précis par zone ne sont pas publiés en libre accès. Le simulateur partira des moyennes ci-dessus et d'écarts qualitatifs, signalés comme **hypothèses de modélisation (N)**.

---

## 4. Valorisation et financement d'une reprise

| Indicateur | 2024 (CGP, 143 cessions) | 2025 (Cohésio) |
|---|---|---|
| Prix moyen | 1 783 K€ | 1 661 K€ |
| Multiple d'EBE retraité | 7,10 | 7,24 |
| Multiple de marge brute globale | 2,64 | 2,61 |
| % du CA HT | 78 % | n.c. |
| Apport personnel | 305 K€ (17 %) | n.c. |

Multiples par taille (CGP 2024) :

| CA | Multiple EBE | Multiple MBG | % du CA |
|---|---|---|---|
| < 1 M€ | 5,63 | 1,80 | 51 % |
| 1 à 2 M€ | 6,93 | 2,40 | 71 % |
| 2 à 3 M€ | 7,17 | 2,72 | 80 % |
| > 3 M€ | 7,24 | 2,81 | 84 % |

- L'EBE retraité déduit une rémunération du titulaire de 66 000 € bruts par an (3 500 € nets par mois). Il vaut environ 9 à 10 % du CA.
- Marché 2025 (Interfimo) : 57 % de cessions de fonds, 43 % de cessions de titres. Refus bancaires qui réapparaissent pour les petites officines.
- Financement (confiance C, à recouper) : apport de 10 à 30 %, prêt professionnel de 10 à 15 ans (12 ans habituel), taux de 3,5 à 4,5 % (3,6 à 4,3 % pour un rachat de fonds en entreprise individuelle sur 10 à 12 ans). Variante de crédit vendeur à 5 % sur 10 ans citée par un mémoire universitaire.
- **Non trouvés** : frais et droits d'acquisition, garanties demandées, répartition incorporel / corporel / stock du prix.

---

## 5. Salaires et coûts RH 2026 — confiance B/C

- Valeur du point conventionnel : **5,278 €** depuis le 17 avril 2026 (5,215 € avant). Une source indique 5,277 €.
- Préparateur débutant, coefficient 250 : 2 001,29 € bruts par mois. Pharmacien adjoint débutant, coefficient 470 : 3 762,42 € ; coefficient 500 après un an : 4 002,57 €. Minimums, la pharmacie peut payer plus.
- SMIC depuis le 1er juin 2026 : 12,31 €/h, soit 1 867,02 € bruts par mois.
- Nouvelle classification (avenant du 28 avril 2025) : préparateurs de 8 à 11 niveaux, adjoints de 4 à 6, statut assimilé cadre. ⚠ La FSPF parle d'application au **1er novembre 2025**, d'autres sources du **17 avril 2026** pour la grille chiffrée : à trancher.
- **Non trouvés** : taux de charges patronales réel de la branche (IDCC 1996), temps de travail, prime d'équipement (92 € brut citée par une source), coût d'un apprenti.

---

## 6. Fiscalité et statuts — confiance B/C

- **IS 2026** : 15 % jusqu'à 42 500 € de bénéfice, 25 % au-delà (confiance B, régime PME).
- **76 % des officines CGP sont des SEL à l'IS.** À compter de la déclaration 2025 (revenus 2024), les rémunérations des associés de SEL changent de régime fiscal (Le Pharmacien de France, à approfondir). Cession d'officine à l'IR : plus-values soumises à une double taxation (Auxipharma, à approfondir).
- **Cotisations sociales du titulaire en nom propre 2026** (CAVP/URSSAF via Weblex, confiance B). PASS 2026 = 48 060 €.

| Cotisation | Taux / montant |
|---|---|
| Maladie-maternité | progressif de 0 % à 8,5 % (3 PASS), puis 6,5 % au-delà |
| Indemnités journalières | 0,30 % (assiette plafonnée à 144 180 €) |
| Allocations familiales | progressif 0 → 3,10 % de 110 à 140 % du PASS, puis 3,10 % |
| Retraite de base, tranche 1 (≤ 1 PASS) | 8,23 % (appel de janvier), **8,73 % au recalcul de juillet 2026** |
| Retraite de base, tranche 2 (≤ 5 PASS) | 1,87 % |
| Retraite complémentaire | forfait par classe de revenu, de 10 563 € à 25 093 € |
| Invalidité-décès | 696 € |
| CSG/CRDS | 9,70 % |
| Formation professionnelle | 0,25 % du PASS (120 €) |
| 1re année d'activité | assiette forfaitaire de 9 131 € |

⚠ Cotisation minimale de retraite de base : 546 € selon la notice CAVP, 573 € selon l'Urssaf. Les cotisations d'un gérant de SEL ne suivent pas forcément ce tableau.

- **Plan comptable (N)** : pas de source officinale dédiée trouvée. Principes généraux du PCG à valider avec un expert-comptable : stock de marchandises (classe 3), achats 607 et variation de stock 6037, ventes 707 ventilées par taux de TVA, clients organismes (tiers payant) en 411, TVA collectée/déductible en 4457/4456, personnel 641/645, loyers 613, dotations 681, emprunts 164, fonds commercial 207.
- **Non trouvés** : taux de TVA par produit au détail, calendrier de clôture et déclarations spécifiques.

---

## 7. Catalogue : base BDPM — confiance **A** (documentation officielle lue)

- Fichiers texte **séparés par tabulation, sans en-tête** (la première ligne est une donnée), sans délimiteur de champ. Mise à jour mensuelle, licence ouverte : citer la source et la date, ne pas altérer les données.
- Clé de jointure : **code CIS**, présent dans presque tous les fichiers.
- `CIS_CIP_bdpm` (présentations = boîtes) : CIS, CIP7, libellé, statut administratif, état de commercialisation, date, CIP13, agrément collectivités, taux de remboursement, **prix du médicament**, **prix public**, **honoraires de dispensation**, indications ouvrant droit au remboursement.
- `CIS_bdpm` (spécialités, commercialisées ou arrêtées depuis moins de 2 ans), `CIS_COMPO`, `CIS_GENER` (types : 0 princeps, 1 générique, 2 complémentarité posologique, 4 générique substituable), `CIS_CPD` (conditions de prescription/délivrance), `CIS_HAS_SMR` et `CIS_HAS_ASMR`.
- `CIS_CIP_Dispo_Spec` (ruptures) : codes 1 rupture de stock, 2 tension d'approvisionnement, 3 arrêt de commercialisation, 4 remise à disposition, avec dates de début, de mise à jour et de remise à disposition. `CIS_MITM` : médicaments d'intérêt thérapeutique majeur (CIS, ATC, titulaire, exploitant).
- **Limites** : aucun fichier ne donne les **remises, conditions commerciales, marges de parapharmacie ni volumes de vente**. Ces paramètres seront modélisés par catégorie, en s'appuyant sur les ratios du §2.
- **Constats sur les fichiers réels (novembre 2026, jalon 1)** :
  - `CIS_CIP_bdpm` est en **UTF-8**, tandis que `CIS_bdpm`, `CIS_GENER_bdpm` (nom exact du fichier) et `CIS_CIP_Dispo_Spec` sont en **ISO-8859-1** ; ces deux derniers ont des fins de ligne CRLF.
  - La BDPM **ne publie pas le PFHT** : le « prix du médicament » est un **prix TTC hors honoraire** (24,34 € + 1,02 € d'honoraire = 25,36 € de prix public). Le PFHT est reconstitué en inversant la chaîne de prix.
  - Sur 20 892 présentations : 11 060 boîtes remboursables en vente, dont 449 en tension et 33 en rupture d'approvisionnement ; 5 637 non remboursables, 3 615 non commercialisées. Le modèle de prix retrouve **100 % des prix à ±1 centime** (95,4 % à l'identique), sans rejet pour incohérence.
  - Open Medic (Assurance maladie, licence ouverte, séries 2014-2025) fournit le nombre de boîtes délivrées par CIP13 : source des poids de demande, à fournir à l'importeur (`--open-medic`) ; non téléchargée ici (archives volumineuses).

---

## 8. Tiers payant, stock, saisonnalité

- **Tiers payant** : crédit clients de 8 jours en moyenne (CGP). Incidents récents de rejets et retards de paiement de l'Assurance maladie ; l'USPO a obtenu des garanties et des pénalités de retard (confiance B). Risque d'être privé du tiers payant pour une facture non conforme (Le Moniteur). Bons aléas d'exploitation.
- **Stock** : environ 10 % du CA, 44 jours, hausse liée aux ruptures (CGP, B).
- **Parapharmacie** : environ 8 % du CA avec 35 à 45 % de marge (Officein, **C**). OTC et certains dispositifs à TVA 10 %, autres dispositifs à 5,5 % (Impera, C). Répartition fine du CA par famille : **non trouvée**.
- **Saisonnalité** : **pas de courbes mensuelles chiffrées en accès libre.** Santé publique France publie des bulletins hebdomadaires grippe/bronchiolite/Covid (A), mais ils décrivent l'activité sanitaire, pas les ventes d'officine. Éléments chiffrés : saison grippe 2025-2026 d'environ 24 000 hospitalisations et 12 140 décès (Le Cluster, B) ; près de 8 millions d'actes de vaccination grippe en officine (IQVIA) ; marché de la vente libre d'environ 17 Md€ en 2025 (IQVIA). **Proposition** : construire des indices saisonniers stylisés (pic hivernal, creux estival, rentrée), marqués N et validés par toi.

---

## 9. Principe d'implémentation

Toutes les règles vivent dans des **tables versionnées par date d'effet** (`valable_du`, `valable_au`, `source`, `confiance`). Cela permet d'activer des réformes en cours de partie (marge grossiste au 20 janvier 2027, plafonds de remises, vaccination à 15 € en 2027), d'afficher la source de chaque règle dans le débrief pédagogique et de corriger un paramètre sans toucher à la logique.

Tables prévues : barème MDL, honoraires, plafonds de remises, barème grossiste, TVA, multiples de valorisation par taille, ratios sectoriels de référence (pour la comparaison au secteur), grille de salaires, barème de cotisations, indices saisonniers.

---

## 10. Ce qu'il reste à trancher ou à combler

**Décisions validées le 29 novembre 2026**

1. **Paramètres par défaut des 4 types d'officines** : moyennes CGP du §3 et ratios du §2, avec écarts qualitatifs (loyer, personnel) signalés comme hypothèses. ✅
2. **Saisonnalité** : indices stylisés signalés comme estimés, remplaçables plus tard par des données GERS/IQVIA. ✅
3. **Plan comptable** : plan officinal inspiré du PCG, relecture ultérieure par un expert-comptable. ✅

Étape suivante : plan technique de la v1 (modèle de données, architecture, écrans), puis code.

**Lacunes de données (sans blocage pour la v1)**

- Remises réellement négociées (recoupement indépendant).
- Charges patronales réelles, frais d'acquisition, garanties bancaires.
- Loyer et marge par zone, répartition du CA par famille de produits, marges OTC et parapharmacie fiables.
- Statistiques de ruptures (ANSM) pour calibrer fréquence et durée.
- Conventions de groupement/enseigne (cotisations), logiciels de gestion officinale.
