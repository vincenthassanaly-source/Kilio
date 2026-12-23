"use client";

import { memo, useEffect, useId, useRef, useState } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { deleteCourseItem, toggleCourseItem, updateCourseItem } from "@/app/actions/courses";
import { queryKeys } from "@/lib/query/keys";
import { restaurerElement } from "@/lib/query/rollback";
import { dismissToast, showActionToast, showToast } from "@/components/toast/toast-store";
import type { Tables } from "@/lib/supabase/types";
import { listCard, nameTextComplet } from "@/lib/ui";
import { CheckToggle } from "@/components/CheckToggle";
import { vibrate } from "@/lib/haptics";
import { estPannePassagere } from "@/lib/network";
import { enqueueAction } from "@/lib/offline/queue";
import { oublierActionsPerimees } from "@/lib/offline/perimees";
import { estIdTemporaire, LONGUEUR_MAX_LIBELLE_COURSE } from "@/lib/courses/compute";
import { annulerCocheCourse, restaurerArticlesCourses } from "./undo";
import { useAppuiLong } from "./useAppuiLong";
import { EASE_OUT } from "./motion";

// Toast « … pris · Annuler » affiché en dernier, toutes lignes confondues.
let dernierToastCoche: number | null = null;

// En ligne, un ajout est confirmé en moins d'une seconde : afficher la mention
// tout de suite la faisait clignoter (et la ligne changer de hauteur) à chaque
// ajout. Elle n'apparaît que si l'attente dure.
const DELAI_MENTION_ATTENTE_MS = 2000;

function MentionEnAttente() {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const minuteur = window.setTimeout(() => setVisible(true), DELAI_MENTION_ATTENTE_MS);
    return () => window.clearTimeout(minuteur);
  }, []);
  return visible ? <span className="text-caption text-ink-2">En attente de synchro</span> : null;
}

// Extrait de CoursesList pour être réutilisé tel quel par
// ArchivedCoursesSection (mêmes mutations optimistes toggle/suppression pour
// les articles archivés), sans import circulaire entre les deux fichiers.
function CourseItemRowBase({
  item,
  plat = false,
  groupe = false,
}: {
  item: Tables<"courses_items">;
  plat?: boolean;
  /** Ligne d'un rayon : pas de carte propre, la carte du rayon la porte et
   * un filet `line` sépare les lignes (voir CoursesList). */
  groupe?: boolean;
}) {
  const queryClient = useQueryClient();
  // Article créé hors ligne, encore affiché avec son id optimiste
  // `temp-<uuid>` tant que la création n'a pas été confirmée par le serveur
  // (voir AddCourseForm.onMutate) : cocher/supprimer/renommer ne peut jamais
  // aboutir pour cet id (colonne uuid en base) et mettrait en file une action
  // irrécupérable — voir reports/2026-09-19-audit-module-courses.md #13/#15.
  const enAttenteDeCreation = estIdTemporaire(item.id);

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: queryKeys.courses });
  }

  // Cocher un article est l'action la plus fréquente du module : optimiste,
  // rollback silencieux + toast discret si le serveur échoue.
  // `networkMode: "always"` (ici et sur delete/update ci-dessous) : par
  // défaut, TanStack Query met une mutation en pause tant qu'il se croit
  // hors ligne (onMutate s'exécute, mutationFn jamais) — le repli Dexie
  // n'était alors jamais atteint. Ici mutationFn doit s'exécuter : hors
  // ligne, l'appel échoue en erreur réseau et l'action est mise en file
  // (enqueueAction), rejouée au retour du réseau par useOnlineSync (même
  // motif que TaskCard, src/app/(app)/taches/TasksList.tsx).
  const toggleMutation = useMutation({
    mutationKey: ["courses", "toggle"],
    networkMode: "always",
    // `enfile` : la coche est partie en file hors ligne au lieu du serveur. Dans
    // ce cas on n'invalide pas la liste : un refetch réussi relirait l'ancien
    // état serveur et la coche sauterait en arrière jusqu'au rejeu (même garde
    // que TaskCard, taches/TasksList.tsx).
    mutationFn: async (): Promise<{ enfile: boolean }> => {
      vibrate();
      try {
        await toggleCourseItem(item.id, !item.coche);
        void oublierActionsPerimees("courses", "toggleCourseItem", [item.id, !item.coche]);
        return { enfile: false };
      } catch (err) {
        if (!estPannePassagere(err)) throw err;
        // Défense en profondeur : le bouton est déjà désactivé tant que
        // `enAttenteDeCreation` est vrai (ci-dessous), donc ce chemin ne
        // devrait jamais s'exécuter en usage normal. On ne met jamais en
        // file une action ciblant un id temporaire (elle échouerait de toute
        // façon au rejeu, cf. flush-policy.ts) : on relance, ce qui déclenche
        // le rollback + toast d'erreur habituels de `onError`.
        if (enAttenteDeCreation) throw err;
        await enqueueAction("courses", "toggleCourseItem", [item.id, !item.coche]);
        showToast("Enregistré, sera synchronisé à la reconnexion");
        return { enfile: true };
      }
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: queryKeys.courses });
      const previous = queryClient.getQueryData<Tables<"courses_items">[]>(queryKeys.courses);
      queryClient.setQueryData<Tables<"courses_items">[]>(queryKeys.courses, (old) =>
        old?.map((i) => (i.id === item.id ? { ...i, coche: !i.coche } : i))
      );
      // L'article coché part tout de suite dans « Articles pris » (repliée) :
      // le toast « Annuler » est le filet d'un tap raté, affiché dès le geste.
      // `annulerCocheCourse` est autonome : la ligne aura déjà été démontée.
      // Un seul toast de coche à la fois : en cochant une liste d'affilée, ils
      // s'empilaient par-dessus les lignes et leurs « Annuler » recevaient les
      // taps suivants. Un article plus ancien se décoche dans « Articles pris ».
      if (!item.coche && dernierToastCoche !== null) dismissToast(dernierToastCoche);
      const toastId = item.coche
        ? null
        : showActionToast(`« ${item.libelle} » pris`, {
            ariaLabel: `Annuler : remettre « ${item.libelle} » à prendre`,
            onAction: () => void annulerCocheCourse(queryClient, item.id),
          });
      if (toastId !== null) dernierToastCoche = toastId;
      return { previous, toastId };
    },
    onError: (_err, _vars, context) => {
      if (context?.toastId != null) dismissToast(context.toastId);
      restaurerElement(queryClient, queryKeys.courses, context?.previous, item.id);
      showToast("Impossible de mettre à jour l'article.");
    },
    onSettled: (resultat) => {
      if (!resultat?.enfile) invalidate();
    },
  });

  // Suppression immédiate (plus de `window.confirm`, décision actée : voir
  // reports/2026-09-19-audit-module-courses.md #7) + toast « Annuler ».
  // Le callback d'annulation (restaurerArticlesCourses) est une fonction
  // autonome qui ne dépend ni de ce composant ni de son `queryClient` local
  // au-delà de l'instance elle-même (stable) : il continue de fonctionner
  // même si CourseItemRow est démonté (l'article a disparu de la liste)
  // pendant les ~6 s d'affichage du toast — voir src/app/(app)/courses/undo.ts.
  const deleteMutation = useMutation({
    mutationKey: ["courses", "delete"],
    networkMode: "always",
    mutationFn: async () => {
      try {
        await deleteCourseItem(item.id);
      } catch (err) {
        if (!estPannePassagere(err)) throw err;
        // Voir le commentaire équivalent dans toggleMutation ci-dessus.
        if (enAttenteDeCreation) throw err;
        await enqueueAction("courses", "deleteCourseItem", [item.id]);
      }
    },
    onMutate: async () => {
      await queryClient.cancelQueries({ queryKey: queryKeys.courses });
      const previous = queryClient.getQueryData<Tables<"courses_items">[]>(queryKeys.courses);
      queryClient.setQueryData<Tables<"courses_items">[]>(queryKeys.courses, (old) =>
        old?.filter((i) => i.id !== item.id)
      );
      // Toast affiché dès le geste, comme pour la coche : la ligne disparaît
      // tout de suite, le filet « Annuler » aussi (même sur réseau lent).
      const toastId = showActionToast(`« ${item.libelle} » supprimé`, {
        ariaLabel: `Annuler la suppression de « ${item.libelle} »`,
        onAction: () =>
          restaurerArticlesCourses(queryClient, [
            {
              id: item.id,
              libelle: item.libelle,
              coche: item.coche,
              created_at: item.created_at,
              termine_le: item.termine_le,
            },
          ]),
      });
      return { previous, toastId };
    },
    onError: (_err, _vars, context) => {
      if (context?.toastId != null) dismissToast(context.toastId);
      restaurerElement(queryClient, queryKeys.courses, context?.previous, item.id);
      showToast("Impossible de supprimer l'article.");
    },
    onSettled: invalidate,
  });

  // Renommage inline : appui long sur le libellé -> <input>, Entrée/perte de focus
  // valide, Échap annule. Bloqué tant que l'article reste `temp-` (même
  // garde-fou que cocher/supprimer), avec défense en profondeur dans la
  // mutationFn (jamais de mise en file d'un id temporaire).
  const [renaming, setRenaming] = useState(false);
  const consigneId = useId();
  const [draft, setDraft] = useState(item.libelle);
  const inputRef = useRef<HTMLInputElement>(null);
  // Évite qu'Entrée (ou Échap) valide/annule une première fois, puis que le
  // `blur` déclenché par la disparition de l'<input> du DOM (React retire le
  // nœud focalisé au rendu suivant) ne déclenche une seconde validation avec
  // un `item.libelle` de cache pas encore à jour.
  const renameSettledRef = useRef(false);

  useEffect(() => {
    if (renaming) {
      inputRef.current?.focus();
      inputRef.current?.select();
    }
  }, [renaming]);

  const updateMutation = useMutation({
    mutationKey: ["courses", "update"],
    networkMode: "always",
    mutationFn: async (libelle: string) => {
      try {
        await updateCourseItem(item.id, libelle);
        void oublierActionsPerimees("courses", "updateCourseItem", [item.id, libelle]);
      } catch (err) {
        if (!estPannePassagere(err)) throw err;
        // Défense en profondeur : le tap pour renommer est déjà bloqué tant
        // que `enAttenteDeCreation` est vrai (voir handleStartRenaming), un
        // id temporaire ne doit donc jamais atteindre ce point.
        if (enAttenteDeCreation) throw err;
        await enqueueAction("courses", "updateCourseItem", [item.id, libelle]);
        showToast("Enregistré, sera synchronisé à la reconnexion");
      }
    },
    onMutate: async (libelle: string) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.courses });
      const previous = queryClient.getQueryData<Tables<"courses_items">[]>(queryKeys.courses);
      queryClient.setQueryData<Tables<"courses_items">[]>(queryKeys.courses, (old) =>
        old?.map((i) => (i.id === item.id ? { ...i, libelle } : i))
      );
      return { previous };
    },
    onError: (_err, _vars, context) => {
      restaurerElement(queryClient, queryKeys.courses, context?.previous, item.id);
      showToast("Impossible de renommer l'article.");
    },
    onSettled: invalidate,
  });

  // Renommage ouvert au clavier (F2) : le focus revient sur la coche à la fin,
  // au lieu de se perdre avec le champ qui disparaît.
  const caseRef = useRef<HTMLDivElement>(null);
  const ouvertAuClavierRef = useRef(false);
  useEffect(() => {
    if (renaming || !ouvertAuClavierRef.current) return;
    ouvertAuClavierRef.current = false;
    if (document.activeElement === document.body) caseRef.current?.querySelector("button")?.focus();
  }, [renaming]);

  function handleStartRenaming() {
    if (enAttenteDeCreation) return;
    renameSettledRef.current = false;
    setDraft(item.libelle);
    setRenaming(true);
  }

  function commitRename() {
    if (renameSettledRef.current) return;
    renameSettledRef.current = true;
    setRenaming(false);
    const trimmed = draft.trim();
    // Libellé vide ou inchangé : on annule sans appel serveur.
    if (!trimmed || trimmed === item.libelle) return;
    updateMutation.mutate(trimmed);
  }

  function cancelRename() {
    renameSettledRef.current = true;
    setRenaming(false);
  }

  // Toute la ligne coche (le libellé comme la case) ; l'appui long (ou le
  // clic droit, ou F2 au clavier) ouvre le renommage.
  const appuiLong = useAppuiLong(handleStartRenaming);

  function handleKeyDown(e: React.KeyboardEvent<HTMLInputElement>) {
    if (e.key === "Enter") {
      e.preventDefault();
      commitRename();
    } else if (e.key === "Escape") {
      e.preventDefault();
      cancelRename();
    }
  }

  return (
    <motion.li
      layout
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={{ opacity: 0, y: -8 }}
      transition={{ duration: 0.18, ease: EASE_OUT }}
      // `plat` : ligne imbriquée dans une carte (archive) — pas de seconde
      // ombre, rayon concentrique (22 - 16 = 6 px), fond de surface alternée.
      className={
        groupe
          ? "flex flex-col gap-1.5 px-3.5 py-1.5"
          : plat
            ? "flex flex-col gap-1.5 rounded-md bg-surface-alt px-3.5 py-1.5"
            : listCard
      }
      aria-busy={enAttenteDeCreation || undefined}
    >
      {/* `flex-wrap` et largeur minimale du libellé : à 320 px avec un texte à
          200 %, « Supprimer » passe dessous au lieu de réduire le nom à deux
          lettres par ligne. Sans effet aux tailles courantes. */}
      <div className="flex flex-wrap items-center gap-x-3">
        {/* Nom stable (le libellé) : `aria-pressed` annonce l'état coché. */}
        <div
          ref={caseRef}
          // `flex` : sans lui, la boîte de ligne du bouton remontait la case de
          // 3 px au-dessus du texte.
          className={`flex ${enAttenteDeCreation ? "opacity-60" : ""}`}
          onKeyDown={(e) => {
            if (e.key === "F2") {
              e.preventDefault();
              ouvertAuClavierRef.current = true;
              handleStartRenaming();
            }
          }}
        >
          <CheckToggle
            describedBy={consigneId}
            checked={item.coche}
            disabled={toggleMutation.isPending || enAttenteDeCreation}
            onToggle={() => toggleMutation.mutate()}
            color="var(--accent-courses)"
            label={item.libelle}
          />
        </div>
        <div className="flex min-w-[4.5rem] flex-1 flex-col gap-0.5">
          {renaming ? (
            <input
              ref={inputRef}
              value={draft}
              maxLength={LONGUEUR_MAX_LIBELLE_COURSE}
              onChange={(e) => setDraft(e.target.value)}
              onKeyDown={handleKeyDown}
              onBlur={commitRename}
              enterKeyHint="done"
              aria-label={`Renommer « ${item.libelle} »`}
              // 16px localement (pas via le token partagé `input` de
              // src/lib/ui.ts, en 15px) : évite le zoom automatique d'iOS
              // Safari au focus sur ce champ précis, sans changer la taille
              // de tous les autres champs de l'app.
              // `-ml-1.5` : le texte ne saute plus de 9 px vers la droite en
              // passant en renommage (3 px restants), sans coller le champ à la coche.
              className="-ml-1.5 w-[calc(100%+0.375rem)] rounded-xl border border-control-border bg-surface-alt px-2 py-1 text-base text-ink outline-none transition-colors focus:border-kcal/60 focus-visible:ring-2 focus-visible:ring-kcal"
              // Empêche la sélection de texte / le geste tactile dans ce
              // champ de remonter jusqu'à TabSwipeWrapper et d'y être
              // interprété comme un swipe de navigation entre onglets (même
              // isolation que Modal.tsx).
              onTouchStart={(e) => e.stopPropagation()}
              onTouchMove={(e) => e.stopPropagation()}
              onTouchEnd={(e) => e.stopPropagation()}
            />
          ) : (
            <button
              type="button"
              {...appuiLong}
              onClick={() => toggleMutation.mutate()}
              disabled={toggleMutation.isPending || enAttenteDeCreation}
              // Zone de tap élargie de la case, pour le doigt et la souris :
              // la case reste le seul contrôle annoncé (même nom, même état),
              // d'où aria-hidden et tabIndex -1 ici.
              aria-hidden="true"
              tabIndex={-1}
              className={`flex min-h-[44px] w-full min-w-0 select-none flex-col justify-center rounded-lg text-left [-webkit-touch-callout:none] disabled:cursor-default focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 ${enAttenteDeCreation ? "opacity-60" : ""}`}
            >
              <span className={`${nameTextComplet} ${item.coche ? "text-ink-2 line-through" : ""}`}>
                {item.libelle}
              </span>
            </button>
          )}
          {enAttenteDeCreation && <MentionEnAttente />}
          <span id={consigneId} className="sr-only">
            Appui long ou F2 pour renommer
          </span>
        </div>
        <button
          type="button"
          disabled={deleteMutation.isPending || enAttenteDeCreation}
          onClick={() => deleteMutation.mutate()}
          // Ton neutre : ce bouton est répété sur chaque ligne et la
          // suppression est annulable par le toast, donc sans cadre ni
          // rouge d'alerte (texte `ink-2`, rouge au survol). Le libellé
          // « Supprimer » reste visible (pas d'icône muette). Cible de tap
          // de 44 px de haut.
          aria-label={`Supprimer « ${item.libelle} »`}
          className="ml-auto flex min-h-11 shrink-0 items-center justify-center rounded-xl px-2.5 text-label font-medium text-ink-2 transition-[color,background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-surface-alt hover:text-alert active:scale-[0.97] disabled:opacity-60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
        >
          Supprimer
        </button>
      </div>
    </motion.li>
  );
}

export const CourseItemRow = memo(CourseItemRowBase);
