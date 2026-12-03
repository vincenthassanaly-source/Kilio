"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { negocier } from "@/app/actions/officine";
import { runAction } from "@/lib/actions/runAction";
import type { PartieDetail } from "@/lib/officine/dto";
import { periodeDeJeu, pourcentage } from "@/lib/officine/format";
import {
  alertePalierPerdu,
  DELAI_ENTRE_NEGOCIATIONS,
  engagementTenu,
  LABORATOIRES,
  positionDuProchainBilan,
  prochaineNegociation,
  REMISE_PLANCHER,
  remiseApresSanction,
  remiseMoyenne,
  type Laboratoire,
  type ResultatNegociation,
} from "@/lib/officine/moteur/fournisseurs";
import { trouverTerme } from "@/lib/officine/pedagogie/glossaire";
import { PLAFONDS_REMISES } from "@/lib/officine/regles/donnees";
import { valeurA } from "@/lib/officine/regles/resoudre";
import { queryKeys } from "@/lib/query/keys";
import { card, LIEN_COMPRENDRE, metaText, primaryButton, secondaryButton, sectionTitle, textButton } from "@/lib/ui";

/** « 28,0 % » avec une espace insécable : le « % » ne part jamais seul en bout de ligne. */
const pc = (part: number, decimales = 1) => pourcentage(part, decimales).replace(" %", " %");
const insecable = (texte: string) => texte.replace(/ %/g, "\u00a0%");
/** Écart de remise en points : « 3,0 points », « 1,0 point ». */
const points = (ecart: number) => {
  const n = Math.round(ecart * 1000) / 10;
  return `${n.toFixed(1).replace(".", ",")}\u00a0point${n >= 2 ? "s" : ""}`;
};
/** Avertissement réparable (rien n'est encore signé ni sanctionné) : ambre, Graduated Alert Rule de DESIGN.md. */
const avertissement = "text-label text-warning";
/** Groupe « nombre % » insécable dans un libellé de bouton, sans toucher à son nom accessible. */
const Bloc = ({ children }: { children: ReactNode }) => <span className="whitespace-nowrap">{children}</span>;

/** Lien vers Réglages, sur sa propre ligne : posé dans une phrase, sa zone de 44 px creusait un trou dans l'interligne. */
function LienReglages({ onClick, libelle, labo }: { onClick: () => void; libelle: string; labo?: string }) {
  return (
    // Nom accessible distinct par carte (trois liens identiques sinon), qui commence par le libellé visible.
    <button type="button" className={`${textButton} self-start`} aria-label={labo ? `${libelle} pour ${labo}` : undefined} onClick={onClick}>
      {libelle}
    </button>
  );
}

function CarteLabo({ labo, detail, onOuvrirReglages }: { labo: Laboratoire; detail: PartieDetail; onOuvrirReglages?: () => void }) {
  const queryClient = useQueryClient();
  const { etat, partie } = detail;
  const f = etat.fournisseurs[labo.id];
  const attente = prochaineNegociation(etat, labo.id);
  const partDirect = etat.decisions.partDirectGeneriques;
  // Même test que le bilan annuel (`engagementTenu`) : l'interface n'annonce jamais « tenable » ce que le moteur sanctionnera.
  const tenable = (promesse: number) => engagementTenu(partDirect, promesse);
  // Curseur prérempli sur l'engagement en cours s'il est tenable, sinon sur la part réellement achetée en direct : ne jamais reproposer l'erreur.
  const [engagement, setEngagement] = useState(Math.round((f.engagement > 0 && tenable(f.engagement) ? f.engagement : partDirect) * 20) * 5);
  const [proposition, setProposition] = useState<ResultatNegociation | null>(null);
  const [confirmation, setConfirmation] = useState("");
  const [occupe, setOccupe] = useState(false);
  const boutonAccepter = useRef<HTMLButtonElement>(null);
  const id = `engagement-${labo.id}`;

  // Promesse que la part d'achat direct actuelle ne permet pas de tenir : le palier serait perdu au prochain bilan annuel.
  const promesseIntenable = !tenable(engagement / 100);
  const palierEnDanger = f.engagement > 0 && !tenable(f.engagement);
  // Date du bilan au format du Bord : position de jeu juste après la semaine où il tombe.
  const bilan = positionDuProchainBilan(etat.semaine);
  const dateBilan = `« ${periodeDeJeu(bilan)} »`;
  const semainesAvantBilan = bilan - 1 - etat.semaine;
  // Sanction déjà tombée : l'alerte du bilan annuel est dans le rapport de la semaine, qu'on ne voit pas en jouant « +4 » d'un coup.
  // Le moteur ne stocke pas d'indicateur structuré : on reconnaît le début du libellé, partagé avec `bilanAnnuel` et protégé par un test du moteur.
  const bilanManque = [...detail.historique].reverse().find((p) => (p.alertes ?? []).some((a) => a.startsWith(alertePalierPerdu(labo.nom))));
  const palierPerdu = bilanManque !== undefined && (f.derniereNegociation === null || f.derniereNegociation < bilanManque.semaine);
  const offrePerdante = proposition !== null && proposition.remiseProposee < proposition.remiseActuelle - 0.0005;

  // La proposition arrive sous la barre de navigation flottante : on l'amène à l'écran (marge basse du bouton = hauteur de la barre).
  useEffect(() => {
    if (proposition) boutonAccepter.current?.scrollIntoView?.({ block: "nearest" });
  }, [proposition]);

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
        `Accord enregistré : remise ${pc(acceptee.remiseProposee)}, engagement ${engagement} %. Vous pourrez renégocier avec ce laboratoire dans ${DELAI_ENTRE_NEGOCIATIONS} semaines.`,
      );
    }
    setOccupe(false);
  }

  const propositionVisible = proposition !== null && attente === null;
  const aContreCoeur = offrePerdante || promesseIntenable;

  return (
    <section aria-busy={occupe} className={`${card} flex flex-col gap-3`}>
      <div className="flex flex-col gap-0.5">
        <h3 className="text-body font-semibold text-ink">{labo.nom}</h3>
        <p className={metaText}>{labo.profil}</p>
        <p className={metaText}>{pc(labo.part, 0)} de vos achats directs de génériques : sa remise pèse d&apos;autant dans la remise moyenne.</p>
      </div>
      <dl className="grid grid-cols-3 gap-2 text-center">
        <div>
          <dt className={metaText}>Remise</dt>
          <dd className="font-display text-heading-sm font-semibold tabular-nums text-ink">{pc(f.remise)}</dd>
        </div>
        <div>
          <dt className={metaText}>Relation</dt>
          <dd className="font-display text-heading-sm font-semibold tabular-nums text-ink">{Math.round(f.relation)}/100</dd>
        </div>
        <div>
          <dt className={metaText}>Engagement</dt>
          <dd className="font-display text-heading-sm font-semibold tabular-nums text-ink">{f.engagement > 0 ? pc(f.engagement, 0) : "Aucun"}</dd>
        </div>
      </dl>

      {palierPerdu && bilanManque ? (
        // Sanction tombée : rouge. Le message dit ce qui a été repris et ce qui reste acquis, sans prétendre que tout est perdu.
        // Pas de comparaison à une remise « de départ » ou « d'avant l'accord » : l'état de la partie ne la conserve pas.
        // Tant qu'aucun accord n'a suivi le bilan, la remise actuelle est celle d'après la sanction (seuls un accord et le bilan la changent).
        <p className="text-body text-alert">
          Palier perdu au bilan annuel (&laquo;&nbsp;{periodeDeJeu(bilanManque.semaine)}&nbsp;&raquo;) :{" "}
          {f.remise > REMISE_PLANCHER + 0.0005
            ? `la remise est passée de ${pc(f.remise + 0.03)} à ${pc(f.remise)} (−${points(0.03)})`
            : `la remise est ramenée au plancher de ${pc(REMISE_PLANCHER, 0)}`}{" "}
          et la relation a baissé de 15. Ce qui reste acquis : {pc(f.remise)} de remise jusqu&apos;à votre prochain accord, mais une relation abîmée rendra
          ce laboratoire moins conciliant à la prochaine négociation.{" "}
          {palierEnDanger
            ? `Votre engagement de ${pc(f.engagement, 0)} court toujours : renégociez ou relevez votre part d'achat direct, sinon la même sanction tombera au prochain bilan.`
            : null}
        </p>
      ) : palierEnDanger ? (
        // Risque encore réparable : ambre (Graduated Alert Rule), avec le moyen de le réparer.
        <div className="flex flex-col">
          <p className="text-body text-warning">
            Attention : vous avez promis {pc(f.engagement, 0)} en direct et vous êtes à {pc(partDirect, 0)}.{" "}
            {semainesAvantBilan === 0
              ? `Le bilan annuel (${dateBilan}) a lieu dès la prochaine semaine jouée`
              : `Le bilan annuel a lieu dans ${semainesAvantBilan} semaine${semainesAvantBilan > 1 ? "s" : ""} (${dateBilan})`}
            {" : "}avec cet écart, vous perdrez le palier (remise −{points(f.remise - remiseApresSanction(f.remise))}, relation −15).
          </p>
          {onOuvrirReglages ? <LienReglages onClick={onOuvrirReglages} libelle="Relever la part d'achat direct dans Réglages" labo={labo.nom} /> : null}
        </div>
      ) : null}

      {attente !== null ? (
        <p className={metaText}>Ce laboratoire ne renégociera qu&apos;à partir de &laquo;&nbsp;{periodeDeJeu(attente)}&nbsp;&raquo;.</p>
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor={id} className="text-label font-medium text-ink">
                Part des génériques que vous promettez en direct<span className="sr-only"> à {labo.nom}</span>
              </label>
              <span className="whitespace-nowrap text-label font-semibold tabular-nums text-ink">{engagement}&nbsp;%</span>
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
              <>
                <p className={avertissement}>
                  {engagement}&nbsp;% promis contre {pc(partDirect, 0)} achetés en direct : avec cet écart, le palier sera perdu au bilan annuel.
                  Relevez d&apos;abord la part d&apos;achat direct.
                </p>
                {onOuvrirReglages ? <LienReglages onClick={onOuvrirReglages} libelle="Ouvrir les réglages" labo={labo.nom} /> : null}
              </>
            ) : null}
          </div>
          <button
            type="button"
            className={secondaryButton}
            disabled={occupe}
            aria-label={`Voir sa proposition de ${labo.nom}`}
            onClick={simuler}
          >
            Voir sa proposition
          </button>
        </>
      )}

      {/* Région live permanente, texte seul : la proposition, ce qu'engage l'accord et la confirmation y sont annoncés. */}
      <div role="status" className="flex flex-col gap-2 empty:hidden">
        {/* Labo bloqué jusqu'à sa prochaine négociation : une proposition encore en mémoire n'est plus acceptable. */}
        {propositionVisible ? (
          <>
            <p className="text-body text-ink">{insecable(proposition.texte)}</p>
            {offrePerdante ? (
              <p className={avertissement}>
                Accepter baisserait votre remise de {((proposition.remiseActuelle - proposition.remiseProposee) * 100).toFixed(1).replace(".", ",")}&nbsp;points
                (de {pc(proposition.remiseActuelle)} à {pc(proposition.remiseProposee)}).
              </p>
            ) : null}
            <p className={metaText}>
              En acceptant : remise de {pc(proposition.remiseProposee)} contre {engagement}&nbsp;% de vos achats de génériques en direct, vérifiés au bilan
              annuel ({dateBilan}) ; pas de renégociation avec ce laboratoire pendant {DELAI_ENTRE_NEGOCIATIONS} semaines (avant &laquo;&nbsp;
              {periodeDeJeu(etat.semaine + DELAI_ENTRE_NEGOCIATIONS)}&nbsp;&raquo;).
            </p>
            {promesseIntenable ? (
              <p className={avertissement}>
                Promesse intenable avec {pc(partDirect, 0)} achetés en direct : au bilan ({dateBilan}), remise −
                {points(proposition.remiseProposee - remiseApresSanction(proposition.remiseProposee))} (
                {pc(remiseApresSanction(proposition.remiseProposee))} au lieu de {pc(proposition.remiseProposee)}) et relation −15.
              </p>
            ) : null}
          </>
        ) : null}
        {confirmation ? <p className="text-body text-ink">{confirmation}</p> : null}
      </div>
      {propositionVisible ? (
        <button
          ref={boutonAccepter}
          type="button"
          // scroll-mb-28 : la barre de navigation flottante (≈ 90 px) ne recouvre pas le bouton une fois amené à l'écran.
          className={`${aContreCoeur ? secondaryButton : primaryButton} scroll-mb-28`}
          disabled={occupe}
          // Nom distinct par laboratoire, qui commence par le libellé visible.
          aria-label={`${aContreCoeur ? "Accepter quand même" : "Accepter"} ${pourcentage(proposition.remiseProposee)} contre ${engagement} % d'achat direct chez ${labo.nom}`}
          onClick={accepter}
        >
          {aContreCoeur ? "Accepter quand même" : "Accepter"} <Bloc>{pourcentage(proposition.remiseProposee)}</Bloc> contre{" "}
          <Bloc>{engagement} %</Bloc> d&apos;achat direct
        </button>
      ) : null}
    </section>
  );
}

/** Les trois génériqueurs : conditions actuelles et négociation. */
export function Fournisseurs({
  detail,
  onOuvrirReglages,
  onComprendre,
}: {
  detail: PartieDetail;
  onOuvrirReglages?: () => void;
  /** Ouvre une notion du glossaire (onglet « Savoir »). */
  onComprendre?: (termeId: string) => void;
}) {
  const { etat, partie } = detail;
  const plafond = valeurA(PLAFONDS_REMISES.generique, partie.dateJeu);
  const notionPlafond = trouverTerme("plafond-remise");
  return (
    <div className="flex flex-col gap-4">
      <section className={`${card} flex flex-col gap-2`}>
        <h2 className={sectionTitle}>Achats directs de génériques</h2>
        <p className="text-body text-ink-2">
          Remise moyenne obtenue : <strong className="text-ink">{pc(remiseMoyenne(etat.fournisseurs))}</strong> du prix fabricant (plafond légal&nbsp;:{" "}
          {pc(plafond, 0)}). En échange d&apos;un engagement de volume, un laboratoire accorde une meilleure remise. Si vous ne le tenez pas à la fin de
          l&apos;année, vous perdez le palier.
        </p>
        {onComprendre && notionPlafond ? (
          <button
            type="button"
            className={LIEN_COMPRENDRE}
            aria-label={`Comprendre : ${notionPlafond.terme}`}
            onClick={() => onComprendre(notionPlafond.id)}
          >
            Comprendre
          </button>
        ) : null}
        <p className={metaText}>
          La relation (0 à 100) mesure la confiance du laboratoire : +3 à chaque accord, +5 quand vous tenez votre engagement au bilan annuel, −15 quand vous le
          manquez. Plus elle est haute, plus il cède.
        </p>
        <p className={metaText}>
          Part des génériques achetée en direct en ce moment : {pc(etat.decisions.partDirectGeneriques, 0)}.
          {onOuvrirReglages ? null : " (réglable dans Réglages)"}
        </p>
        {onOuvrirReglages ? <LienReglages onClick={onOuvrirReglages} libelle="Modifier dans Réglages" /> : null}
      </section>
      {LABORATOIRES.map((labo) => (
        <CarteLabo key={labo.id} labo={labo} detail={detail} onOuvrirReglages={onOuvrirReglages} />
      ))}
    </div>
  );
}
