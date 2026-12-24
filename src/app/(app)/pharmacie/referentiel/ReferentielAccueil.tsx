"use client";

import { useState } from "react";
import { useSearchParams } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { PullToRefresh } from "@/components/PullToRefresh";
import { TransitionLink } from "@/components/TransitionLink";
import { queryKeys } from "@/lib/query/keys";
import { eyebrow, input } from "@/lib/ui";
import { pluriel } from "@/lib/pharmacie/format";
import {
  classeParId,
  classesRacines,
  hrefResultat,
  moleculesParInitiale,
  nbMoleculesDeClasse,
  profilsDePathologie,
  rechercherReferentiel,
  sousClasses,
  type PharmaRefSnapshot,
} from "@/lib/pharmacie/referentiel";
import { styleClasse } from "@/lib/pharmacie/couleurClasse";
import { IntrouvableCarte } from "../EtatSnapshot";
import { AnnonceResultats } from "../AnnonceResultats";
import { AvecReferentiel } from "./EtatReferentiel";
import { GroupeRepliable, SectionRepliable } from "./Repliable";
import { carteLien } from "../styles";

// Ligne d'un groupe repliable (classe, médicament) : pleine largeur de la carte,
// retour en teinte au survol et au tap, anneau de focus intérieur (la carte rogne
// ce qui déborde de ses coins arrondis).
const ligneGroupe =
  "flex min-h-11 items-center border-t border-line px-4 py-2 transition-colors duration-150 ease-[var(--ease-out)] hover:bg-surface-alt active:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kcal [li:first-child>&]:border-t-0";

export function ReferentielAccueil() {
  const queryClient = useQueryClient();
  // La recherche vit aussi dans l'URL (`?q=`) : au retour depuis un résultat,
  // elle et sa liste sont retrouvées. `replaceState` (intégré au routeur de
  // Next) évite une navigation et une entrée d'historique par frappe.
  const searchParams = useSearchParams();
  const [requete, setRequete] = useState(() => searchParams.get("q") ?? "");

  function saisir(valeur: string) {
    setRequete(valeur);
    const url = new URL(window.location.href);
    if (valeur) url.searchParams.set("q", valeur);
    else url.searchParams.delete("q");
    window.history.replaceState(window.history.state, "", url);
  }

  return (
    <PullToRefresh onRefresh={() => queryClient.invalidateQueries({ queryKey: queryKeys.pharmacieReferentiel })}>
      <div className="flex flex-col gap-5">
        <input
          type="search"
          value={requete}
          onChange={(e) => saisir(e.target.value)}
          placeholder="DCI, nom commercial, classe, pathologie…"
          aria-label="Rechercher dans le référentiel"
          enterKeyHint="search"
          className={input}
        />
        <AvecReferentiel>
          {(snapshot) =>
            snapshot.molecules.length === 0 ? (
              <IntrouvableCarte message="Le référentiel est vide. Demande à Claude dans le chat de créer les premières classes et fiches." />
            ) : requete.trim().length >= 2 ? (
              <Resultats snapshot={snapshot} requete={requete} />
            ) : (
              <Sommaire snapshot={snapshot} />
            )
          }
        </AvecReferentiel>
      </div>
    </PullToRefresh>
  );
}

const ETIQUETTE_TYPE = { molecule: "Médicament", classe: "Classe", pathologie: "Pathologie" } as const;

function Resultats({ snapshot, requete }: { snapshot: PharmaRefSnapshot; requete: string }) {
  const resultats = rechercherReferentiel(snapshot, requete);

  return (
    <>
      <AnnonceResultats nombre={resultats.length} vide={`Rien ne correspond à « ${requete.trim()} ».`} />
      {resultats.length > 0 && (
        <ul className="flex flex-col gap-2" aria-label="Résultats de recherche">
          {resultats.map((r) => (
            <li key={`${r.type}-${r.id}`}>
              <TransitionLink href={hrefResultat(r)} className={`${carteLien} flex flex-col gap-0.5`}>
                <span className="text-micro font-semibold uppercase tracking-wide text-ink-3">{ETIQUETTE_TYPE[r.type]}</span>
                <span className="text-body font-semibold text-ink [overflow-wrap:anywhere]">{r.titre}</span>
                {r.detail && <span className="text-small text-ink-2">{r.detail}</span>}
              </TransitionLink>
            </li>
          ))}
        </ul>
      )}
    </>
  );
}

function Sommaire({ snapshot }: { snapshot: PharmaRefSnapshot }) {
  const racines = classesRacines(snapshot);
  const index = moleculesParInitiale(snapshot);

  return (
    <>
      <SectionRepliable id="ref-pathologies" titre="Pathologies et protocoles" compteur={snapshot.pathologies.length}>
        <ul className="flex flex-col gap-2">
          {snapshot.pathologies.map((pathologie) => {
            const profils = profilsDePathologie(snapshot, pathologie.id);
            return (
              <li key={pathologie.id}>
                <TransitionLink
                  href={`/pharmacie/referentiel/pathologie/${pathologie.id}`}
                  className={`${carteLien} flex items-baseline justify-between gap-3`}
                >
                  <span className="min-w-0 text-body font-semibold text-ink [overflow-wrap:anywhere]">{pathologie.nom}</span>
                  <span className={`${eyebrow} shrink-0 font-normal tabular-nums`}>{pluriel(profils.length, "profil")}</span>
                </TransitionLink>
              </li>
            );
          })}
        </ul>
      </SectionRepliable>

      <SectionRepliable id="ref-classes" titre="Classes thérapeutiques" compteur={racines.length}>
        <div className="flex flex-col gap-3">
          {racines.map((racine) => {
            const classes = sousClasses(snapshot, racine.id);
            return (
              <GroupeRepliable
                key={racine.id}
                id={`ref-classes-${racine.id}`}
                titre={
                  <>
                    <span aria-hidden className="size-2 shrink-0 rounded-full bg-[var(--classe)]" />
                    {racine.nom}
                  </>
                }
                titreClassName="text-small font-semibold text-[var(--classe)]"
                compteur={classes.length}
                style={styleClasse(snapshot, racine)}
              >
                <ul className="flex flex-col">
                  {classes.map((classe) => (
                    <li key={classe.id}>
                      <TransitionLink
                        href={`/pharmacie/referentiel/classe/${classe.id}`}
                        className={`${ligneGroupe} justify-between gap-3`}
                      >
                        <span className="min-w-0 text-body font-medium text-ink [overflow-wrap:anywhere]">{classe.nom}</span>
                        <span className="shrink-0 text-caption tabular-nums text-ink-2">{nbMoleculesDeClasse(snapshot, classe.id)}</span>
                      </TransitionLink>
                    </li>
                  ))}
                </ul>
              </GroupeRepliable>
            );
          })}
        </div>
      </SectionRepliable>

      <SectionRepliable id="ref-az" titre="Médicaments A–Z" compteur={snapshot.molecules.length}>
        <div className="flex flex-col gap-3">
          {index.map(({ initiale, molecules }) => (
            <GroupeRepliable
              key={initiale}
              id={`ref-az-${initiale}`}
              titre={initiale}
              titreClassName="text-body font-semibold text-ink"
              compteur={molecules.length}
            >
              <ul className="flex flex-col">
                {molecules.map((molecule) => (
                  <li key={molecule.id} style={styleClasse(snapshot, classeParId(snapshot, molecule.classe_id))}>
                    <TransitionLink
                      href={`/pharmacie/referentiel/medicament/${molecule.id}`}
                      className={`${ligneGroupe} gap-2.5 text-body text-ink`}
                    >
                      <span aria-hidden className="size-2 shrink-0 rounded-full bg-[var(--classe)]" />
                      <span className="min-w-0 [overflow-wrap:anywhere]">{molecule.dci}</span>
                    </TransitionLink>
                  </li>
                ))}
              </ul>
            </GroupeRepliable>
          ))}
        </div>
      </SectionRepliable>
    </>
  );
}
