"use client";

import { useState } from "react";
import Link from "next/link";
import { CheckIcon, ChevronIcon } from "@/components/icons";
import { insecables } from "@/lib/officine/format";
import { MISSIONS, missionJouable, trouverMission } from "@/lib/officine/missions/definitions";
import { prochaineMission, type EtatMission } from "@/lib/officine/missions/progression";
import { ecrireSeuil } from "@/lib/officine/missions/textes";
import { card, metaText, primaryButton } from "@/lib/ui";
import { Section } from "../editorial";
import { useDemarrerMission } from "./useDemarrerMission";

const LIGNE = "flex min-h-16 w-full items-center gap-3 px-4 py-3 text-left";
// Retour au toucher en teinte, comme le registre des parties (le panneau groupe plusieurs lignes : pas d'échelle).
const LIGNE_ACTIVE = `${LIGNE} transition-colors duration-150 hover:bg-surface-alt active:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kcal`;

const LIBELLES = { reussie: "Réussie", a_faire: "À faire", verrouillee: "Verrouillée", bientot: "Bientôt" } as const;

/** La mission à jouer maintenant, en grand. */
function MissionDuMoment({ etat, occupe, onOuvrir }: { etat: EtatMission; occupe: boolean; onOuvrir: () => void }) {
  const mission = trouverMission(etat.id);
  if (!mission) return null;
  const { definition } = mission;
  return (
    <section aria-labelledby="mission-du-moment" className={`${card} flex flex-col gap-4`}>
      <div className="flex flex-col gap-1.5">
        <h2 id="mission-du-moment" className="text-heading leading-tight font-semibold tracking-[-0.02em] text-ink text-balance">
          Mission {mission.numero} : {mission.titre}
        </h2>
        <p className="text-body text-ink-2 text-pretty">{insecables(definition.probleme)}</p>
      </div>
      <p className="flex flex-col">
        <span className="text-label font-medium text-ink">Ton objectif</span>
        <span className="font-display text-display leading-[1.15] font-semibold tabular-nums text-ink">{insecables(ecrireSeuil(definition))}</span>
        <span className="text-body text-ink">{insecables(definition.but)}</span>
      </p>
      <button type="button" className={`${primaryButton} min-h-12 aria-disabled:opacity-60`} aria-disabled={occupe} aria-busy={occupe} onClick={onOuvrir}>
        {occupe ? "Ouverture…" : etat.enCours?.semaine ? `Reprendre à la semaine ${etat.enCours.semaine}` : etat.ratee ? "Réessayer" : "Commencer"}
      </button>
    </section>
  );
}

/** Accueil du module : la prochaine mission en grand, puis les six avec leur état. */
export function Missions({ etats }: { etats: readonly EtatMission[] }) {
  const { ouvrir, occupe } = useDemarrerMission();
  const [touchee, setTouchee] = useState<string | null>(null);
  const prochaine = prochaineMission(etats);
  const reussies = etats.filter((e) => e.etat === "reussie").length;
  const demarrer = (id: string) => {
    setTouchee(id);
    void ouvrir(id);
  };
  return (
    <>
      {prochaine ? (
        <MissionDuMoment etat={prochaine} occupe={occupe && touchee === prochaine.id} onOuvrir={() => demarrer(prochaine.id)} />
      ) : (
        <section aria-labelledby="mission-du-moment" className={`${card} flex flex-col gap-1.5`}>
          <h2 id="mission-du-moment" className="text-heading font-semibold tracking-[-0.02em] text-ink text-balance">
            {reussies} missions réussies
          </h2>
          <p className="text-body text-ink-2 text-pretty">Les suivantes arrivent bientôt. D&apos;ici là, relis un bilan, rejoue une mission, ou pilote une partie libre.</p>
        </section>
      )}

      <Section titre="Les missions" filet={false}>
        <ol className="flex flex-col divide-y divide-line overflow-hidden rounded-card border border-line bg-surface shadow-card">
          {MISSIONS.map((mission) => {
            const e = etats.find((x) => x.id === mission.id);
            if (!e) return null;
            const ouverte = e.etat === "reussie" || e.etat === "a_faire";
            const contenu = (
              <>
                <span
                  aria-hidden="true"
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-label font-semibold tabular-nums ${
                    e.etat === "reussie" ? "bg-kcal-soft text-kcal" : ouverte ? "border border-control-border text-ink" : "border border-line text-ink-3"
                  }`}
                >
                  {e.etat === "reussie" ? <CheckIcon size={16} /> : mission.numero}
                </span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className={`text-body font-semibold ${ouverte ? "text-ink" : "text-ink-2"}`}>{mission.titre}</span>
                  <span className={metaText}>{mission.notion}</span>
                </span>
                <span className={`${metaText} shrink-0`}>{e.enCours?.semaine ? `Semaine ${e.enCours.semaine} sur ${missionJouable(mission) ? mission.definition.duree : 0}` : LIBELLES[e.etat]}</span>
                {ouverte ? <ChevronIcon sens="droite" size={18} className="shrink-0 text-ink-3" /> : null}
              </>
            );
            // Tentative en cours d'abord, puis le bilan de la dernière réussite ; sinon la mission s'ouvre.
            const partie = e.enCours?.id ?? e.reussie;
            return (
              <li key={mission.id}>
                {ouverte && partie ? (
                  <Link href={`/officine/${partie}`} className={LIGNE_ACTIVE}>
                    {contenu}
                  </Link>
                ) : ouverte ? (
                  <button type="button" className={LIGNE_ACTIVE} aria-disabled={occupe} onClick={() => demarrer(mission.id)}>
                    {contenu}
                  </button>
                ) : (
                  <div className={LIGNE}>{contenu}</div>
                )}
              </li>
            );
          })}
        </ol>
      </Section>
    </>
  );
}
