"use client";

import { useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { lireComptabilite } from "@/app/actions/officine";
import { ErrorInline } from "@/components/ErrorInline";
import { SegmentedControl, type SegmentOption } from "@/components/SegmentedControl";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { lireResultat } from "@/lib/films/lire";
import type { ComptabiliteDto } from "@/lib/officine/dto";
import { dateCourte, euros, eurosEntiers, pourcentage } from "@/lib/officine/format";
import { fail } from "@/lib/actions/result";
import { isNetworkError } from "@/lib/network";
import { queryKeys } from "@/lib/query/keys";
import { card, metaText, sectionTitle } from "@/lib/ui";

type Vue = "resultat" | "bilan" | "balance" | "journal";

const VUES: readonly SegmentOption<Vue>[] = [
  { value: "resultat", label: "Résultat" },
  { value: "bilan", label: "Bilan" },
  { value: "balance", label: "Balance" },
  { value: "journal", label: "Journal" },
];

/** Une ligne d'état : le libellé à gauche, le montant et sa part du CA alignés en colonnes à droite. */
function Ligne({ libelle, montant, fort = false, part }: { libelle: string; montant: number; fort?: boolean; part?: string }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-1.5 ${fort ? "border-t border-line font-semibold text-ink" : "text-ink-2"}`}>
      <span className="text-body">{libelle}</span>
      <span className="flex items-baseline gap-2 text-body tabular-nums">
        <span className="text-right">{eurosEntiers(montant)}</span>
        <span className="w-14 text-right text-caption text-ink-3">{part ?? ""}</span>
      </span>
    </div>
  );
}

/** Période à laquelle se rapportent les chiffres : l'exercice, pas la semaine affichée dans le Bord. */
function Periode({ compta }: { compta: ComptabiliteDto }) {
  const { exercice } = compta;
  return (
    <p className={metaText}>
      Exercice {exercice.annee} ({exercice.cloture ? "clos" : "en cours"}) · du {dateCourte(exercice.debut)} au {dateCourte(exercice.fin)} {exercice.annee}
    </p>
  );
}

function Resultat({ compta }: { compta: ComptabiliteDto }) {
  const r = compta.compteDeResultat;
  const ratios = compta.ratios;
  if (r.chiffreAffaires === 0) {
    return (
      <section className={`${card} flex flex-col gap-1`}>
        <h2 className={sectionTitle}>Compte de résultat</h2>
        <p className="text-body text-ink-2">Aucune vente pour le moment : jouez une première semaine pour voir le compte de résultat se remplir.</p>
      </section>
    );
  }
  return (
    <section className={`${card} flex flex-col`}>
      <h2 className={sectionTitle}>Compte de résultat</h2>
      <p className={`${metaText} pb-1`}>Cumul de l&apos;exercice, et non de la dernière semaine affichée dans le Bord.</p>
      <Ligne libelle="Chiffre d'affaires" montant={r.chiffreAffaires} fort />
      <Ligne libelle="Marge commerciale" montant={r.margeCommerciale} />
      <Ligne libelle="Marge brute globale" montant={r.margeBruteGlobale} part={pourcentage(ratios.margeBruteGlobale)} fort />
      <Ligne libelle="Charges externes" montant={r.chargesExternes} part={pourcentage(ratios.chargesExternes)} />
      <Ligne libelle="Impôts et taxes" montant={r.impotsTaxes} />
      <Ligne libelle="Frais de personnel" montant={r.fraisPersonnel} part={pourcentage(ratios.fraisPersonnel)} />
      <Ligne libelle="Cotisations de l'exploitant" montant={r.cotisationsExploitant} />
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
  const { bilan, exercice } = compta;
  return (
    <div className="flex flex-col gap-4">
      <p className={metaText}>
        Bilan arrêté au {dateCourte(exercice.fin)} {exercice.annee}.
      </p>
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
      {bilan.equilibre ? <p className={metaText}>Le bilan est équilibré : total actif = total passif.</p> : null}
    </div>
  );
}

function BalanceVue({ compta }: { compta: ComptabiliteDto }) {
  return (
    <section className={`${card} flex flex-col`}>
      <h2 className={sectionTitle}>Balance générale</h2>
      <ul className="flex flex-col divide-y divide-line">
        {compta.balance.map((l) => {
          const debiteur = l.soldeDebiteur > 0;
          return (
            <li key={l.compte} className="flex items-baseline justify-between gap-3 py-1.5 text-body text-ink-2">
              <span>
                <span className="tabular-nums text-ink-3">{l.compte}</span> {l.libelle}
              </span>
              <span className="flex items-baseline gap-1.5 tabular-nums">
                <span className="text-right">{euros(debiteur ? l.soldeDebiteur : l.soldeCrediteur)}</span>
                <abbr title={debiteur ? "solde débiteur" : "solde créditeur"} className="w-3 text-caption text-ink-3 no-underline">
                  {debiteur ? "D" : "C"}
                </abbr>
              </span>
            </li>
          );
        })}
      </ul>
      <p className={metaText}>Solde de chaque compte : D = débiteur (au débit), C = créditeur (au crédit).</p>
    </section>
  );
}

function JournalVue({ compta }: { compta: ComptabiliteDto }) {
  if (compta.journal.length === 0) return <p className={metaText}>Aucune écriture pour le moment.</p>;
  // Les écritures de la semaine jouée d'abord : on n'a pas à défiler trois écrans pour les trouver.
  const recentes = [...compta.journal].reverse();
  return (
    <section className={`${card} flex flex-col`}>
      <h2 className={sectionTitle}>Dernières écritures</h2>
      <p className={`${metaText} pb-1`}>Les plus récentes en premier. D = débit, C = crédit ; le numéro entre parenthèses est le compte.</p>
      <ul className="flex flex-col divide-y divide-line">
        {recentes.map((l, i) => (
          <li key={`${l.piece}-${i}`} className="flex items-baseline justify-between gap-3 py-1.5 text-caption text-ink-2">
            <span>
              {dateCourte(l.date)} · {l.libelle} <span className="text-ink-3">({l.compte})</span>
            </span>
            <span className="shrink-0 whitespace-nowrap tabular-nums">
              <abbr title={l.debit > 0 ? "débit" : "crédit"} className="no-underline">
                {l.debit > 0 ? "D" : "C"}
              </abbr>{" "}
              {euros(l.debit > 0 ? l.debit : l.credit)}
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}

/** Comptabilité de la partie, par exercice : résultat, bilan, balance et journal. */
export function Comptabilite({ partieId, semaine }: { partieId: string; semaine: number }) {
  const [vue, setVue] = useState<Vue>("resultat");
  const [annee, setAnnee] = useState<number | undefined>(undefined);
  const { data, isPending, isPlaceholderData, error, refetch } = useQuery({
    queryKey: [...queryKeys.officineCompta(partieId), semaine, annee ?? "courant"],
    // Une erreur levée (réseau, réponse inattendue) devient un message français : seuls ceux de `fail()` s'affichent.
    queryFn: () =>
      lireResultat(
        lireComptabilite(partieId, annee).catch((e: unknown) =>
          fail(isNetworkError(e) ? "Pas de connexion : la comptabilité n'a pas pu être chargée." : "Impossible de charger la comptabilité. Réessayez."),
        ),
      ),
    // Changer d'exercice ou jouer une semaine garde l'écran précédent (et le sélecteur) le temps du chargement.
    placeholderData: keepPreviousData,
  });

  // Derniers exercices connus : le sélecteur reste là même si un chargement échoue, pour revenir à un autre exercice.
  const [exercicesConnus, setExercicesConnus] = useState<{ liste: ComptabiliteDto["exercices"]; affiche: number } | null>(null);
  if (data && (exercicesConnus?.liste !== data.exercices || exercicesConnus.affiche !== data.exercice.annee)) {
    setExercicesConnus({ liste: data.exercices, affiche: data.exercice.annee });
  }
  const optionsExercices: SegmentOption<string>[] | null =
    exercicesConnus && exercicesConnus.liste.length > 1
      ? exercicesConnus.liste.map((e) => ({
          value: String(e.annee),
          label: `${e.annee}${e.cloture ? "" : " (en cours)"}`,
          ariaLabel: `Exercice ${e.annee}${e.cloture ? " clos" : " en cours"}`,
        }))
      : null;

  return (
    <div className="flex flex-col gap-4">
      {optionsExercices && exercicesConnus ? (
        <SegmentedControl
          options={optionsExercices}
          value={String(annee ?? exercicesConnus.affiche)}
          onChange={(v) => setAnnee(Number(v))}
          ariaLabel="Exercice"
          glissant
        />
      ) : null}
      <SegmentedControl options={VUES} value={vue} onChange={setVue} ariaLabel="État comptable" glissant />
      {isPending ? (
        <Skeleton className="h-64 w-full rounded-card" />
      ) : error ? (
        <ErrorInline
          niveau={2}
          message={error.message}
          retry={() => void refetch()}
        />
      ) : (
        <div aria-busy={isPlaceholderData} className={`flex flex-col gap-4 transition-opacity ${isPlaceholderData ? "opacity-60" : ""}`}>
          {vue === "bilan" ? null : <Periode compta={data} />}
          {vue === "resultat" ? (
            <Resultat compta={data} />
          ) : vue === "bilan" ? (
            <BilanVue compta={data} />
          ) : vue === "balance" ? (
            <BalanceVue compta={data} />
          ) : (
            <JournalVue compta={data} />
          )}
        </div>
      )}
    </div>
  );
}
