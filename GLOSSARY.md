# Kilio

Application personnelle de Vincent : collection, documents, notes, agenda, tâches, musculation. Ce glossaire fixe le vocabulaire partagé entre le produit, le code et les discussions d'architecture.

## Language

**Suggestion**:
Ce que Gemini renvoie pour un élément (un titre, un rangement, une réorganisation, un résumé) avant que Vincent la valide. Elle est ensuite appliquée ou rejetée ; tant qu'elle n'est pas validée, rien n'est écrit en base.
_Avoid_: Proposition, brouillon (réservé à la musculation)

**Capture**:
Une phrase tapée ou une photo prise dans la barre « Ajoute… » de l'accueil, ou un texte ou un lien partagé depuis Android, gardée telle quelle (sur le téléphone, puis en base) avant d'être rangée. Elle porte une ou plusieurs Suggestions, une par chose trouvée dans la phrase ou sur la photo ; sans Gemini, elle reste sans Suggestion et se classe à la main. Une capture n'expire jamais.
_Avoid_: Inbox, brouillon, note rapide (une note est un élément de Notes)

**À classer**:
Le bloc de l'accueil, sous la barre « Ajoute… », qui montre les captures pas encore rangées (masqué quand il est vide). « Valider » crée l'élément suggéré, « Changer » choisit une autre destination (Tâche, Événement, Note, Courses, Wishlist, Films et séries, Carnet d'adresses) ou corrige les champs. Juste après, « Annuler » retire l'élément créé et remet la capture dans À classer. La photo d'une capture n'est que de passage : « Garder la photo » en met une copie dans Documents (en vrac) ou dans une collection, sinon elle est effacée un jour après le classement.
_Avoid_: Vrac (réservé à Documents), Inbox, À trier, « Déplacer » pour un élément déjà classé


## Officine (simulation de pharmacie)

Vocabulaire du module Officine. Les définitions complètes, les chiffres du jeu, les sources et le niveau de confiance de chaque notion sont dans `src/lib/officine/pedagogie/glossaire.ts` (ici, seul le sens ; aucun montant n'est dupliqué).

**Partie (Officine)**:
Une simulation d'officine : un type d'officine, une graine, une date de départ et l'état de gestion semaine par semaine. Une partie avance par semaine, peut revenir à une semaine passée et être copiée pour comparer deux stratégies. Même graine et mêmes décisions donnent toujours la même année.
_Avoid_: Session, sauvegarde

**Partie libre (Officine)**:
Une partie sans objectif imposé, créée par le joueur. S'oppose à la partie de mission, préparée par le jeu.

**Mission (Officine)**:
Une officine préparée avec un problème déjà en place, un objectif chiffré à atteindre en quelques semaines et une notion de gestion à apprendre. Se réussit ou se rate, se rejoue, et débloque la suivante quand elle est réussie. Définitions dans `src/lib/officine/missions/definitions.ts`.
_Avoid_: Niveau, défi, quête

**Bilan de mission (Officine)**:
L'écran de fin d'une mission : objectif atteint ou non, ce que les choix ont produit en euros par rapport à la même officine laissée « sans rien changer », et la règle à retenir. À ne pas confondre avec le bilan comptable (Livres).

**Libellé simple et terme exact (Officine)**:
Sur les écrans, un chiffre porte d'abord un libellé en mots simples, puis le terme du métier en petit : « Ce que tu as vendu » (chiffre d'affaires), « Ce que tu gagnes sur les ventes » (marge brute globale), « Ce qui reste après les charges courantes » (excédent brut d'exploitation), « Ce que tu as en banque » (trésorerie), « Ton stock d'avance » (couverture du stock), « Les demandes servies tout de suite » (taux de service), « Ce que les labos te remisent » (remise sur les génériques). Paires dans `src/lib/officine/pedagogie/enClair.ts`.

**Stock visé**:
Stock que l'on veut garder, en jours d'achats ; le stock réel le rejoint semaine après semaine.
_Avoid_: Jours de stock cibles

**Promesse (engagement de volume)**:
Part des génériques que l'on promet d'acheter en direct à un laboratoire contre une meilleure remise, vérifiée au bilan annuel.

**Tarif forfaitaire de responsabilité (TFR)**:
Prix de référence fixé pour un groupe de médicaments équivalents (un princeps et ses génériques) : l'Assurance maladie rembourse sur cette base et le surplus éventuel reste à la charge du patient.

**Marge dégressive lissée (MDL)**:
Barème réglementé de la marge de l'officine sur chaque boîte remboursable, appliqué par tranche du prix fabricant HT. Les médicaments chers rapportent un taux plus faible.

**Honoraires de dispensation**:
Rémunération fixe de l'acte de dispensation (par boîte et par ordonnance), indépendante du prix du médicament : elle stabilise la marge.

**Rémunération sur objectifs de santé publique (ROSP)**:
Prime annuelle de l'Assurance maladie quand l'officine atteint les objectifs de la convention. Expliquée dans le glossaire du jeu, mais non simulée en v1.

**Marge brute globale (MBG)**:
Marge commerciale (ventes de marchandises moins leur coût d'achat) plus les honoraires de dispensation et les autres prestations : la richesse créée avant les charges.

**Excédent brut d'exploitation (EBE)**:
Ce qui reste de la marge brute globale après charges externes, impôts et taxes, personnel et cotisations du titulaire, avant rémunération du titulaire, amortissements et intérêts.

**Capacité d'autofinancement (CAF)**:
Argent réellement dégagé par l'activité : le résultat net plus les amortissements, qui sont une charge sans sortie d'argent.

**Besoin en fonds de roulement (BFR)**:
Argent immobilisé par le cycle d'exploitation : stock plus créances (tiers payant) moins dettes fournisseurs.

**Fonds de roulement**:
Ressources stables moins emplois stables : ce qui reste pour financer le cycle d'exploitation.

**Tiers payant**:
Le patient n'avance pas l'argent : l'officine facture l'Assurance maladie et la complémentaire, qui paient avec un délai.

**Grossiste-répartiteur**:
Intermédiaire qui stocke les médicaments de tous les laboratoires et livre l'officine plusieurs fois par jour, à marge réglementée.

**Achat direct**:
Commande passée directement au laboratoire plutôt qu'au grossiste-répartiteur : meilleures remises, mais plus de commandes à gérer.

**Remise sur les génériques**:
Réduction du laboratoire sur le prix fabricant HT des génériques, négociée puis déduite du coût d'achat (compte « remises obtenues »).

**Plafond de remise**:
Limite légale de la remise d'un laboratoire ou d'un grossiste, en part du prix fabricant HT, par année civile et par ligne de produits.

**Taux de service**:
Part de la demande servie tout de suite grâce au stock ; un produit manquant est une vente perdue.

**Rotation et jours de stock**:
Les jours de stock disent combien de jours de ventes (au prix d'achat) le stock représente ; la rotation est le nombre de renouvellements par an.

**Démarque**:
Perte de valeur du stock sans vente (péremption, casse, vol, erreurs), constatée à l'inventaire.

**Impôt sur les sociétés (IS)**:
Impôt sur le bénéfice d'une officine exploitée en société, calculé à la clôture de l'exercice.

**Niveau de confiance (A, B, C, N)**:
Fiabilité d'une règle chiffrée du module Officine : A source officielle lue directement, B source sectorielle fiable ou source officielle seulement citée par un tiers, C blog ou chiffre isolé à recouper, N non sourcé (connaissance générale ou hypothèse de modélisation, à faire relire).
_Avoid_: Score de fiabilité

## Vocabulaire des actions

Charte des libellés visibles (boutons, aria-labels, toasts, messages). Un verbe par geste, partout.

**Ajouter**:
Créer un élément. Boutons d'entrée « Ajouter un/une X » (sous-titre : une courte description) et bouton de validation d'un formulaire de création « Ajouter ». Le titre du formulaire reste « Nouveau/Nouvelle X ». « Créer » n'apparaît plus dans un libellé de création.
_Avoid_: Créer, Nouveau X (comme bouton d'entrée), « + X »

**Enregistrer**:
Valider la modification d'un élément existant (même bouton que « Ajouter » dans un formulaire commun à la création et à la modification : « Ajouter » en création, « Enregistrer » en modification).
_Avoid_: Valider, Sauvegarder

**Modifier**:
Ouvrir un élément existant pour le changer : bouton d'entrée en modification (« Modifier la recette », « Modifier » sur une ligne d'ingrédient ou d'étape), puis « Enregistrer » pour valider. Un seul verbe pour ce geste, partout.
_Avoid_: Éditer, Renommer (pour ouvrir un formulaire qui change plus que le nom)

**Archiver (une habitude)**:
Retirer une habitude d'Aujourd'hui sans effacer son historique : elle reste en base (`actif = false`, avec sa date d'archivage) et se retrouve en lecture seule dans Habitudes › Archives. Même patron différé que « Supprimer » : elle disparaît tout de suite, un toast « Annuler » reste 6 secondes, l'archivage part ensuite.
_Avoid_: Supprimer (pour une habitude : rien n'est détruit)

**Supprimer**:
Détruire un élément. Toujours écrit en entier, jamais « Suppr. ». Un seul patron : l'élément disparaît tout de suite, un toast « X supprimé · Annuler » reste 6 secondes, et l'appel serveur ne part qu'à la fin de ce délai (annuler ne fait aucun appel réseau ; quitter l'écran n'empêche pas la suppression, fermer l'app avant la fin la fait renoncer et l'élément réapparaît). Aucune boîte de confirmation pour supprimer : elles sont réservées aux pertes de brouillon (« Quitter sans enregistrer », « Vider le brouillon »). Exception : Courses supprime tout de suite côté serveur et restaure par réinsertion si on touche « Annuler » (patron d'origine de `supprimerAvecAnnulation`).
_Avoid_: Suppr., Effacer (réservé à « Effacer la feuille » du Journal, qui vide les traits sans supprimer la page), Vider

**Retirer**:
Détacher sans détruire : retirer un exercice d'une séance ou d'une routine, un repas d'un menu, un item d'une liste de saisie.
_Avoid_: Supprimer pour ces cas

**Annuler**:
Revenir en arrière sur une action qui vient d'être faite (toast « Annuler ») ou fermer un formulaire sans rien enregistrer.
_Avoid_: Fermer (réservé aux feuilles qui n'annulent rien, ex. la carte d'ajout d'articles de Courses)

**Journal**:
Le module d'écriture manuscrite (`/journal`, entrée du menu Plus) : une page par jour, écrite au stylet. « Feuille du soir » n'existe plus comme nom d'écran : c'est la page du jour du Journal. Le calendrier du Journal se nomme « Calendrier » ; le rappel du soir se nomme « Rappel du soir pour le Journal ».
_Avoid_: Feuille du soir, Relire, Vider ma tête, « journal » pour le suivi alimentaire

**Texte du jour**:
Le texte de la page du Journal d'un jour, séparé de la feuille manuscrite : on l'alimente en ajoutant une transcription (« Ajouter au texte du jour ») ou une note tapée au clavier. Il se relit et se corrige dans « Voir le texte » (les corrections sont enregistrées à la fermeture) et survit à « Effacer la feuille ». Dans le code, le Journal s'appelle encore « vidage » (noms de tables, de fichiers et d'actions).
_Avoid_: transcription (pour le texte déjà enregistré ; une transcription est la proposition de Gemini avant d'être ajoutée), « Valider » (pour l'ajouter)

**Carnet**:
Le suivi alimentaire de Nutrition (`/nutrition/journal`) : repas du jour, kcal et macros. Nom complet « Carnet alimentaire » (titre d'écran), forme courte « Carnet » (onglet de Nutrition, messages, réglages). Le rappel s'appelle « Rappel de saisie des repas ».
_Avoid_: Journal (réservé au module d'écriture), journal alimentaire

**Wishlist**:
Le module des articles que Vincent aimerait acheter (`/wishlist`, entrée du menu Plus) : un nom, un prix estimé et une photo facultatifs. Un article acheté est supprimé, il n'y a pas d'historique. Distincte de Courses (la liste d'épicerie). Un article porte des **étiquettes** libres (« Maison », « Tech ») ; avec l'étiquette « Cadeaux », il porte aussi un **destinataire** (« Pour Anouk »).
_Avoid_: Liste d'envies, À acheter, Souhaits

**Carnet d'adresses**:
Le module des contacts utiles (`/carnet-adresses`, entrée du menu Plus) : médecin, dentiste, artisans… Chaque fiche porte un nom, un **rôle** libre (« Dentiste »), un téléphone, un e-mail, une adresse, une ville et une note. Toujours écrit en entier : « Carnet » seul désigne le suivi alimentaire de Nutrition. Une phrase libre peut pré-remplir une fiche (une Suggestion : rien n'est écrit avant « Ajouter »).
_Avoid_: Carnet (seul), Contacts, Répertoire

**Revue**:
L'écran « Revue de la semaine » (`/revue`) : le point hebdomadaire (tâches terminées, retards à replanifier, 7 prochains jours, santé de la semaine). Rappel : « Rappel de la revue hebdomadaire ».
_Avoid_: Bilan (pour désigner la Revue)

**En retard**:
Une tâche non faite dont l'échéance est passée. Un seul mot partout : l'onglet « En retard » de Tâches, la section « En retard » d'Aujourd'hui, « 2. Retards à replanifier » de la Revue.
_Avoid_: « Retard » seul pour l'onglet

**Tâche terminée / Tâche éphémère**:
« Terminée » est une tâche cochée ; elle est rangée dans « Tâches terminées » (Tâches et Agenda), où on peut la rouvrir. Une tâche **éphémère** (anciennement « Tâche du jour ») est supprimée automatiquement à la fin de la journée si elle n'est pas cochée ; la case du formulaire et la pastille de la carte la nomment ainsi.
_Avoid_: archivée (pour une tâche cochée), « Tâche du jour » (a trois sens dans l'app)

**Reporter / Replanifier**:
« Reporter » est le geste manuel : décaler l'échéance d'une ou plusieurs tâches à Aujourd'hui, Demain ou Lundi, avec « Annuler ». « Replanifier » est le geste de l'assistant IA de la Revue (« Replanifier les retards ») : il propose de nouvelles dates, que Vincent coche avant de les appliquer ensemble.
_Avoid_: « Reporter » pour l'IA, « Replanifier » pour le report manuel

**Assistant IA (Revue)**:
Le menu unique de la Revue (« Assistant IA ») qui regroupe quatre actions : analyser la semaine, résumer les 7 derniers jours, résumer les 7 prochains jours, replanifier les retards. Les résumés et l'analyse sont en lecture seule.
_Avoid_: « Bilan en mots » (le mot Bilan est réservé à Nutrition)

**Bilan**:
L'onglet Nutrition › Bilan : réussite des jours sur 7 et 30 jours. Deux mesures distinctes, nommées précisément : « sous la limite kcal » (kcal seuls, dans la synthèse de la semaine) et « cibles kcal et protéines atteintes » (kcal et protéines, dans le bilan par jour).
_Avoid_: « dans la limite », « dans les clous » (ambigus entre les deux mesures)

**Pesée**:
Le relevé du poids et du tour de taille, saisi depuis Aujourd'hui et affiché dans le Bilan.
_Avoid_: Relevé (sauf dans « pas de relevé »)

**À prendre / Pris**:
Les deux états d'un article de Courses : « à prendre » (pas encore dans le chariot) et « pris » (coché, rangé dans « Articles pris »). « Supprimer les articles pris » vide cette section.
_Avoid_: coché, archivé, actif (dans les textes visibles)

**Vrac**:
L'état des documents pas encore rangés (`en_vrac`), avec son onglet « Vrac » dans Documents. Les documents partagés depuis Android y arrivent. Ce n'est pas un dossier : on en sort en choisissant une catégorie, et « Remettre en vrac » les y replace.
_Avoid_: dossier, boîte de réception

**Catégorie (de document)**:
Le rangement d'un document, gérable depuis l'icône « Gérer les catégories » de Documents. Dans le formulaire d'un document, « Sans catégorie » est le choix vide.
_Avoid_: dossier, étiquette (les deux ont été retirés)

**Trier / Ordre**:
« Trier » classe le vrac avec l'IA : le résultat est une Suggestion, appliquée ou rejetée par Vincent. « Ordre » est le sélecteur d'ordre d'affichage de la liste des documents (récent, nom A→Z, catégorie A→Z).
_Avoid_: « Trier » pour le sélecteur d'ordre

**Réorganiser**:
La refonte proposée par l'IA des catégories de Documents ou des collections de Collection : un aperçu, puis « Appliquer ». Rien n'est écrit avant.

**Collection / élément**:
Une collection regroupe des éléments ; un élément est une photo ou un lien vidéo. Le nombre affiché sur une tuile est un nombre d'éléments.
_Avoid_: classeur, album ; « photos » pour désigner tout le contenu d'une collection

