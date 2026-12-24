"use client";

import { useMemo, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { Idee } from "@/app/actions/opinions";
import { getPartis, getPriorites } from "@/app/actions/opinions-partis";
import { ListItemSkeletonGroup } from "@/components/skeletons/ListItemSkeleton";
import { classerPartis, libelleParti, moyennesParAxe, type Marqueur } from "@/lib/opinions/partis";
import { calculerProfil } from "@/lib/opinions/profil";
import { AXES, type AxeId } from "@/lib/opinions/types";
import { queryKeys } from "@/lib/query/keys";
import { useMasques } from "@/lib/actions/elementsMasques";
import { addCard, addCardIcon, card, emptyState, sectionTitle } from "@/lib/ui";
import { PlusIcon } from "@/components/icons";
import { ClassementProximite } from "./ClassementProximite";
import { MarqueursAxes } from "./MarqueursAxes";
import { PartiCard } from "./PartiCard";
import { PartiFormModal } from "./PartisForms";
import { ErrorInline } from "@/components/ErrorInline";
import { ActualisationKo, AttenteReseau } from "./EtatsChargement";


export function PartisView({
  idees,
  ideesPerimees = false,
  partiOuvert = null,
  onPartiOuvert,
}: {
  idees: readonly Idee[];
  /** Le bandeau « Actualisation impossible » est déjà affiché au-dessus : pas de second. */
  ideesPerimees?: boolean;
  /** Parti déplié (porté par l'URL) : un seul à la fois. */
  partiOuvert?: string | null;
  onPartiOuvert?: (parti: string | null) => void;
}) {
  const queryClient = useQueryClient();
  const [ajout, setAjout] = useState(false);
  const partis = useQuery({ queryKey: queryKeys.opinionsPartis, queryFn: getPartis });
  const priorites = useQuery({ queryKey: queryKeys.opinionsPriorites, queryFn: getPriorites });

  // Partis, programmes et propositions en cours de suppression (toast « Annuler »
  // encore affiché) : cachés, avec leurs enfants, et exclus des calculs de proximité.
  const partisMasques = useMasques("parti");
  const programmesMasques = useMasques("programme");
  const propositionsMasquees = useMasques("proposition");
  const donnees = useMemo(() => {
    if (!partis.data) return undefined;
    if (partisMasques.size + programmesMasques.size + propositionsMasquees.size === 0) return partis.data;
    return partis.data
      .filter((parti) => !partisMasques.has(parti.id))
      .map((parti) => ({
        ...parti,
        programmes: parti.programmes
          .filter((programme) => !programmesMasques.has(programme.id))
          .map((programme) => ({
            ...programme,
            propositions: programme.propositions.filter((proposition) => !propositionsMasquees.has(proposition.id)),
          })),
      }));
  }, [partis.data, partisMasques, programmesMasques, propositionsMasquees]);

  const classement = useMemo(
    () => (donnees ? classerPartis(donnees, idees, priorites.data ?? {}) : []),
    [donnees, idees, priorites.data]
  );
  const profil = useMemo(() => calculerProfil(idees), [idees]);
  const aDesIdees = profil.some((p) => p.nombre > 0);

  const parAxe = useMemo(() => {
    const marqueursParAxe = {} as Record<AxeId, Marqueur[]>;
    for (const axe of AXES) {
      const marqueurs: Marqueur[] = [];
      const miennes = profil.find((p) => p.axe.id === axe.id);
      if (miennes && miennes.moyenne !== null) {
        marqueurs.push({ id: "moi", libelle: "Moi", valeur: miennes.moyenne, moi: true });
      }
      for (const { parti, programme } of classement) {
        if (!programme) continue;
        const moyenne = moyennesParAxe(programme.propositions).find((p) => p.axe.id === axe.id)?.moyenne ?? null;
        if (moyenne !== null) marqueurs.push({ id: parti.id, libelle: libelleParti(parti), valeur: moyenne, couleur: parti.couleur });
      }
      marqueursParAxe[axe.id] = marqueurs;
    }
    return marqueursParAxe;
  }, [profil, classement]);

  if (partis.isLoading) return <ListItemSkeletonGroup withSubtitle />;
  if (partis.isPaused && !donnees) return <AttenteReseau quoi="Les partis s'afficheront" />;
  if (!donnees) {
    return (
      <ErrorInline message="Impossible de charger les partis." retry={() => partis.refetch()} />
    );
  }

  const aDesPropositions = classement.some((c) => (c.programme?.propositions.length ?? 0) > 0);

  return (
    <div className="flex flex-col gap-4">
      {partis.isError && !ideesPerimees && <ActualisationKo onReessayer={() => partis.refetch()} />}
      {aDesPropositions && (
        <>
          <section className={`${card} flex flex-col gap-4`} aria-labelledby="partis-axes">
            <div className="flex flex-col gap-1">
              <h2 id="partis-axes" className={sectionTitle}>
                Où se situent les partis
              </h2>
              <p className="text-caption text-ink-3">
                Programme le plus récent de chaque parti, face à ton profil (« Moi »). Même grille pour tous : chaque
                proposition est notée sur ce que dit le texte.
              </p>
            </div>
            <MarqueursAxes parAxe={parAxe} />
          </section>

          <section className="flex flex-col gap-2.5" aria-labelledby="partis-proximite">
            <h2 id="partis-proximite" className={sectionTitle}>
              Qui te ressemble
            </h2>
            {/* Sans les priorités, les pourcentages seraient calculés autrement, sans le dire. */}
            {priorites.data === undefined && !priorites.isLoading && aDesIdees && (
              <p role="status" className="text-caption text-ink-2">
                Tes priorités n&apos;ont pas pu être lues : tous les thèmes pèsent pareil ici.
              </p>
            )}
            <ClassementProximite classement={classement} aDesIdees={aDesIdees} />
          </section>
        </>
      )}

      <section className="flex flex-col gap-2.5" aria-labelledby="partis-liste">
        <h2 id="partis-liste" className={sectionTitle}>
          Les partis
        </h2>
        <button type="button" onClick={() => setAjout(true)} className={addCard}>
          <div className={addCardIcon}>
            <PlusIcon size={18} />
          </div>
          <div className="flex flex-col gap-[1px]">
            <span className="font-display text-body font-semibold tracking-[-0.01em] text-ink">Ajouter un parti</span>
            <span className="text-caption font-medium text-ink-3">Puis demande à Claude d&apos;importer son programme</span>
          </div>
        </button>

        {donnees.length === 0 ? (
          <p className={emptyState}>Aucun parti pour l&apos;instant. Ajoute le premier ci-dessus.</p>
        ) : (
          <ul className="flex flex-col gap-2.5">
            {classement.map(({ parti, proximite }) => (
              <li key={parti.id}>
                <PartiCard
                  parti={parti}
                  proximite={proximite}
                  ouvert={onPartiOuvert ? partiOuvert === parti.id : undefined}
                  onOuvert={onPartiOuvert ? (o) => onPartiOuvert(o ? parti.id : null) : undefined}
                />
              </li>
            ))}
          </ul>
        )}
      </section>

      <AnimatePresence>
        {ajout && (
          <PartiFormModal
            key="ajout"
            couleursUtilisees={donnees.map((p) => p.couleur)}
            onClose={() => setAjout(false)}
            onSaved={() => {
              setAjout(false);
              queryClient.invalidateQueries({ queryKey: queryKeys.opinionsPartis });
            }}
          />
        )}
      </AnimatePresence>
    </div>
  );
}
