"use client";

import { useState } from "react";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { avancerPartie, chargerPartie } from "@/app/actions/officine";
import { ErrorInline } from "@/components/ErrorInline";
import { SegmentedControl, type SegmentOption } from "@/components/SegmentedControl";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { runAction } from "@/lib/actions/runAction";
import { lireResultat } from "@/lib/films/lire";
import { dateLongue, periodeDeJeu } from "@/lib/officine/format";
import { queryKeys } from "@/lib/query/keys";
import { metaText, primaryButton, secondaryButton } from "@/lib/ui";
import { Comprendre } from "./Comprendre";
import { Comptabilite } from "./Comptabilite";
import { Fournisseurs } from "./Fournisseurs";
import { Reglages } from "./Reglages";
import { TableauDeBord } from "./TableauDeBord";

type Onglet = "tableau" | "reglages" | "fournisseurs" | "compta" | "comprendre";

const ONGLETS: readonly SegmentOption<Onglet>[] = [
  { value: "tableau", label: "Bord", ariaLabel: "Tableau de bord" },
  { value: "reglages", label: "Réglages" },
  { value: "fournisseurs", label: "Labos", ariaLabel: "Laboratoires" },
  { value: "compta", label: "Compta" },
  { value: "comprendre", label: "Savoir", ariaLabel: "Comprendre : explications et glossaire" },
];

/** Écran d'une partie : en-tête, boutons pour jouer, puis les onglets. */
export function PartieView({ partieId }: { partieId: string }) {
  const queryClient = useQueryClient();
  const [onglet, setOnglet] = useState<Onglet>("tableau");
  // Notion du glossaire demandée depuis le tableau de bord (« Comprendre »), ouverte à l'arrivée sur l'onglet.
  const [notion, setNotion] = useState<string | undefined>(undefined);
  const [enCours, setEnCours] = useState(false);
  const { data, isPending, error, refetch } = useQuery({
    queryKey: queryKeys.officinePartie(partieId),
    queryFn: () => lireResultat(chargerPartie(partieId)),
  });

  async function jouer(nombre: number) {
    setEnCours(true);
    const resultat = await runAction(() => avancerPartie(partieId, nombre));
    setEnCours(false);
    if (resultat.ok) await queryClient.invalidateQueries({ queryKey: queryKeys.officine });
  }

  if (isPending) {
    return (
      <div className="flex flex-col gap-3" aria-hidden="true">
        <Skeleton className="h-16 w-full rounded-card" />
        <Skeleton className="h-11 w-full rounded-2xl" />
        <Skeleton className="h-48 w-full rounded-card" />
      </div>
    );
  }
  if (error) return <ErrorInline niveau={2} message={error.message} retry={() => void refetch()} />;

  const { partie } = data;
  return (
    <div className="flex flex-col gap-4">
      <header className="flex flex-col gap-1">
        <h1 className="font-display text-heading-sm font-semibold text-ink">{partie.nom}</h1>
        <p className={metaText}>
          {periodeDeJeu(partie.semaine)} · prochaine semaine : {dateLongue(partie.dateJeu)}
        </p>
      </header>

      <div className="flex flex-wrap gap-2">
        <button type="button" className={primaryButton} disabled={enCours} onClick={() => jouer(1)}>
          Semaine suivante
        </button>
        <button type="button" className={secondaryButton} disabled={enCours} onClick={() => jouer(4)}>
          +4 semaines
        </button>
        <button type="button" className={secondaryButton} disabled={enCours} onClick={() => jouer(13)}>
          +13 semaines
        </button>
      </div>

      <SegmentedControl
        options={ONGLETS}
        value={onglet}
        onChange={(suivant) => {
          setNotion(undefined);
          setOnglet(suivant);
        }}
        ariaLabel="Sections de la partie"
        taille="sm"
        glissant
      />

      {onglet === "tableau" ? (
        <TableauDeBord
          detail={data}
          onComprendre={(id) => {
            setNotion(id);
            setOnglet("comprendre");
          }}
        />
      ) : onglet === "reglages" ? (
        <Reglages key={`${partie.id}-${partie.semaine}`} detail={data} />
      ) : onglet === "fournisseurs" ? (
        <Fournisseurs key={`${partie.id}-${partie.semaine}`} detail={data} />
      ) : onglet === "compta" ? (
        <Comptabilite partieId={partie.id} semaine={partie.semaine} />
      ) : (
        <Comprendre key={`${partie.id}-${partie.semaine}-${notion ?? ""}`} detail={data} termeInitial={notion} />
      )}
    </div>
  );
}
