import type { QueryClient } from "@tanstack/react-query";
import { getCoursesItems, type CourseItemARestaurer } from "@/app/actions/courses";
import type { ActionEnAttente } from "@/lib/offline/flush-policy";
import { queryKeys } from "@/lib/query/keys";
import type { Tables } from "@/lib/supabase/types";
import { planifierAjoutCourses, trierCommeServeur } from "./compute";

type Article = Tables<"courses_items">;
export type ActionCoursesEnAttente = ActionEnAttente & { id?: number; created_at: string };

/** Rejoue sur `items` (lus au serveur) les gestes encore en file d'écriture,
 * dans l'ordre de la file. Sans cela, une relecture qui aboutit avant l'envoi
 * de la file (réseau faible en magasin) effaçait de l'écran un ajout, un
 * renommage ou une suppression déjà « enregistrés », jusqu'au rejeu.
 * Renvoie `items` tel quel (même référence) quand rien ne change. */
export function appliquerActionsEnAttente(items: Article[], actions: readonly ActionCoursesEnAttente[]): Article[] {
  let resultat = items;
  const modifier = (id: unknown, champs: Partial<Article>) => {
    const change = resultat.some(
      (i) => i.id === id && Object.entries(champs).some(([cle, valeur]) => i[cle as keyof Article] !== valeur)
    );
    if (change) resultat = resultat.map((i) => (i.id === id ? { ...i, ...champs } : i));
  };
  const retirer = (ids: ReadonlySet<unknown>) => {
    if (resultat.some((i) => ids.has(i.id))) resultat = resultat.filter((i) => !ids.has(i.id));
  };

  for (const action of actions) {
    if (action.module !== "courses") continue;
    const [premier, second] = action.payload;
    switch (action.action_name) {
      case "toggleCourseItem":
        modifier(premier, { coche: second === true });
        break;
      case "updateCourseItem":
        if (typeof second === "string") modifier(premier, { libelle: second });
        break;
      case "deleteCourseItem":
        retirer(new Set([premier]));
        break;
      case "deleteCourseItems":
        if (Array.isArray(premier)) retirer(new Set(premier));
        break;
      case "restoreCourseItems": {
        if (!Array.isArray(premier)) break;
        const presents = new Set(resultat.map((i) => i.id));
        const absents = (premier as CourseItemARestaurer[]).filter((i) => !presents.has(i.id));
        if (absents.length > 0) {
          resultat = [...resultat, ...absents.map((i) => ({ ...i, updated_at: action.created_at }))];
        }
        break;
      }
      case "createCourseItem":
      case "ajouterArticlesCourses": {
        const libelles = (Array.isArray(premier) ? premier : [premier]).filter((l) => typeof l === "string");
        // Même décision que le serveur au rejeu. Un ajout déjà affiché (ligne
        // optimiste) ressort en « déjà présent » : rien n'est doublé.
        const plan = planifierAjoutCourses(libelles, [...resultat].sort(trierCommeServeur));
        for (const { id } of plan.aReactiver) {
          modifier(id, { coche: false, termine_le: null, created_at: action.created_at });
        }
        if (plan.aCreer.length > 0) {
          const debut = Date.parse(action.created_at) || 0;
          resultat = [
            ...resultat,
            ...plan.aCreer.map((libelle, index) => {
              const horodatage = new Date(debut + index).toISOString();
              return {
                // Id temporaire stable d'une relecture à l'autre (voir estIdTemporaire).
                id: `temp-file-${action.id ?? action.created_at}-${index}`,
                libelle,
                coche: false,
                termine_le: null,
                created_at: horodatage,
                updated_at: horodatage,
              };
            }),
          ];
        }
        break;
      }
    }
  }
  return resultat === items ? items : [...resultat].sort(trierCommeServeur);
}

async function lireActionsEnAttente(): Promise<ActionCoursesEnAttente[]> {
  try {
    const { db } = await import("@/lib/offline/db");
    const actions = await db.pending_actions.orderBy("id").toArray();
    return actions.filter((a) => a.module === "courses");
  } catch {
    // Base locale indisponible : il n'y a alors pas de file non plus.
    return [];
  }
}

/** Lecture de la liste côté client : l'état du serveur, plus les gestes encore en file. */
export async function lireCourses(): Promise<Article[]> {
  const items = await getCoursesItems();
  // File lue APRÈS le serveur : une action rejouée entre les deux est suivie
  // d'une invalidation (voir useOnlineSync), l'écran se recale aussitôt.
  return appliquerActionsEnAttente(items, await lireActionsEnAttente());
}

/** Même recalage pour les données arrivées par le rendu serveur (ouverture de
 * l'écran, retour au premier plan), qui ignorent la file du téléphone. */
export async function reappliquerActionsEnAttente(queryClient: QueryClient): Promise<void> {
  const actions = await lireActionsEnAttente();
  if (actions.length === 0) return;
  // Un geste en cours d'envoi est plus récent que la file, et se termine par une relecture.
  if (queryClient.isMutating({ mutationKey: ["courses"] }) > 0) return;
  const etat = queryClient.getQueryState<Article[]>(queryKeys.courses);
  if (!etat?.data) return;
  const items = appliquerActionsEnAttente(etat.data, actions);
  // `updatedAt` conservé : ce recalage ne rend pas la lecture serveur plus fraîche.
  if (items !== etat.data) queryClient.setQueryData(queryKeys.courses, items, { updatedAt: etat.dataUpdatedAt });
}
