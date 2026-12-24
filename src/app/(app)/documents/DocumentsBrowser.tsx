"use client";

import { useMemo, useRef, useState } from "react";
import Link from "next/link";
import dynamic from "next/dynamic";
import { useSearchParams } from "next/navigation";
import type { DocumentAvecFichiers } from "@/app/actions/documents";
import { AddDocumentToggle } from "./AddDocumentToggle";
import { DocumentsList } from "./DocumentsList";
import { rechercherDocuments } from "@/app/actions/documents-recherche";
import { SegmentedControl } from "@/components/SegmentedControl";
import { runAction } from "@/lib/actions/runAction";
import { useMasques } from "@/lib/actions/elementsMasques";
import { messageLecture } from "@/lib/documents/messages";
import { TAILLE_LOT_TRI } from "@/lib/documents/tri";
import { normalizeSearch } from "@/lib/normalize";
import { card, errorText, input, kcalPillTag, pillTag, primaryButton, screenTitle, secondaryButton, zoneTapPill } from "@/lib/ui";
import { MenuActions } from "@/components/MenuActions";
import { EtincelleIcon } from "@/components/EtincelleIcon";
import { CheckIcon } from "@/components/icons";

const TriVracModal = dynamic(() => import("./TriVracModal").then((m) => m.TriVracModal), { ssr: false });
const ReorganiserModal = dynamic(() => import("./ReorganiserModal").then((m) => m.ReorganiserModal), { ssr: false });

/** Il faut au moins deux documents classés pour que réorganiser ait un sens. */
const DOCUMENTS_MIN_REORGANISATION = 2;

type TriCle = "recent" | "nom" | "categorie";
type Onglet = "documents" | "vrac";

// Libellé court (segment compact) et nom complet annoncé aux lecteurs d'écran.
const TRI_COURT: Record<TriCle, string> = { recent: "Récent", nom: "A→Z", categorie: "Catégorie" };
const TRI_LABELS: Record<TriCle, string> = {
  recent: "Récent",
  nom: "Nom A→Z",
  categorie: "Catégorie A→Z",
};

// Contour `control-border` (≥ 3:1, comme les autres boutons icône du module :
// `--line` est réservé aux séparations), retour au tap et anneau détaché.
const BOUTON_ICONE =
  "flex h-11 w-11 shrink-0 items-center justify-center rounded-full border border-control-border bg-surface text-ink-2 transition-[color,background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-surface-alt hover:text-ink active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";

// Pastille de filtre : `pillTag` n'a ni anneau de focus ni retour au tap.
const PASTILLE_FILTRE =
  "inline-flex items-center gap-1 transition-[color,background-color,transform] duration-150 ease-[var(--ease-out)] active:scale-[0.96] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";

function CategorieIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
    </svg>
  );
}

/**
 * Filtre de catégories et onglet Vrac, lus dans l'adresse (`?categorie=` : lien
 * depuis l'écran Catégories ; `?vrac=1` : partage Android). L'adresse fait foi :
 * avec les Cache Components, Next conserve l'écran Documents quitté avec son état,
 * et un état initialisé une seule fois ignorerait le lien suivant (le filtre
 * restait vide : toute la liste s'affichait au lieu des documents de la catégorie).
 * Toucher une pastille remplace l'adresse (`replaceState`, sans pas d'historique ni
 * aller-retour serveur) : Retour, le rechargement et le partage du lien restent cohérents.
 * Hors de l'app router (`useSearchParams` vaut null, ex. tests), un état local prend le relais.
 */
function useFiltresAdresse(categoriesInitiales: string[], vracInitial: boolean) {
  const params = useSearchParams();
  const [local, setLocal] = useState(categoriesInitiales);
  const cle = params ? params.getAll("categorie").filter(Boolean).join("\u0000") : null;
  const categorieFilter = useMemo(() => (cle === null ? local : cle === "" ? [] : cle.split("\u0000")), [cle, local]);

  function definirCategories(noms: string[]) {
    setLocal(noms);
    const url = new URL(window.location.href);
    url.searchParams.delete("categorie");
    for (const nom of noms) url.searchParams.append("categorie", nom);
    window.history.replaceState(null, "", `${url.pathname}${url.search}${url.hash}`);
  }

  return { categorieFilter, definirCategories, vracAdresse: params ? params.get("vrac") === "1" : vracInitial };
}

export function DocumentsBrowser({
  documents: tousLesDocuments,
  categories,
  vracInitial = false,
  categoriesInitiales = [],
}: {
  documents: DocumentAvecFichiers[];
  /** Noms des catégories (table documents_categories). */
  categories: string[];
  /** Ouvre l'onglet Vrac (arrivée depuis le partage Android). */
  vracInitial?: boolean;
  /** Catégories présélectionnées (`?categorie=` : lien depuis l'écran Catégories). */
  categoriesInitiales?: string[];
}) {
  // Documents en cours de suppression (toast « Annuler » encore affiché) : cachés.
  const masques = useMasques("document");
  const documents = useMemo(
    () => (masques.size === 0 ? tousLesDocuments : tousLesDocuments.filter((d) => !masques.has(d.id))),
    [tousLesDocuments, masques]
  );
  const [search, setSearch] = useState("");
  const { categorieFilter, definirCategories, vracAdresse } = useFiltresAdresse(categoriesInitiales, vracInitial);
  const [tri, setTri] = useState<TriCle>("recent");
  const [onglet, setOnglet] = useState<Onglet>(vracAdresse ? "vrac" : "documents");
  // Comme pour les catégories, l'adresse fait foi : arriver par `?vrac=1` alors
  // que cet écran est déjà affiché (conservé par Next) ouvre bien l'onglet Vrac.
  const [vracVu, setVracVu] = useState(vracAdresse);
  if (vracAdresse !== vracVu) {
    setVracVu(vracAdresse);
    setOnglet(vracAdresse ? "vrac" : "documents");
  }
  // Recherche en langage naturel (Gemini) : `ia` est la sélection renvoyée pour
  // `ia.question`. Elle remplace le filtre texte tant que la saisie ne change pas.
  const [ia, setIa] = useState<{ question: string; ids: ReadonlySet<string>; nonLus: number; tronque: boolean } | null>(null);
  const [iaEnCours, setIaEnCours] = useState(false);
  const [iaErreur, setIaErreur] = useState<string | null>(null);
  // Numéro de la dernière recherche lancée ou abandonnée : une réponse en retard
  // ne remplace pas la liste d'un texte modifié entre-temps.
  const iaDemande = useRef(0);
  const champRecherche = useRef<HTMLInputElement>(null);
  const [triOuvert, setTriOuvert] = useState(false);
  const [reorganiserOuvert, setReorganiserOuvert] = useState(false);
  // Documents restés en vrac lors d'un tri précédent (échec, décochés) : le
  // clic suivant sur « Trier » passe aux autres plutôt que de les reprendre.
  const [ignores, setIgnores] = useState<string[]>([]);

  const vrac = useMemo(
    () => documents.filter((d) => d.en_vrac).sort((a, b) => a.created_at.localeCompare(b.created_at)),
    [documents]
  );
  // Un onglet Vrac vide n'a rien à montrer : retour automatique aux documents.
  const ongletActif: Onglet = onglet === "vrac" && vrac.length > 0 ? "vrac" : "documents";
  const classes = useMemo(() => documents.filter((d) => !d.en_vrac), [documents]);
  const base = ongletActif === "vrac" ? vrac : classes;

  // Pastilles : les catégories qui ont au moins un document classé (une
  // catégorie vide n'apporte rien à filtrer), plus celles déjà sélectionnées
  // pour que l'on voie pourquoi la liste est vide.
  const pastilles = useMemo(() => {
    const comptes = new Map<string, number>();
    for (const document of classes) {
      if (document.categorie) comptes.set(document.categorie, (comptes.get(document.categorie) ?? 0) + 1);
    }
    const noms = new Set<string>([...comptes.keys(), ...categorieFilter]);
    // Ordre de la liste des catégories, puis celles qui n'y figurent plus.
    const ordonnees = [...categories.filter((c) => noms.has(c)), ...[...noms].filter((c) => !categories.includes(c))];
    return ordonnees.map((nom) => ({ nom, nb: comptes.get(nom) ?? 0 }));
  }, [classes, categories, categorieFilter]);

  function toggleCategorie(nom: string) {
    definirCategories(categorieFilter.includes(nom) ? categorieFilter.filter((n) => n !== nom) : [...categorieFilter, nom]);
  }

  // Recherche client-side (nom, notes, catégorie) : même approche que
  // NotesGrid, le volume mono-utilisateur ne justifie pas une recherche
  // full-text Postgres.
  const iaActive = ia !== null && ongletActif === "documents";
  // Le bouton « Chercher avec l'IA » disparaît avec le résultat : le focus passe au bandeau.
  const bandeauIaRef = useRef<HTMLDivElement>(null);
  const filtres = useMemo(() => {
    const term = normalizeSearch(search);
    const filtrer = ongletActif === "documents" && categorieFilter.length > 0;
    return base.filter((document) => {
      // Sélection de l'IA : remplace le filtre texte (la question n'est pas un mot à retrouver).
      const matchesSearch =
        iaActive ? ia.ids.has(document.id) :
        term === "" ||
        normalizeSearch(document.nom).includes(term) ||
        normalizeSearch(document.notes ?? "").includes(term) ||
        normalizeSearch(document.categorie ?? "").includes(term);
      const matchesCategorie = !filtrer || (document.categorie !== null && categorieFilter.includes(document.categorie));
      return matchesSearch && matchesCategorie;
    });
  }, [base, search, categorieFilter, ongletActif, iaActive, ia]);

  function modifierRecherche(valeur: string) {
    iaDemande.current += 1;
    setIaEnCours(false);
    setSearch(valeur);
    setIa(null);
    setIaErreur(null);
  }

  async function chercherAvecIa() {
    const question = search.trim();
    if (!question || iaEnCours) return;
    const demande = ++iaDemande.current;
    setIaEnCours(true);
    setIaErreur(null);
    const resultat = await runAction(() => rechercherDocuments(question), { silencieux: true });
    if (demande !== iaDemande.current) return;
    setIaEnCours(false);
    if (!resultat.ok) {
      setIaErreur(messageLecture(resultat.error));
      return;
    }
    const { ids, nonLus, tronque } = resultat.data;
    setIa({ question, ids: new Set(ids), nonLus, tronque });
  }

  const tries = useMemo(() => {
    const copie = [...filtres];
    switch (tri) {
      case "nom":
        return copie.sort((a, b) => a.nom.localeCompare(b.nom, "fr"));
      case "categorie":
        return copie.sort((a, b) => {
          if (a.categorie === b.categorie) return a.nom.localeCompare(b.nom, "fr");
          if (a.categorie === null) return 1;
          if (b.categorie === null) return -1;
          return a.categorie.localeCompare(b.categorie, "fr");
        });
      case "recent":
      default:
        return copie.sort((a, b) => b.created_at.localeCompare(a.created_at));
    }
  }, [filtres, tri]);

  // Prochain lot à trier : les plus anciens d'abord, en laissant de côté ceux
  // déjà passés et restés en vrac ; s'il ne reste qu'eux, on les reprend.
  const lotATrier = useMemo(() => {
    const restants = vrac.filter((d) => !ignores.includes(d.id));
    return (restants.length > 0 ? restants : vrac).slice(0, TAILLE_LOT_TRI);
  }, [vrac, ignores]);

  const aucunDocument = documents.length === 0;

  return (
    <div className="flex flex-col gap-4">
      {/* Titre + menu « … » : « Réorganiser » (rare) quitte la page pour le menu. */}
      <div className="flex items-center justify-between gap-3">
        <h1 className={screenTitle}>Documents</h1>
        <MenuActions
          libelleMenu="Actions des documents"
          actions={
            classes.length >= DOCUMENTS_MIN_REORGANISATION
              ? [{ libelle: "Réorganiser", icone: <EtincelleIcon />, onSelect: () => setReorganiserOuvert(true) }]
              : []
          }
        />
      </div>

      {/* Recherche juste sous le titre : le geste le plus courant de l'écran. */}
      {!aucunDocument && (
        <form
          className="flex gap-2"
          role="search"
          onSubmit={(e) => {
            e.preventDefault();
            if (ongletActif === "documents") void chercherAvecIa();
          }}
        >
          <input
            ref={champRecherche}
            type="search"
            enterKeyHint="search"
            placeholder="Rechercher ou poser une question…"
            aria-label="Rechercher un document"
            value={search}
            onChange={(e) => modifierRecherche(e.target.value)}
            className={`${input} min-w-0 flex-1`}
          />
        </form>
      )}

      {ongletActif === "documents" && <AddDocumentToggle categories={categories} />}

      {vrac.length > 0 && (
        <SegmentedControl<Onglet>
          ariaLabel="Documents ou vrac"
          value={ongletActif}
          onChange={setOnglet}
          glissant
          options={[
            { value: "documents", label: "Documents" },
            { value: "vrac", label: `Vrac (${vrac.length})`, ariaLabel: `Vrac, ${vrac.length} à trier` },
          ]}
        />
      )}

      {ongletActif === "vrac" && (
        <div className={`${card} flex flex-col gap-3`}>
          <p className="text-label text-ink-2">
            Documents reçus par le partage, en attente de classement. Gemini propose un nom et une catégorie ; tu
            valides avant que rien ne change.
          </p>
          <button
            type="button"
            onClick={() => setTriOuvert(true)}
            className={`${primaryButton} flex items-center justify-center gap-2`}
          >
            <EtincelleIcon />
            {vrac.length > TAILLE_LOT_TRI ? `Trier ${TAILLE_LOT_TRI} documents` : "Trier"}
          </button>
          {vrac.length > TAILLE_LOT_TRI && (
            <p className="-mt-1 text-caption text-ink-3">
              Les documents sont triés par lots de {TAILLE_LOT_TRI} : relance après chaque lot.
            </p>
          )}
        </div>
      )}

      {!aucunDocument && (
        <>
          {ongletActif === "documents" && (
            // Les pastilles passent à la ligne au lieu de défiler dans une seule
            // rangée coupée : toutes les catégories restent visibles. 16 px
            // entre les rangées pour que les zones de toucher ne se chevauchent pas.
            <div className="flex flex-wrap items-center gap-x-2 gap-y-4" role="group" aria-label="Filtrer par catégorie">
              <Link
                href="/documents/categories"
                aria-label="Gérer les catégories"
                title="Gérer les catégories"
                className={BOUTON_ICONE}
              >
                <CategorieIcon />
              </Link>
              {pastilles.map(({ nom, nb }) => {
                const actif = categorieFilter.includes(nom);
                return (
                  <button
                    key={nom}
                    type="button"
                    aria-pressed={actif}
                    onClick={() => toggleCategorie(nom)}
                    className={`${actif ? kcalPillTag : `${pillTag} hover:text-ink`} ${zoneTapPill} ${PASTILLE_FILTRE}`}
                  >
                    {/* L'état ne tient pas qu'à la couleur : coche + aria-pressed.
                        Coche tracée plutôt que le glyphe « ✓ », qui dépend de la police. */}
                    {actif && <CheckIcon size={11} />}
                    {nom} <span className="tabular-nums opacity-70">{nb}</span>
                  </button>
                );
              })}
            </div>
          )}

          {/* Tri compact : segments courts, alignés à droite à la largeur de
              leur contenu, au lieu de trois segments sur toute la largeur. */}
          <SegmentedControl<TriCle>
            ariaLabel="Ordre des documents"
            taille="sm"
            className="max-w-full flex-wrap self-end [&>button]:px-3"
            value={tri}
            onChange={setTri}
            options={(Object.keys(TRI_LABELS) as TriCle[]).map((key) => ({
              value: key,
              label: TRI_COURT[key],
              ariaLabel: TRI_LABELS[key],
            }))}
          />

          {ongletActif === "documents" && search.trim() !== "" && (!ia || ia.question !== search.trim()) && (
            <button
              type="button"
              onClick={() =>
                void chercherAvecIa().then(() => requestAnimationFrame(() => bandeauIaRef.current?.focus()))
              }
              disabled={iaEnCours}
              aria-busy={iaEnCours}
              className={`${secondaryButton} flex min-h-11 items-center justify-center gap-2 text-label`}
            >
              <EtincelleIcon />
              {iaEnCours ? "Recherche en cours…" : "Chercher avec l’IA"}
            </button>
          )}

          {iaErreur && (
            <p role="alert" className={errorText}>
              {iaErreur} La liste ci-dessous reste filtrée par nom, notes et catégorie.
            </p>
          )}

          {iaActive && (
            <div
              ref={bandeauIaRef}
              role="status"
              tabIndex={-1}
              className="flex items-center justify-between gap-3 rounded-2xl bg-kcal-soft px-3.5 py-2.5 focus:outline-none"
            >
              <p className="min-w-0 text-label text-ink">
                <span className="font-semibold">Sélection de l’IA</span> pour «&nbsp;{ia.question}&nbsp;»
                {" · "}
                <span className="tabular-nums">{filtres.length}</span> {filtres.length > 1 ? "documents" : "document"}
              </p>
              <button
                type="button"
                onClick={() => {
                  modifierRecherche("");
                  // Le bandeau disparaît avec son bouton : le focus revient au champ.
                  champRecherche.current?.focus();
                }}
                className="min-h-11 shrink-0 rounded-xl px-2 text-label font-semibold text-kcal transition-[background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-kcal/10 active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
              >
                Effacer
              </button>
            </div>
          )}

          {iaActive && ia.nonLus > 0 && (
            <p className="text-caption text-ink-3">
              {ia.nonLus} {ia.nonLus > 1 ? "documents n’ont" : "document n’a"} pas pu être {ia.nonLus > 1 ? "lus" : "lu"} par
              l’IA : {ia.nonLus > 1 ? "ils sont cherchés" : "il est cherché"} par {ia.nonLus > 1 ? "leur" : "son"} nom et {ia.nonLus > 1 ? "leurs" : "ses"} notes
              seulement. Relance la recherche pour réessayer.
            </p>
          )}

          {iaActive && ia.tronque && (
            <p className="text-caption text-ink-3">
              Seuls tes documents les plus récents ont été cherchés.
            </p>
          )}

          {base.length === 0 ? (
            <p className="py-5 text-center text-label text-ink-3">
              Tous tes documents sont en vrac : trie-les depuis l&apos;onglet Vrac.
            </p>
          ) : filtres.length === 0 ? (
            <p className="py-5 text-center text-label text-ink-3">
              {ongletActif === "documents" && categorieFilter.length > 0 && search === ""
                ? "Aucun document dans cette catégorie."
                : iaActive
                  ? "Aucun document ne correspond à ta question."
                  : "Aucun document ne correspond à ta recherche."}
            </p>
          ) : (
            // Clé = onglet + filtre + recherche : quand l'un d'eux change, la liste est
            // reconstruite d'un coup. Sans cela, AnimatePresence garde à l'écran les
            // cartes filtrées tant que leur animation de sortie n'est pas terminée ;
            // lorsque l'écran Documents revient d'un autre écran (Cache Components),
            // elle ne se termine pas et la liste complète restait affichée sous un
            // filtre pourtant coché. La suppression d'un document garde son animation.
            <DocumentsList
              key={`${ongletActif}\u0000${categorieFilter.join("\u0001")}\u0000${iaActive ? `ia:${ia.question}` : normalizeSearch(search)}`}
              documents={tries}
              categories={categories}
            />
          )}
        </>
      )}

      {aucunDocument && <DocumentsList documents={documents} categories={categories} />}

      {reorganiserOuvert && <ReorganiserModal categories={categories} onClose={() => setReorganiserOuvert(false)} />}

      {triOuvert && (
        <TriVracModal
          lot={lotATrier}
          categories={categories}
          onClose={() => setTriOuvert(false)}
          onIgnores={(ids) => setIgnores((courants) => [...new Set([...courants, ...ids])])}
        />
      )}
    </div>
  );
}
