"use client";

import { useEffect } from "react";
import type { PartieDetail } from "@/lib/officine/dto";
import type { LevierMission } from "@/lib/officine/missions/definitions";
import type { Decisions } from "@/lib/officine/moteur/etat";
import type { CibleDecision } from "@/lib/officine/pedagogie/priorite";
import { RYTHME_ONGLET } from "../editorial";
import type { Expliquer } from "./FeuilleExplication";
import { Fournisseurs } from "./Fournisseurs";
import { Reglages, type AvantJeu } from "./Reglages";

/** Laisse la place des onglets collés au-dessus d'un endroit visé. */
const MARGE_SAUT = "scroll-mt-[calc(env(safe-area-inset-top)+4.5rem)]";

/** Amène un choix à l'écran, sous les onglets collés, et y met le focus (le curseur, ou la section des laboratoires). */
function allerAuChoix(vers: CibleDecision) {
  if (vers === "leviers") return;
  const curseur = vers === "labos" ? null : document.getElementById(`reglage-${vers}`);
  const zone = curseur ? curseur.closest<HTMLElement>('[role="group"]') : document.getElementById("labos");
  zone?.scrollIntoView?.({ block: "start" });
  (curseur ?? zone)?.focus({ preventScroll: true });
}

/** « Décider » : tes trois choix avec leur effet en direct, puis tes laboratoires. */
export function Decider({
  detail,
  enCours,
  avantJeu,
  vise,
  leviers,
  departMission,
  onExpliquer,
}: {
  detail: PartieDetail;
  enCours: boolean;
  avantJeu: AvantJeu;
  /** Endroit demandé (bouton de « Ma semaine », ancienne adresse des laboratoires) ; un nouvel objet à chaque demande. */
  vise: { vers: CibleDecision } | null;
  /** Choix ouverts par la mission en cours ; tous sans elle. */
  leviers?: readonly LevierMission[];
  /** Réglages au début de la mission. */
  departMission?: Decisions;
  onExpliquer: Expliquer;
}) {
  useEffect(() => {
    if (vise) allerAuChoix(vise.vers);
  }, [vise]);
  return (
    <div className={RYTHME_ONGLET}>
      <Reglages detail={detail} enCours={enCours} avantJeu={avantJeu} leviers={leviers} departMission={departMission} onOuvrirLabos={() => allerAuChoix("labos")} onExpliquer={onExpliquer} />
      {!leviers || leviers.includes("labos") ? (
        <div id="labos" tabIndex={-1} className={`${MARGE_SAUT} outline-none`}>
          <Fournisseurs detail={detail} onVoirAchatDirect={() => allerAuChoix("partDirectGeneriques")} onExpliquer={onExpliquer} />
        </div>
      ) : null}
    </div>
  );
}
