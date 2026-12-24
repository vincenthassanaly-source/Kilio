"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, useRef, useState, useTransition, type KeyboardEvent as ReactKeyboardEvent, type ReactNode } from "react";
import { rechercheGlobale, type ModuleRecherche, type ResultatRecherche } from "@/app/actions/recherche";
import { inputAvecIcone } from "@/lib/ui";
import { MESSAGE_HORS_LIGNE, runAction } from "@/lib/actions/runAction";

function idOption(item: ResultatRecherche): string {
  return `recherche-option-${item.module}-${item.id}`;
}

const MODULE_INFO: Record<ModuleRecherche, { label: string; accentVar: string }> = {
  // Pas de bleu Protéines hors macros (Semantic-Only Macro Rule, T8).
  notes: { label: "Notes", accentVar: "var(--ink-2)" },
  // Tâches portent le vert Kcal ; le bleu Agenda reste réservé aux événements (DESIGN.md).
  taches: { label: "Tâches", accentVar: "var(--accent-kcal)" },
  evenements: { label: "Événements", accentVar: "var(--accent-agenda)" },
  recettes: { label: "Recettes", accentVar: "var(--accent-kcal)" },
  courses: { label: "Courses", accentVar: "var(--accent-courses)" },
};

const ORDRE_MODULES: ModuleRecherche[] = ["notes", "taches", "evenements", "recettes", "courses"];

function SearchIcon({ color }: { color: string }) {
  return (
    <svg aria-hidden width="17" height="17" viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <circle cx="10.5" cy="10.5" r="6.5" />
      <path d="M20 20l-4.5-4.5" />
    </svg>
  );
}

/**
 * Recherche globale. Contrôlable (`valeur`/`onValeur`) pour partager le texte
 * avec la saisie « Ajoute… » dans le champ unique de l'accueil (ChampAccueil) ;
 * `prefixe` remplace alors la loupe par le sélecteur de mode.
 */
export function GlobalSearchBar({
  valeur,
  onValeur,
  prefixe,
}: {
  valeur?: string;
  onValeur?: (texte: string) => void;
  prefixe?: ReactNode;
} = {}) {
  const router = useRouter();
  const [queryInterne, setQueryInterne] = useState("");
  const query = valeur ?? queryInterne;
  const setQuery = onValeur ?? setQueryInterne;
  const [resultats, setResultats] = useState<ResultatRecherche[]>([]);
  const [ouvert, setOuvert] = useState(false);
  // Recherche à laquelle correspondent `resultats` et `erreur` : pendant la
  // suivante, on affiche « Recherche… », pas « Aucun résultat » de la précédente.
  const [rechercheFaite, setRechercheFaite] = useState<string | null>(null);
  const [activeIndex, setActiveIndex] = useState(-1);
  const [erreur, setErreur] = useState<string | null>(null);
  // Incrémenté au retour du réseau pour relancer une recherche en échec.
  const [essai, setEssai] = useState(0);
  const [isPending, startTransition] = useTransition();
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    // Réponse périmée : une recherche lente ("ab") ne doit pas écraser les
    // résultats d'une frappe plus récente ("abc").
    let perimee = false;
    const timeout = setTimeout(() => {
      const q = query.trim();
      if (q.length < 2) {
        setResultats([]);
        setRechercheFaite(null);
        setActiveIndex(-1);
        return;
      }
      // Contrat T1 : un échec (hors ligne, Supabase lent) s'affiche dans la
      // liste déroulante au lieu de faire basculer tout le dashboard sur
      // error.tsx. Pas de toast : la recherche se relance à chaque frappe.
      startTransition(async () => {
        const resultat = await runAction(() => rechercheGlobale(q), {
          silencieux: true,
          erreur: "La recherche a échoué. Réessaie dans un instant.",
        });
        if (perimee) return;
        if (!resultat.ok) {
          setErreur(resultat.error === MESSAGE_HORS_LIGNE ? "Pas de connexion : la recherche reprendra une fois en ligne." : resultat.error);
          setResultats([]);
          setRechercheFaite(q);
          setActiveIndex(-1);
          return;
        }
        setErreur(null);
        setResultats(resultat.data);
        setRechercheFaite(q);
        setActiveIndex(-1);
      });
    }, 300);

    return () => {
      perimee = true;
      clearTimeout(timeout);
    };
  }, [query, essai]);

  useEffect(() => {
    if (!erreur) return;
    const relancer = () => setEssai((n) => n + 1);
    window.addEventListener("online", relancer);
    return () => window.removeEventListener("online", relancer);
  }, [erreur]);

  useEffect(() => {
    function onClickOutside(e: MouseEvent) {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOuvert(false);
      }
    }
    function onEscape(e: KeyboardEvent) {
      if (e.key === "Escape") setOuvert(false);
    }
    document.addEventListener("mousedown", onClickOutside);
    document.addEventListener("keydown", onEscape);
    return () => {
      document.removeEventListener("mousedown", onClickOutside);
      document.removeEventListener("keydown", onEscape);
    };
  }, []);

  const dropdownVisible = ouvert && query.trim().length >= 2;

  const groupes = ORDRE_MODULES.map((module) => ({
    module,
    items: resultats.filter((r) => r.module === module),
  })).filter((g) => g.items.length > 0);

  const flatItems = groupes.flatMap((g) => g.items);

  const aJour = rechercheFaite === query.trim();

  function fermer() {
    setOuvert(false);
    setQuery("");
  }

  // Clavier (Entrée) : la navigation est à faire ici. Au clic, c'est le <Link>
  // qui navigue : un second router.push ouvrirait la page deux fois.
  function selectionner(item: ResultatRecherche) {
    fermer();
    router.push(item.href);
  }

  function handleKeyDown(e: ReactKeyboardEvent<HTMLInputElement>) {
    if (!dropdownVisible || flatItems.length === 0) return;
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setActiveIndex((i) => (i + 1) % flatItems.length);
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActiveIndex((i) => (i <= 0 ? flatItems.length - 1 : i - 1));
    } else if (e.key === "Enter" && (activeIndex >= 0 || aJour)) {
      // Sans choix aux flèches, Entrée (« Rechercher » du clavier mobile) ouvre le premier résultat.
      e.preventDefault();
      selectionner(flatItems[Math.max(activeIndex, 0)]);
    }
  }

  return (
    <div
      ref={containerRef}
      className="relative"
      // Au clavier, sortir du champ referme la liste, qui recouvre sinon la page.
      // `relatedTarget` nul (tap sur iOS) : le clic est géré plus haut.
      onBlur={(e) => {
        if (e.relatedTarget && !e.currentTarget.contains(e.relatedTarget)) setOuvert(false);
      }}
    >
      <div className="relative">
        {prefixe ?? (
          <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2">
            <SearchIcon color="var(--ink-3)" />
          </span>
        )}
        <input
          type="text"
          value={query}
          onChange={(e) => {
            setQuery(e.target.value);
            // Fermée par Échap ou un tap ailleurs : retaper la rouvre.
            setOuvert(true);
          }}
          onClick={() => setOuvert(true)}
          onFocus={() => setOuvert(true)}
          onKeyDown={handleKeyDown}
          placeholder="Rechercher dans Kilio…"
          aria-label="Rechercher dans Kilio"
          aria-expanded={dropdownVisible}
          aria-controls={dropdownVisible ? "recherche-globale-listbox" : undefined}
          aria-activedescendant={flatItems[activeIndex] ? idOption(flatItems[activeIndex]) : undefined}
          role="combobox"
          aria-autocomplete="list"
          autoComplete="off"
          enterKeyHint="search"
          className={`${inputAvecIcone} min-h-11 w-full text-ellipsis pr-9 ${prefixe ? "pl-[5.5rem]" : ""}`}
        />
        {isPending && (
          <span
            aria-hidden
            className="absolute right-3.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 animate-spin rounded-full border-2 border-line border-t-ink-3 motion-reduce:animate-none"
          />
        )}
      </div>

      {dropdownVisible && (
        <div
          id="recherche-globale-listbox"
          // Sans résultat, ce n'est qu'un message : une liste n'en contient pas.
          role={groupes.length > 0 ? "listbox" : undefined}
          aria-label={groupes.length > 0 ? "Résultats de la recherche" : undefined}
          className="absolute inset-x-0 top-[calc(100%+6px)] z-50 max-h-[70vh] overflow-y-auto rounded-row border border-line bg-surface p-2 shadow-float"
        >
          {groupes.length === 0 ? (
            erreur && aJour ? (
              <p role="alert" className="px-3 py-4 text-center text-label text-alert">
                {erreur}
              </p>
            ) : (
              <p role="status" className="px-3 py-4 text-center text-label text-ink-2">
                {aJour ? "Aucun résultat." : "Recherche…"}
              </p>
            )
          ) : (
            <div className="flex flex-col gap-2">
              {groupes.map(({ module, items }) => (
                <div key={module} role="group" aria-label={MODULE_INFO[module].label} className="flex flex-col gap-1">
                  <span
                    aria-hidden
                    className="px-2.5 pt-1 text-micro font-bold uppercase tracking-wide"
                    style={{ color: MODULE_INFO[module].accentVar }}
                  >
                    {MODULE_INFO[module].label}
                  </span>
                  {items.map((item) => {
                    const active = flatItems.indexOf(item) === activeIndex;
                    return (
                      <Link
                        key={`${module}-${item.id}`}
                        id={idOption(item)}
                        href={item.href}
                        role="option"
                        aria-selected={active}
                        onClick={fermer}
                        className={`flex min-h-11 flex-col justify-center rounded-xl px-2.5 py-2 transition-colors hover:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kcal ${
                          active ? "bg-surface-alt" : ""
                        }`}
                      >
                        <span className="truncate text-label font-semibold text-ink">{item.titre}</span>
                        {item.sousTitre && (
                          <span className="truncate text-caption text-ink-2">{item.sousTitre}</span>
                        )}
                      </Link>
                    );
                  })}
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
