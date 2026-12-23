"use client";

import { memo, useEffect, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { enregistrerEntreeHabitude, supprimerHabitude, type HabitudeDuJour } from "@/app/actions/habitudes";
import { queryKeys } from "@/lib/query/keys";
import { restaurerElement } from "@/lib/query/rollback";
import { showErrorToast, showToast } from "@/components/toast/toast-store";
import { HabitudeForm } from "./HabitudeForm";
import { ProgressRing } from "@/components/ProgressRing";
import { card, input, listCard, metaText, nameTextComplet, pillTag, textButton } from "@/lib/ui";
import { MenuHabitude } from "./MenuHabitude";
import { useBackClose } from "@/hooks/useBackClose";
import { vibrate } from "@/lib/haptics";
import { aujourdhuiParis } from "@/lib/date/paris";
import { appliquerValeurDuJour, erreurValeurEntree, formaterValeur, TYPE_MASQUE_HABITUDE, VALEUR_MAX_ENTREE_HABITUDE } from "@/lib/habitudes/compute";
import { enqueueAction, isNetworkError } from "@/lib/offline/queue";
import { oublierActionsPerimees } from "@/lib/offline/perimees";
import { CheckIcon, FlameIcon } from "@/components/icons";

// Préfixe des mutations de coche : sert à savoir s'il en reste en vol.
const CLE_ENTREE = "habitude-entree";

function HabitudeCardBase({ habitude, date }: { habitude: HabitudeDuJour; date: string }) {
  const [editing, setEditing] = useState(false);
  const reduceMotion = useReducedMotion() ?? false;
  const valeurServeur = habitude.entreeDuJour ? String(habitude.entreeDuJour.valeur) : "";
  const [valeurInput, setValeurInput] = useState(valeurServeur);
  // Resynchronise la saisie quand le serveur change la valeur (autre appareil,
  // dashboard) ou que la date affichée change : sinon un blur ultérieur
  // réécrirait l'ancienne valeur par-dessus.
  const cleServeur = `${date}|${valeurServeur}`;
  const [cleVue, setCleVue] = useState(cleServeur);
  // Saisie que le serveur vient de refuser : le retour en arrière du cache ne
  // doit pas l'effacer du champ, la personne n'a qu'à la valider de nouveau.
  const [saisieRefusee, setSaisieRefusee] = useState<string | null>(null);
  if (cleVue !== cleServeur) {
    setCleVue(cleServeur);
    setValeurInput(saisieRefusee ?? valeurServeur);
    if (saisieRefusee !== null) setSaisieRefusee(null);
  }
  // Retour Android : ferme la modification au lieu de quitter l'écran.
  useBackClose(editing, () => setEditing(false));
  const queryClient = useQueryClient();

  // La carte et son formulaire se remplacent l'un l'autre : sans cela, le focus
  // clavier retombait sur la page à l'ouverture comme à la fermeture.
  const cadreEdition = useRef<HTMLDivElement>(null);
  const boutonMenu = useRef<HTMLButtonElement>(null);
  const etaitEnEdition = useRef(false);
  useEffect(() => {
    if (editing) cadreEdition.current?.focus();
    else if (etaitEnEdition.current) boutonMenu.current?.focus({ preventScroll: true });
    etaitEnEdition.current = editing;
  }, [editing]);

  function invalidate() {
    queryClient.invalidateQueries({ queryKey: queryKeys.habitudes(date) });
  }

  // Cocher/décocher une habitude (ou saisir sa valeur du jour) est l'action la
  // plus fréquente du module : optimiste (le ring bascule à l'instant du tap),
  // rollback silencieux + toast discret si le serveur échoue. Le streak
  // affiché reste celui d'avant le tap le temps du round-trip (recalculé
  // côté serveur, pas approximé ici) — `onSettled` réconcilie.
  const toggleMutation = useMutation({
    // Sans `always`, TanStack met la mutation en pause hors ligne et le
    // repli `enqueueAction` ci-dessous n'est jamais atteint.
    networkMode: "always",
    mutationKey: [CLE_ENTREE, date, habitude.id],
    // Une même habitude s'enregistre dans l'ordre des taps : on peut donc
    // corriger une coche sans attendre la fin de l'envoi précédent.
    scope: { id: `${CLE_ENTREE}-${habitude.id}` },
    // `enfile` : pas d'invalidation quand la coche est partie en file hors
    // ligne, sinon un refetch réussi relirait l'ancien état serveur et la coche
    // sauterait en arrière jusqu'au rejeu.
    mutationFn: async (nouvelleValeur: number): Promise<{ enfile: boolean }> => {
      try {
        await enregistrerEntreeHabitude(habitude.id, date, nouvelleValeur);
        void oublierActionsPerimees("habitudes", "enregistrerEntreeHabitude", [habitude.id, date, nouvelleValeur]);
        return { enfile: false };
      } catch (err) {
        if (!isNetworkError(err)) throw err;
        await enqueueAction("habitudes", "enregistrerEntreeHabitude", [habitude.id, date, nouvelleValeur]);
        showToast("Enregistré, sera synchronisé à la reconnexion");
        return { enfile: true };
      }
    },
    onMutate: async (nouvelleValeur) => {
      await queryClient.cancelQueries({ queryKey: queryKeys.habitudes(date) });
      const previous = queryClient.getQueryData<HabitudeDuJour[]>(queryKeys.habitudes(date));
      queryClient.setQueryData<HabitudeDuJour[]>(queryKeys.habitudes(date), (old) =>
        old?.map((h) =>
          h.id === habitude.id
            ? {
                ...appliquerValeurDuJour(h, nouvelleValeur),
                entreeDuJour: h.entreeDuJour
                  ? { ...h.entreeDuJour, valeur: nouvelleValeur }
                  : { id: "", habitude_id: h.id, date, valeur: nouvelleValeur, created_at: new Date().toISOString() },
              }
            : h
        )
      );
      return { previous };
    },
    onError: (_err, valeur, context) => {
      if (habitude.type === "quantifiee") {
        setSaisieRefusee(String(valeur));
        showErrorToast(`La valeur de « ${habitude.nom} » n'a pas pu être enregistrée. Réessaie.`);
      } else {
        showErrorToast(`« ${habitude.nom} » n'a pas pu être enregistrée. Réessaie.`);
      }
      // Un tap plus récent sur cette habitude attend son envoi : c'est lui qui
      // décide de l'affichage, pas l'échec du précédent.
      if (queryClient.isMutating({ mutationKey: [CLE_ENTREE, date, habitude.id] }) > 1) return;
      restaurerElement(queryClient, queryKeys.habitudes(date), context?.previous, habitude.id);
    },
    onSettled: (resultat) => {
      if (resultat?.enfile) return;
      // Relire pendant qu'une autre coche est en vol rendrait son ancien état :
      // elle se décochait puis se recochait. La dernière à finir relit.
      if (queryClient.isMutating({ mutationKey: [CLE_ENTREE, date] }) > 1) return;
      invalidate();
    },
  });

  if (editing) {
    return (
      <li className={card}>
        <div
          ref={cadreEdition}
          role="group"
          aria-label={`Modifier l'habitude « ${habitude.nom} »`}
          tabIndex={-1}
          className="outline-none"
        >
          <HabitudeForm
            habitude={habitude}
            onDone={(modifiee) => {
              // Les champs enregistrés s'affichent tout de suite : sans cela
              // l'ancien nom revenait le temps de la relecture.
              if (modifiee) {
                queryClient.setQueryData<HabitudeDuJour[]>(queryKeys.habitudes(date), (old) =>
                  old?.map((h) => (h.id === habitude.id ? { ...h, ...modifiee } : h))
                );
              }
              setEditing(false);
              invalidate();
            }}
          />
          <button
            type="button"
            onClick={() => setEditing(false)}
            className={`mt-2 ${textButton}`}
          >
            Annuler
          </button>
        </div>
      </li>
    );
  }

  const valeur = habitude.entreeDuJour?.valeur ?? 0;
  const fait = valeur > 0;
  const atteint = habitude.valeur_cible != null && valeur >= habitude.valeur_cible;
  const pct = habitude.type === "quantifiee" && habitude.valeur_cible ? valeur / habitude.valeur_cible : fait ? 1 : 0;
  const cochable = habitude.type !== "quantifiee";

  function enregistrer(nouvelleValeur: number) {
    vibrate();
    toggleMutation.mutate(nouvelleValeur);
  }

  function enregistrerValeur(champ: HTMLInputElement) {
    // Saisie illisible (« 1,2,3 ») : le navigateur rend une valeur vide, à ne
    // pas confondre avec un champ vidé.
    if (champ.validity.badInput) {
      showErrorToast("La valeur doit être un nombre.");
      return;
    }
    // Champ vide : rien à enregistrer (Number("") vaudrait 0 et écraserait la
    // valeur du jour). La valeur enregistrée revient, au lieu d'un champ vide
    // qui laisserait croire à une remise à zéro.
    if (valeurInput.trim() === "") {
      setValeurInput(valeurServeur);
      return;
    }
    const valeur = Number(valeurInput);
    const erreur = erreurValeurEntree(valeur);
    if (erreur) {
      showErrorToast(erreur);
      return;
    }
    // Valeur inchangée : pas d'aller-retour serveur à chaque blur.
    if (habitude.entreeDuJour && habitude.entreeDuJour.valeur === valeur) return;
    enregistrer(valeur);
  }

  // Suppression différée : l'habitude disparaît tout de suite, « Annuler » la
  // ramène pendant le délai du toast, la Server Action ne part qu'ensuite.
  function supprimer() {
    supprimerAvecAnnulation({
      texte: `Habitude « ${habitude.nom} » archivée`,
      ariaLabel: `Annuler l'archivage de l'habitude « ${habitude.nom} »`,
      masque: { type: TYPE_MASQUE_HABITUDE, id: habitude.id },
      supprimer: async () => {
        try {
          await supprimerHabitude(habitude.id);
        } catch (err) {
          if (!isNetworkError(err)) throw err;
          await enqueueAction("habitudes", "supprimerHabitude", [habitude.id, aujourdhuiParis()]);
          showToast("Enregistré, sera synchronisé à la reconnexion");
        }
      },
      erreur: `Impossible d'archiver « ${habitude.nom} ». Réessaie.`,
      onSupprime: () => {
        invalidate();
        void queryClient.invalidateQueries({ queryKey: queryKeys.habitudesArchivees });
      },
    });
  }

  return (
    <motion.li
      layout={!reduceMotion}
      initial={reduceMotion ? { opacity: 1 } : { opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      exit={reduceMotion ? { opacity: 1 } : { opacity: 0, y: -8 }}
      transition={reduceMotion ? { duration: 0 } : { duration: 0.18 }}
      // Carte qui porte ses propres commandes (coche, menu « … », champ) :
      // retour en teinte plutôt qu'en échelle, pour que presser le menu ne
      // fasse pas trembler toute la carte (DESIGN.md, Cards).
      // Menu ouvert : la carte passe devant la suivante. `active:scale` crée un
      // contexte d'empilement à l'appui, et le « … » de la carte du dessous
      // recouvrait alors les choix du menu.
      className={`${listCard} active:scale-100! has-[[role=menu]]:relative has-[[role=menu]]:z-20`}
    >
      <div className="flex items-start gap-3">
        <ProgressRing
          size={34}
          strokeWidth={4}
          pct={pct}
          color="var(--accent-habitudes)"
          trackColor={habitude.type === "quantifiee" ? undefined : "var(--control-border)"}
        >
          {/* Quantifiée : l'icône vit dans l'anneau comme pour les autres
              types (et sur la tuile d'Aujourd'hui), pour que tous les noms
              partent du même bord. */}
          {habitude.type === "quantifiee" && habitude.icone && (
            <span aria-hidden="true" className="text-small leading-none">
              {habitude.icone}
            </span>
          )}
          {habitude.type !== "quantifiee" && (
            <button
              type="button"
              onClick={() => enregistrer(fait ? 0 : 1)}
              aria-label={habitude.nom}
              aria-pressed={fait}
              className="relative flex h-full w-full items-center justify-center after:absolute after:-inset-[5px] rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
            >
              {fait ? (
                <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">
                  <path d="M1 6l3.2 3.2L11 2" stroke="var(--accent-habitudes)" strokeWidth="2" fill="none" strokeLinecap="round" strokeLinejoin="round" />
                </svg>
              ) : (
                habitude.icone ? (
                  <span className="text-small">{habitude.icone}</span>
                ) : (
                  <span className="text-ink-3">
                    <CheckIcon size={12} />
                  </span>
                )
              )}
            </button>
          )}
        </ProgressRing>
        <div className="flex min-w-0 flex-1 flex-col gap-1.5">
          <div className="flex min-w-0 flex-wrap items-start justify-between gap-x-2 gap-y-1">
            {/* flex-1 : la pastille de série se range contre le menu « … »
                au lieu de flotter au milieu de la ligne. */}
            {/* Seuls l'anneau et le titre cochent : un tap perdu en défilant sur
                le reste de la carte ne doit pas fausser la série. Le titre est
                un raccourci tactile ; la commande clavier / lecteur d'écran
                reste le bouton de l'anneau. */}
            <p
              data-testid="habitude-titre"
              onClick={cochable ? () => enregistrer(fait ? 0 : 1) : undefined}
              // py-[5px] : première ligne centrée sur l'anneau et le menu, qui
              // restent en haut quand le nom passe à la ligne.
              className={`min-w-[8ch] flex-1 py-[5px] ${nameTextComplet} ${cochable ? "cursor-pointer" : ""}`}
            >
              {habitude.nom}
            </p>
            {/* Série et menu restent groupés : en texte agrandi, le groupe passe
                sous le titre au lieu de l'écraser colonne par colonne. */}
            <div className="ml-auto flex shrink-0 items-center gap-2">
              {habitude.streak > 0 && (habitude.type === "streak" || habitude.frequence_hebdo != null) && (
                <span className={`${pillTag} inline-flex items-center gap-1 tabular-nums`}>
                  <FlameIcon size={12} />
                  <span className="sr-only">Série : </span>
                  {habitude.streak}
                  {habitude.frequence_hebdo != null ? " sem." : " j"}
                </span>
              )}
              <MenuHabitude
                nom={habitude.nom}
                refDeclencheur={boutonMenu}
                onModifier={() => setEditing(true)}
                onArchiver={supprimer}
              />
            </div>
          </div>

          {habitude.frequence_hebdo != null && (
            <p className={`${metaText} tabular-nums`}>
              {habitude.faitsCetteSemaine} / {habitude.frequence_hebdo} cette semaine
            </p>
          )}

          {habitude.type === "quantifiee" && (
            <div className="flex flex-wrap items-center gap-2">
              <input
                type="number"
                inputMode="decimal"
                min="0"
                max={VALEUR_MAX_ENTREE_HABITUDE}
                step="any"
                aria-label={`Valeur de ${habitude.nom}`}
                value={valeurInput}
                onChange={(e) => setValeurInput(e.target.value)}
                onBlur={(e) => enregistrerValeur(e.currentTarget)}
                onKeyDown={(e) => {
                  if (e.key === "Enter") e.currentTarget.blur();
                }}
                enterKeyHint="done"
                placeholder="0"
                disabled={toggleMutation.isPending}
                className={`${input} w-24 max-w-full`}
              />
              <span className={metaText}>
                {habitude.unite}
                {habitude.valeur_cible != null && ` / ${formaterValeur(habitude.valeur_cible)}`}
              </span>
              {atteint && (
                <span className={`${metaText} inline-flex items-center gap-1`}>
                  <CheckIcon size={12} />
                  objectif atteint
                </span>
              )}
            </div>
          )}
        </div>
      </div>
    </motion.li>
  );
}

export const HabitudeCard = memo(HabitudeCardBase);
