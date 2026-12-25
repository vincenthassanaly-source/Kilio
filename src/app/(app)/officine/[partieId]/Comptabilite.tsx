"use client";

import { useEffect, useState } from "react";
import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { ErrorInline } from "@/components/ErrorInline";
import { InfoIcon } from "@/components/icons";
import { Skeleton } from "@/components/skeletons/Skeleton";
import type { Centimes } from "@/lib/officine/argent";
import { PIECES_JOURNAL, balanceParClasse, cascadeResultat, type LigneCascade } from "@/lib/officine/compta/presentation";
import type { ComptabiliteDto } from "@/lib/officine/dto";
import { dateCourte, euros, eurosEntiers, pourcentage } from "@/lib/officine/format";
import { EN_CLAIR } from "@/lib/officine/pedagogie/enClair";
import { trouverTerme } from "@/lib/officine/pedagogie/glossaire";
import { card, metaText, secondaryButton } from "@/lib/ui";
import { Panneau, TITRE_SECTION } from "../editorial";
import { ecrireAdresse, lireAdresse, type VueCompta } from "./adresse";
import type { CibleExplication, Expliquer } from "./FeuilleExplication";
import { requeteCompta } from "./requeteCompta";

// Précision : euros entiers dans les états de synthèse (Résultat, Bilan) ; centimes dans les états de contrôle
// (Balance, Journal), où débit = crédit doit se vérifier au centime près.

/** Vrai signe moins (U+2212) plutôt que le trait d'union. */
const typo = (texte: string) => texte.replace("-", "−");
const entiers = (c: Centimes) => typo(eurosEntiers(c));
/** Montant d'une ligne de détail : son effet sur le solde suivant, « + » ajouté, « − » retranché. */
const effet = (c: Centimes) => (c > 0 ? `+ ${eurosEntiers(c)}` : c < 0 ? `− ${eurosEntiers(0 - c)}` : eurosEntiers(0));

/**
 * Sens d'un solde ou d'une ligne, en toutes lettres après le montant dans toutes les vues (les lettres D et C obligeaient
 * à lire une légende). Largeur fixe : les montants restent alignés, que le sens soit « débit » ou « crédit ».
 */
function Sens({ debit }: { debit: boolean }) {
  return <span className={`${LARGEUR_SENS} text-caption text-ink-3`}>{debit ? "débit" : "crédit"}</span>;
}

const LARGEUR_SENS = "inline-block w-9";
/** Retrait d'un montant sans sens (« soldé », total d'une pièce) : largeur du sens plus l'écart, pour rester aligné. */
const RETRAIT_SANS_SENS = "pr-[2.625rem]";

/** Les soldes du compte de résultat en mots simples ; le terme exact reste écrit dessous. */
const SOLDES_EN_CLAIR: Record<string, string> = {
  margeCommerciale: "Gagné sur les produits vendus",
  margeBruteGlobale: EN_CLAIR.margeBruteGlobale.clair,
  valeurAjoutee: "Après les charges externes",
  ebe: EN_CLAIR.ebe.clair,
  resultatExploitation: "Ce que dégage l'activité",
  resultatAvantImpot: "Ce qui reste avant l'impôt",
  resultatNet: "Ce qui reste à la fin",
};

/** Ce qu'ouvre un tap sur une ligne ; le montant affiché (cumul de l'exercice) la suit dans la feuille. */
function cibleDeLaLigne(ligne: LigneCascade, valeur: string, precision: string): CibleExplication | null {
  const libelle = SOLDES_EN_CLAIR[ligne.cle];
  if (ligne.cle === "ebe" || ligne.cle === "margeBruteGlobale") return { cle: ligne.cle, valeur, precision };
  if (!ligne.termeId || !trouverTerme(ligne.termeId)) return null;
  // Le résultat net mène à la CAF : la feuille dit le lien entre les deux au lieu de donner l'un pour l'autre.
  if (ligne.cle === "resultatNet")
    return {
      termeId: ligne.termeId,
      libelle,
      exact: "résultat net",
      valeur,
      precision,
      texte: "Le bénéfice de l'exercice, une fois tout payé. Pour savoir combien d'argent l'activité a vraiment dégagé, on y rajoute les amortissements : c'est la capacité d'autofinancement (CAF), expliquée dessous.",
    };
  return { termeId: ligne.termeId, valeur, precision };
}

/**
 * Une ligne du compte de résultat : détail en retrait (« + »/« − »), solde intermédiaire en mots simples avec son terme
 * exact dessous, repère CGP. Une ligne qui a une explication se touche en entier.
 */
function LigneResultat({ ligne, onExpliquer }: { ligne: LigneCascade; onExpliquer: Expliquer }) {
  const solde = ligne.niveau === "solde" || ligne.niveau === "total";
  const sous = ligne.niveau === "sousDetail";
  const montant = solde ? entiers(ligne.montant) : effet(ligne.montant);
  // EBE : deux décimales, comme dans sa feuille (« 12,77 % » ici et « 12,8 % » là-bas semblaient se contredire).
  const part = ligne.part === undefined ? "" : pourcentage(ligne.part, ligne.termeId === "ebe" ? 2 : 1);
  const clair = SOLDES_EN_CLAIR[ligne.cle];
  const cible = cibleDeLaLigne(ligne, montant, `${part ? `${part} du chiffre d'affaires, ` : ""}cumul de l'exercice`);
  const contenu = (
    <>
      <span
        className={`flex w-full items-baseline justify-between gap-2 ${
          solde ? "py-1 text-label font-semibold text-ink" : sous ? "py-0.5 pl-5 text-caption text-ink-2" : "py-1 pl-2.5 text-small text-ink-2"
        }`}
      >
        <span className="min-w-0">
          {clair ?? ligne.libelle}
          {cible ? <InfoIcon size={14} className="ml-1.5 inline-block align-[-2px] text-ink-3" /> : null}
        </span>
        <span className="flex shrink-0 items-baseline gap-2 tabular-nums">
          <span className="whitespace-nowrap text-right">{montant}</span>
          <span className="w-14 text-right text-caption font-normal text-ink-2">
            {part}
            {part ? <span className="sr-only"> du chiffre d&apos;affaires</span> : null}
          </span>
        </span>
      </span>
      {clair || ligne.reference !== undefined || ligne.note ? (
        <span className={`flex flex-col pb-1.5 ${solde ? "" : "pl-2.5"}`}>
          {clair ? <span className="text-caption text-ink-2">{ligne.libelle}</span> : null}
          {ligne.reference !== undefined ? <span className="text-caption text-ink-2 tabular-nums">Secteur : {pourcentage(ligne.reference)} du CA</span> : null}
          {ligne.note ? <span className="text-caption text-ink-2">{ligne.note}</span> : null}
        </span>
      ) : null}
    </>
  );
  return (
    <div className={`flex flex-col ${solde ? "border-t border-line" : ""} ${ligne.niveau === "total" ? "border-t-2" : ""}`}>
      {cible ? (
        <button
          type="button"
          onClick={() => onExpliquer(cible)}
          className="-mx-2 flex min-h-11 flex-col justify-center rounded-xl px-2 pt-1 text-left transition-colors hover:bg-surface-alt active:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kcal"
        >
          {contenu}
          <span className="sr-only">Voir l&apos;explication</span>
        </button>
      ) : (
        <div className={`flex flex-col ${solde ? "pt-1" : ""}`}>{contenu}</div>
      )}
    </div>
  );
}

function Resultat({ compta, onExpliquer }: { compta: ComptabiliteDto; onExpliquer: Expliquer }) {
  const { chiffreAffaires, lignes } = cascadeResultat(compta.compteDeResultat, { cloture: compta.exercice.cloture });
  if (chiffreAffaires === 0) {
    return (
      <Panneau titre="Compte de résultat">
        <p className="text-body text-ink-2">Aucune vente pour le moment : joue une première semaine pour voir le compte de résultat se remplir.</p>
      </Panneau>
    );
  }
  return (
    <Panneau titre="Compte de résultat" className="gap-0!">
      <div className="mt-0.5 flex items-baseline justify-between gap-3 border-t border-line pb-1.5 pt-1 text-body font-semibold text-ink">
        <span className="flex flex-col">
          {EN_CLAIR.chiffreAffaires.clair}
          <span className="text-caption font-normal text-ink-2">Chiffre d&apos;affaires</span>
        </span>
        <span className="flex items-baseline gap-2 tabular-nums">
          <span className="font-display text-heading-sm text-right">{entiers(chiffreAffaires)}</span>
          <span className="w-14 text-right text-caption font-normal text-ink-3">100 %</span>
        </span>
      </div>
      {lignes.map((l) => (
        <LigneResultat key={l.cle} ligne={l} onExpliquer={onExpliquer} />
      ))}
      <p className={`${metaText} pt-1.5`}>Montants arrondis à l&apos;euro ligne par ligne : une somme peut différer d&apos;un euro.</p>
    </Panneau>
  );
}

/** Ligne de bilan : sans colonne de pourcentage, le montant va jusqu'au bord de la carte. */
function LigneBilan({ libelle, montant, fort = false }: { libelle: string; montant: Centimes; fort?: boolean }) {
  return (
    <div className={`flex items-baseline justify-between gap-3 py-2 ${fort ? "mt-1 border-t-2 border-line text-body font-semibold text-ink" : "border-b border-line/70 text-label text-ink-2 last:border-b-0"}`}>
      <span className="min-w-0">{libelle}</span>
      <span className={`shrink-0 whitespace-nowrap text-right tabular-nums ${fort ? "font-display text-heading-sm" : ""}`}>{entiers(montant)}</span>
    </div>
  );
}

function BilanVue({ compta }: { compta: ComptabiliteDto }) {
  const { bilan } = compta;
  return (
    <div className="flex flex-col gap-3">
      <Panneau titre="Ce que possède l'officine">
        <p className={metaText}>Actif</p>
        {bilan.actif.map((l) => (
          <LigneBilan key={l.poste} libelle={l.libelle} montant={l.montant} />
        ))}
        <LigneBilan libelle="Total actif" montant={bilan.totalActif} fort />
      </Panneau>
      <Panneau titre="D'où vient cet argent">
        <p className={metaText}>Passif : ce qu&apos;elle doit, et ce qui t&apos;appartient</p>
        {bilan.passif.map((l) => (
          <LigneBilan key={l.poste} libelle={l.libelle} montant={l.montant} />
        ))}
        <LigneBilan libelle="Total passif" montant={bilan.totalPassif} fort />
      </Panneau>
      {bilan.equilibre ? <p className={metaText}>Le bilan est équilibré : total actif = total passif.</p> : null}
    </div>
  );
}

function MontantSens({ montant, debit }: { montant: Centimes; debit: boolean }) {
  return (
    <span className="flex shrink-0 items-baseline gap-1.5 whitespace-nowrap tabular-nums">
      <span className="text-right">{euros(montant)}</span>
      <Sens debit={debit} />
    </span>
  );
}

const LEGENDE_SENS =
  "Montants au centime. Chaque écriture porte la même somme au débit d'un compte et au crédit d'un autre : un achat de médicaments va au débit des achats (6071) et au crédit du fournisseur (401) tant qu'il n'est pas payé.";

function BalanceVue({ compta }: { compta: ComptabiliteDto }) {
  const b = balanceParClasse(compta.balance);
  return (
    <section className={`${card} flex flex-col gap-3`}>
      <div className="flex flex-col gap-0.5">
        <h2 className={TITRE_SECTION}>Balance générale</h2>
        <p className={metaText}>Solde de chaque compte, par classe du plan comptable. {LEGENDE_SENS}</p>
      </div>
      {b.classes.map((c) => {
        const debiteur = c.soldeDebiteur > 0;
        return (
          <section key={c.classe} className="flex flex-col">
            <h3 className="text-label font-semibold text-ink">
              Classe {c.classe} · {c.libelle}
            </h3>
            <ul className="flex flex-col divide-y divide-line">
              {c.lignes.map((l) => {
                const solde = l.soldeDebiteur > 0 || l.soldeCrediteur > 0;
                return (
                  <li key={l.compte} className={`flex items-baseline justify-between gap-3 py-1.5 text-small ${solde ? "text-ink-2" : "text-ink-3"}`}>
                    <span className="min-w-0">
                      <span className="tabular-nums text-ink-3">{l.compte}</span> {l.libelle}
                    </span>
                    {solde ? (
                      <MontantSens montant={l.soldeDebiteur > 0 ? l.soldeDebiteur : l.soldeCrediteur} debit={l.soldeDebiteur > 0} />
                    ) : (
                      <span className={`shrink-0 ${RETRAIT_SANS_SENS}`}>soldé</span>
                    )}
                  </li>
                );
              })}
            </ul>
            <div className="flex items-baseline justify-between gap-3 border-t border-line py-1.5 text-small font-semibold text-ink">
              <span>Total classe {c.classe}</span>
              {c.soldeDebiteur > 0 || c.soldeCrediteur > 0 ? (
                <MontantSens montant={debiteur ? c.soldeDebiteur : c.soldeCrediteur} debit={debiteur} />
              ) : (
                <span className={`shrink-0 ${RETRAIT_SANS_SENS}`}>soldé</span>
              )}
            </div>
          </section>
        );
      })}
      <div className="flex flex-col gap-0.5 border-t-2 border-line pt-2 text-small font-semibold text-ink">
        <div className="flex items-baseline justify-between gap-3">
          <span>Total des soldes débiteurs</span>
          <MontantSens montant={b.totalDebiteur} debit />
        </div>
        <div className="flex items-baseline justify-between gap-3">
          <span>Total des soldes créditeurs</span>
          <MontantSens montant={b.totalCrediteur} debit={false} />
        </div>
        {b.equilibree ? <p className={`${metaText} font-normal`}>Total des soldes débiteurs = total des soldes créditeurs : la balance est équilibrée.</p> : null}
      </div>
    </section>
  );
}

function JournalVue({ compta, onPlus }: { compta: ComptabiliteDto; onPlus: () => void }) {
  if (compta.journal.length === 0) return <p className={metaText}>Aucune écriture pour le moment.</p>;
  const affichees = compta.journal.length;
  const total = compta.journalPiecesTotal;
  return (
    <section className={`${card} flex flex-col gap-3`}>
      <div className="flex flex-col gap-0.5">
        <h2 className={TITRE_SECTION}>Écritures</h2>
        <p className={metaText}>
          {affichees < total ? `Les ${affichees} pièces les plus récentes sur ${total}, ` : `Les ${total} pièces, `}
          de la plus récente à la plus ancienne. {LEGENDE_SENS}
        </p>
      </div>
      <ol className="flex flex-col divide-y divide-line">
        {compta.journal.map((p) => (
          <li key={p.piece} className="py-2">
            <article aria-label={`${dateCourte(p.date)} ${p.date.slice(0, 4)}, ${p.libelle}`} className="flex flex-col gap-0.5">
              <header className="flex items-baseline justify-between gap-3 text-small font-semibold text-ink">
                <span className="min-w-0">
                  <span className="tabular-nums text-ink-3">
                    {dateCourte(p.date)} {p.date.slice(0, 4)}
                  </span>{" "}
                  · {p.libelle}
                </span>
              </header>
              <ul className="flex flex-col">
                {p.lignes.map((l, i) => {
                  const debit = l.debit > 0;
                  return (
                    <li key={`${l.compte}-${i}`} data-sens={debit ? "D" : "C"} className={`flex items-baseline justify-between gap-3 text-caption text-ink-2 ${debit ? "" : "pl-4"}`}>
                      <span className="min-w-0">
                        <span className="tabular-nums text-ink-3">{l.compte}</span> {l.libelleCompte}
                      </span>
                      <MontantSens montant={debit ? l.debit : l.credit} debit={debit} />
                    </li>
                  );
                })}
              </ul>
              <p className="flex items-baseline justify-between gap-3 text-caption text-ink-3">
                <span>Total débit = total crédit</span>
                <span className={`whitespace-nowrap ${RETRAIT_SANS_SENS} tabular-nums`}>{euros(p.total)}</span>
              </p>
            </article>
          </li>
        ))}
      </ol>
      {affichees < total ? (
        <button type="button" className={`${secondaryButton} min-h-11 self-center text-label`} onClick={onPlus}>
          Afficher {Math.min(PIECES_JOURNAL, total - affichees)} pièces plus anciennes
        </button>
      ) : null}
    </section>
  );
}

/** Texte de la période : l'exercice pour le résultat ; une situation à date pour le bilan ; un cumul depuis l'ouverture pour balance et journal. */
function textePeriode(compta: ComptabiliteDto, vue: VueCompta, avecExercice: boolean): string {
  const { exercice, exercices } = compta;
  const premier = exercices[0]?.annee === exercice.annee;
  // L'exercice est l'année civile ; le premier commence à la reprise de l'officine.
  const debut = premier ? exercice.debut : `${exercice.annee}-01-01`;
  const fin = `${dateCourte(exercice.fin)} ${exercice.annee}`;
  const prefixe = avecExercice ? `Exercice ${exercice.annee} (${exercice.cloture ? "clos" : "en cours"}) · ` : "";
  if (vue === "bilan") return `${prefixe}${exercice.cloture ? "bilan arrêté au" : "situation au"} ${fin}`;
  if (vue === "balance" || vue === "journal") return `${prefixe}cumul depuis l'ouverture, arrêté au ${fin}`;
  if (debut === exercice.fin) return `${prefixe}ouverture le ${fin}`;
  return `${prefixe}du ${dateCourte(debut)} au ${fin}, cumul de l'exercice`;
}

/** Comptabilité de la partie, par exercice : la vue choisie dans les Livres (résultat, bilan, balance ou journal). */
export function Comptabilite({ partieId, semaine, vue, onExpliquer }: { partieId: string; semaine: number; vue: VueCompta; onExpliquer: Expliquer }) {
  const [annee, setAnneeLocale] = useState<number | undefined>(() => lireAdresse().annee);
  const [piecesJournal, setPiecesJournal] = useState(PIECES_JOURNAL);
  const setAnnee = (a: number) => {
    setAnneeLocale(a);
    ecrireAdresse("exercice", String(a));
  };
  const { data, isPending, isPlaceholderData, error, refetch } = useQuery({
    ...requeteCompta(partieId, semaine, annee, piecesJournal),
    // Changer d'exercice ou jouer une semaine garde l'écran précédent (et le sélecteur) le temps du chargement.
    placeholderData: keepPreviousData,
  });

  // Derniers exercices connus : le sélecteur reste là même si un chargement échoue, pour revenir à un autre exercice.
  const [exercicesConnus, setExercicesConnus] = useState<{ liste: ComptabiliteDto["exercices"]; affiche: number } | null>(null);
  if (data && (exercicesConnus?.liste !== data.exercices || exercicesConnus.affiche !== data.exercice.annee)) {
    setExercicesConnus({ liste: data.exercices, affiche: data.exercice.annee });
  }
  const plusieurs = exercicesConnus !== null && exercicesConnus.liste.length > 1;

  // Exercice demandé absent (`?exercice=1999`) : le serveur répond avec le plus récent ; l'état et l'adresse suivent les chiffres.
  const anneeRecue = data && !isPlaceholderData ? data.exercice.annee : undefined;
  if (anneeRecue !== undefined && annee !== undefined && anneeRecue !== annee) setAnneeLocale(anneeRecue);
  useEffect(() => {
    const demandee = lireAdresse().annee;
    if (anneeRecue !== undefined && demandee !== undefined && demandee !== anneeRecue) ecrireAdresse("exercice", String(anneeRecue));
  }, [anneeRecue]);
  const anneeDuMenu =
    exercicesConnus && annee !== undefined && exercicesConnus.liste.some((e) => e.annee === annee) ? annee : exercicesConnus?.affiche;

  return (
    <div className="flex flex-col gap-2.5">
      {/* Ligne de période : le choix de l'exercice y tient dans un menu compact, au lieu d'un contrôle de plus au-dessus des chiffres. */}
      <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
        {plusieurs && exercicesConnus ? (
          <select
            aria-label="Exercice"
            className="min-h-11 rounded-xl border border-control-border bg-surface px-2.5 text-small font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
            value={String(anneeDuMenu)}
            onChange={(e) => setAnnee(Number(e.target.value))}
          >
            {exercicesConnus.liste.map((e) => (
              <option key={e.annee} value={String(e.annee)}>
                {`Exercice ${e.annee} ${e.cloture ? "(clos)" : "(en cours)"}`}
              </option>
            ))}
          </select>
        ) : null}
        {data ? (
          <p className={`${metaText} min-w-56 flex-1`}>{textePeriode(data, vue, !plusieurs)}</p>
        ) : null}
      </div>
      {isPending ? (
        // Squelette à la forme d'un état : un titre puis des lignes libellé / montant, et non un bloc uni.
        <div aria-busy="true" className={`${card} flex flex-col gap-2.5`}>
          <span className="sr-only">Chargement de la comptabilité…</span>
          <Skeleton className="h-5 w-2/5 rounded-md" />
          {Array.from({ length: 8 }, (_, i) => (
            <div key={i} aria-hidden="true" className="flex items-center justify-between gap-6">
              <Skeleton className={`h-4 rounded-md ${i % 3 === 0 ? "w-1/2" : i % 3 === 1 ? "w-2/3" : "w-2/5"}`} />
              <Skeleton className="h-4 w-20 rounded-md" />
            </div>
          ))}
        </div>
      ) : !data ? (
        <ErrorInline niveau={2} message={error?.message ?? "Impossible de charger la comptabilité. Réessaie."} retry={() => void refetch()} />
      ) : (
        <div aria-busy={isPlaceholderData} className={`flex flex-col gap-3 transition-opacity duration-150 ease-[var(--ease-out)] ${isPlaceholderData ? "opacity-60" : ""}`}>
          {vue === "resultat" ? (
            <Resultat compta={data} onExpliquer={onExpliquer} />
          ) : vue === "bilan" ? (
            <BilanVue compta={data} />
          ) : vue === "balance" ? (
            <BalanceVue compta={data} />
          ) : (
            <JournalVue compta={data} onPlus={() => setPiecesJournal((n) => n + PIECES_JOURNAL)} />
          )}
        </div>
      )}
    </div>
  );
}
