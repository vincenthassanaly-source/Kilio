# Pharmacie et Officine : critique impeccable et audit fonctionnel (2026-12-24)

⚠️ DÉGRADÉ : contexte unique (aucun outil de sous-agent). Critique et corrections faites par la même personne, sans second regard. **Rien n'a été testé sur un téléphone réel.**

Périmètre : `src/app/(app)/pharmacie`, `src/app/(app)/officine`, `src/lib/pharmacie`, `src/lib/officine`, et leurs actions serveur (`pharmacie.ts`, `huiles.ts`, `officine.ts`). Aucune migration, aucune écriture en base réelle, aucune donnée de référence médicale modifiée, aucun code partagé modifié.

Méthode : rapports précédents relus d'abord, puis lecture des gestes restants et sondes Chromium contre le faux Supabase, avant et après correction. Captures à 390 px (clair, sombre) et 320 px avec texte à 200 %. `impeccable detect` : aucun signalement avant modification, en lecture de code seule (non relancé après).

## Critique design

L'aspect a déjà été poli : rien à reprendre sur les écrans courants. Les défauts étaient dans les moments où ça se passe mal (réseau, fermeture accidentelle, réponse perdue).

| Heuristique (0-4, jugement avant correction) | Note | Motif |
|---|---|---|
| État du système | 1 | Officine grise sans fin hors ligne ; copie locale montrée sans le dire |
| Langage | 4 | clair, tutoiement constant |
| Contrôle | 2 | un tap à côté d'une fiche effaçait la saisie |
| Cohérence | 3 | faute de frappe tolérée dans deux onglets sur trois |
| Prévention des erreurs | 2 | une série de semaines pouvait être rejouée en double |
| Reconnaissance | 3 | filtres et onglets explicites |
| Efficacité | 3 | recherche rapide, mais sensible à l'écriture (β, apostrophes) |
| Sobriété | 4 | rien à retirer |
| Récupération | 1 | faux « enregistré » sur une fiche supprimée |
| Aide | 4 | Savoir, sources, niveaux de confiance |

## Corrigé

| Gravité | Constat | Preuve avant | Correction |
|---|---|---|---|
| Haute | Réseau coupé en cours d'usage : Référentiel et Huiles disent « Impossible de charger » alors que la copie locale existe | sonde | copie locale affichée, avec sa date et « Réessayer » |
| Haute | Hors ligne, Officine reste sur des blocs gris | sonde | « Pas de connexion » et « Réessayer » |
| Haute | Notion, médicament ou huile refermés d'un tap à côté ou par Retour : saisie perdue sans un mot | sonde (notion) | saisie gardée en mémoire et reprise à la réouverture, avec « Repartir de la fiche » |
| Haute | Réponse perdue après « +13 semaines » : échec annoncé, et un nouvel essai pouvait jouer 13 semaines de plus | lu dans le code | la semaine affichée est envoyée, le serveur refuse un écran en retard ; une série jouée malgré tout est annoncée comme jouée |
| Moyenne | Fiche supprimée entre-temps (chat) : « enregistrée » alors que rien n'est écrit | lu dans le code | « … n'existe plus : rien n'a été enregistré » |
| Moyenne | Révision : « Commencer » rouvrait « Séance terminée » de la fois d'avant | sonde | la séance repart avec les cartes dues |
| Moyenne | Recherche : `l'enzyme` (apostrophe droite), `bêta` / β, B₁₂, 0.5 / 0,5, « doliprane 1000 » sans résultat | lu dans le code | normalisation propre au module ; un dosage absent de la fiche ne cache plus le médicament |
| Moyenne | Officine : une relecture en échec remplaçait la partie déjà affichée par une erreur | lu dans le code | la partie reste, avec un bandeau |
| Moyenne | Échec reçu après la fermeture d'une fiche : passé inaperçu | lu dans le code | annoncé |
| Basse | Accord fournisseur dont la réponse se perd : carte non relue | lu dans le code | relue dans tous les cas |
| Basse | Huiles : aucune tolérance à une faute de frappe | lu dans le code | une faute admise si rien ne correspond exactement |
| Basse | Révision : cartes d'une notion en cours de suppression comptées dans « Encore N cartes » | lu dans le code | exclues |
| Basse | Nombre de résultats de recherche peu fiable au lecteur d'écran | lu dans le code | zone d'annonce permanente |
| Basse | Glossaire Officine : « œ » différent de « oe » | lu dans le code | normalisation partagée réutilisée |

Limites de la saisie gardée : elle disparaît au rechargement de l'app, et elle est écartée si la fiche a changé entre-temps (sinon elle écraserait la nouvelle version).

## Vérifié, rien à corriger

- Recherche du Cours et filtres des Huiles : déjà conservés au retour (anciens constats P-I4 et P-M15 caducs).
- Aucune erreur de contenu médical relevée, mais **le contenu n'a pas été relu** : ce n'était pas un audit pharmaceutique.

## À décider

1. **Filtre « Sans alerte grossesse ».** Il inclut une huile dont les précautions n'ont pas été renseignées : absence d'information et absence de risque s'y confondent (ancien P-M14). Sujet de sécurité.
2. **Réseau lent** : attendre le serveur (aujourd'hui) ou montrer tout de suite la copie locale puis l'actualiser.
3. **Coupes silencieuses** : 40 résultats, 12 tags, 20 indications. Le surplus est retiré sans le dire.
4. **Création en double** : une partie ou une huile dont la réponse se perd peut être créée deux fois au second essai. Le lever demande un identifiant créé sur le téléphone.
5. Anciennes options encore ouvertes : révision ciblée (O-1), édition hors ligne (O-6), constats Officine D7 à D10.

## Partagé, non modifié

- `public/sw.js` : ouvrir Pharmacie ou Officine à froid sans réseau tombe toujours sur « Hors connexion ». La copie locale ne sert que si l'app est déjà ouverte.
- `parentRoute` : Retour depuis un résultat de recherche du Cours mène à la matière, pas à la recherche.
- `normalizeSearch` : la recherche globale ne gère toujours ni apostrophes courbes ni lettres grecques.

## Tests

- `tsc`, eslint sur les fichiers changés, 4 006 tests unitaires et `next build --webpack` : verts.
- e2e `pharmacie.spec.ts` et specs Officine, fichiers entiers dans l'ordre, bureau et mobile : 78 réussis, 2 ignorés. Deux e2e ajoutés (saisie reprise, huiles hors ligne).
- Sondes rejouées après correction : les cinq défauts reproduits ont disparu.

## Non testé

- Téléphone réel, clavier virtuel, lecteur d'écran.
- Vraie coupure réseau : simulée par des requêtes interrompues et l'événement `offline`. Double avance de semaines et fiche supprimée : couvertes par des tests unitaires seulement.
- Le reste de la suite e2e, laissé à la CI. Build Turbopack, impossible ici.
