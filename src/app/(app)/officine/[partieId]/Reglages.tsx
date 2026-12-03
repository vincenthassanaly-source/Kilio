"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { useQueryClient } from "@tanstack/react-query";
import { changerDecisions, forkerPartie, renommerPartie, revenirSemaine, supprimerPartie } from "@/app/actions/officine";
import { runAction } from "@/lib/actions/runAction";
import type { PartieDetail } from "@/lib/officine/dto";
import { periodeDeJeu, pourcentage } from "@/lib/officine/format";
import { LIMITES_DECISIONS, type Decisions } from "@/lib/officine/moteur/etat";
import { queryKeys } from "@/lib/query/keys";
import { card, dangerButton, input, label, metaText, secondaryButton, sectionTitle } from "@/lib/ui";

// La remise sur les génériques se négocie dans l'onglet Labos : elle n'est pas réglable ici.
type Reglage = {
  cle: Exclude<keyof Decisions, "remiseGeneriques">;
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
];

/** Pause après le dernier geste sur un curseur avant d'enregistrer. */
export const DELAI_ENREGISTREMENT_MS = 500;
const LONGUEUR_MAX_NOM = 60;

/** Les réglages remettent à l'écran de la partie une fonction (ou `null` au démontage) qui enregistre sur-le-champ un réglage en attente : elle est appelée avant de jouer une semaine. */
export type AvantJeu = (vider: (() => Promise<void>) | null) => void;

type Statut = "" | "enregistrement" | "enregistre" | "echec";

// File des écritures de réglages, partagée par toutes les montées de l'onglet : une écriture partie au démontage
// (changement d'onglet) passe toujours avant celle d'un geste fait au retour, jamais après.
let fileEcritures: Promise<unknown> = Promise.resolve();
let ecrituresEnFile = 0;
function ecrireDansLOrdre<T>(ecrire: () => Promise<T>): Promise<T> {
  ecrituresEnFile++;
  const ecriture = fileEcritures.then(ecrire, ecrire).finally(() => ecrituresEnFile--);
  fileEcritures = ecriture.catch(() => undefined);
  return ecriture;
}

/** Se résout quand toutes les écritures de réglages déjà parties sont terminées. L'écran de la partie l'attend avant de
 * jouer (même si l'onglet Réglages vient d'être quitté) et avant de relire la partie (une relecture faite pendant une
 * écriture rendrait les anciennes valeurs). */
export function attendreEcritures(): Promise<unknown> {
  return fileEcritures;
}

/** Réglages de gestion (enregistrés automatiquement) et gestion de la partie (nom, retour arrière, copie, suppression). */
export function Reglages({ detail, enCours = false, avantJeu }: { detail: PartieDetail; enCours?: boolean; avantJeu?: AvantJeu }) {
  const { partie, etat } = detail;
  const queryClient = useQueryClient();
  const router = useRouter();
  const [valeurs, setValeurs] = useState<Decisions>(etat.decisions);
  const [statut, setStatut] = useState<Statut>("");
  const [occupe, setOccupe] = useState(false);
  const [confirmerSuppression, setConfirmerSuppression] = useState(false);
  const [nom, setNom] = useState(partie.nom);
  const [cible, setCible] = useState(String(Math.max(0, partie.semaine - 4)));
  const [confirmerRetour, setConfirmerRetour] = useState(false);

  // Enregistrement automatique : les valeurs les plus récentes vivent dans une ref (lue par le minuteur et le démontage).
  const dernieres = useRef<Decisions>(etat.decisions);
  const enAttente = useRef(false);
  const minuteur = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const invalider = () => queryClient.invalidateQueries({ queryKey: queryKeys.officine });

  /** Envoie des réglages : le cache les reçoit tout de suite (un retour sur l'onglet les affiche, le geste suivant ne réécrit
   * pas les anciens), puis l'écriture passe dans la file. La dernière de la file lance une relecture de la partie, sans
   * l'attendre (jouer ne la paie pas) : cette relecture attend elle-même la file vide (`attendreEcritures`). */
  function envoyer(decisions: Decisions) {
    const cle = queryKeys.officinePartie(partie.id);
    void queryClient.cancelQueries({ queryKey: cle });
    queryClient.setQueryData<PartieDetail>(cle, (d) => d && { ...d, etat: { ...d.etat, decisions } });
    return ecrireDansLOrdre(async () => {
      const resultat = await runAction(() => changerDecisions(partie.id, decisions));
      if (ecrituresEnFile === 1) void invalider();
      return resultat;
    });
  }

  async function enregistrer() {
    clearTimeout(minuteur.current);
    if (!enAttente.current) return;
    enAttente.current = false;
    setStatut("enregistrement");
    const envoyees = dernieres.current;
    const resultat = await envoyer(envoyees);
    // Un geste fait depuis est parti (ou partira) avec toutes les valeurs : c'est son résultat qui compte.
    if (dernieres.current !== envoyees) return;
    if (resultat.ok) {
      if (ecrituresEnFile === 0) setStatut("enregistre");
    } else {
      // Renvoyé au prochain geste, au démontage ou avant de jouer ; le message le dit au lieu de rester muet.
      enAttente.current = true;
      setStatut("echec");
    }
  }
  const enregistrerRef = useRef(enregistrer);
  useEffect(() => {
    enregistrerRef.current = enregistrer;
  });

  function changer(cle: Reglage["cle"], valeur: number) {
    const suivantes = { ...dernieres.current, [cle]: valeur };
    dernieres.current = suivantes;
    setValeurs(suivantes);
    enAttente.current = true;
    setStatut("");
    clearTimeout(minuteur.current);
    minuteur.current = setTimeout(() => void enregistrerRef.current(), DELAI_ENREGISTREMENT_MS);
  }

  // L'écran de la partie nous appelle avant de jouer : la semaine ne part jamais avec d'anciennes valeurs.
  useEffect(() => {
    if (!avantJeu) return;
    avantJeu(() => enregistrerRef.current());
    return () => avantJeu(null);
  }, [avantJeu]);

  // Démontage (changement d'onglet ou de semaine) : un réglage en attente n'est jamais perdu.
  // Page masquée ou quittée (rechargement, fermeture, autre application) : on n'attend pas la fin de la pause.
  // Limite connue : une action serveur est un `fetch` sans `keepalive`. Lancée pendant `pagehide` (rechargement, fermeture),
  // le navigateur peut l'annuler avant qu'elle parte, et le réglage est alors perdu. Le cas courant est couvert en amont :
  // le réglage part dès que le curseur est relâché (doigt, souris, touche) ; seul un geste de moins d'un instant suivi
  // d'un rechargement immédiat reste exposé. `visibilitychange` (passage à une autre application) n'a pas cette limite.
  useEffect(() => {
    const vider = () => void enregistrerRef.current();
    const siMasquee = () => {
      if (document.visibilityState === "hidden") vider();
    };
    document.addEventListener("visibilitychange", siMasquee);
    window.addEventListener("pagehide", vider);
    return () => {
      document.removeEventListener("visibilitychange", siMasquee);
      window.removeEventListener("pagehide", vider);
      vider();
    };
  }, []);

  const cibleNombre = Number(cible);
  const cibleValide = cible.trim() !== "" && Number.isInteger(cibleNombre) && cibleNombre >= 0 && cibleNombre < partie.semaine;
  const semainesEffacees = partie.semaine - cibleNombre;

  async function revenir() {
    if (!cibleValide) return;
    // Ce réglage en attente porterait sur une semaine qui va être effacée.
    clearTimeout(minuteur.current);
    enAttente.current = false;
    setOccupe(true);
    // Dans la file : un réglage déjà parti s'écrit avant le retour arrière, jamais sur la semaine rétablie.
    const resultat = await ecrireDansLOrdre(() => runAction(() => revenirSemaine(partie.id, cibleNombre)));
    setOccupe(false);
    if (resultat.ok) {
      setConfirmerRetour(false);
      await invalider();
    }
  }

  const nomPropre = nom.trim();
  const nomModifiable = nomPropre.length > 0 && nomPropre.length <= LONGUEUR_MAX_NOM && nomPropre !== partie.nom;

  async function renommer(e: React.FormEvent) {
    e.preventDefault();
    if (!nomModifiable || occupe) return;
    setOccupe(true);
    const resultat = await runAction(() => renommerPartie(partie.id, nomPropre));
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
      // On quitte d'abord la partie, sans la relire : relue, elle afficherait « Partie introuvable » avant la liste.
      router.push("/officine");
      await queryClient.invalidateQueries({ queryKey: queryKeys.officineParties });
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
                disabled={enCours}
                aria-valuetext={reglage.affichage(valeurs[reglage.cle])}
                onChange={(e) => changer(reglage.cle, Number(e.target.value))}
                // Curseur relâché (doigt, souris ou touche) : enregistré aussitôt, sans attendre la pause.
                onPointerUp={() => void enregistrer()}
                onKeyUp={() => void enregistrer()}
                onBlur={() => void enregistrer()}
                // h-11 : zone de toucher de 44 px (le curseur natif ne fait que 16 px) ; anneau de focus du design système.
                className="h-11 w-full accent-[var(--accent-officine)] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
              />
              <p className={metaText}>{reglage.aide}</p>
            </div>
          );
        })}
        <p role="status" className={`${metaText} min-h-5`}>
          {statut === "enregistrement"
            ? "Enregistrement…"
            : statut === "enregistre"
              ? "Enregistré."
              : statut === "echec"
                ? "Ce réglage n'est pas enregistré : il sera renvoyé à votre prochain geste ou avant de jouer."
                : ""}
        </p>
        <p className={metaText}>Vos choix s&apos;enregistrent automatiquement et s&apos;appliquent à partir de la prochaine semaine jouée.</p>
      </section>

      <section className={`${card} flex flex-col gap-3`}>
        <h2 className={sectionTitle}>Cette partie</h2>

        <form onSubmit={renommer} className="flex flex-col gap-1.5">
          <label htmlFor="partie-nom" className={label}>
            Nom de la partie
          </label>
          <div className="flex gap-2">
            <input id="partie-nom" className={`${input} min-w-0 flex-1`} value={nom} onChange={(e) => setNom(e.target.value)} maxLength={LONGUEUR_MAX_NOM} />
            <button type="submit" className={secondaryButton} disabled={!nomModifiable || occupe}>
              Renommer
            </button>
          </div>
        </form>

        {partie.semaine === 0 ? (
          <p className={metaText}>Aucune semaine n&apos;a encore été jouée : il n&apos;y a rien à annuler.</p>
        ) : (
          <div className="flex flex-col gap-1.5">
            <label htmlFor="retour-semaine" className={label}>
              Revenir à la semaine
            </label>
            <input
              id="retour-semaine"
              type="number"
              inputMode="numeric"
              min={0}
              max={partie.semaine - 1}
              className={input}
              value={cible}
              onChange={(e) => {
                setCible(e.target.value);
                setConfirmerRetour(false);
              }}
            />
            <p className={metaText}>
              {cibleValide
                ? `« ${periodeDeJeu(cibleNombre)} » (la partie est à « ${periodeDeJeu(partie.semaine)} »).`
                : `Choisissez un nombre de semaines entre 0 et ${partie.semaine - 1}.`}
            </p>
            {confirmerRetour && cibleValide ? (
              <div className="flex flex-col gap-2" role="alert">
                <p className="text-body text-ink">
                  Revenir à « {periodeDeJeu(cibleNombre)} » efface définitivement {semainesEffacees} semaine{semainesEffacees > 1 ? "s" : ""} jouée
                  {semainesEffacees > 1 ? "s" : ""} : leurs rapports, leurs écritures comptables et les réglages enregistrés depuis. Cette action ne
                  peut pas être annulée.
                </p>
                <div className="flex gap-2">
                  <button type="button" className={secondaryButton} onClick={() => setConfirmerRetour(false)}>
                    Annuler
                  </button>
                  <button type="button" className={dangerButton} disabled={occupe} onClick={revenir}>
                    Revenir à la semaine {cibleNombre}
                  </button>
                </div>
              </div>
            ) : (
              <button type="button" className={secondaryButton} disabled={occupe || !cibleValide} onClick={() => setConfirmerRetour(true)}>
                Revenir en arrière…
              </button>
            )}
          </div>
        )}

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
              <button type="button" className={dangerButton} disabled={occupe} onClick={supprimer}>
                Supprimer
              </button>
            </div>
          </div>
        ) : (
          <button type="button" className={secondaryButton} onClick={() => setConfirmerSuppression(true)}>
            Supprimer la partie
          </button>
        )}
      </section>
    </div>
  );
}
