"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { negocier } from "@/app/actions/officine";
import { ChevronIcon } from "@/components/icons";
import { runAction } from "@/lib/actions/runAction";
import type { PartieDetail } from "@/lib/officine/dto";
import { eurosEntiers, periodeDeJeu, pourcentage } from "@/lib/officine/format";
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
  TOLERANCE_ENGAGEMENT,
  type Laboratoire,
  type ResultatNegociation,
} from "@/lib/officine/moteur/fournisseurs";
import { trouverTerme } from "@/lib/officine/pedagogie/glossaire";
import { PLAFONDS_REMISES } from "@/lib/officine/regles/donnees";
import { valeurA } from "@/lib/officine/regles/resoudre";
import { queryKeys } from "@/lib/query/keys";
import { card, LIEN_COMPRENDRE, metaText, primaryButton, secondaryButton, textButton } from "@/lib/ui";
import { Curseur } from "../Curseur";
import { RYTHME_ONGLET, Section, TITRE_SECTION } from "../editorial";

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
  // Depuis le lot 13, la sanction est mémorisée dans l'état (chiffres exacts) ; les parties plus anciennes n'ont que l'alerte.
  const sanction = f.sanction;
  const bilanManque = [...detail.historique].reverse().find((p) => (p.alertes ?? []).some((a) => a.startsWith(alertePalierPerdu(labo.nom))));
  const semaineSanction = sanction ? sanction.semaine + 1 : bilanManque?.semaine;
  // Affichée un an au plus (la relation a pu remonter depuis), et jusqu'au prochain accord.
  const palierPerdu =
    semaineSanction !== undefined &&
    etat.semaine < semaineSanction + 52 &&
    (f.derniereNegociation === null || f.derniereNegociation < semaineSanction);
  // Sanction annoncée avec la règle du moteur : remise de la part réellement tenue, moins 3 points.
  const remiseSanctionnee = (remise: number, relation: number) => remiseApresSanction(labo.id, relation, remise, partDirect, partie.dateJeu);
  const tropPercu = Math.round(f.tropPercu ?? 0);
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
    // La carte relit d'abord la nouvelle remise et le délai avant de renégocier : jamais de confirmation au-dessus de chiffres périmés.
    // Même après un échec : la réponse a pu se perdre alors que l'accord est enregistré.
    await queryClient.invalidateQueries({ queryKey: queryKeys.officine });
    if (r.ok && acceptee) {
      setProposition(null);
      setConfirmation(
        `Accord enregistré : remise ${pc(acceptee.remiseProposee)}, engagement ${engagement} %. Tu pourras renégocier avec ce laboratoire dans ${DELAI_ENTRE_NEGOCIATIONS} semaines.`,
      );
    }
    setOccupe(false);
  }

  const propositionVisible = proposition !== null && attente === null;
  const aContreCoeur = offrePerdante || promesseIntenable;

  return (
    <section aria-busy={occupe} className={`${card} flex flex-col gap-3`}>
      <div className="flex flex-col gap-0.5">
        <h3 className={TITRE_SECTION}>{labo.nom}</h3>
        <p className={metaText}>{labo.profil}</p>
        <p className={metaText}>{pc(labo.part, 0)} de tes achats directs de génériques : sa remise pèse d&apos;autant dans la remise moyenne.</p>
      </div>
      <dl className="grid grid-cols-3 divide-x divide-line border-y border-line py-2.5 text-center">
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

      {palierPerdu && semaineSanction !== undefined ? (
        // Sanction tombée : rouge. Le message dit ce qui a été repris et ce qui reste acquis, sans prétendre que tout est perdu.
        // Tant qu'aucun accord n'a suivi le bilan, la remise actuelle est celle d'après la sanction (seuls un accord et le bilan la changent).
        <p className="text-body text-alert">
          Palier perdu au bilan annuel (&laquo;&nbsp;{periodeDeJeu(semaineSanction)}&nbsp;&raquo;) :{" "}
          {sanction
            ? `la remise est passée de ${pc(sanction.remiseAvant)} à ${pc(sanction.remiseApres)} (−${points(sanction.remiseAvant - sanction.remiseApres)}${
                sanction.remiseApres <= REMISE_PLANCHER + 0.0005 ? `, le plancher de ${pc(REMISE_PLANCHER, 0)}` : ""
              }), `
            : "la remise a baissé, "}
          et la relation a perdu 15 points.
          {sanction && sanction.regularisation > 0 ? ` Le laboratoire t'a refacturé ${eurosEntiers(sanction.regularisation)} HT de remise perçue en trop pendant l'année.` : ""}{" "}
          Ce qui reste acquis : {pc(f.remise)} de remise jusqu&apos;à ton prochain accord, mais une relation abîmée rendra ce laboratoire moins conciliant à
          la prochaine négociation.{" "}
          {palierEnDanger
            ? `Ton engagement de ${pc(f.engagement, 0)} court toujours : renégocie ou relève ta part d'achat direct, sinon la même sanction tombera au prochain bilan.`
            : null}
        </p>
      ) : palierEnDanger ? (
        // Risque encore réparable : ambre (Graduated Alert Rule), avec le moyen de le réparer.
        <div className="flex flex-col">
          <p className="text-body text-warning">
            Attention : tu as promis {pc(f.engagement, 0)} en direct et tu es à {pc(partDirect, 0)}.{" "}
            {semainesAvantBilan === 0
              ? `Le bilan annuel (${dateBilan}) a lieu dès la prochaine semaine jouée`
              : `Le bilan annuel a lieu dans ${semainesAvantBilan} semaine${semainesAvantBilan > 1 ? "s" : ""} (${dateBilan})`}
            {" : "}avec cet écart, tu perdras le palier (remise ramenée à {pc(remiseSanctionnee(f.remise, f.relation))}, soit −
            {points(f.remise - remiseSanctionnee(f.remise, f.relation))}, relation −15, pas de renégociation pendant {DELAI_ENTRE_NEGOCIATIONS}{" "}
            semaines). Chaque semaine jouée ainsi, la remise perçue en trop s&apos;ajoute à ce qu&apos;il te refacturera au bilan.
          </p>
          {onOuvrirReglages ? <LienReglages onClick={onOuvrirReglages} libelle="Relever la part d'achat direct dans Réglages" labo={labo.nom} /> : null}
        </div>
      ) : null}

      {tropPercu > 0 ? (
        // Dette déjà acquise, même si l'engagement est de nouveau tenu : ambre (pas encore facturée), montant et origine.
        <p className={avertissement}>
          Remise perçue en trop depuis le dernier bilan : {eurosEntiers(tropPercu)} HT, cumulée les semaines où ta part d&apos;achat direct était à plus
          de {Math.round(TOLERANCE_ENGAGEMENT * 100)}&nbsp;points sous ta promesse. Le laboratoire te la refacturera au bilan annuel ({dateBilan}), même si
          tu tiens ta promesse d&apos;ici là.
        </p>
      ) : null}

      {attente !== null ? (
        <p className={metaText}>Ce laboratoire ne renégociera qu&apos;à partir de &laquo;&nbsp;{periodeDeJeu(attente)}&nbsp;&raquo;.</p>
      ) : (
        <>
          <div className="flex flex-col gap-1.5">
            <div className="flex items-baseline justify-between gap-3">
              <label htmlFor={id} className="text-label font-medium text-ink">
                Part des génériques que tu promets en direct<span className="sr-only"> à {labo.nom}</span>
              </label>
              <span className="whitespace-nowrap text-label font-semibold tabular-nums text-ink">{engagement}&nbsp;%</span>
            </div>
            <Curseur
              id={id}
              min={0}
              max={100}
              step={5}
              value={engagement}
              aria-valuetext={`${engagement} %`}
              onValeur={(v) => {
                setEngagement(v);
                setProposition(null);
              }}
              // Un défilement remet l'engagement d'avant le toucher (la proposition affichée, elle, reste à redemander).
              onAnnule={setEngagement}
            />
            <p className={metaText}>
              Une promesse propre à ce laboratoire, vérifiée au bilan annuel contre ta part réellement achetée en direct ({pc(partDirect, 0)}, la même pour les trois).
            </p>
            {promesseIntenable ? (
              <>
                <p className={avertissement}>
                  {engagement}&nbsp;% promis contre {pc(partDirect, 0)} achetés en direct : avec cet écart, le palier sera perdu au bilan annuel.
                  Relève d&apos;abord la part d&apos;achat direct.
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
                Accepter baisserait ta remise de {((proposition.remiseActuelle - proposition.remiseProposee) * 100).toFixed(1).replace(".", ",")}&nbsp;points
                (de {pc(proposition.remiseActuelle)} à {pc(proposition.remiseProposee)}).
              </p>
            ) : null}
            <p className={metaText}>
              En acceptant : remise de {pc(proposition.remiseProposee)} contre {engagement}&nbsp;% de tes achats de génériques en direct, vérifiés au bilan
              annuel ({dateBilan}) ; pas de renégociation avec ce laboratoire pendant {DELAI_ENTRE_NEGOCIATIONS} semaines (avant &laquo;&nbsp;
              {periodeDeJeu(etat.semaine + DELAI_ENTRE_NEGOCIATIONS)}&nbsp;&raquo;).
            </p>
            {promesseIntenable ? (
              <p className={avertissement}>
                {/* Relation après l'accord (+3) : c'est elle que le bilan prendra pour fixer la remise de la part tenue. */}
                Promesse intenable avec {pc(partDirect, 0)} achetés en direct : au bilan ({dateBilan}), remise −
                {points(proposition.remiseProposee - remiseSanctionnee(proposition.remiseProposee, f.relation + 3))} (
                {pc(remiseSanctionnee(proposition.remiseProposee, f.relation + 3))} au lieu de {pc(proposition.remiseProposee)}), relation −15 et{" "}
                {DELAI_ENTRE_NEGOCIATIONS} semaines sans renégociation. Et la remise perçue en trop d&apos;ici là te sera refacturée : sur-promettre ne
                rapporte rien.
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
  // Plafond légal, puis la règle d'engagement et sa sanction.
  const notions = ["plafond-remise", "engagement-volume"].map((id) => trouverTerme(id)).filter((n) => n !== undefined);
  return (
    <div className={RYTHME_ONGLET}>
      <Section titre="Achats directs de génériques" filet={false} className="gap-2">
        {/* L'essentiel en deux phrases : les laboratoires, sur lesquels on agit, viennent aussitôt après. */}
        <p className="text-body text-ink-2">
          Remise moyenne obtenue&nbsp;: <strong className="text-ink">{pc(remiseMoyenne(etat.fournisseurs))}</strong> du prix fabricant (plafond légal&nbsp;:{" "}
          {pc(plafond, 0)}). Part des génériques achetée en direct en ce moment&nbsp;: {pc(etat.decisions.partDirectGeneriques, 0)}.
          {onOuvrirReglages ? null : " (réglable dans Réglages)"}
        </p>
        {onOuvrirReglages ? <LienReglages onClick={onOuvrirReglages} libelle="Modifier dans Réglages" /> : null}
      </Section>
      {LABORATOIRES.map((labo) => (
        <CarteLabo key={labo.id} labo={labo} detail={detail} onOuvrirReglages={onOuvrirReglages} />
      ))}
      {/* La règle complète, repliée après les laboratoires : elle se consulte, elle ne se relit pas à chaque visite. */}
      <details className="group border-y border-line">
        <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3 rounded py-2 text-label font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 [&::-webkit-details-marker]:hidden">
          <span>Engagement de volume : la règle et la sanction</span>
          <ChevronIcon sens="bas" size={18} className="shrink-0 text-ink-3 transition-transform duration-150 ease-[var(--ease-out)] group-open:rotate-180" />
        </summary>
        <div className="flex flex-col gap-2 pb-4">
          <div className="flex flex-col gap-1.5 text-body text-ink-2">
            <p>En échange d&apos;un engagement de volume, un laboratoire accorde une meilleure remise.</p>
            <p>Si tu ne le tiens pas au bilan annuel (plus de {Math.round(TOLERANCE_ENGAGEMENT * 100)}&nbsp;points d&apos;écart) :</p>
            <ul className="flex list-disc flex-col gap-1 pl-5 marker:text-ink-3">
              <li>
                tu perds le palier : sa remise retombe à celle de ta part réelle moins 3&nbsp;points (jamais sous {pc(REMISE_PLANCHER, 0)})
              </li>
              <li>il refuse de renégocier pendant {DELAI_ENTRE_NEGOCIATIONS}&nbsp;semaines</li>
              <li>
                la remise perçue en trop les semaines où tu étais à plus de {Math.round(TOLERANCE_ENGAGEMENT * 100)}&nbsp;points sous ta promesse t&apos;est
                refacturée.
              </li>
            </ul>
          </div>
          <p className={metaText}>
            La relation (0 à 100) mesure la confiance du laboratoire : +3 à chaque accord, +5 quand tu tiens ton engagement au bilan annuel, −15 quand tu
            le manques. Plus elle est haute, plus il cède.
          </p>
          {onComprendre ? (
            // `gap-y-6` : la zone de toucher de chaque lien déborde de 12 px en haut et en bas ; à 8 px d'écart, les deux liens
            // empilés se recouvraient et le tap allait à celui du dessous (même règle qu'au Bord).
            <div className="mt-1 flex flex-wrap gap-x-4 gap-y-6">
              {notions.map((notion) => (
                <button key={notion.id} type="button" className={LIEN_COMPRENDRE} onClick={() => onComprendre(notion.id)}>
                  {/* Deux liens côte à côte : le texte visible nomme la notion (et sert de nom accessible). */}
                  Comprendre : {notion.terme}
                </button>
              ))}
            </div>
          ) : null}
        </div>
      </details>
    </div>
  );
}
