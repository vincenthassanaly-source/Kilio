"use client";

import { useMemo } from "react";
import { AlerteIcon, CheckIcon } from "@/components/icons";
import type { PartieDetail } from "@/lib/officine/dto";
import { eurosEntiers, insecables } from "@/lib/officine/format";
import type { EcartMission, MissionJouable } from "@/lib/officine/missions/definitions";
import { bilanMission, type AvancementMission } from "@/lib/officine/missions/evaluation";
import { direBut, direEchec, ecrireMesure, NOM_MESURE } from "@/lib/officine/missions/textes";
import { trouverTerme } from "@/lib/officine/pedagogie/glossaire";
import { metaText, textButton } from "@/lib/ui";
import { Panneau, RYTHME_ONGLET, Section } from "../editorial";
import { BarreEcart } from "../[partieId]/BarreEcart";
import type { Expliquer } from "../[partieId]/FeuilleExplication";
import { Repli } from "../[partieId]/Repli";
import { CourbesComparees } from "./CourbesComparees";
import { JaugeObjectif } from "./JaugeObjectif";

const NOMS: Record<EcartMission, { court: string; phrase: string }> = {
  marge: { court: "Marge", phrase: "de marge" },
  ventes: { court: "Ventes", phrase: "de ventes" },
  stock: { court: "Stock", phrase: "de stock" },
  tresorerie: { court: "Banque", phrase: "en banque" },
};

/** Fin de mission : le verdict, ce que les choix du joueur ont changé en euros, et la règle à retenir. */
export function BilanMission({
  mission,
  detail,
  avancement,
  reussie,
  onExpliquer,
}: {
  mission: MissionJouable;
  detail: PartieDetail;
  avancement: AvancementMission;
  /** Verdict enregistré avec la partie : il fait foi, même si un seuil change un jour. */
  reussie: boolean;
  onExpliquer: Expliquer;
}) {
  const { definition } = mission;
  const { objectif } = definition;
  const bilan = useMemo(() => bilanMission(mission, detail.historique, detail.etat), [mission, detail]);
  const ecarts = definition.ecarts.map((cle) => ({ cle, ...NOMS[cle], montant: Math.round(bilan.ecarts[cle] / 10000) * 10000 })).filter((e) => e.montant !== 0);
  const echelle = Math.max(...ecarts.map((e) => Math.abs(e.montant)), 1);
  const terme = trouverTerme(definition.termeId);
  return (
    <div className={RYTHME_ONGLET}>
      <section aria-labelledby="verdict-mission" className="flex flex-col gap-3">
        <h2 id="verdict-mission" tabIndex={-1} className="flex items-center gap-2 text-heading font-semibold tracking-[-0.02em] text-ink outline-none">
          {reussie ? <CheckIcon size={24} className="shrink-0 text-kcal" /> : <AlerteIcon size={24} className="shrink-0 text-warning" />}
          {reussie ? "Mission réussie" : "Mission ratée"}
        </h2>
        {reussie ? null : <p className="text-body text-ink text-pretty">{insecables(direEchec(definition, avancement).join(" "))}</p>}
        <p className="flex flex-col">
          <span className="text-label font-medium text-ink">{NOM_MESURE[objectif.mesure]}</span>
          <span className={`font-display text-display leading-[1.15] font-semibold tabular-nums ${objectif.mesure === "tresorerie" && (avancement.valeur ?? 0) < 0 ? "text-alert" : "text-ink"}`}>
            {ecrireMesure(objectif.mesure, avancement.valeur ?? 0)}
          </span>
        </p>
        <JaugeObjectif definition={definition} valeur={avancement.valeur} />
        <p className="sr-only">Objectif : {direBut(definition)}.</p>
      </section>

      <Panneau titre="Ce que tes choix ont changé" className="gap-4">
        {ecarts.length === 0 ? (
          <p className="text-body text-ink-2">Rien : tes réglages sont restés ceux du départ, ou presque.</p>
        ) : (
          <>
            <p className={metaText}>Écart avec la même officine, menée {avancement.semaine} semaines sans rien changer.</p>
            <p className="sr-only">{ecarts.map((e) => `${eurosEntiers(Math.abs(e.montant))} ${e.phrase} en ${e.montant > 0 ? "plus" : "moins"}`).join(", ")}.</p>
            <div aria-hidden="true" className="flex flex-col gap-2">
              {ecarts.map((e) => (
                <BarreEcart key={e.cle} nom={e.court} montant={e.montant} echelle={echelle} />
              ))}
            </div>
            <CourbesComparees
              toi={bilan.toi}
              temoin={bilan.sansRienChanger}
              seuil={objectif.seuil}
              bornes={definition.jauge}
              formater={(v) => ecrireMesure(objectif.mesure, v)}
              libelle={NOM_MESURE[objectif.mesure]}
            />
          </>
        )}
      </Panneau>

      {reussie ? null : (
        <Section titre="Pour la prochaine fois" filet={false}>
          <p className="text-body text-ink text-pretty">{insecables(definition.piste)}</p>
        </Section>
      )}

      <Section titre="La règle à retenir" filet={!reussie}>
        <p className="text-body text-ink text-pretty">{insecables(definition.regle)}</p>
        {terme ? (
          <button type="button" className={`${textButton} self-start text-left`} onClick={() => onExpliquer({ termeId: terme.id })}>
            Comprendre : {terme.terme}
          </button>
        ) : null}
      </Section>

      <div className="border-b border-line">
        <Repli titre="Ce que le jeu simplifie">
          <p className="text-body text-ink-2 text-pretty">{insecables(definition.simplification)}</p>
        </Repli>
      </div>
    </div>
  );
}
