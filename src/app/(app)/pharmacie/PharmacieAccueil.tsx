"use client";

import { useEffect, useState } from "react";
import { PullToRefresh } from "@/components/PullToRefresh";
import { ProgressRing } from "@/components/ProgressRing";
import { TransitionLink } from "@/components/TransitionLink";
import { useQueryClient } from "@tanstack/react-query";
import { queryKeys } from "@/lib/query/keys";
import { card, eyebrow, input, primaryButton, sectionTitle } from "@/lib/ui";
import { estAcquise } from "@/lib/pharmacie/srs";
import { cartesARevoir, cheminDeNotion, dernieresNotions, statsMatiere } from "@/lib/pharmacie/selecteurs";
import { pluriel, pourcentage } from "@/lib/pharmacie/format";
import type { PharmaSnapshot } from "@/lib/pharmacie/types";
import { AvecSnapshot, IntrouvableCarte } from "./EtatSnapshot";
import { ResultatsRecherche } from "./ResultatsRecherche";
import { carteLien } from "./styles";

export function PharmacieAccueil() {
  const queryClient = useQueryClient();
  const [requete, setRequete] = useState("");

  return (
    <PullToRefresh onRefresh={() => queryClient.invalidateQueries({ queryKey: queryKeys.pharmacie })}>
      <div className="flex flex-col gap-5">
        <input
          type="search"
          value={requete}
          onChange={(e) => setRequete(e.target.value)}
          placeholder="Rechercher une notion, une molécule…"
          aria-label="Rechercher dans la Pharmacie"
          enterKeyHint="search"
          className={input}
        />
        <AvecSnapshot>
          {(snapshot) =>
            requete.trim().length >= 2 ? (
              <ResultatsRecherche snapshot={snapshot} requete={requete} />
            ) : (
              <Accueil snapshot={snapshot} />
            )
          }
        </AvecSnapshot>
      </div>
    </PullToRefresh>
  );
}

function Accueil({ snapshot }: { snapshot: PharmaSnapshot }) {
  // Instant de lecture rafraîchi au retour au premier plan et quand les cartes
  // changent : une PWA restée ouverte ne doit pas afficher le compteur du matin.
  const [maintenant, setMaintenant] = useState(() => new Date());
  const [cartesVues, setCartesVues] = useState(snapshot.cartes);
  if (cartesVues !== snapshot.cartes) {
    setCartesVues(snapshot.cartes);
    setMaintenant(new Date());
  }
  useEffect(() => {
    const auRetour = () => {
      if (document.visibilityState === "visible") setMaintenant(new Date());
    };
    document.addEventListener("visibilitychange", auRetour);
    return () => document.removeEventListener("visibilitychange", auRetour);
  }, []);

  if (snapshot.matieres.length === 0) {
    return (
      <IntrouvableCarte message="Rien ici pour l'instant. Dicte ta première info à Claude dans le chat : elle sera rangée dans un cours et apparaîtra ici." />
    );
  }

  const aRevoir = cartesARevoir(snapshot.cartes, maintenant).length;
  const acquises = snapshot.cartes.filter(estAcquise).length;
  const maitrise = pourcentage(acquises, snapshot.cartes.length);
  const recentes = dernieresNotions(snapshot, 5);

  return (
    <>
      <section className={`${card} flex items-center gap-4 rounded-hero p-[18px]`} aria-label="Révision du jour">
        <ProgressRing size={72} strokeWidth={7} pct={maitrise / 100} color="var(--accent-pharmacie)">
          <span className="font-display text-heading-sm font-bold leading-none tabular-nums text-ink">{maitrise}%</span>
          <span className="mt-0.5 text-micro font-semibold text-ink-3">acquis</span>
        </ProgressRing>
        <div className="flex min-w-0 flex-1 flex-col gap-2">
          <div>
            <p className="font-display text-heading font-bold leading-tight tabular-nums text-ink">
              {aRevoir === 0 ? "Rien à réviser" : pluriel(aRevoir, "carte")}
            </p>
            <p className="text-small text-ink-2">
              {aRevoir === 0 ? "Tu es à jour, reviens plus tard." : "à réviser aujourd'hui"}
            </p>
          </div>
          {aRevoir > 0 && (
            <TransitionLink href="/pharmacie/revision" className={`${primaryButton} inline-flex min-h-11 items-center self-start text-label`}>
              Commencer
            </TransitionLink>
          )}
        </div>
      </section>

      <section className="flex flex-col gap-2.5" aria-labelledby="titre-matieres">
        <h2 id="titre-matieres" className={sectionTitle}>
          Matières
        </h2>
        <ul className="flex flex-col gap-2">
          {snapshot.matieres.map((matiere) => {
            const stats = statsMatiere(snapshot, matiere.id);
            const pct = pourcentage(stats.acquises, stats.cartes);
            return (
              <li key={matiere.id}>
                <TransitionLink href={`/pharmacie/${matiere.id}`} className={`${carteLien} flex flex-col gap-2`}>
                  <span className="flex items-baseline justify-between gap-3">
                    <span className="line-clamp-2 min-w-0 text-body font-semibold text-ink [overflow-wrap:anywhere]">{matiere.nom}</span>
                    <span className="shrink-0 text-caption tabular-nums text-ink-2">
                      {pluriel(stats.chapitres, "chapitre")} · {pluriel(stats.notions, "notion")}
                    </span>
                  </span>
                  <span className="flex items-center gap-2.5">
                    <span
                      className="h-1.5 min-w-0 flex-1 overflow-hidden rounded-full bg-surface-alt"
                      role="img"
                      aria-label={`${pct} % des cartes acquises`}
                    >
                      <span className="block h-full rounded-full bg-pharmacie" style={{ width: `${pct}%` }} />
                    </span>
                    <span className="shrink-0 text-caption font-semibold tabular-nums text-ink-2" aria-hidden="true">
                      {pct} %
                    </span>
                  </span>
                </TransitionLink>
              </li>
            );
          })}
        </ul>
      </section>

      {recentes.length > 0 && (
        <section className="flex flex-col gap-2.5" aria-labelledby="titre-recentes">
          <h2 id="titre-recentes" className={sectionTitle}>
            Dernières notions
          </h2>
          <ul className="flex flex-col gap-2">
            {recentes.map((notion) => {
              const chemin = cheminDeNotion(snapshot, notion);
              if (!chemin) return null;
              return (
                <li key={notion.id}>
                  <TransitionLink
                    href={`/pharmacie/${chemin.matiere.id}/${chemin.chapitre.id}#notion-${notion.id}`}
                    className={`${carteLien} flex flex-col gap-0.5`}
                  >
                    <span className={`${eyebrow} [overflow-wrap:anywhere]`}>
                      {chemin.matiere.nom} › {chemin.chapitre.nom}
                    </span>
                    <span className="line-clamp-2 text-body font-semibold text-ink [overflow-wrap:anywhere]">{notion.titre}</span>
                  </TransitionLink>
                </li>
              );
            })}
          </ul>
        </section>
      )}
    </>
  );
}
