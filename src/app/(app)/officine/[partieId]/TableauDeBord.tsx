import { useEffect, useRef, useState, type ReactNode } from "react";
import type { PartieDetail } from "@/lib/officine/dto";
import { dateCourte, eurosEntiers, periodeDeJeu, pourcentage, retourVers } from "@/lib/officine/format";
import { amenerAuDessusDeLaBarre } from "../amenerAuDessusDeLaBarre";
import { resumerPeriode } from "@/lib/officine/resume";
import { variationTresorerie, type FluxTresorerie } from "@/lib/officine/tresorerie";
import { trouverTerme } from "@/lib/officine/pedagogie/glossaire";
import { dangerPleinButton, LIEN_COMPRENDRE, metaText, secondaryButton, textButton } from "@/lib/ui";
import { LIGNE, Lignes, Panneau, RYTHME_ONGLET, Section } from "../editorial";
import { Sparkline, VentesParJour } from "./Graphiques";

type Notions = { onComprendre?: (termeId: string) => void };

/**
 * Une ligne du carnet de chiffres : le libellé à gauche, le montant en Sora à droite sur la même ligne de base, puis
 * l'écart et les liens « Comprendre » dessous. Une ligne pleine largeur remplace la tuile de demi-largeur : « 2 320 000 € »
 * n'a plus à se rétrécir par requête de conteneur, et chaque montant s'aligne sur la même colonne de droite.
 * `grand` : les trois chiffres de tête (22 px) ; les autres restent à 17 px.
 */
function Indicateur({
  libelle,
  valeur,
  aide,
  alerte = false,
  grand = false,
  notions = [],
  onComprendre,
}: {
  libelle: string;
  valeur: string;
  aide?: string;
  alerte?: boolean;
  grand?: boolean;
  /** Identifiants des notions du glossaire expliquant ce chiffre (onglet « Savoir »). */
  notions?: string[];
} & Notions) {
  const liens = onComprendre ? notions.flatMap((id) => trouverTerme(id) ?? []) : [];
  return (
    <li className={LIGNE}>
      <div className="flex items-baseline justify-between gap-4">
        <p className="min-w-0 text-label font-medium text-ink-2">{libelle}</p>
        {/* Le montant ne se coupe jamais (pas de « € » seul à la ligne) : c'est le libellé, à gauche, qui passe à la ligne. */}
        <p
          className={`font-display ${grand ? "text-heading" : "text-heading-sm"} shrink-0 whitespace-nowrap text-right font-semibold tabular-nums ${alerte ? "text-alert" : "text-ink"}`}
        >
          {valeur}
        </p>
      </div>
      {/* Une seule notion : son lien finit la ligne d'aide, au lieu d'en occuper une de plus sous chaque chiffre. */}
      {aide || liens.length === 1 ? (
        <div className="flex items-baseline justify-between gap-3">
          <p className={`${metaText} min-w-0`}>{aide}</p>
          {liens.length === 1 ? (
            <button type="button" className={`${LIEN_COMPRENDRE} ml-auto shrink-0`} aria-label={`Comprendre : ${liens[0].terme}`} onClick={() => onComprendre?.(liens[0].id)}>
              Comprendre
            </button>
          ) : null}
        </div>
      ) : null}
      {liens.length > 1 ? (
        // `gap-y-6` : la zone de toucher de chaque lien déborde de 12 px en haut et en bas (44 px) ; à 8 px d'écart, deux liens
        // passés à la ligne se recouvraient et le tap allait au lien du dessous.
        <div className="mt-1 flex flex-wrap gap-x-4 gap-y-6">
          {liens.map((terme) => (
            <button key={terme.id} type="button" className={LIEN_COMPRENDRE} aria-label={`Comprendre : ${terme.terme}`} onClick={() => onComprendre?.(terme.id)}>
              {/* Plusieurs notions : le nom en clair de chacune, jamais un sigle seul (« BFR ») à décoder. */}
              {terme.terme}
            </button>
          ))}
        </div>
      ) : null}
    </li>
  );
}

/** Section à plat d'un onglet (voir `editorial.tsx`) ; `enfants` garde l'ancienne signature du Bloc. */
function Bloc({ titre, enfants, premier = false }: { titre: string; enfants: ReactNode; premier?: boolean }) {
  return (
    <Section titre={titre} filet={!premier}>
      {enfants}
    </Section>
  );
}

/** Situation de départ, avant la première semaine jouée. */
function Depart({ detail, onComprendre }: { detail: PartieDetail } & Notions) {
  const { etat } = detail;
  return (
    <div className={RYTHME_ONGLET}>
      <Panneau titre="Ton officine à la reprise">
        <p className="pb-2 text-body text-ink-2">
          Aucune semaine n&apos;a encore été jouée. Voici la situation le jour de la signature : règle tes choix dans l&apos;onglet Réglages,
          puis joue ta première semaine.
        </p>
        <Lignes className="border-t border-line">
          <Indicateur grand libelle="Chiffre d'affaires annuel" valeur={eurosEntiers(etat.chiffreAffaires)} aide="Hors taxes" />
          <Indicateur
            grand
            libelle="EBE de référence"
            valeur={eurosEntiers(etat.profil.ebe)}
            aide={`${pourcentage(etat.profil.ebe / etat.chiffreAffaires)} du CA`}
            notions={["ebe"]}
            onComprendre={onComprendre}
          />
          <Indicateur libelle="Emprunt" valeur={eurosEntiers(etat.pret.capital)} aide={`${pourcentage(etat.pret.tauxAnnuel)} sur ${etat.pret.dureeMois / 12} ans`} />
          <Indicateur libelle="Mensualité" valeur={eurosEntiers(etat.pret.mensualite)} aide="Prélevée chaque fin de mois" />
          <Indicateur grand libelle="Trésorerie" valeur={eurosEntiers(etat.soldes["512"] ?? 0)} notions={["fonds-de-roulement"]} onComprendre={onComprendre} />
          {/* Au départ, le stock est une valeur en euros ; ensuite le Bord le dit en jours : deux libellés distincts. */}
          <Indicateur
            libelle="Stock (valeur)"
            valeur={eurosEntiers(etat.stockCout)}
            aide={`Visé : ${etat.decisions.joursStockCible} jours de ventes`}
            notions={["rotation-jours-de-stock"]}
            onComprendre={onComprendre}
          />
        </Lignes>
      </Panneau>
    </div>
  );
}

/** « +44 055 € » / « −1 200 € » : écart signé entre deux montants en centimes. */
function ecart(avant: number, apres: number): string {
  const d = apres - avant;
  return `${d > 0 ? "+" : d < 0 ? "−" : ""}${eurosEntiers(Math.abs(d))}`;
}

/** Ce que le Bord ferait disparaître après une série de semaines jouées d'un coup : évolution et alertes des semaines sautées. */
function ResumePeriode({ detail, periode, onAnnuler, occupe }: { detail: PartieDetail; periode: PeriodeJouee } & Annulation) {
  const { profil } = detail.etat;
  const [confirmer, setConfirmer] = useState(false);
  const confirmation = useRef<HTMLDivElement>(null);
  const garder = useRef<HTMLButtonElement>(null);
  const declencheur = useRef<HTMLButtonElement>(null);
  // Le bouton touché disparaît à l'ouverture comme à la fermeture : le focus va sur « Garder ces semaines », puis revient
  // au lien (il tombait sur la page). Rien au premier rendu.
  const ouverte = useRef(false);
  useEffect(() => {
    if (confirmer) {
      ouverte.current = true;
      garder.current?.focus({ preventScroll: true });
      // La confirmation s'ouvre près de la barre de jeu : on l'amène entière à l'écran.
      amenerAuDessusDeLaBarre(confirmation.current);
    } else if (ouverte.current) {
      declencheur.current?.focus();
    }
  }, [confirmer]);
  // Série jouée depuis la reprise : on compare à la situation de départ (trésorerie d'ouverture, CA et marge de référence ÷ 52).
  const resume = resumerPeriode(detail.historique, periode.depuis, detail.partie.semaine, {
    tresorerie: detail.tresorerieOuverture ?? null,
    chiffreAffairesHebdo: Math.round(profil.chiffreAffaires / 52),
    margeHebdo: Math.round(profil.margeBruteGlobale / 52),
  });
  if (!resume) return null;
  const jouees = detail.partie.semaine - periode.depuis;
  const incompletes = resume.semainesIncompletes;
  return (
    <Bloc
      premier
      titre={`Pendant ces ${resume.semaines} semaines`}
      enfants={
        <>
          <p className="text-body text-ink-2">
            Chiffre d&apos;affaires cumulé : <strong className="text-ink">{eurosEntiers(resume.chiffreAffaires)}</strong>
          </p>
          {resume.reference ? (
            <p className={metaText}>
              Chiffre d&apos;affaires et marge : moyennes par semaine, comparées{" "}
              {resume.reference.type === "reprise"
                ? "à la situation de reprise (chiffres annuels de référence ÷ 52)"
                : resume.reference.nombre === 1
                  ? "à la semaine précédant la série"
                  : `aux ${resume.reference.nombre} semaines précédant la série`}
              .
            </p>
          ) : null}
          <dl className="flex flex-col divide-y divide-line border-y border-line">
            {resume.evolutions.map((e) => (
              <div key={e.libelle} className="flex flex-col py-2.5">
                <dt className={metaText}>{e.libelle}</dt>
                <dd className="text-body tabular-nums text-ink">
                  {e.avant === null ? eurosEntiers(e.apres) : `${eurosEntiers(e.avant)} → ${eurosEntiers(e.apres)} (${ecart(e.avant, e.apres)})`}
                </dd>
              </div>
            ))}
          </dl>
          {incompletes.length > 0 ? (
            <p className={metaText}>
              {incompletes.length === 1 ? "1 semaine incomplète" : `${incompletes.length} semaines incomplètes`} :{" "}
              {incompletes.map((s) => `semaine du ${dateCourte(s.debut)} (${s.joursOuvres} jours d'ouverture)`).join(", ")}. Un jour férié baisse
              mécaniquement le chiffre d&apos;affaires de la semaine.
            </p>
          ) : null}
          {resume.alertes.length > 0 ? (
            <>
              <p className="pt-1 text-label font-semibold text-ink">À retenir sur la période</p>
              <ul className="flex flex-col gap-2">
                {resume.alertes.map((a) => (
                  <li key={a.texte} className="text-body text-ink">
                    <span className="text-ink-3">{dureeAlerte(a)} · </span>
                    {a.texte}
                  </li>
                ))}
              </ul>
            </>
          ) : null}
          {!onAnnuler ? null : confirmer ? (
            <div ref={confirmation} role="alert" className="flex scroll-mb-28 flex-col gap-2">
              <p className="text-body text-ink">
                Revenir {retourVers(periode.depuis, true)} efface définitivement ces {jouees} semaines : leurs rapports, leurs écritures comptables et les réglages
                enregistrés depuis. Cette action ne peut pas être annulée.
              </p>
              <div className="flex flex-wrap gap-2">
                <button ref={garder} type="button" className={secondaryButton} onClick={() => setConfirmer(false)}>
                  Garder ces semaines
                </button>
                <button type="button" className={dangerPleinButton} aria-disabled={occupe} onClick={() => onAnnuler(periode.depuis)}>
                  Revenir {retourVers(periode.depuis)}
                </button>
              </div>
            </div>
          ) : (
            <button ref={declencheur} type="button" className={`${textButton} self-start`} onClick={() => setConfirmer(true)}>
              Annuler ces {jouees} semaines…
            </button>
          )}
        </>
      }
    />
  );
}

type PeriodeJouee = { depuis: number };
type Annulation = { onAnnuler?: (semaine: number) => void; occupe?: boolean };

/** « Année 1 · semaine 14 », ou « Année 1 · semaines 14 à 21 (8 semaines) » pour une alerte qui revient. */
function dureeAlerte(a: { semaine: number; derniere: number; nombre: number }): string {
  if (a.nombre <= 1) return periodeDeJeu(a.semaine);
  const annee = (s: number) => Math.floor(s / 52);
  const plage =
    annee(a.semaine) === annee(a.derniere)
      ? `Année ${annee(a.semaine) + 1} · semaines ${a.semaine % 52} à ${a.derniere % 52}`
      : `${periodeDeJeu(a.semaine)} à ${periodeDeJeu(a.derniere)}`;
  return `${plage} (${a.nombre} semaines)`;
}

/**
 * Écart de trésorerie à expliquer : au moins la moitié d'une semaine de CA de référence. Simulé sur 4 typologies × 5 graines
 * × 104 semaines : 3,5 % des semaines ordinaires le dépassent (écarts habituels de 0,1 à 0,6 semaine de CA), contre 89 %
 * des fins de mois (salaires, loyer, emprunt : 0,5 à 0,85) et toutes les premières semaines (≈ 1).
 */
const SEUIL_ECART_TRESORERIE = 0.5;

const POSTES: readonly { cle: keyof FluxTresorerie; libelle: string; signe: 1 | -1 }[] = [
  { cle: "encaissements", libelle: "Encaissé (comptoir et tiers payant)", signe: 1 },
  { cle: "fournisseurs", libelle: "Fournisseurs réglés", signe: -1 },
  { cle: "emprunt", libelle: "Mensualité d'emprunt", signe: -1 },
  { cle: "charges", libelle: "Personnel, loyer, charges, TVA et impôts", signe: -1 },
];

/** « Trésorerie : −35 598 € cette semaine » décomposé en encaissements, fournisseurs, emprunt et charges (écritures de la semaine). */
function EcartTresorerie({ flux, onComprendre }: { flux: FluxTresorerie } & Notions) {
  const variation = variationTresorerie(flux);
  const bfr = onComprendre ? trouverTerme("bfr") : undefined;
  return (
    <li className="flex flex-col gap-1.5 text-body text-ink">
      <p>
        Trésorerie : {ecart(0, variation)} cette semaine. D&apos;où vient l&apos;écart :
      </p>
      <dl className="flex flex-col gap-1">
        {POSTES.filter((p) => flux[p.cle] !== 0).map((p) => (
          <div key={p.cle} className="flex items-baseline justify-between gap-3">
            <dt className={metaText}>{p.libelle}</dt>
            <dd className="text-body tabular-nums text-ink">{ecart(0, p.signe * flux[p.cle])}</dd>
          </div>
        ))}
      </dl>
      {bfr ? (
        <button type="button" className={LIEN_COMPRENDRE} aria-label={`Comprendre : ${bfr.terme}`} onClick={() => onComprendre?.(bfr.id)}>
          Comprendre
        </button>
      ) : null}
    </li>
  );
}

/** Tableau de bord d'une partie : la dernière semaine jouée, ses alertes et l'évolution récente. */
export function TableauDeBord({
  detail,
  onComprendre,
  periodeJouee,
  onAnnulerPeriode,
  occupe,
}: { detail: PartieDetail; periodeJouee?: PeriodeJouee; onAnnulerPeriode?: (semaine: number) => void; occupe?: boolean } & Notions) {
  const rapport = detail.dernierRapport;
  if (!rapport) return <Depart detail={detail} onComprendre={onComprendre} />;

  const partMarge = rapport.chiffreAffaires > 0 ? rapport.margeBruteGlobale / rapport.chiffreAffaires : 0;
  // Semaine précédente : de quoi dire si la trésorerie ou le chiffre d'affaires ont bougé (« Rien à signaler » ne suffit pas).
  const precedente = detail.historique.find((p) => p.semaine === detail.partie.semaine - 1);
  // Première semaine : pas de semaine précédente, mais la trésorerie de la reprise est connue.
  const ouverture = detail.partie.semaine === 1 && detail.tresorerieOuverture != null ? detail.tresorerieOuverture : null;
  const aideTresorerie = precedente
    ? `${ecart(precedente.tresorerie, rapport.tresorerie)} vs semaine précédente`
    : ouverture !== null
      ? `${ecart(ouverture, rapport.tresorerie)} depuis la reprise`
      : undefined;
  // Une réforme a son propre bloc plus bas : « À retenir » ne la répète pas.
  const titresReformes = new Set(rapport.reformes.map((r) => r.titre));
  const alertes = rapport.alertes.filter((a) => {
    const reforme = /^Réforme en vigueur : (.*)\.$/.exec(a);
    return !(reforme && titresReformes.has(reforme[1]));
  });
  const flux = detail.fluxTresorerie;
  const ecartAExpliquer =
    flux && Math.abs(variationTresorerie(flux)) >= (SEUIL_ECART_TRESORERIE * detail.etat.profil.chiffreAffaires) / 52 ? flux : null;
  const aRetenir = (
    <Bloc
      premier={alertes.length > 0 && !periodeJouee}
      titre="À retenir"
      enfants={
        alertes.length === 0 && !ecartAExpliquer ? (
          <p className={metaText}>
            {detail.fluxTresorerieIndisponible
              ? "Le détail de la trésorerie n'a pas pu être chargé : recharge la page pour savoir d'où vient son écart."
              : "Rien à signaler cette semaine."}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {ecartAExpliquer ? <EcartTresorerie flux={ecartAExpliquer} onComprendre={onComprendre} /> : null}
            {alertes.map((alerte) => (
              <li key={alerte} className="text-body text-ink">
                {alerte}
              </li>
            ))}
          </ul>
        )
      }
    />
  );
  return (
    <div className={RYTHME_ONGLET}>
      {periodeJouee ? (
        <ResumePeriode key={periodeJouee.depuis} detail={detail} periode={periodeJouee} onAnnuler={onAnnulerPeriode} occupe={occupe} />
      ) : null}
      {/* Une alerte du moteur se lit avant les chiffres ; une semaine sans alerte commence par eux. */}
      {alertes.length > 0 ? aRetenir : null}
      <Panneau titre={`Semaine du ${dateCourte(rapport.debut)} au ${dateCourte(rapport.fin)}`}>
        <Lignes className="mt-1 border-t border-line">
          <Indicateur
            grand
            libelle="Chiffre d'affaires"
            valeur={eurosEntiers(rapport.chiffreAffaires)}
            aide={`${rapport.joursOuvres} jours d'ouverture${precedente ? ` · ${ecart(precedente.chiffreAffaires, rapport.chiffreAffaires)} vs semaine précédente` : ""}`}
          />
          <Indicateur
            grand
            libelle="Marge brute globale"
            valeur={eurosEntiers(rapport.margeBruteGlobale)}
            aide={`${pourcentage(partMarge)} du CA`}
            notions={["mbg"]}
            onComprendre={onComprendre}
          />
          <Indicateur
            grand
            libelle="Trésorerie"
            valeur={eurosEntiers(rapport.tresorerie)}
            alerte={rapport.tresorerie < 0}
            aide={aideTresorerie}
            notions={["fonds-de-roulement"]}
            onComprendre={onComprendre}
          />
          <Indicateur
            libelle="Couverture du stock"
            valeur={`${Math.round(rapport.joursDeStock)} jours`}
            aide={`Visé : ${detail.etat.decisions.joursStockCible} jours · taux de service ${pourcentage(rapport.tauxDeService)}`}
            notions={["rotation-jours-de-stock", "taux-de-service"]}
            onComprendre={onComprendre}
          />
          <Indicateur libelle="À encaisser (tiers payant)" valeur={eurosEntiers(rapport.creancesTiersPayant)} notions={["tiers-payant"]} onComprendre={onComprendre} />
          <Indicateur libelle="À payer (fournisseurs)" valeur={eurosEntiers(rapport.dettesFournisseurs)} notions={["bfr"]} onComprendre={onComprendre} />
        </Lignes>
      </Panneau>

      {alertes.length === 0 ? aRetenir : null}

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
            {/* Profil fixe par jour dans le moteur : une phrase les semaines ordinaires, des barres seulement quand la semaine s'en écarte. */}
            <VentesParJour jours={rapport.parJour} />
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
            <div className="flex flex-col gap-1.5">
              <p className="text-label font-semibold text-ink">Chiffre d&apos;affaires hebdomadaire</p>
              <Sparkline
                valeurs={detail.historique.map((p) => p.chiffreAffaires)}
                dates={detail.historique.map((p) => p.debut)}
                formater={eurosEntiers}
                ariaLabel="Évolution du chiffre d'affaires hebdomadaire"
              />
            </div>
            <div className="flex flex-col gap-1.5 pt-2">
              <p className="text-label font-semibold text-ink">Trésorerie</p>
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
