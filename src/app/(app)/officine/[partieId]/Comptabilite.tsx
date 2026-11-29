"use client";

import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { lireComptabilite } from "@/app/actions/officine";
import { ErrorInline } from "@/components/ErrorInline";
import { SegmentedControl, type SegmentOption } from "@/components/SegmentedControl";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { lireResultat } from "@/lib/films/lire";
import type { ComptabiliteDto } from "@/lib/officine/dto";
import { dateCourte, euros, eurosEntiers, pourcentage } from "@/lib/officine/format";
import { queryKeys } from "@/lib/query/keys";
import { card, metaText, sectionTitle } from "@/lib/ui";

type Vue = "resultat" | "bilan" | "balance" | "journal";

const VUES: readonly SegmentOption<Vue>[] = [
  { value: "resultat", label: "Résultat" },
  { value: "bilan", label: "Bilan" },
  { value: "balance", label: "Balance" },
  { value: "journal", label: "Journal" },
];

function Ligne({ libelle, montant, fort = false, part }: { libelle: string; montant: number; fort?: boolean; part?: string }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-1.5 ${fort ? "border-t border-line font-semibold text-ink" : "text-ink-2"}`}>
      <span className="text-body">{libelle}</span>
      <span className="text-body tabular-nums">
        {eurosEntiers(montant)}
        {part ? <span className="ml-2 text-caption text-ink-3">{part}</span> : null}
      </span>
    </div>
  );
}

function Resultat({ compta }: { compta: ComptabiliteDto }) {
  const r = compta.compteDeResultat;
  const ratios = compta.ratios;
  return (
    <section className={`${card} flex flex-col`}>
      <h2 className={sectionTitle}>Compte de résultat</h2>
      <Ligne libelle="Chiffre d'affaires" montant={r.chiffreAffaires} fort />
      <Ligne libelle="Marge commerciale" montant={r.margeCommerciale} />
      <Ligne libelle="Marge brute globale" montant={r.margeBruteGlobale} part={pourcentage(ratios.margeBruteGlobale)} fort />
      <Ligne libelle="Charges externes" montant={r.chargesExternes} part={pourcentage(ratios.chargesExternes)} />
      <Ligne libelle="Frais de personnel" montant={r.fraisPersonnel} part={pourcentage(ratios.fraisPersonnel)} />
      <Ligne libelle="Excédent brut d'exploitation" montant={r.ebe} part={pourcentage(ratios.ebe)} fort />
      <Ligne libelle="Rémunération de l'exploitant" montant={r.remunerationExploitant} />
      <Ligne libelle="Amortissements" montant={r.dotationsAmortissements} />
      <Ligne libelle="Résultat d'exploitation" montant={r.resultatExploitation} fort />
      <Ligne libelle="Résultat financier" montant={r.resultatFinancier} />
      <Ligne libelle="Impôt sur les sociétés" montant={r.impotSurLesSocietes} />
      <Ligne libelle="Résultat net" montant={r.resultatNet} part={pourcentage(ratios.resultatNet)} fort />
    </section>
  );
}

function BilanVue({ compta }: { compta: ComptabiliteDto }) {
  const { bilan } = compta;
  return (
    <div className="flex flex-col gap-4">
      <section className={`${card} flex flex-col`}>
        <h2 className={sectionTitle}>Actif</h2>
        {bilan.actif.map((l) => (
          <Ligne key={l.poste} libelle={l.libelle} montant={l.montant} />
        ))}
        <Ligne libelle="Total actif" montant={bilan.totalActif} fort />
      </section>
      <section className={`${card} flex flex-col`}>
        <h2 className={sectionTitle}>Passif</h2>
        {bilan.passif.map((l) => (
          <Ligne key={l.poste} libelle={l.libelle} montant={l.montant} />
        ))}
        <Ligne libelle="Total passif" montant={bilan.totalPassif} fort />
      </section>
    </div>
  );
}

function BalanceVue({ compta }: { compta: ComptabiliteDto }) {
  return (
    <section className={`${card} flex flex-col`}>
      <h2 className={sectionTitle}>Balance générale</h2>
      <ul className="flex flex-col divide-y divide-line">
        {compta.balance.map((l) => (
          <li key={l.compte} className="flex items-baseline justify-between gap-3 py-1.5 text-body text-ink-2">
            <span>
              <span className="tabular-nums text-ink-3">{l.compte}</span> {l.libelle}
            </span>
            <span className="tabular-nums">{euros(l.soldeDebiteur > 0 ? l.soldeDebiteur : l.soldeCrediteur)}</span>
          </li>
        ))}
      </ul>
      <p className={metaText}>Solde de chaque compte, au débit ou au crédit selon son sens.</p>
    </section>
  );
}

function JournalVue({ compta }: { compta: ComptabiliteDto }) {
  if (compta.journal.length === 0) return <p className={metaText}>Aucune écriture pour le moment.</p>;
  return (
    <section className={`${card} flex flex-col`}>
      <h2 className={sectionTitle}>Dernières écritures</h2>
      <ul className="flex flex-col divide-y divide-line">
        {compta.journal.map((l, i) => (
          <li key={`${l.piece}-${i}`} className="flex items-baseline justify-between gap-3 py-1.5 text-caption text-ink-2">
            <span>
              {dateCourte(l.date)} · {l.libelle} <span className="text-ink-3">({l.compte})</span>
            </span>
            <span className="tabular-nums">{l.debit > 0 ? `D ${euros(l.debit)}` : `C ${euros(l.credit)}`}</span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Comptabilité de la partie : résultat, bilan, balance et journal. */
export function Comptabilite({ partieId, semaine }: { partieId: string; semaine: number }) {
  const [vue, setVue] = useState<Vue>("resultat");
  const { data, isPending, error, refetch } = useQuery({
    queryKey: [...queryKeys.officineCompta(partieId), semaine],
    queryFn: () => lireResultat(lireComptabilite(partieId)),
  });

  return (
    <div className="flex flex-col gap-4">
      <SegmentedControl options={VUES} value={vue} onChange={setVue} ariaLabel="État comptable" glissant />
      {isPending ? (
        <Skeleton className="h-64 w-full rounded-card" />
      ) : error ? (
        <ErrorInline niveau={2} message={error.message} retry={() => void refetch()} />
      ) : vue === "resultat" ? (
        <Resultat compta={data} />
      ) : vue === "bilan" ? (
        <BilanVue compta={data} />
      ) : vue === "balance" ? (
        <BalanceVue compta={data} />
      ) : (
        <JournalVue compta={data} />
      )}
    </div>
  );
}
