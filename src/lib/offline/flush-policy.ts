// Politique de décision de `flushQueue` (src/lib/offline/queue.ts), extraite
// en fonctions pures pour rester testable sans Dexie ni Server Actions — voir
// reports/2026-09-19-audit-module-courses.md (constats #13, #14, #15) pour le
// diagnostic complet. `flushQueue` se contente d'appliquer ces décisions.

import { estIdTemporaire } from "@/lib/courses/compute";

export type ActionEnAttente = {
  module: string;
  action_name: string;
  payload: unknown[];
  tentatives?: number;
  /** ISO : premier échec non réseau de cette action (voir DELAI_MIN_ABANDON_MS). */
  premier_echec_le?: string;
};

/** Nombre d'échecs non réseau consécutifs avant qu'une action ne soit
 * abandonnée (retirée de la file) plutôt que retentée indéfiniment.
 * En dessous, on préfère arrêter le flush (préserver l'ordre de rejeu)
 * plutôt que de perdre une action qui pourrait n'être qu'un incident
 * serveur passager — le message d'une Server Action est masqué en
 * production (voir node_modules/next/dist/docs/.../error.md, "Errors
 * forwarded from Server Components show a generic message with an
 * identifier"), donc son texte ne permet pas de distinguer une erreur
 * permanente d'un incident transitoire. */
const SEUIL_ABANDON_TENTATIVES = 3;

/** Durée minimale écoulée depuis le premier échec non réseau avant d'abandonner.
 * Les rejeux automatiques s'enchaînent à 5 s, 20 s et 60 s : sans ce délai,
 * trois échecs suffisaient pour détruire une saisie en attente lors d'une panne
 * serveur de moins de deux minutes. Une journée (et non dix minutes) : une panne
 * de la base ou de l'hébergeur dure couramment plus d'une heure, et une action
 * en échec ne bloque plus que son propre module (voir `rejouerFile`). */
const DELAI_MIN_ABANDON_MS = 24 * 3_600_000;

export type DecisionAvantExecution = { type: "purger_immediat" } | { type: "executer" };

/** Une action `courses` ciblant un id `temp-...` (article créé hors ligne,
 * jamais confirmé par le serveur) ne peut jamais réussir : `courses_items.id`
 * est une colonne `uuid`, `.eq("id", "temp-...")` échoue systématiquement
 * (`22P02: invalid input syntax for type uuid`, vérifié en base). Court-
 * circuite l'appel réseau pour purger l'action tout de suite plutôt que
 * d'attendre `SEUIL_ABANDON_TENTATIVES` tentatives inutiles — c'est ce qui
 * débloque dès le premier flush une file déjà coincée par ce scénario.
 * `updateCourseItem` (renommage, lot B) est concerné au même titre que
 * `toggleCourseItem`/`deleteCourseItem` : son premier argument est aussi un
 * id ciblé par `.eq("id", ...)` — en pratique ce cas ne devrait jamais se
 * produire (le renommage est bloqué côté UI et sa `mutationFn` tant que
 * l'article reste `temp-`, voir CourseItemRow), cette purge n'est qu'une
 * défense en profondeur supplémentaire côté file. */
export function decisionAvantExecution(action: ActionEnAttente): DecisionAvantExecution {
  const ciblesTemporaireCourses = action.module === "courses"
    && (action.action_name === "toggleCourseItem"
      || action.action_name === "deleteCourseItem"
      || action.action_name === "updateCourseItem")
    && estIdTemporaire(action.payload[0]);

  return ciblesTemporaireCourses ? { type: "purger_immediat" } : { type: "executer" };
}

/** Actions groupées `courses` dont le premier argument est une liste d'articles
 * (ids, ou objets portant un `id`) : les `temp-…` y feraient échouer le lot
 * entier (`22P02`), y compris les vrais ids. */
const ACTIONS_COURSES_GROUPEES = new Set(["deleteCourseItems", "restoreCourseItems"]);

function idDe(entree: unknown): unknown {
  return typeof entree === "object" && entree !== null ? (entree as { id?: unknown }).id : entree;
}

/** Arguments à rejouer pour `action` : pour une action groupée `courses`, la
 * liste privée de ses articles temporaires (jamais confirmés par le serveur,
 * donc rien à supprimer ni à restaurer). `null` = plus rien à faire. */
export function argumentsAExecuter(action: ActionEnAttente): unknown[] | null {
  if (action.module !== "courses" || !ACTIONS_COURSES_GROUPEES.has(action.action_name)) return action.payload;
  const [liste, ...reste] = action.payload;
  if (!Array.isArray(liste)) return action.payload;
  const gardes = liste.filter((entree) => !estIdTemporaire(idDe(entree)));
  return gardes.length === 0 ? null : [gardes, ...reste];
}

export type DecisionApresEchec =
  | { type: "reessayer_plus_tard"; tentatives: number; premier_echec_le?: string }
  | { type: "abandonner_et_continuer" };

/** Décide quoi faire après l'échec d'exécution d'une action déjà envoyée au
 * serveur. Une erreur réseau garde le comportement existant (on s'arrête,
 * on retentera au prochain flush, sans incrémenter le compteur : ce n'est
 * pas un échec de l'action elle-même). Une erreur non réseau incrémente le
 * compteur ; en dessous du seuil on s'arrête aussi (ordre de rejeu
 * préservé), au seuil on abandonne l'action et on continue avec les
 * suivantes de la même file. */
export function decisionApresEchec(
  action: ActionEnAttente,
  estErreurReseau: boolean,
  maintenant: number = Date.now()
): DecisionApresEchec {
  if (estErreurReseau) {
    return { type: "reessayer_plus_tard", tentatives: action.tentatives ?? 0, premier_echec_le: action.premier_echec_le };
  }

  const tentatives = (action.tentatives ?? 0) + 1;
  const premierEchec = action.premier_echec_le ?? new Date(maintenant).toISOString();
  const ecoule = maintenant - Date.parse(premierEchec);
  // Une capture est un texte tapé une seule fois : jamais jetée, elle reste
  // visible dans « À classer » où elle peut être supprimée à la main.
  if (action.module === "captures") return { type: "reessayer_plus_tard", tentatives, premier_echec_le: premierEchec };
  // Date illisible (NaN) : on ne détruit rien, on retentera plus tard.
  if (tentatives >= SEUIL_ABANDON_TENTATIVES && ecoule >= DELAI_MIN_ABANDON_MS) {
    return { type: "abandonner_et_continuer" };
  }
  return { type: "reessayer_plus_tard", tentatives, premier_echec_le: premierEchec };
}

/** Actions qui posent un état absolu sur une cible (premier argument) : seule
 * la dernière intention de l'utilisateur compte. Les garder toutes en file les
 * rejouerait dans l'ordre, ce qui n'est pas neutre pour une tâche récurrente
 * (cocher avance l'échéance) : coche puis décoche hors ligne devait laisser la
 * tâche intacte, pas avancée d'une occurrence. */
const ACTIONS_ETAT_ABSOLU = new Set(["taches.setTacheFait", "notes.toggleEpingle"]);

/** Ids des actions déjà en file rendues caduques par `nouvelle` (même action,
 * même cible) : à retirer avant d'ajouter `nouvelle`. */
export function idsActionsRemplacees(
  enAttente: readonly (ActionEnAttente & { id?: number })[],
  nouvelle: Pick<ActionEnAttente, "module" | "action_name" | "payload">
): number[] {
  if (!ACTIONS_ETAT_ABSOLU.has(`${nouvelle.module}.${nouvelle.action_name}`)) return [];
  return enAttente
    .filter(
      (a) =>
        a.id !== undefined &&
        a.module === nouvelle.module &&
        a.action_name === nouvelle.action_name &&
        a.payload[0] === nouvelle.payload[0]
    )
    .map((a) => a.id as number);
}

/** Cible d'une action qui pose un état (« cet article est coché », « cette
 * habitude vaut 1 tel jour ») : deux actions de même clé se remplacent. `null` :
 * action sans état absolu (ajout, suppression…). */
function cleEtat(action: Pick<ActionEnAttente, "module" | "action_name" | "payload">): string | null {
  const nom = `${action.module}.${action.action_name}`;
  switch (nom) {
    case "taches.setTacheFait":
    case "notes.toggleEpingle":
    case "notes.toggleNoteItem":
    case "courses.toggleCourseItem":
    case "courses.updateCourseItem":
      return `${nom}:${String(action.payload[0])}`;
    case "captures.creerCapture":
      return `${nom}:${String(idDe(action.payload[0]))}`;
    case "habitudes.enregistrerEntreeHabitude":
      return `${nom}:${String(action.payload[0])}:${String(action.payload[1])}`;
    default:
      return null;
  }
}

/** Ids des actions en file rendues caduques par `reussie`, une écriture directe
 * déjà acceptée par le serveur : les rejouer la remplacerait par une intention
 * plus ancienne. Une restauration d'articles annule aussi leur suppression
 * encore en attente (un lot n'est retiré que s'il est entièrement restauré). */
export function idsActionsPerimees(
  enAttente: readonly (ActionEnAttente & { id?: number })[],
  reussie: Pick<ActionEnAttente, "module" | "action_name" | "payload">
): number[] {
  const estPerimee = (() => {
    if (reussie.module === "courses" && reussie.action_name === "restoreCourseItems") {
      const liste = Array.isArray(reussie.payload[0]) ? reussie.payload[0] : [];
      const restaures = new Set(liste.map(idDe));
      return (a: ActionEnAttente) => {
        if (a.module !== "courses") return false;
        if (a.action_name === "deleteCourseItem") return restaures.has(a.payload[0]);
        if (a.action_name !== "deleteCourseItems" || !Array.isArray(a.payload[0])) return false;
        return a.payload[0].every((id) => restaures.has(id));
      };
    }
    const cle = cleEtat(reussie);
    return (a: ActionEnAttente) => cle !== null && cleEtat(a) === cle;
  })();
  return enAttente.filter((a) => a.id !== undefined && estPerimee(a)).map((a) => a.id as number);
}
