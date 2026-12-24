"use client";

import { useEffect, useRef, useState, useTransition } from "react";
import Link from "next/link";
import {
  creerCategorie,
  fusionnerCategories,
  renommerCategorie,
  supprimerCategorie,
  type CategorieAvecCompte,
} from "@/app/actions/documents-categories";
import { useBackClose } from "@/hooks/useBackClose";
import { runAction } from "@/lib/actions/runAction";
import type { ActionResult } from "@/lib/actions/result";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { useMasques } from "@/lib/actions/elementsMasques";
import { CATEGORIE_MAX, nettoyerTexte } from "@/lib/documents/tri";
import { MenuActions, type ActionMenu } from "@/components/MenuActions";
import {
  card,
  errorText,
  ghostButton,
  input,
  label as labelClass,
  metaText,
  nameTextComplet,
  primaryButton,
  textButton,
} from "@/lib/ui";

// Ligne d'une catégorie : mêmes cotes que `listCard`, sans `active:scale`, car
// elle porte plusieurs cibles (lien, menu « … ») ou un formulaire.
const LIGNE = "flex flex-col gap-2 rounded-row border border-line bg-surface p-3.5 shadow-card";

// `ghostButton` n'a pas d'état désactivé : pendant l'envoi (ou nom vide), le
// bouton s'estompe au lieu de sembler ignorer le tap.
const GHOST_DESACTIVABLE = `${ghostButton} disabled:opacity-60 disabled:hover:bg-transparent`;

function libelleNombre(nb: number) {
  return nb === 0 ? "Aucun document" : `${nb} document${nb > 1 ? "s" : ""}`;
}

function AjoutCategorie() {
  const [nom, setNom] = useState("");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, startTransition] = useTransition();

  function ajouter(e: React.FormEvent) {
    e.preventDefault();
    if (!nom.trim()) return;
    setErreur(null);
    startTransition(async () => {
      const resultat = await runAction(() => creerCategorie(nom), { silencieux: true });
      // Un autre nom tapé pendant l'envoi n'est pas effacé.
      if (resultat.ok) setNom((courant) => (courant === nom ? "" : courant));
      else setErreur(resultat.error);
    });
  }

  return (
    <form onSubmit={ajouter} className={`${card} flex flex-col gap-2`}>
      <label htmlFor="nouvelle-categorie" className={labelClass}>
        Nouvelle catégorie
      </label>
      <div className="flex flex-wrap gap-2">
        <input
          id="nouvelle-categorie"
          value={nom}
          maxLength={CATEGORIE_MAX}
          onChange={(e) => {
            setNom(e.target.value);
            // L'erreur portait sur le nom précédent : elle s'efface dès qu'on le corrige.
            if (erreur) setErreur(null);
          }}
          placeholder="Ex. Banque"
          className={`${input} min-w-[min(12rem,100%)] flex-1`}
        />
        <button type="submit" disabled={enCours || !nom.trim()} aria-busy={enCours} className={primaryButton}>
          Ajouter
        </button>
      </div>
      {erreur && (
        <p role="alert" className={errorText}>
          {erreur}
        </p>
      )}
    </form>
  );
}

function LigneCategorie({ categorie, autres }: { categorie: CategorieAvecCompte; autres: CategorieAvecCompte[] }) {
  const [mode, setMode] = useState<"lecture" | "renommer" | "fusionner">("lecture");
  const [nom, setNom] = useState(categorie.nom);
  // Nom changé ailleurs (autre appareil, autre onglet) : la ligne suit.
  const [nomServeur, setNomServeur] = useState(categorie.nom);
  if (categorie.nom !== nomServeur) {
    setNomServeur(categorie.nom);
    if (mode !== "renommer") setNom(categorie.nom);
  }
  // Cible choisie, sinon la première : calculée à chaque affichage, car la liste
  // change (catégorie ajoutée ou supprimée) pendant que la ligne reste en place.
  const [cibleChoisie, setCible] = useState<string | null>(null);
  const cible = autres.some((c) => c.id === cibleChoisie) ? cibleChoisie! : (autres[0]?.id ?? "");
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, startTransition] = useTransition();

  function executer(action: () => Promise<ActionResult<undefined>>, apres?: () => void) {
    setErreur(null);
    startTransition(async () => {
      const resultat = await runAction(action, { silencieux: true });
      if (resultat.ok) apres?.();
      else setErreur(resultat.error);
    });
  }

  function fermer() {
    setNom(categorie.nom);
    setErreur(null);
    setMode("lecture");
  }
  useBackClose(mode !== "lecture", fermer);

  // Le formulaire disparaît avec son bouton : le focus revient à la ligne.
  const lienRef = useRef<HTMLAnchorElement>(null);
  const modePrecedent = useRef(mode);
  useEffect(() => {
    if (mode === "lecture" && modePrecedent.current !== "lecture") lienRef.current?.focus();
    modePrecedent.current = mode;
  }, [mode]);

  // Suppression différée : la catégorie disparaît tout de suite, « Annuler » la
  // ramène pendant le délai du toast. Les documents qui la portent ne sont
  // touchés qu'à l'expiration du délai : ils gardent alors leur contenu mais
  // n'ont plus de catégorie. Annuler = rien n'a changé.
  function supprimer() {
    setErreur(null);
    const consequence =
      categorie.nb > 0
        ? ` · ${categorie.nb} document${categorie.nb > 1 ? "s" : ""} sans catégorie`
        : "";
    supprimerAvecAnnulation({
      texte: `Catégorie « ${categorie.nom} » supprimée${consequence}`,
      ariaLabel: `Annuler la suppression de la catégorie « ${categorie.nom} »`,
      masque: { type: "categorie-document", id: categorie.id },
      supprimer: () => supprimerCategorie(categorie.id),
      erreur: `Impossible de supprimer la catégorie « ${categorie.nom} ». Réessaie.`,
    });
  }

  if (mode === "renommer") {
    return (
      <li className={LIGNE}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (nom.trim())
              executer(() => renommerCategorie(categorie.id, nom), () => {
                // Même nettoyage que le serveur : le lien de la ligne porte ce nom.
                setNom(nettoyerTexte(nom));
                setMode("lecture");
              });
          }}
          className="flex flex-col gap-2"
        >
          <input
            value={nom}
            maxLength={CATEGORIE_MAX}
            onChange={(e) => setNom(e.target.value)}
            aria-label={`Nouveau nom de la catégorie ${categorie.nom}`}
            autoFocus
            className={`${input} py-1.5`}
          />
          <div className="flex items-center gap-2">
            <button type="submit" disabled={enCours || !nom.trim()} aria-busy={enCours} className={GHOST_DESACTIVABLE}>
              Enregistrer
            </button>
            <button
              type="button"
              onClick={fermer}
              className={textButton}
            >
              Annuler
            </button>
          </div>
        </form>
        {erreur && (
          <p role="alert" className={errorText}>
            {erreur}
          </p>
        )}
      </li>
    );
  }

  if (mode === "fusionner") {
    return (
      <li className={LIGNE}>
        <form
          onSubmit={(e) => {
            e.preventDefault();
            if (cible) executer(() => fusionnerCategories(categorie.id, cible), () => setMode("lecture"));
          }}
          className="flex flex-col gap-2"
        >
          <label htmlFor={`fusion-${categorie.id}`} className="text-sm text-ink">
            Fusionner «&nbsp;{categorie.nom}&nbsp;» dans&nbsp;:
          </label>
          <select
            id={`fusion-${categorie.id}`}
            value={cible}
            autoFocus
            onChange={(e) => setCible(e.target.value)}
            className={`${input} py-1.5`}
          >
            {autres.map((c) => (
              <option key={c.id} value={c.id}>
                {c.nom}
              </option>
            ))}
          </select>
          <p className={metaText}>
            {/* Accord du verbe (« 1 document passera ») et espaces insécables autour des guillemets. */}
            {categorie.nb > 0
              ? `${libelleNombre(categorie.nb)} ${categorie.nb > 1 ? "passeront" : "passera"} dans la catégorie choisie. `
              : ""}
            «&nbsp;{categorie.nom}&nbsp;» sera supprimée.
          </p>
          <div className="flex items-center gap-2">
            <button type="submit" disabled={enCours || !cible} aria-busy={enCours} className={GHOST_DESACTIVABLE}>
              Fusionner
            </button>
            <button
              type="button"
              onClick={fermer}
              className={textButton}
            >
              Annuler
            </button>
          </div>
        </form>
        {erreur && (
          <p role="alert" className={errorText}>
            {erreur}
          </p>
        )}
      </li>
    );
  }

  // Actions de gestion (rares) rangées dans le menu « … » de la ligne, comme sur
  // les autres cartes de liste (DESIGN.md, Menu « … ») : la ligne se lit d'abord.
  const actions: ActionMenu[] = [
    { libelle: "Modifier", onSelect: () => setMode("renommer") },
    ...(autres.length > 0 ? [{ libelle: "Fusionner", onSelect: () => setMode("fusionner") }] : []),
    { libelle: "Supprimer", onSelect: supprimer },
  ];

  return (
    // Pas d'`active:scale` : la ligne porte deux cibles (lien et menu).
    <li className={LIGNE}>
      <div className="flex items-center gap-2">
        {/* Toucher le nom ouvre la liste des documents de la catégorie (page
            Documents filtrée). L'état local (déjà enregistré côté serveur), pas la
            prop : un renommage réussi doit s'afficher tout de suite (CLICK-PATH-702). */}
        <Link
          ref={lienRef}
          href={`/documents?categorie=${encodeURIComponent(nom)}`}
          aria-label={`Voir les documents de la catégorie ${nom} (${libelleNombre(categorie.nb).toLowerCase()})`}
          className="group flex min-h-11 min-w-0 flex-1 items-center justify-between gap-2 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
        >
          <div className="flex min-w-0 flex-col">
            <p className={nameTextComplet}>{nom}</p>
            <span className={metaText}>{libelleNombre(categorie.nb)}</span>
          </div>
          <svg
            width="18"
            height="18"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="1.8"
            strokeLinecap="round"
            strokeLinejoin="round"
            // Le chevron suit le survol : la ligne se lit comme un lien.
            className="shrink-0 text-ink-3 transition-[color,transform] duration-150 ease-[var(--ease-out)] group-hover:translate-x-0.5 group-hover:text-ink-2"
            aria-hidden="true"
          >
            <path d="M9 6l6 6-6 6" />
          </svg>
        </Link>
        <MenuActions
          actions={actions}
          libelle={`Actions pour « ${nom} »`}
          libelleMenu={`Actions de la catégorie ${nom}`}
        />
      </div>
      {erreur && (
        <p role="alert" className={errorText}>
          {erreur}
        </p>
      )}
    </li>
  );
}

export function CategoriesManager({ categories: toutes }: { categories: CategorieAvecCompte[] }) {
  // Catégories en cours de suppression (toast « Annuler » encore affiché) : cachées.
  const masquees = useMasques("categorie-document");
  const categories = toutes.filter((c) => !masquees.has(c.id));
  return (
    <div className="flex flex-col gap-4">
      <AjoutCategorie />
      {categories.length === 0 ? (
        <div className={`${card} flex flex-col items-center gap-2 py-8 text-center`}>
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--ink-3)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M3.5 7.5a2 2 0 0 1 2-2h4l2 2.5h7a2 2 0 0 1 2 2v7.5a2 2 0 0 1-2 2h-13a2 2 0 0 1-2-2z" />
          </svg>
          <p className="text-body font-bold text-ink text-balance">Aucune catégorie pour l&apos;instant.</p>
          <p className="text-sm text-ink-2 text-pretty">Crée-en une ci-dessus pour classer tes documents.</p>
        </div>
      ) : (
        <ul className="flex flex-col gap-2">
          {categories.map((categorie) => (
            <LigneCategorie
              key={categorie.id}
              categorie={categorie}
              autres={categories.filter((c) => c.id !== categorie.id)}
            />
          ))}
        </ul>
      )}
    </div>
  );
}
