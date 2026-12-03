"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { negocier } from "@/app/actions/officine";
import { runAction } from "@/lib/actions/runAction";
import type { PartieDetail } from "@/lib/officine/dto";
import { periodeDeJeu, pourcentage } from "@/lib/officine/format";
import {
  DELAI_ENTRE_NEGOCIATIONS,
  LABORATOIRES,
  prochaineNegociation,
  remiseMoyenne,
  type Laboratoire,
  type ResultatNegociation,
} from "@/lib/officine/moteur/fournisseurs";
import { queryKeys } from "@/lib/query/keys";
import { card, errorText, metaText, primaryButton, secondaryButton, sectionTitle, textButton } from "@/lib/ui";

/** Écart toléré entre la part d'achat direct promise et la part réelle : au-delà, le palier est perdu au bilan annuel (voir `bilanAnnuel`). */
const TOLERANCE_ENGAGEMENT = 0.1;
const SEMAINES_PAR_AN = 52;

function CarteLabo({ labo, detail, onOuvrirReglages }: { labo: Laboratoire; detail: PartieDetail; onOuvrirReglages?: () => void }) {
  const queryClient = useQueryClient();
  const { etat, partie } = detail;
  const f = etat.fournisseurs[labo.id];
  const attente = prochaineNegociation(etat, labo.id);
  const [engagement, setEngagement] = useState(Math.round((f.engagement || etat.decisions.partDirectGeneriques) * 100));
  const [proposition, setProposition] = useState<ResultatNegociation | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const [occupe, setOccupe] = useState(false);
  const id = `engagement-${labo.id}`;

  const partDirect = etat.decisions.partDirectGeneriques;
  // Promesse que la part d'achat direct actuelle ne permet pas de tenir : le palier serait perdu au prochain bilan annuel.
  const promesseIntenable = engagement / 100 > partDirect + TOLERANCE_ENGAGEMENT + 1e-9;
  const palierEnDanger = f.engagement > 0 && partDirect < f.engagement - TOLERANCE_ENGAGEMENT;
  const prochainBilan = Math.floor(etat.semaine / SEMAINES_PAR_AN) * SEMAINES_PAR_AN + (SEMAINES_PAR_AN - 1);
  const semainesAvantBilan = prochainBilan - etat.semaine;
  // Sanction déjà tombée : l'alerte du bilan annuel est dans le rapport de la semaine, qu'on ne voit pas en jouant « +4 » d'un coup.
  const bilanManque = [...detail.historique].reverse().find((p) => (p.alertes ?? []).some((a) => a.startsWith(`Palier perdu chez ${labo.nom}`)));
  const palierPerdu = bilanManque !== undefined && (f.derniereNegociation === null || f.derniereNegociation < bilanManque.semaine);
  const offrePerdante = proposition !== null && proposition.remiseProposee < proposition.remiseActuelle - 0.0005;

  async function simuler() {
    setOccupe(true);
    setConfirmation("");
    const r = await runAction(() => negocier(partie.id, labo.id, engagement / 100));
    setOccupe(false);
    if (r.ok) setProposition(r.data.proposition);
  }

  async function accepter() {
    const acceptee = proposition;
    setOccupe(true);
    const r = await runAction(() => negocier(partie.id, labo.id, engagement / 100, true));
    if (r.ok && acceptee) {
      // La carte relit d'abord la nouvelle remise et le délai avant de renégocier : jamais de confirmation au-dessus de chiffres périmés.
      await queryClient.invalidateQueries({ queryKey: queryKeys.officine });
      setProposition(null);
      setConfirmation(
        `Accord enregistré : remise ${pourcentage(acceptee.remiseProposee)}, engagement ${engagement} %. Vous pourrez renégocier avec ce laboratoire dans ${DELAI_ENTRE_NEGOCIATIONS} semaines.`,
      );
    }
    setOccupe(false);
  }

  return (
    <section aria-busy={occupe} className={`${card} flex flex-col gap-3`}>
      <div className="flex flex-col gap-0.5">
        <h3 className="text-body font-semibold text-ink">{labo.nom}</h3>
        <p className={metaText}>{labo.profil}</p>
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div>
          <dt className={metaText}>Remise</dt>
          <dd className="font-display text-heading-sm font-semibold tabular-nums text-ink">{pourcentage(f.remise)}</dd>
        </div>
        <div>
          <dt className={metaText}>Relation</dt>
          <dd className="font-display text-heading-sm font-semibold tabular-nums text-ink">{Math.round(f.relation)}/100</dd>
        </div>
        <div>
          <dt className={metaText}>Engagement</dt>
          <dd className="font-display text-heading-sm font-semibold tabular-nums text-ink">{f.engagement > 0 ? pourcentage(f.engagement, 0) : "—"}</dd>
        </div>
      </dl>

      {palierPerdu && bilanManque ? (
        <p className="text-body text-alert">
          Palier perdu au bilan annuel (&laquo;&nbsp;{periodeDeJeu(bilanManque.semaine - 1)}&nbsp;&raquo;) : la remise a baissé de 3 points et la relation de 15.
          Votre engagement de {pourcentage(f.engagement, 0)} court toujours : renégociez ou relevez votre part d&apos;achat direct, sinon la même sanction
          tombera au prochain bilan.
        </p>
      ) : palierEnDanger ? (
        <p className="text-body text-alert">
          Attention : vous avez promis {pourcentage(f.engagement, 0)} en direct et vous êtes à {pourcentage(partDirect, 0)}.{" "}
          {semainesAvantBilan === 0
            ? "Le bilan annuel a lieu dès la prochaine semaine jouée"
            : `Le bilan annuel a lieu dans ${semainesAvantBilan} semaine${semainesAvantBilan > 1 ? "s" : ""} (« ${periodeDeJeu(prochainBilan)} »)`}
          {" : "}à plus de 10 points d&apos;écart, vous perdrez le palier (remise −3 points, relation −15).
        </p>
      ) : null}

      {attente !== null ? (
        <p className={metaText}>Ce laboratoire ne renégociera qu&apos;à partir de &laquo;&nbsp;{periodeDeJeu(attente)}&nbsp;&raquo;.</p>
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor={id} className="text-label font-medium text-ink">
                Part des génériques que vous promettez en direct
              </label>
              <span className="whitespace-nowrap text-label tabular-nums text-ink-2">{engagement} %</span>
            </div>
            <input
              id={id}
              type="range"
              min={0}
              max={100}
              step={5}
              value={engagement}
              aria-valuetext={`${engagement} %`}
              onChange={(e) => {
                setEngagement(Number(e.target.value));
                setProposition(null);
              }}
              // h-11 : zone de toucher de 44 px (le curseur natif ne fait que 16 px) ; anneau de focus du design système.
              className="h-11 w-full accent-[var(--accent-officine)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
            />
            <p className={metaText}>C&apos;est la part globale de vos achats de génériques passée en direct, la même pour les trois laboratoires.</p>
            {promesseIntenable ? (
              <p className={errorText}>
                {engagement} % promis contre {pourcentage(partDirect, 0)} achetés en direct : à plus de 10 points d&apos;écart, le palier sera perdu au bilan
                annuel. Relevez d&apos;abord la part d&apos;achat direct.
                {onOuvrirReglages ? (
                  <>
                    {" "}
                    <button type="button" className={`${textButton} min-h-0 text-alert`} onClick={onOuvrirReglages}>
                      Ouvrir les réglages
                    </button>
                  </>
                ) : null}
              </p>
            ) : null}
          </div>
          <button type="button" className={secondaryButton} disabled={occupe} onClick={simuler}>
            Voir sa proposition
          </button>
        </>
      )}

      {/* Région live permanente : la proposition et la confirmation s'y glissent, un lecteur d'écran les annonce. */}
      <div role="status" className="flex flex-col gap-2 empty:hidden">
        {/* Labo bloqué jusqu'à sa prochaine négociation : une proposition encore en mémoire n'est plus acceptable. */}
        {proposition && attente === null ? (
          <>
            <p className="text-body text-ink">{proposition.texte}</p>
            {offrePerdante ? (
              <p className={errorText}>
                Accepter baisserait votre remise de {((proposition.remiseActuelle - proposition.remiseProposee) * 100).toFixed(1).replace(".", ",")} points (de{" "}
                {pourcentage(proposition.remiseActuelle)} à {pourcentage(proposition.remiseProposee)}) et bloquerait ce laboratoire {DELAI_ENTRE_NEGOCIATIONS} semaines.
              </p>
            ) : null}
            <button type="button" className={offrePerdante ? secondaryButton : primaryButton} disabled={occupe} onClick={accepter}>
              {offrePerdante ? "Accepter quand même" : "Accepter"} {pourcentage(proposition.remiseProposee)}
            </button>
          </>
        ) : null}
        {confirmation ? <p className="text-body text-ink">{confirmation}</p> : null}
      </div>
    </section>
  );
}

/** Les trois génériqueurs : conditions actuelles et négociation. */
export function Fournisseurs({ detail, onOuvrirReglages }: { detail: PartieDetail; onOuvrirReglages?: () => void }) {
  const { etat } = detail;
  return (
    <div className="flex flex-col gap-4">
      <section className={`${card} flex flex-col gap-2`}>
        <h2 className={sectionTitle}>Achats directs de génériques</h2>
        <p className="text-body text-ink-2">
          Remise moyenne obtenue : <strong className="text-ink">{pourcentage(remiseMoyenne(etat.fournisseurs))}</strong> du prix fabricant (plafond légal : 40 %).
          En échange d&apos;un engagement de volume, un laboratoire accorde une meilleure remise. Si vous ne le tenez pas à la fin de l&apos;année, vous perdez le palier.
        </p>
        <p className={metaText}>
          La relation (0 à 100) mesure la confiance du laboratoire : +3 à chaque accord, +5 quand vous tenez votre engagement au bilan annuel, −15 quand vous le
          manquez. Plus elle est haute, plus il cède.
        </p>
        <p className={metaText}>
          Part des génériques achetée en direct en ce moment : {pourcentage(etat.decisions.partDirectGeneriques, 0)}.
          {onOuvrirReglages ? (
            <>
              {" "}
              <button type="button" className={`${textButton} min-h-0`} onClick={onOuvrirReglages}>
                Modifier dans Réglages
              </button>
            </>
          ) : (
            " (réglable dans Réglages)"
          )}
        </p>
      </section>
      {LABORATOIRES.map((labo) => (
        <CarteLabo key={labo.id} labo={labo} detail={detail} onOuvrirReglages={onOuvrirReglages} />
      ))}
    </div>
  );
}
