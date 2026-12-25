"use client";

import { useEffect, useRef, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { negocier } from "@/app/actions/officine";
import { AlerteIcon, ChevronIcon, InfoIcon } from "@/components/icons";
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
import { PLAFONDS_REMISES } from "@/lib/officine/regles/donnees";
import { valeurA } from "@/lib/officine/regles/resoudre";
import { queryKeys } from "@/lib/query/keys";
import { metaText, primaryButton, secondaryButton, textButton } from "@/lib/ui";
import { Curseur } from "../Curseur";
import { Panneau } from "../editorial";
import type { Expliquer } from "./FeuilleExplication";
import { attendreEcritures } from "./Reglages";
import { Repli } from "./Repli";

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

/** Lien vers le curseur d'achat direct, plus haut, sur sa propre ligne : posé dans une phrase, sa zone de 44 px creusait un trou dans l'interligne. */
function LienAchatDirect({ onClick, labo }: { onClick: () => void; labo: string }) {
  const libelle = "Relever ma part d'achat direct";
  return (
    // Nom accessible distinct par laboratoire, qui commence par le libellé visible.
    <button type="button" className={`${textButton} self-start`} aria-label={`${libelle} pour ${labo}`} onClick={onClick}>
      {libelle}
    </button>
  );
}

/** Un laboratoire : sa remise et ta promesse sur une ligne ; la négociation s'ouvre dessous. */
function CarteLabo({ labo, detail, onVoirAchatDirect }: { labo: Laboratoire; detail: PartieDetail; onVoirAchatDirect: () => void }) {
  const queryClient = useQueryClient();
  const { etat, partie } = detail;
  const f = etat.fournisseurs[labo.id];
  const attente = prochaineNegociation(etat, labo.id);
  const partDirect = etat.decisions.partDirectGeneriques;
  // Même test que le bilan annuel (`engagementTenu`) : l'interface n'annonce jamais « tenable » ce que le moteur sanctionnera.
  const tenable = (promesse: number) => engagementTenu(partDirect, promesse);
  // Curseur prérempli sur l'engagement en cours s'il est tenable, sinon sur la part réellement achetée en direct : ne jamais reproposer l'erreur.
  // Tant que le curseur n'a pas été touché, il suit la part d'achat direct réglée plus haut sur le même écran.
  const [choisi, setEngagement] = useState<number | null>(null);
  const engagement = choisi ?? Math.round((f.engagement > 0 && tenable(f.engagement) ? f.engagement : partDirect) * 20) * 5;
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
    // La proposition porte sur cette promesse : elle ne suit plus la part d'achat direct.
    setEngagement(engagement);
    // Ouvert de lui-même pour un avertissement, il ne se referme pas sur sa réponse une fois l'accord conclu.
    setOuvert(true);
    const r = await runAction(() => negocier(partie.id, labo.id, engagement / 100));
    setOccupe(false);
    if (r.ok) setProposition(r.data.proposition);
  }

  async function accepter() {
    const acceptee = proposition;
    setOccupe(true);
    // La part d'achat direct, réglée juste au-dessus, s'enregistre d'abord : l'accord réécrit l'état et garderait l'ancienne.
    await attendreEcritures();
    const r = await runAction(() => negocier(partie.id, labo.id, engagement / 100, true));
    // L'écran relit d'abord la nouvelle remise et le délai avant de renégocier : jamais de confirmation au-dessus de chiffres périmés.
    // Même après un échec : la réponse a pu se perdre alors que l'accord est enregistré.
    await queryClient.invalidateQueries({ queryKey: queryKeys.officine });
    if (r.ok && acceptee) {
      setProposition(null);
      setEngagement(null);
      setConfirmation(
        `Accord enregistré : remise ${pc(acceptee.remiseProposee)}, engagement ${engagement} %. Tu pourras renégocier avec ce laboratoire dans ${DELAI_ENTRE_NEGOCIATIONS} semaines.`,
      );
    }
    setOccupe(false);
  }

  const propositionVisible = proposition !== null && attente === null;
  const aContreCoeur = offrePerdante || promesseIntenable;

  const aSignaler = palierPerdu || palierEnDanger || tropPercu > 0;
  // Un laboratoire qui a quelque chose à signaler s'ouvre tout seul ; ensuite, c'est le joueur qui décide.
  const [ouvertChoisi, setOuvert] = useState<boolean | null>(null);
  const ouvert = ouvertChoisi ?? aSignaler;

  return (
    <li aria-busy={occupe} className="py-1 first:pt-0 last:pb-0">
      <h3>
        <button
          type="button"
          aria-expanded={ouvert}
          aria-controls={`labo-${labo.id}`}
          onClick={() => setOuvert(!ouvert)}
          className="flex min-h-14 w-full items-center justify-between gap-3 rounded-xl py-2 text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
        >
          <span className="flex min-w-0 flex-col">
            <span className="flex items-center gap-1.5 text-body font-semibold text-ink">
              {labo.nom}
              {aSignaler ? <AlerteIcon size={16} className={`shrink-0 ${palierPerdu ? "text-alert" : "text-warning"}`} /> : null}
              {aSignaler ? <span className="sr-only"> (à surveiller)</span> : null}
            </span>
            <span className={metaText}>{f.engagement > 0 ? `Tu lui as promis ${pc(f.engagement, 0)} en direct` : "Aucune promesse"}</span>
          </span>
          <span className="flex shrink-0 items-center gap-2">
            <span className="flex flex-col items-end">
              <span className="font-display text-heading-sm font-semibold tabular-nums text-ink">{pc(f.remise)}</span>
              <span className="text-caption text-ink-2">de remise</span>
            </span>
            <ChevronIcon sens="bas" size={18} className={`text-ink-3 transition-transform duration-150 ease-[var(--ease-out)] ${ouvert ? "rotate-180" : ""}`} />
          </span>
        </button>
      </h3>
      <div id={`labo-${labo.id}`} hidden={!ouvert} className={ouvert ? "flex flex-col gap-3 pt-1 pb-4" : undefined}>
        <div className="flex flex-col gap-0.5">
          <p className={metaText}>{labo.profil}</p>
          <p className={metaText}>
            Relation : {Math.round(f.relation)}/100. {pc(labo.part, 0)} de tes achats directs de génériques passent par lui.
          </p>
        </div>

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
            <LienAchatDirect onClick={onVoirAchatDirect} labo={labo.nom} />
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
                  <LienAchatDirect onClick={onVoirAchatDirect} labo={labo.nom} />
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
      </div>
    </li>
  );
}

/** Les trois génériqueurs : remise actuelle, promesse et négociation. */
export function Fournisseurs({
  detail,
  onVoirAchatDirect,
  onExpliquer,
}: {
  detail: PartieDetail;
  /** Ramène au curseur d'achat direct, plus haut sur le même écran. */
  onVoirAchatDirect: () => void;
  onExpliquer: Expliquer;
}) {
  const { etat, partie } = detail;
  const plafond = valeurA(PLAFONDS_REMISES.generique, partie.dateJeu);
  const moyenne = pc(remiseMoyenne(etat.fournisseurs));
  const tolerance = Math.round(TOLERANCE_ENGAGEMENT * 100);
  return (
    <div className="flex flex-col gap-3">
      <Panneau titre="Tes laboratoires" className="gap-2">
        <button
          type="button"
          onClick={() => onExpliquer({ cle: "remiseGeneriques", valeur: moyenne, precision: `Moyenne de tes trois laboratoires, du prix fabricant. Plafond légal : ${pc(plafond, 0)}.` })}
          className="-mx-2 flex min-h-11 items-start justify-between gap-3 rounded-xl px-2 py-2 text-left transition-colors hover:bg-surface-alt active:bg-surface-alt focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-kcal"
        >
          <span className={`${metaText} min-w-0`}>
            Remise moyenne : <strong className="font-semibold text-ink">{moyenne}</strong> du prix fabricant (plafond légal&nbsp;: {pc(plafond, 0)}).
            <span className="sr-only"> Voir l&apos;explication</span>
          </span>
          <InfoIcon size={18} className="shrink-0 text-ink-3" />
        </button>
        <ul className="flex flex-col divide-y divide-line border-t border-line pt-1">
          {LABORATOIRES.map((labo) => (
            <CarteLabo key={labo.id} labo={labo} detail={detail} onVoirAchatDirect={onVoirAchatDirect} />
          ))}
        </ul>
      </Panneau>
      {/* La règle complète, repliée après les laboratoires : elle se consulte, elle ne se relit pas à chaque visite. */}
      <div className="border-b border-line">
        <Repli titre="Tenir sa promesse : la règle" resume="Ce que tu risques au bilan annuel">
          <div className="flex flex-col gap-1.5 text-body text-ink-2">
            <p>En échange d&apos;une promesse d&apos;achats (engagement de volume), un laboratoire accorde une meilleure remise.</p>
            <p>Si tu ne la tiens pas au bilan annuel (plus de {tolerance}&nbsp;points d&apos;écart) :</p>
            <ul className="flex list-disc flex-col gap-1 pl-5 marker:text-ink-3">
              <li>
                tu perds le palier : sa remise retombe à celle de ta part réelle moins 3&nbsp;points (jamais sous {pc(REMISE_PLANCHER, 0)})
              </li>
              <li>il refuse de renégocier pendant {DELAI_ENTRE_NEGOCIATIONS}&nbsp;semaines</li>
              <li>
                la remise perçue en trop les semaines où tu étais à plus de {tolerance}&nbsp;points sous ta promesse t&apos;est refacturée.
              </li>
            </ul>
          </div>
          <p className={metaText}>
            La relation (0 à 100) mesure la confiance du laboratoire : +3 à chaque accord, +5 quand tu tiens ton engagement au bilan annuel, −15 quand tu
            le manques. Plus elle est haute, plus il cède.
          </p>
          <button
            type="button"
            className={`${textButton} self-start`}
            onClick={() => onExpliquer({ termeId: "engagement-volume", notions: ["plafond-remise", "remise-generiques"] })}
          >
            Règle et source de l&apos;engagement
          </button>
        </Repli>
      </div>
    </div>
  );
}
