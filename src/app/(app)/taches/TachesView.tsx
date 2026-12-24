"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence } from "framer-motion";
import Link from "next/link";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { addDays } from "date-fns";
import { toISODate } from "@/lib/date/iso";
import { aujourdhuiISO } from "@/lib/date/recurrence";
import { getListes, getTachesAvecRelations, getTags, type TacheAvecRelations } from "@/app/actions/taches";
import { normalizeSearch } from "@/lib/normalize";
import {
  DUREE_TOAST_AVERTISSEMENT_MS,
  actualisationEchouee,
  echeanceParDefaut,
  etatListeTaches,
  filtrerParPriorite,
  trierTaches,
  type OrdreTaches,
  type Priorite,
  type VueTache,
} from "@/lib/taches/compute";
import { queryKeys } from "@/lib/query/keys";
import { msAvantMinuitParis } from "@/lib/date/paris";
import { useTachesMasquees } from "@/lib/taches/masquees";
import { SelectionBar } from "./SelectionBar";
import { TasksList } from "./TasksList";
import { ListeSelect } from "./ListeSelect";
import { ListItemSkeletonGroup } from "@/components/skeletons/ListItemSkeleton";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { errorText, ghostButton, primaryButton, textButton } from "@/lib/ui";
import { PullToRefresh } from "@/components/PullToRefresh";
import { showToast } from "@/components/toast/toast-store";
import { QuickAddFab } from "../QuickAddFab";
import { preloadAddTaskFormWhenIdle } from "./preloadAddTaskForm";
import { SegmentedControl } from "@/components/SegmentedControl";
import { Modal } from "@/components/Modal";
import { useBackClose } from "@/hooks/useBackClose";
import { ErrorInline } from "@/components/ErrorInline";

const SEARCH_ICON = (
  <svg width="17" height="17" viewBox="0 0 24 24" fill="none" stroke="var(--ink-3)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <circle cx="10.5" cy="10.5" r="6.5" />
    <path d="M20 20l-4.5-4.5" />
  </svg>
);

const CLEAR_ICON = (
  <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M6 6l12 12M18 6L6 18" />
  </svg>
);

const FILTER_ICON = (
  <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
    <path d="M4 7h9M17 7h3M4 17h3M11 17h9" />
    <circle cx="15" cy="7" r="2" />
    <circle cx="9" cy="17" r="2" />
  </svg>
);

type VueKey = VueTache;

// Durée pendant laquelle la carte d'une tâche tout juste créée reste marquée
// (l'animation CSS dure 2,6 s), une fois affichée dans la liste. Repli plus
// long si elle n'apparaît pas (filtre de vue, de liste ou recherche actif).
const DUREE_SURBRILLANCE_MS = 3000;
const DUREE_MAX_ATTENTE_CARTE_MS = 6000;

const VUES: { key: VueKey; label: string }[] = [
  // « À faire » = le retard puis aujourd'hui : l'écran ne s'ouvre jamais vide
  // quand des tâches sont dues. (« Aujourd'hui » est déjà le premier onglet de
  // la barre du bas, avec un autre sens.)
  { key: "aujourdhui", label: "À faire" },
  { key: "en_retard", label: "En retard" },
  { key: "semaine", label: "7 jours" },
  { key: "toutes", label: "Tout" },
];

// Grammaire unique des chips de filtre (liste et priorité) : pilule de 44 px,
// contour de contrôle (≥ 3:1), actif plein comme les segments.
const CHIP_FILTRE =
  "relative flex min-h-11 shrink-0 items-center whitespace-nowrap rounded-full border px-3.5 text-label font-semibold transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";
const CHIP_ACTIF = "border-kcal bg-kcal text-on-kcal";
const CHIP_INACTIF = "border-control-border bg-surface text-ink";

const ORDRES: { value: OrdreTaches; label: string }[] = [
  { value: "manuel", label: "Ordre manuel" },
  { value: "priorite", label: "Priorité" },
  { value: "echeance", label: "Échéance" },
];

const FILTRES_PRIORITE: { value: Priorite; label: string }[] = [
  { value: "haute", label: "Haute" },
  { value: "moyenne", label: "Moyenne" },
  { value: "basse", label: "Basse" },
  { value: "aucune", label: "Sans priorité" },
];

// Références stables tant que les requêtes n'ont pas répondu : un `= []` neuf à
// chaque rendu invaliderait le memo des cartes.
const LISTES_VIDES: Awaited<ReturnType<typeof getListes>> = [];
const TAGS_VIDES: Awaited<ReturnType<typeof getTags>> = [];

export function TachesView() {
  const [vue, setVue] = useState<VueKey>("aujourdhui");
  const [listeChoisie, setListeId] = useState<string>("toutes");
  const [recherche, setRecherche] = useState("");
  const champRecherche = useRef<HTMLInputElement>(null);
  // Tâche qui vient d'être créée : à faire défiler en vue et à surligner.
  const [tacheSurlignee, setTacheSurlignee] = useState<string | null>(null);
  const [ordre, setOrdre] = useState<OrdreTaches>("manuel");
  const [priorites, setPriorites] = useState<ReadonlySet<Priorite>>(() => new Set());
  // Sélection multiple : cartes cochables + barre d'actions groupées.
  const [selection, setSelection] = useState(false);
  const [filtresOuverts, setFiltresOuverts] = useState(false);
  // Feuille « Nouvelle tâche » : partagée par le « + » flottant et l'état vide.
  const [ajoutOuvert, setAjoutOuvert] = useState(false);
  const [selectionIds, setSelectionIds] = useState<ReadonlySet<string>>(() => new Set());
  const queryClient = useQueryClient();
  // Jour courant : une PWA laissée ouverte la nuit doit basculer « Aujourd'hui »
  // et « En retard » à minuit, sans attendre une autre interaction.
  const [aujourdhui, setAujourdhui] = useState(() => aujourdhuiISO());
  useEffect(() => {
    const majJour = () => setAujourdhui(aujourdhuiISO());
    const minuteur = window.setTimeout(majJour, msAvantMinuitParis() + 1000);
    const auRetour = () => {
      if (document.visibilityState === "visible") majJour();
    };
    document.addEventListener("visibilitychange", auRetour);
    return () => {
      window.clearTimeout(minuteur);
      document.removeEventListener("visibilitychange", auRetour);
    };
  }, [aujourdhui]);

  const { data: tachesEnCache, isLoading: tachesLoading, isError: tachesError, refetch: refetchTaches } = useQuery({
    queryKey: queryKeys.taches,
    queryFn: getTachesAvecRelations,
  });
  const { data: listes = LISTES_VIDES } = useQuery({ queryKey: queryKeys.listes, queryFn: getListes });
  // La liste filtrée a pu être supprimée depuis (écran « Listes & tags », autre
  // appareil) : l'écran garde son état d'une visite à l'autre, il resterait
  // sinon vide alors que le sélecteur affiche « Toutes ».
  const listeId = listes.length === 0 || listes.some((l) => l.id === listeChoisie) ? listeChoisie : "toutes";
  const { data: tags = TAGS_VIDES } = useQuery({ queryKey: queryKeys.tags, queryFn: getTags });

  // Tâches en cours de suppression (toast « Annuler » encore affiché) : écartées
  // dès ici, pour que les comptes (retard, « Voir N tâches »), les états vides et
  // « Tout sélectionner » décrivent ce que l'écran montre vraiment.
  const masquees = useTachesMasquees();
  const taches = useMemo(() => tachesEnCache?.filter((t) => !masquees.has(t.id)), [tachesEnCache, masquees]);

  // Une actualisation ratée (connexion faible, incident serveur) laisse les
  // données en cache : on garde la liste et on prévient, plutôt que de la
  // remplacer par un message d'erreur.
  const etatListe = etatListeTaches({
    isLoading: tachesLoading,
    isError: tachesError,
    aDesDonnees: taches !== undefined,
  });
  const actualisationKo = actualisationEchouee({ isError: tachesError, aDesDonnees: taches !== undefined });

  const correspondRecherche = useMemo(() => {
    const cherche = normalizeSearch(recherche.trim());
    return (tache: TacheAvecRelations) =>
      !cherche ||
      [tache.titre, tache.notes, tache.liste?.nom, ...tache.tags.map((tag) => tag.nom)].some(
        (texte) => texte && normalizeSearch(texte).includes(cherche)
      );
  }, [recherche]);

  const filtered = useMemo(() => {
    if (!taches) return [];
    const today = aujourdhui;
    const dansSeptJours = toISODate(addDays(new Date(`${today}T00:00:00`), 7));

    const visibles = taches.filter((tache) => {
      if (listeId !== "toutes" && tache.liste_id !== listeId) return false;
      if (vue === "aujourdhui") {
        const duAujourdhui = tache.echeance === today;
        const enRetard = !tache.fait && tache.echeance !== null && tache.echeance < today;
        if (!duAujourdhui && !enRetard) return false;
      }
      if (vue === "en_retard") {
        if (!tache.echeance || tache.echeance >= today || tache.fait) return false;
      }
      if (vue === "semaine") {
        if (!tache.echeance || tache.echeance < today || tache.echeance > dansSeptJours) return false;
      }
      return correspondRecherche(tache);
    });
    // « 7 jours » se lit par date : sans tri choisi, l'échéance prime sur l'ordre manuel.
    const ordreAffiche: OrdreTaches = vue === "semaine" && ordre === "manuel" ? "echeance" : ordre;
    const triees = trierTaches(filtrerParPriorite(visibles, priorites), ordreAffiche);
    // « À faire » en ordre manuel : le retard d'abord (tri stable, l'ordre
    // manuel est conservé dans chaque groupe).
    if (vue === "aujourdhui" && ordre === "manuel") {
      const enRetard = (t: (typeof triees)[number]) => !t.fait && t.echeance !== null && t.echeance < today;
      return [...triees.filter(enRetard), ...triees.filter((t) => !enRetard(t))];
    }
    return triees;
  }, [taches, vue, listeId, correspondRecherche, priorites, ordre, aujourdhui]);

  // Sélection restreinte aux tâches affichées : changer de vue, de liste ou de
  // filtre ne doit pas laisser des tâches masquées dans les actions groupées.
  const selectionVisible = useMemo(() => {
    const visibles = new Set(filtered.map((t) => t.id));
    return new Set([...selectionIds].filter((id) => visibles.has(id)));
  }, [filtered, selectionIds]);

  function basculerPriorite(p: Priorite) {
    setPriorites((courantes) => {
      const suivantes = new Set(courantes);
      if (!suivantes.delete(p)) suivantes.add(p);
      return suivantes;
    });
  }

  const basculerSelection = useCallback((id: string) => {
    setSelectionIds((courants) => {
      const suivants = new Set(courants);
      if (!suivants.delete(id)) suivants.add(id);
      return suivants;
    });
  }, []);

  function quitterSelection() {
    setSelection(false);
    setSelectionIds(new Set());
  }

  // Entrée dans le mode (appui long ou action de la carte) : la carte visée
  // est déjà cochée.
  const entrerSelection = useCallback((id: string) => {
    setSelection(true);
    setSelectionIds(new Set([id]));
  }, []);

  // Échap quitte le mode sélection (clavier), sauf si une feuille est ouverte.
  useEffect(() => {
    if (!selection || filtresOuverts) return;
    const auClavier = (e: KeyboardEvent) => {
      // `defaultPrevented` : Échap vient de refermer le menu des listes.
      if (e.key === "Escape" && !e.defaultPrevented) {
        setSelection(false);
        setSelectionIds(new Set());
      }
    };
    document.addEventListener("keydown", auClavier);
    return () => document.removeEventListener("keydown", auClavier);
  }, [selection, filtresOuverts]);

  // Le glisser-déposer renumérote la liste complète d'après la position
  // visuelle : il n'a de sens qu'en ordre manuel, sans filtre qui masque des
  // tâches.
  const reordonnable = vue === "toutes" && !recherche.trim() && ordre === "manuel" && priorites.size === 0;

  function invalidateTaches() {
    queryClient.invalidateQueries({ queryKey: queryKeys.taches });
  }

  // Valeurs par défaut du FAB : la liste sélectionnée, et l'échéance imposée par l'onglet de vue (sans elle, une
  // tâche créée sous « Aujourd'hui » serait aussitôt filtrée hors de la vue).
  const defaultListeId = listeId !== "toutes" ? listeId : undefined;
  const defaultEcheance = echeanceParDefaut(vue, aujourdhui);

  // Point d'entrée après une création par le FAB. Les filtres de l'utilisateur ne sont jamais modifiés : si
  // la carte n'est pas dans la liste affichée, seul le toast apparaît.
  function handleCreated(id?: string, avertissement?: string) {
    // La tâche existe dans tous les cas : un avertissement (tags ou image en
    // échec) remplace « Tâche ajoutée », plus longtemps affiché.
    if (avertissement) showToast(avertissement, DUREE_TOAST_AVERTISSEMENT_MS);
    else showToast("Tâche ajoutée");
    invalidateTaches();
    if (id) setTacheSurlignee(id);
  }

  // Précharge le formulaire à l'inactivité du navigateur, sans retarder
  // l'affichage initial de la liste.
  useEffect(() => preloadAddTaskFormWhenIdle(), []);

  // Retire la surbrillance : peu après l'apparition de la carte (l'effet de
  // scroll de TaskCard ne doit pas rejouer aux re-rendus suivants), ou après
  // un délai plus long si elle n'apparaît jamais (filtre actif, échec du
  // rafraîchissement).
  const carteSurligneeAffichee =
    tacheSurlignee !== null && filtered.some((tache) => tache.id === tacheSurlignee);
  useEffect(() => {
    if (tacheSurlignee === null) return;
    const timer = window.setTimeout(
      () => setTacheSurlignee(null),
      carteSurligneeAffichee ? DUREE_SURBRILLANCE_MS : DUREE_MAX_ATTENTE_CARTE_MS
    );
    return () => window.clearTimeout(timer);
  }, [tacheSurlignee, carteSurligneeAffichee]);

  async function handleRefresh() {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.taches }),
      queryClient.invalidateQueries({ queryKey: queryKeys.listes }),
      queryClient.invalidateQueries({ queryKey: queryKeys.tags }),
    ]);
  }

  const nbFiltresActifs = priorites.size;
  const trie = ordre !== "manuel";
  // Compte aligné sur la liste affichée : il suit le filtre de liste actif.
  const nbEnRetard = useMemo(
    () =>
      (taches ?? []).filter(
        (t) => !t.fait && t.echeance !== null && t.echeance < aujourdhui && (listeId === "toutes" || t.liste_id === listeId)
      ).length,
    [taches, aujourdhui, listeId]
  );
  // Retour : quitte d'abord la sélection, puis la page.
  useBackClose(selection, quitterSelection);
  useBackClose(filtresOuverts, () => setFiltresOuverts(false));
  const listeActive = listeId !== "toutes" ? listes.find((l) => l.id === listeId) : undefined;
  const nbReglages = nbFiltresActifs + (trie ? 1 : 0);
  const libelleVue = VUES.find((v) => v.key === vue)?.label ?? "";
  // Ce qui peut cacher des tâches : la liste et la priorité, jamais le tri.
  const filtresMasquants = listeId !== "toutes" || nbFiltresActifs > 0;
  // Recherche sans résultat ici : la tâche est souvent dans une autre vue (« À
  // faire » ne montre que le jour et le retard) ou cachée par un filtre.
  const rechercheVide = recherche.trim() !== "" && filtered.length === 0;
  const nbAilleurs = rechercheVide ? (taches ?? []).filter(correspondRecherche).length : 0;
  function chercherPartout() {
    setVue("toutes");
    setListeId("toutes");
    setPriorites(new Set());
  }
  function effacerRecherche() {
    setRecherche("");
    // Le bouton disparaît avec le texte : le focus revient au champ.
    champRecherche.current?.focus();
  }
  // Les filtres de la modale (priorité, tri) seulement : la liste se change
  // via son sélecteur.
  const filtresModaleReinitialisables = nbFiltresActifs > 0 || ordre !== "manuel";
  function reinitialiserFiltres() {
    setListeId("toutes");
    setPriorites(new Set());
  }
  const toutSelectionnable = filtered.filter((t) => !t.fait).map((t) => t.id);
  // Même feuille que le « + » flottant : l'état d'ouverture est tenu ici et
  // passé au FAB (plus de clic simulé retrouvé par son aria-label).
  const boutonAjout = (
    <button
      type="button"
      onClick={() => setAjoutOuvert(true)}
      className={`${ghostButton} mx-auto mt-2`}
    >
      Ajouter une tâche
    </button>
  );
  const messageVide =
    filtresMasquants ? (
      <>
        <p>{vue === "en_retard" ? "Rien en retard avec ces filtres." : "Aucune tâche avec ces filtres."}</p>
        <button type="button" onClick={reinitialiserFiltres} className={`${textButton} mx-auto`}>
          Réinitialiser les filtres
        </button>
      </>
    ) : vue === "en_retard" ? (
      <p>Rien en retard. Tout est à jour.</p>
    ) : vue === "aujourdhui" ? (
      <>
        <p>Rien à faire pour l’instant.</p>
        {boutonAjout}
      </>
    ) : vue === "semaine" ? (
      <>
        <p>Rien de prévu dans les 7 prochains jours.</p>
        {boutonAjout}
      </>
    ) : (
      <>
        <p>Aucune tâche pour l’instant.</p>
        {boutonAjout}
      </>
    );

  return (
    <>
    <PullToRefresh onRefresh={handleRefresh}>
    {/* pb-12 : dégage les dernières cartes (boutons « Modifier / Supprimer » à
        droite) du FAB, posé au-dessus de la barre du bas. */}
    <div className={`flex flex-col gap-4 ${selection ? "pb-52" : "pb-12"}`}>
      {/* Contrôle segmenté partagé (T7) : actif en vert Kcal au lieu de
          l'ancien jaune Glucides (One Accent Rule, 2,2:1 en sombre). */}
      <SegmentedControl
        ariaLabel="Vue des tâches"
        taille="sm"
        options={VUES.map((v) => ({
          value: v.key,
          // Compte en badge (jamais dans le libellé, qui se coupait sur deux
          // lignes) : teinte d'alerte au repos (badge « En retard » unique),
          // teinté du texte sur le segment actif.
          label:
            v.key === "en_retard" && nbEnRetard > 0 ? (
              <span className="inline-flex items-center gap-1 whitespace-nowrap">
                {v.label}
                <span
                  className={`rounded-full px-1.5 text-micro font-bold tabular-nums ${
                    vue === "en_retard" ? "bg-on-kcal/20 text-on-kcal" : "bg-alert/10 text-alert"
                  }`}
                >
                  {nbEnRetard}
                </span>
              </span>
            ) : (
              v.label
            ),
          ariaLabel: v.key === "en_retard" && nbEnRetard > 0 ? `${v.label}, ${nbEnRetard}` : undefined,
        }))}
        value={vue}
        onChange={setVue}
      />

      {/* Barre unique : recherche, liste et filtres/tri. Plus de rangée de boutons
          sous elle ; la sélection multiple s'ouvre par appui long sur une carte. */}
      <div className="flex min-h-12 items-center gap-0.5 rounded-2xl border border-control-border bg-surface-alt pl-3.5 pr-1 transition-colors focus-within:border-kcal/60">
        <span className="pointer-events-none mr-2.5 shrink-0">{SEARCH_ICON}</span>
        <input
          ref={champRecherche}
          type="text"
          value={recherche}
          onChange={(e) => setRecherche(e.target.value)}
          placeholder="Rechercher…"
          aria-label="Rechercher une tâche"
          enterKeyHint="search"
          autoComplete="off"
          className="min-w-0 flex-1 bg-transparent py-2.5 text-base text-ink outline-none placeholder:text-ink-3"
        />
        {recherche && (
          <button
            type="button"
            onClick={effacerRecherche}
            aria-label="Effacer la recherche"
            className="relative flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-ink-3 transition-colors after:absolute after:-inset-y-2 after:-left-0.5 after:-right-2.5 hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
          >
            {CLEAR_ICON}
          </button>
        )}
        <span className="mx-1 h-5 w-px shrink-0 bg-line" aria-hidden="true" />
        <ListeSelect listes={listes} valeur={listeId} onChange={setListeId} variante="discret" />
        <button
          type="button"
          onClick={() => setFiltresOuverts(true)}
          aria-haspopup="dialog"
          aria-label={nbReglages > 0 ? `Filtres et tri, ${nbReglages} actif${nbReglages > 1 ? "s" : ""}` : "Filtres et tri"}
          className={`relative flex h-11 w-11 shrink-0 items-center justify-center rounded-xl transition-colors hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 ${
            nbReglages > 0 ? "text-kcal" : "text-ink-2"
          }`}
        >
          {FILTER_ICON}
          {nbReglages > 0 && (
            <span
              aria-hidden="true"
              className="absolute right-1 top-1 inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-kcal px-1 text-micro font-semibold tabular-nums text-on-kcal"
            >
              {nbReglages}
            </span>
          )}
        </button>
      </div>

      {/* Annonce le nombre de tâches affichées aux lecteurs d'écran (recherche, filtres). */}
      <p role="status" className="sr-only">
        {etatListe === "liste" ? `${filtered.length} tâche${filtered.length > 1 ? "s" : ""} affichée${filtered.length > 1 ? "s" : ""}` : ""}
      </p>

      <AnimatePresence>
        {filtresOuverts && (
          <Modal key="filtres" title="Filtres et tri" onClose={() => history.back()}>
            <div className="flex flex-col gap-4 pb-2">
              <div className="flex flex-col gap-1.5">
                <span className="text-small font-semibold text-ink-2">Priorité</span>
                <div className="flex flex-wrap items-center gap-2" role="group" aria-label="Filtrer par priorité">
                  {FILTRES_PRIORITE.map((f) => {
                    const actif = priorites.has(f.value);
                    return (
                      <button
                        key={f.value}
                        type="button"
                        aria-pressed={actif}
                        onClick={() => basculerPriorite(f.value)}
                        className={`${CHIP_FILTRE} ${actif ? CHIP_ACTIF : CHIP_INACTIF}`}
                      >
                        {f.label}
                      </button>
                    );
                  })}
                </div>
              </div>
              <div className="flex flex-col gap-1.5">
                <span className="text-small font-semibold text-ink-2">Trier</span>
                <SegmentedControl
                  ariaLabel="Trier les tâches"
                  taille="sm"
                  options={ORDRES.map((o) => ({ value: o.value, label: o.label }))}
                  value={ordre}
                  onChange={setOrdre}
                />
              </div>
              <div className="flex items-center justify-between gap-3">
                {filtresModaleReinitialisables ? (
                  <button
                    type="button"
                    onClick={() => {
                      setPriorites(new Set());
                      setOrdre("manuel");
                    }}
                    className={textButton}
                  >
                    Réinitialiser
                  </button>
                ) : (
                  <span />
                )}
                <button type="button" onClick={() => history.back()} className={primaryButton}>
                  Voir {filtered.length} tâche{filtered.length > 1 ? "s" : ""}
                </button>
              </div>
            </div>
          </Modal>
        )}
      </AnimatePresence>

      {actualisationKo && (
        <div className="flex flex-wrap items-center justify-between gap-x-3">
          <p role="status" className={errorText}>
            Actualisation impossible : dernières données affichées.
          </p>
          <button type="button" onClick={() => refetchTaches()} className={textButton}>
            Réessayer
          </button>
        </div>
      )}
      {etatListe === "chargement" ? (
        <div className="flex flex-col gap-2.5">
          <Skeleton className="h-3 w-24" />
          <ListItemSkeletonGroup count={5} />
        </div>
      ) : etatListe === "erreur" ? (
        <ErrorInline message="Impossible de charger les tâches." retry={() => refetchTaches()} />
      ) : rechercheVide ? (
        <div className="py-6 text-center text-label text-ink-2">
          {nbAilleurs > 0 ? (
            <>
              <p className="break-words">
                Aucune tâche ne correspond à « {recherche.trim()} »
                {vue !== "toutes" || listeActive
                  ? ` dans ${[vue !== "toutes" ? libelleVue : null, listeActive?.nom ?? null].filter(Boolean).join(" · ")}`
                  : " avec ces filtres"}
                .
              </p>
              <button type="button" onClick={chercherPartout} className={`${ghostButton} mx-auto mt-3`}>
                Voir {nbAilleurs} résultat{nbAilleurs > 1 ? "s" : ""} dans toutes les tâches
              </button>
            </>
          ) : (
            <p className="break-words">Aucune tâche ne correspond à « {recherche.trim()} ».</p>
          )}
        </div>
      ) : (
        <TasksList
          taches={filtered}
          listes={listes}
          tags={tags}
          messageVide={messageVide}
          reordonnable={reordonnable}
          grouperParJour={vue === "semaine"}
          aujourdhui={aujourdhui}
          highlightedId={tacheSurlignee}
          selectionMode={selection}
          selectionIds={selectionVisible}
          onToggleSelect={basculerSelection}
          onEnterSelect={entrerSelection}
        />
      )}

      {/* Gestion des listes : un lien discret en fin d'écran (action rare), plus un
          bouton de même poids que le filtre. */}
      <Link href="/taches/listes" className={`${textButton} self-center`}>
        Gérer les listes et les tags
      </Link>
    </div>
    </PullToRefresh>
    {/* Hors de PullToRefresh : ni le bouton ni sa feuille de saisie ne doivent
        partager les gestes tactiles du tirer-pour-rafraîchir. */}
    {selection && (
      <SelectionBar
        ids={selectionVisible}
        taches={taches ?? []}
        listes={listes}
        toutesLesIds={toutSelectionnable}
        onToutSelectionner={(ids) => setSelectionIds(new Set(ids))}
        onDone={quitterSelection}
      />
    )}
    {!selection && (
      <QuickAddFab
        directTask={{
          defaultListeId,
          defaultEcheance,
          onCreated: handleCreated,
          ouvert: ajoutOuvert,
          onOuvertChange: setAjoutOuvert,
        }}
      />
    )}
    </>
  );
}
