"use client";

import { useCallback, useEffect, useRef, useState } from "react";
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
import { Reglages, type AvantJeu } from "./Reglages";
import { TableauDeBord } from "./TableauDeBord";

type Onglet = "tableau" | "reglages" | "fournisseurs" | "compta" | "comprendre";

// Le nom accessible commence par le mot affiché (WCAG 2.5.3 « étiquette dans le nom ») : « Savoir » et non « Comprendre ».
const ONGLETS: readonly SegmentOption<Onglet>[] = [
  { value: "tableau", label: "Bord", ariaLabel: "Bord : tableau de bord" },
  { value: "reglages", label: "Réglages" },
  { value: "fournisseurs", label: "Labos", ariaLabel: "Labos : laboratoires" },
  { value: "compta", label: "Compta" },
  { value: "comprendre", label: "Savoir", ariaLabel: "Savoir : explications et glossaire" },
];

/** Onglet demandé par l'adresse (`?onglet=compta`) : un rechargement ne ramène plus au Bord. */
function ongletDeLAdresse(): Onglet {
  if (typeof window === "undefined") return "tableau";
  const demande = new URLSearchParams(window.location.search).get("onglet");
  return ONGLETS.find((o) => o.value === demande)?.value ?? "tableau";
}

/** Écran d'une partie : en-tête, boutons pour jouer, puis les onglets. */
export function PartieView({ partieId }: { partieId: string }) {
  const queryClient = useQueryClient();
  // État initial lu dans l'adresse : sans risque d'écart d'hydratation, l'écran affiche un squelette tant que la partie n'est pas chargée.
  const [onglet, setOngletLocal] = useState<Onglet>(ongletDeLAdresse);
  function setOnglet(suivant: Onglet) {
    setOngletLocal(suivant);
    // replaceState (et non pushState) : on garde l'onglet au rechargement sans ajouter d'étape à l'historique.
    const url = new URL(window.location.href);
    if (suivant === "tableau") url.searchParams.delete("onglet");
    else url.searchParams.set("onglet", suivant);
    window.history.replaceState(window.history.state, "", url);
  }
  // Notion du glossaire demandée depuis le tableau de bord (« Comprendre »), ouverte à l'arrivée sur l'onglet.
  const [notion, setNotion] = useState<string | undefined>(undefined);
  const [enCours, setEnCours] = useState(false);
  const { data, isPending, error, refetch } = useQuery({
    queryKey: queryKeys.officinePartie(partieId),
    queryFn: () => lireResultat(chargerPartie(partieId)),
  });

  // Région live permanente : « Calcul de 13 semaines… » pendant le jeu, puis le résultat. Visible aussi pour les voyants.
  const [annonce, setAnnonce] = useState("");
  useEffect(() => {
    if (enCours || !annonce) return;
    const minuteur = setTimeout(() => setAnnonce(""), 5000);
    return () => clearTimeout(minuteur);
  }, [enCours, annonce]);

  // Réglage en attente dans l'onglet Réglages : à enregistrer AVANT de jouer, pour que la semaine parte avec les valeurs affichées.
  const viderReglages = useRef<(() => Promise<void>) | null>(null);
  const avantJeu = useCallback<AvantJeu>((vider) => {
    viderReglages.current = vider;
  }, []);

  // Série de semaines jouée d'un coup : le Bord la résume (alertes et évolution des semaines sautées).
  const [periodeJouee, setPeriodeJouee] = useState<{ depuis: number } | null>(null);

  async function jouer(nombre: number) {
    // Boutons « aria-disabled » (et non `disabled`) : le focus reste sur le bouton touché, un second tap est ignoré ici.
    if (enCours) return;
    const avant = data?.partie.semaine;
    setEnCours(true);
    setAnnonce(nombre === 1 ? "Calcul de la semaine…" : `Calcul de ${nombre} semaines…`);
    await viderReglages.current?.();
    const resultat = await runAction(() => avancerPartie(partieId, nombre));
    setEnCours(false);
    if (resultat.ok) {
      setAnnonce(nombre === 1 ? "Semaine jouée." : `${nombre} semaines jouées.`);
      setPeriodeJouee(nombre >= 2 && avant !== undefined ? { depuis: avant } : null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.officine });
    } else {
      setAnnonce("");
    }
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
        <button type="button" className={`${primaryButton} aria-disabled:opacity-60`} aria-disabled={enCours} onClick={() => jouer(1)}>
          Semaine suivante
        </button>
        <button type="button" className={`${secondaryButton} aria-disabled:opacity-60`} aria-disabled={enCours} onClick={() => jouer(4)}>
          +4 semaines
        </button>
        <button type="button" className={`${secondaryButton} aria-disabled:opacity-60`} aria-disabled={enCours} onClick={() => jouer(13)}>
          +13 semaines
        </button>
      </div>
      <p role="status" className={`${metaText} min-h-5`}>
        {annonce}
      </p>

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

      {/* Pendant le calcul, le contenu affiché est celui de l'ancienne semaine : on l'atténue et on le déclare occupé. */}
      <div aria-busy={enCours} className={`flex flex-col gap-4 transition-opacity ${enCours ? "opacity-60" : ""}`}>
      {onglet === "tableau" ? (
        <TableauDeBord
          detail={data}
          periodeJouee={periodeJouee ?? undefined}
          onComprendre={(id) => {
            setNotion(id);
            setOnglet("comprendre");
          }}
        />
      ) : onglet === "reglages" ? (
        <Reglages key={`${partie.id}-${partie.semaine}`} detail={data} enCours={enCours} avantJeu={avantJeu} />
      ) : onglet === "fournisseurs" ? (
        <Fournisseurs
          key={`${partie.id}-${partie.semaine}`}
          detail={data}
          onOuvrirReglages={() => {
            setNotion(undefined);
            setOnglet("reglages");
          }}
        />
      ) : onglet === "compta" ? (
        <Comptabilite partieId={partie.id} semaine={partie.semaine} />
      ) : (
        <Comprendre key={`${partie.id}-${partie.semaine}-${notion ?? ""}`} detail={data} termeInitial={notion} />
      )}
      </div>
    </div>
  );
}
