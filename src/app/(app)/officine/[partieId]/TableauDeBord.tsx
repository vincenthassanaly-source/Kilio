import type { ReactNode } from "react";
import type { PartieDetail } from "@/lib/officine/dto";
import { dateCourte, eurosEntiers, periodeDeJeu, pourcentage } from "@/lib/officine/format";
import { resumerPeriode } from "@/lib/officine/resume";
import { trouverTerme } from "@/lib/officine/pedagogie/glossaire";
import { card, eyebrow, metaText, sectionTitle } from "@/lib/ui";
import { BarresJours, Sparkline } from "./Graphiques";

export const LIEN_COMPRENDRE =
  "relative self-start rounded text-label font-semibold text-[var(--accent-officine)] hover:underline after:absolute after:-inset-x-1 after:-inset-y-3 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2";

type Notions = { onComprendre?: (termeId: string) => void };

function Indicateur({
  libelle,
  valeur,
  aide,
  alerte = false,
  notions = [],
  onComprendre,
}: {
  libelle: string;
  valeur: string;
  aide?: string;
  alerte?: boolean;
  /** Identifiants des notions du glossaire expliquant ce chiffre (onglet « Savoir »). */
  notions?: string[];
} & Notions) {
  const liens = onComprendre ? notions.flatMap((id) => trouverTerme(id) ?? []) : [];
  return (
    <div className="flex flex-col gap-0.5 rounded-row border border-line bg-surface p-3.5 shadow-card">
      <p className={eyebrow}>{libelle}</p>
      {/* 22 px (`text-heading`, chiffre-clé de carte) ; `overflow-wrap:anywhere` : un montant à 7-8 chiffres coupe au lieu de déborder de la carte. */}
      <p className={`font-display text-heading font-semibold tabular-nums [overflow-wrap:anywhere] ${alerte ? "text-alert" : "text-ink"}`}>{valeur}</p>
      {aide ? <p className={metaText}>{aide}</p> : null}
      {liens.length > 0 ? (
        <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-2">
          {liens.map((terme) => (
            <button key={terme.id} type="button" className={LIEN_COMPRENDRE} aria-label={`Comprendre : ${terme.terme}`} onClick={() => onComprendre?.(terme.id)}>
              {liens.length > 1 ? (terme.sigle ?? terme.terme) : "Comprendre"}
            </button>
          ))}
        </div>
      ) : null}
    </div>
  );
}

function Bloc({ titre, enfants }: { titre: string; enfants: ReactNode }) {
  return (
    <section className={`${card} flex flex-col gap-3`}>
      <h2 className={sectionTitle}>{titre}</h2>
      {enfants}
    </section>
  );
}

/** Situation de départ, avant la première semaine jouée. */
function Depart({ detail }: { detail: PartieDetail }) {
  const { etat } = detail;
  return (
    <div className="flex flex-col gap-4">
      <Bloc
        titre="Votre officine à la reprise"
        enfants={
          <>
            <p className="text-body text-ink-2">
              Aucune semaine n&apos;a encore été jouée. Voici la situation le jour de la signature : réglez vos choix dans l&apos;onglet Réglages,
              puis jouez votre première semaine.
            </p>
            <div className="grid grid-cols-2 gap-3">
              <Indicateur libelle="Chiffre d'affaires annuel" valeur={eurosEntiers(etat.chiffreAffaires)} aide="Hors taxes" />
              <Indicateur libelle="EBE de référence" valeur={eurosEntiers(etat.profil.ebe)} aide={`${pourcentage(etat.profil.ebe / etat.chiffreAffaires)} du CA`} />
              <Indicateur libelle="Emprunt" valeur={eurosEntiers(etat.pret.capital)} aide={`${pourcentage(etat.pret.tauxAnnuel)} sur ${etat.pret.dureeMois / 12} ans`} />
              <Indicateur libelle="Mensualité" valeur={eurosEntiers(etat.pret.mensualite)} aide="Prélevée chaque fin de mois" />
              <Indicateur libelle="Trésorerie" valeur={eurosEntiers(etat.soldes["512"] ?? 0)} />
              <Indicateur libelle="Stock" valeur={eurosEntiers(etat.stockCout)} aide={`Visé : ${etat.decisions.joursStockCible} jours`} />
            </div>
          </>
        }
      />
    </div>
  );
}

/** « +44 055 € » / « −1 200 € » : écart signé entre deux montants en centimes. */
function ecart(avant: number, apres: number): string {
  const d = apres - avant;
  return `${d > 0 ? "+" : d < 0 ? "−" : ""}${eurosEntiers(Math.abs(d))}`;
}

/** Ce que le Bord ferait disparaître après une série de semaines jouées d'un coup : évolution et alertes des semaines sautées. */
function ResumePeriode({ detail, depuis }: { detail: PartieDetail; depuis: number }) {
  const resume = resumerPeriode(detail.historique, depuis, detail.partie.semaine);
  if (!resume) return null;
  return (
    <Bloc
      titre={`Pendant ces ${resume.semaines} semaines`}
      enfants={
        <>
          <p className="text-body text-ink-2">
            Chiffre d&apos;affaires cumulé : <strong className="text-ink">{eurosEntiers(resume.chiffreAffaires)}</strong>
          </p>
          <dl className="flex flex-col gap-1.5">
            {resume.evolutions.map((e) => (
              <div key={e.libelle} className="flex flex-col">
                <dt className={metaText}>{e.libelle}</dt>
                <dd className="text-body tabular-nums text-ink">
                  {e.avant === null ? eurosEntiers(e.apres) : `${eurosEntiers(e.avant)} → ${eurosEntiers(e.apres)} (${ecart(e.avant, e.apres)})`}
                </dd>
              </div>
            ))}
          </dl>
          {resume.alertes.length > 0 ? (
            <>
              <p className={eyebrow}>À retenir sur la période</p>
              <ul className="flex flex-col gap-2">
                {resume.alertes.map((a) => (
                  <li key={a.texte} className="text-body text-ink">
                    <span className="text-ink-3">{periodeDeJeu(a.semaine)} · </span>
                    {a.texte}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
        </>
      }
    />
  );
}

/** Tableau de bord d'une partie : la dernière semaine jouée, ses alertes et l'évolution récente. */
export function TableauDeBord({ detail, onComprendre, periodeJouee }: { detail: PartieDetail; periodeJouee?: { depuis: number } } & Notions) {
  const rapport = detail.dernierRapport;
  if (!rapport) return <Depart detail={detail} />;

  const partMarge = rapport.chiffreAffaires > 0 ? rapport.margeBruteGlobale / rapport.chiffreAffaires : 0;
  // Semaine précédente : de quoi dire si la trésorerie ou le chiffre d'affaires ont bougé (« Rien à signaler » ne suffit pas).
  const precedente = detail.historique.find((p) => p.semaine === detail.partie.semaine - 1);
  return (
    <div className="flex flex-col gap-4">
      {periodeJouee ? <ResumePeriode detail={detail} depuis={periodeJouee.depuis} /> : null}
      <Bloc
        titre={`Semaine du ${dateCourte(rapport.debut)} au ${dateCourte(rapport.fin)}`}
        enfants={
          <div className="grid grid-cols-2 gap-3">
            <Indicateur libelle="Chiffre d'affaires" valeur={eurosEntiers(rapport.chiffreAffaires)} aide={`${rapport.joursOuvres} jours d'ouverture${precedente ? ` · ${ecart(precedente.chiffreAffaires, rapport.chiffreAffaires)} vs semaine précédente` : ""}`}
            />
            <Indicateur
              libelle="Marge brute globale"
              valeur={eurosEntiers(rapport.margeBruteGlobale)}
              aide={`${pourcentage(partMarge)} du CA`}
              notions={["mbg"]}
              onComprendre={onComprendre}
            />
            <Indicateur
              libelle="Trésorerie"
              valeur={eurosEntiers(rapport.tresorerie)}
              alerte={rapport.tresorerie < 0}
              aide={precedente ? `${ecart(precedente.tresorerie, rapport.tresorerie)} vs semaine précédente` : undefined}
            />
            <Indicateur
              libelle="Stock"
              valeur={`${Math.round(rapport.joursDeStock)} jours`}
              aide={`Taux de service ${pourcentage(rapport.tauxDeService)}`}
              notions={["rotation-jours-de-stock", "taux-de-service"]}
              onComprendre={onComprendre}
            />
            <Indicateur libelle="À encaisser (tiers payant)" valeur={eurosEntiers(rapport.creancesTiersPayant)} notions={["tiers-payant"]} onComprendre={onComprendre} />
            <Indicateur libelle="À payer (fournisseurs)" valeur={eurosEntiers(rapport.dettesFournisseurs)} />
          </div>
        }
      />

      <Bloc
        titre="À retenir"
        enfants={
          rapport.alertes.length === 0 ? (
            <p className={metaText}>Rien à signaler cette semaine.</p>
          ) : (
            <ul className="flex flex-col gap-2">
              {rapport.alertes.map((alerte) => (
                <li key={alerte} className="text-body text-ink">
                  {alerte}
                </li>
              ))}
            </ul>
          )
        }
      />

      {rapport.reformes.map((reforme) => (
        <Bloc
          key={reforme.id}
          titre={reforme.titre}
          enfants={<p className="text-body text-ink-2">{reforme.resume}</p>}
        />
      ))}

      <Bloc
        titre="Ventes de la semaine"
        enfants={
          <>
            <BarresJours jours={rapport.parJour} />
            <p className={metaText}>
              {Math.round(rapport.boites).toLocaleString("fr-FR")} boîtes remboursables dispensées, environ {Math.round(rapport.ordonnances).toLocaleString("fr-FR")} ordonnances.
            </p>
          </>
        }
      />

      <Bloc
        titre={detail.historique.length >= 2 ? `Sur les ${detail.historique.length} dernières semaines` : "Évolution"}
        enfants={
          <>
            <div className="flex flex-col gap-1">
              <p className={eyebrow}>Chiffre d&apos;affaires hebdomadaire</p>
              <Sparkline
                valeurs={detail.historique.map((p) => p.chiffreAffaires)}
                dates={detail.historique.map((p) => p.debut)}
                formater={eurosEntiers}
                ariaLabel="Évolution du chiffre d'affaires hebdomadaire"
              />
            </div>
            <div className="flex flex-col gap-1">
              <p className={eyebrow}>Trésorerie</p>
              <Sparkline
                valeurs={detail.historique.map((p) => p.tresorerie)}
                dates={detail.historique.map((p) => p.debut)}
                formater={eurosEntiers}
                ariaLabel="Évolution de la trésorerie"
              />
            </div>
          </>
        }
      />
    </div>
  );
}
