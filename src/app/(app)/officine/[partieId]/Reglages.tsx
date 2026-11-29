"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { changerDecisions, forkerPartie, revenirSemaine, supprimerPartie } from "@/app/actions/officine";
import { runAction } from "@/lib/actions/runAction";
import type { PartieDetail } from "@/lib/officine/dto";
import { pourcentage } from "@/lib/officine/format";
import { LIMITES_DECISIONS, type Decisions } from "@/lib/officine/moteur/etat";
import { queryKeys } from "@/lib/query/keys";
import { card, metaText, primaryButton, secondaryButton, sectionTitle } from "@/lib/ui";

type Reglage = {
  cle: keyof Decisions;
  titre: string;
  aide: string;
  pas: number;
  affichage: (valeur: number) => string;
};

const REGLAGES: Reglage[] = [
  {
    cle: "joursStockCible",
    titre: "Stock visé",
    aide: "Plus de stock, c'est moins de ruptures mais de la trésorerie immobilisée (benchmark CGP : environ 36 jours de CA).",
    pas: 1,
    affichage: (v) => `${Math.round(v)} jours`,
  },
  {
    cle: "coefficientPrixNonRemboursable",
    titre: "Prix de la vente libre",
    aide: "Les médicaments non remboursables et la parapharmacie sont à prix libre : monter augmente la marge, mais fait baisser les volumes.",
    pas: 0.01,
    affichage: (v) => `${v >= 1 ? "+" : ""}${((v - 1) * 100).toFixed(0)} % vs prix de référence`,
  },
  {
    cle: "partDirectGeneriques",
    titre: "Génériques achetés en direct",
    aide: "L'achat direct au laboratoire garde la marge du grossiste, mais exige des engagements de volume.",
    pas: 0.05,
    affichage: (v) => pourcentage(v, 0),
  },
  {
    cle: "remiseGeneriques",
    titre: "Remise sur les génériques",
    aide: "Plafonnée par la loi à 40 % du prix fabricant hors taxes.",
    pas: 0.01,
    affichage: (v) => pourcentage(v, 0),
  },
];

/** Réglages de gestion et gestion de la partie (point de reprise, copie, suppression). */
export function Reglages({ detail }: { detail: PartieDetail }) {
  const { partie, etat } = detail;
  const queryClient = useQueryClient();
  const router = useRouter();
  const [valeurs, setValeurs] = useState<Decisions>(etat.decisions);
  const [occupe, setOccupe] = useState(false);
  const [confirmerSuppression, setConfirmerSuppression] = useState(false);

  const invalider = () => queryClient.invalidateQueries({ queryKey: queryKeys.officine });
  const modifie = REGLAGES.some((r) => valeurs[r.cle] !== etat.decisions[r.cle]);

  async function enregistrer() {
    setOccupe(true);
    const resultat = await runAction(() => changerDecisions(partie.id, valeurs));
    setOccupe(false);
    if (resultat.ok) await invalider();
  }

  async function revenir() {
    const cible = Math.max(0, partie.semaine - 4);
    setOccupe(true);
    const resultat = await runAction(() => revenirSemaine(partie.id, cible));
    setOccupe(false);
    if (resultat.ok) await invalider();
  }

  async function copier() {
    setOccupe(true);
    const resultat = await runAction(() => forkerPartie(partie.id, { nom: `${partie.nom} (copie)` }));
    setOccupe(false);
    if (resultat.ok) {
      await invalider();
      router.push(`/officine/${resultat.data.id}`);
    }
  }

  async function supprimer() {
    setOccupe(true);
    const resultat = await runAction(() => supprimerPartie(partie.id));
    setOccupe(false);
    if (resultat.ok) {
      await invalider();
      router.push("/officine");
    }
  }

  return (
    <div className="flex flex-col gap-4">
      <section className={`${card} flex flex-col gap-5`}>
        <h2 className={sectionTitle}>Vos choix de gestion</h2>
        {REGLAGES.map((reglage) => {
          const { min, max } = LIMITES_DECISIONS[reglage.cle];
          const id = `reglage-${reglage.cle}`;
          return (
            <div key={reglage.cle} className="flex flex-col gap-1.5">
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor={id} className="text-label font-medium text-ink">
                  {reglage.titre}
                </label>
                <span className="text-label tabular-nums text-ink-2">{reglage.affichage(valeurs[reglage.cle])}</span>
              </div>
              <input
                id={id}
                type="range"
                min={min}
                max={max}
                step={reglage.pas}
                value={valeurs[reglage.cle]}
                onChange={(e) => setValeurs((v) => ({ ...v, [reglage.cle]: Number(e.target.value) }))}
                className="w-full accent-[var(--accent-officine)]"
              />
              <p className={metaText}>{reglage.aide}</p>
            </div>
          );
        })}
        <button type="button" className={primaryButton} disabled={!modifie || occupe} onClick={enregistrer}>
          Enregistrer les choix
        </button>
        <p className={metaText}>Les nouveaux réglages s&apos;appliquent à partir de la prochaine semaine jouée.</p>
      </section>

      <section className={`${card} flex flex-col gap-3`}>
        <h2 className={sectionTitle}>Cette partie</h2>
        <button type="button" className={secondaryButton} disabled={occupe || partie.semaine === 0} onClick={revenir}>
          Revenir 4 semaines en arrière
        </button>
        <button type="button" className={secondaryButton} disabled={occupe} onClick={copier}>
          Créer une copie pour tester une autre stratégie
        </button>
        {confirmerSuppression ? (
          <div className="flex flex-col gap-2" role="alert">
            <p className="text-body text-ink">Supprimer définitivement cette partie et tout son historique ?</p>
            <div className="flex gap-2">
              <button type="button" className={secondaryButton} onClick={() => setConfirmerSuppression(false)}>
                Annuler
              </button>
              <button type="button" className={`${secondaryButton} text-alert`} disabled={occupe} onClick={supprimer}>
                Supprimer
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className={`${secondaryButton} text-alert`} onClick={() => setConfirmerSuppression(true)}>
            Supprimer la partie
          </button>
        )}
      </section>
    </div>
  );
}
