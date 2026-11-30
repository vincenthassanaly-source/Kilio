"use client";

import { useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { negocier } from "@/app/actions/officine";
import { runAction } from "@/lib/actions/runAction";
import type { PartieDetail } from "@/lib/officine/dto";
import { periodeDeJeu, pourcentage } from "@/lib/officine/format";
import { LABORATOIRES, prochaineNegociation, remiseMoyenne, type Laboratoire, type ResultatNegociation } from "@/lib/officine/moteur/fournisseurs";
import { queryKeys } from "@/lib/query/keys";
import { card, metaText, primaryButton, secondaryButton, sectionTitle } from "@/lib/ui";

function CarteLabo({ labo, detail }: { labo: Laboratoire; detail: PartieDetail }) {
  const queryClient = useQueryClient();
  const { etat, partie } = detail;
  const f = etat.fournisseurs[labo.id];
  const attente = prochaineNegociation(etat, labo.id);
  const [engagement, setEngagement] = useState(Math.round((f.engagement || etat.decisions.partDirectGeneriques) * 100));
  const [proposition, setProposition] = useState<ResultatNegociation | null>(null);
  const [occupe, setOccupe] = useState(false);
  const id = `engagement-${labo.id}`;

  async function simuler() {
    setOccupe(true);
    const r = await runAction(() => negocier(partie.id, labo.id, engagement / 100));
    setOccupe(false);
    if (r.ok) setProposition(r.data.proposition);
  }

  async function accepter() {
    setOccupe(true);
    const r = await runAction(() => negocier(partie.id, labo.id, engagement / 100, true));
    setOccupe(false);
    if (r.ok) {
      setProposition(null);
      await queryClient.invalidateQueries({ queryKey: queryKeys.officine });
    }
  }

  return (
    <section className={`${card} flex flex-col gap-3`}>
      <div className="flex flex-col gap-0.5">
        <h3 className="text-body font-semibold text-ink">{labo.nom}</h3>
        <p className={metaText}>{labo.profil}</p>
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div>
          <dt className={metaText}>Remise</dt>
          <dd className="font-display text-lg font-semibold tabular-nums text-ink">{pourcentage(f.remise)}</dd>
        </div>
        <div>
          <dt className={metaText}>Relation</dt>
          <dd className="font-display text-lg font-semibold tabular-nums text-ink">{Math.round(f.relation)}/100</dd>
        </div>
        <div>
          <dt className={metaText}>Engagement</dt>
          <dd className="font-display text-lg font-semibold tabular-nums text-ink">{f.engagement > 0 ? pourcentage(f.engagement, 0) : "aucun"}</dd>
        </div>
      </dl>

      {attente !== null ? (
        <p className={metaText}>Ce laboratoire ne renégociera qu&apos;à partir de &laquo;&nbsp;{periodeDeJeu(attente)}&nbsp;&raquo;.</p>
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between">
              <label htmlFor={id} className="text-label font-medium text-ink">
                Part des génériques que vous promettez en direct
              </label>
              <span className="text-label tabular-nums text-ink-2">{engagement} %</span>
            </div>
            <input
              id={id}
              type="range"
              min={0}
              max={100}
              step={5}
              value={engagement}
              onChange={(e) => {
                setEngagement(Number(e.target.value));
                setProposition(null);
              }}
              className="w-full accent-[var(--accent-officine)]"
            />
          </div>
          <button type="button" className={secondaryButton} disabled={occupe} onClick={simuler}>
            Voir sa proposition
          </button>
          {proposition ? (
            <div className="flex flex-col gap-2" role="status">
              <p className="text-body text-ink">{proposition.texte}</p>
              <button type="button" className={primaryButton} disabled={occupe} onClick={accepter}>
                Accepter {pourcentage(proposition.remiseProposee)}
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}

/** Les trois génériqueurs : conditions actuelles et négociation. */
export function Fournisseurs({ detail }: { detail: PartieDetail }) {
  const { etat } = detail;
  return (
    <div className="flex flex-col gap-4">
      <section className={`${card} flex flex-col gap-2`}>
        <h2 className={sectionTitle}>Achats directs de génériques</h2>
        <p className="text-body text-ink-2">
          Remise moyenne obtenue : <strong className="text-ink">{pourcentage(remiseMoyenne(etat.fournisseurs))}</strong> du prix fabricant (plafond légal : 40 %).
          En échange d&apos;un engagement de volume, un laboratoire accorde une meilleure remise. Si vous ne le tenez pas à la fin de l&apos;année, vous perdez le palier.
        </p>
        <p className={metaText}>Part des génériques achetée en direct en ce moment : {pourcentage(etat.decisions.partDirectGeneriques, 0)} (réglable dans Réglages).</p>
      </section>
      {LABORATOIRES.map((labo) => (
        <CarteLabo key={labo.id} labo={labo} detail={detail} />
      ))}
    </div>
  );
}
