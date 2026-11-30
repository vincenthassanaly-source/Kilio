import type { ReactNode } from "react";
import type { PartieDetail } from "@/lib/officine/dto";
import { dateCourte, eurosEntiers, pourcentage } from "@/lib/officine/format";
import { trouverTerme } from "@/lib/officine/pedagogie/glossaire";
import { card, eyebrow, metaText, sectionTitle } from "@/lib/ui";
import { BarresJours, Sparkline } from "./Graphiques";

const LIEN_COMPRENDRE =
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
      <p className={`font-display text-xl font-semibold tabular-nums ${alerte ? "text-alert" : "text-ink"}`}>{valeur}</p>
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

/** Tableau de bord d'une partie : la dernière semaine jouée, ses alertes et l'évolution récente. */
export function TableauDeBord({ detail, onComprendre }: { detail: PartieDetail } & Notions) {
  const rapport = detail.dernierRapport;
  if (!rapport) return <Depart detail={detail} />;

  const partMarge = rapport.chiffreAffaires > 0 ? rapport.margeBruteGlobale / rapport.chiffreAffaires : 0;
  return (
    <div className="flex flex-col gap-4">
      <Bloc
        titre={`Semaine du ${dateCourte(rapport.debut)} au ${dateCourte(rapport.fin)}`}
        enfants={
          <div className="grid grid-cols-2 gap-3">
            <Indicateur libelle="Chiffre d'affaires" valeur={eurosEntiers(rapport.chiffreAffaires)} aide={`${rapport.joursOuvres} jours d'ouverture`} />
            <Indicateur
              libelle="Marge brute globale"
              valeur={eurosEntiers(rapport.margeBruteGlobale)}
              aide={`${pourcentage(partMarge)} du CA`}
              notions={["mbg"]}
              onComprendre={onComprendre}
            />
            <Indicateur libelle="Trésorerie" valeur={eurosEntiers(rapport.tresorerie)} alerte={rapport.tresorerie < 0} />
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
        titre="Évolution récente"
        enfants={
          <>
            <div className="flex flex-col gap-1">
              <p className={eyebrow}>Chiffre d&apos;affaires hebdomadaire</p>
              <Sparkline valeurs={detail.historique.map((p) => p.chiffreAffaires)} ariaLabel="Évolution du chiffre d'affaires hebdomadaire" />
            </div>
            <div className="flex flex-col gap-1">
              <p className={eyebrow}>Trésorerie</p>
              <Sparkline valeurs={detail.historique.map((p) => p.tresorerie)} ariaLabel="Évolution de la trésorerie" />
            </div>
          </>
        }
      />
    </div>
  );
}
