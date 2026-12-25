import { AlerteIcon, CheckIcon } from "@/components/icons";
import { eurosEntiers, insecables } from "@/lib/officine/format";
import type { Mission } from "@/lib/officine/missions/definitions";
import type { AvancementMission } from "@/lib/officine/missions/evaluation";
import { direBut, direCondition, direRemiseARendre, ecrireMesure, NOM_MESURE } from "@/lib/officine/missions/textes";
import { metaText, secondaryButton } from "@/lib/ui";
import { TITRE_SECTION } from "../editorial";
import { JaugeObjectif } from "./JaugeObjectif";

/** En tête de « Ma semaine » pendant une mission : le but, où l'on en est, et le bouton qui mène aux choix. */
export function ObjectifMission({
  mission,
  avancement,
  projection,
  onDecider,
}: {
  mission: Mission;
  avancement: AvancementMission;
  /** Marge en fin de mission avec les réglages actuels (`projeterMission`) ; null quand la mission ne la donne pas. */
  projection: number | null;
  onDecider: () => void;
}) {
  const { definition } = mission;
  const { objectif } = definition;
  const { semaine, valeur } = avancement;
  const condition = direCondition(definition, avancement);
  const tenue = avancement.condition?.tenue ?? true;
  return (
    <section aria-labelledby="objectif-mission" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1.5">
        {semaine === 0 ? <p className="text-body text-ink-2 text-pretty">{insecables(definition.probleme)}</p> : null}
        <h2 id="objectif-mission" className={TITRE_SECTION}>
          Objectif : {insecables(direBut(definition))}
        </h2>
      </div>
      <div className="flex flex-col gap-2">
        {semaine > 0 && valeur !== null ? (
          <p className="flex flex-col">
            <span className="text-label font-medium text-ink">{NOM_MESURE[objectif.mesure]}</span>
            <span className={`font-display text-display leading-[1.15] font-semibold tabular-nums ${objectif.mesure === "tresorerie" && valeur < 0 ? "text-alert" : "text-ink"}`}>
              {ecrireMesure(objectif.mesure, valeur)}
            </span>
          </p>
        ) : null}
        <JaugeObjectif definition={definition} valeur={semaine > 0 ? valeur : null} />
        {projection !== null ? (
          <p className={metaText}>
            {/* Arrondi vers le bas : jamais « 95 000 € » annoncés quand il en manquera. */}
            Avec tes réglages actuels : environ {eurosEntiers(Math.floor(projection / 100000) * 100000)} en semaine {definition.duree}.
          </p>
        ) : null}
        {avancement.aRendre > 0 ? (
          <p className="flex items-start gap-1.5 text-small tabular-nums text-warning">
            <AlerteIcon size={16} className="mt-px shrink-0" />
            {insecables(direRemiseARendre(avancement.aRendre))}
          </p>
        ) : null}
        {condition ? (
          <p className={`flex items-start gap-1.5 text-small tabular-nums ${tenue ? "text-ink-2" : "text-warning"}`}>
            {tenue ? <CheckIcon size={16} className="mt-px shrink-0" /> : <AlerteIcon size={16} className="mt-px shrink-0" />}
            {insecables(condition)}
          </p>
        ) : null}
      </div>
      <button type="button" className={`${secondaryButton} min-h-11 self-start text-label`} onClick={onDecider}>
        {semaine === 0 ? "Faire mes choix" : "Revoir mes choix"}
      </button>
    </section>
  );
}
