"use client";

import { useEffect, useId, useRef, useState } from "react";
import { format } from "date-fns";
import { fr } from "date-fns/locale";
import {
  analyserSemaine,
  appliquerReplanification,
  proposerReplanification,
  synthetiserRevue,
} from "@/app/actions/revue-assistant";
import { Modal } from "@/components/Modal";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { MESSAGE_HORS_LIGNE, runAction } from "@/lib/actions/runAction";
import { parseISODate } from "@/lib/date/iso";
import type { AnalyseSemaine } from "@/lib/revue/analyse";
import type { PropositionReplanification, SyntheseRevue } from "@/lib/revue/assistant";
import { errorText, primaryButton, secondaryButton } from "@/lib/ui";

export type ModeAssistantRevue = "bilan" | "avenir" | "replanifier" | "semaine";

type Etat =
  | { phase: "chargement"; regeneration: boolean }
  | { phase: "synthese"; synthese: SyntheseRevue }
  | { phase: "analyse"; analyse: AnalyseSemaine }
  | { phase: "replanification"; propositions: PropositionReplanification[] }
  | { phase: "application"; propositions: PropositionReplanification[] }
  | { phase: "erreur"; message: string };

const TITRES: Record<ModeAssistantRevue, string> = {
  bilan: "Les 7 derniers jours",
  avenir: "Les 7 prochains jours",
  replanifier: "Replanifier avec l'IA",
  semaine: "Analyse de ma semaine",
};

const MESSAGES_CHARGEMENT: Record<ModeAssistantRevue, string> = {
  bilan: "Gemini relit ta semaine…",
  avenir: "Gemini regarde ta semaine à venir…",
  replanifier: "Gemini cherche de nouvelles dates…",
  semaine: "Gemini croise tes tâches, habitudes, santé et notes…",
};

/** Le message commun parle d'enregistrement ; ici, rien n'était à enregistrer. */
function messageLecture(erreur: string): string {
  return erreur === MESSAGE_HORS_LIGNE ? "Pas de connexion : l'assistant a besoin du réseau. Réessaie une fois en ligne." : erreur;
}

function Squelette() {
  return (
    <div className="flex flex-col gap-3" aria-hidden="true">
      <div className="flex flex-col gap-2">
        <Skeleton className="h-3.5 w-full rounded-full" />
        <Skeleton className="h-3.5 w-4/5 rounded-full" />
      </div>
      <div className="flex flex-col gap-2 pt-1">
        <Skeleton className="h-3 w-3/4 rounded-full" />
        <Skeleton className="h-3 w-2/3 rounded-full" />
        <Skeleton className="h-3 w-4/5 rounded-full" />
      </div>
    </div>
  );
}

function jourCourt(date: string): string {
  return format(parseISODate(date), "EEE d MMM", { locale: fr });
}

function ListeReplanification({
  propositions,
  occupe,
  onAppliquer,
}: {
  propositions: PropositionReplanification[];
  occupe: boolean;
  onAppliquer: (choisies: PropositionReplanification[]) => void;
}) {
  const uid = useId();
  const [ids, setIds] = useState<string[]>(propositions.map((p) => p.id));
  const choisies = propositions.filter((p) => ids.includes(p.id));

  return (
    <div className="flex flex-col gap-3">
      <p className="text-label text-ink-2">Décoche les tâches que tu préfères laisser telles quelles.</p>
      <ul className="flex flex-col gap-1">
        {propositions.map((p) => {
          const coche = ids.includes(p.id);
          const id = `${uid}-${p.id}`;
          return (
            <li key={p.id}>
              <label
                htmlFor={id}
                className="flex min-h-11 cursor-pointer items-start gap-3 rounded-2xl border border-line bg-surface p-3 transition-[background-color,border-color] duration-150 ease-[var(--ease-out)] has-[:checked]:border-kcal/40 has-[:checked]:bg-kcal-soft has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-kcal has-[:disabled]:cursor-default"
              >
                <input
                  id={id}
                  type="checkbox"
                  checked={coche}
                  disabled={occupe}
                  onChange={(e) =>
                    setIds((l) => (e.target.checked ? [...l, p.id] : l.filter((x) => x !== p.id)))
                  }
                  className="mt-0.5 h-5 w-5 shrink-0 accent-kcal"
                />
                <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                  <span className="text-body font-medium text-ink">{p.titre}</span>
                  <span className="text-label tabular-nums text-ink-2">
                    <span className="line-through">{jourCourt(p.echeanceActuelle)}</span>
                    {" → "}
                    <span className="font-semibold text-ink">{jourCourt(p.nouvelle)}</span>
                  </span>
                  {p.raison && <span className="text-small text-ink-3">{p.raison}</span>}
                </span>
              </label>
            </li>
          );
        })}
      </ul>
      {/* Rappel juste au-dessus du seul bouton qui écrit. */}
      <p className="text-caption text-ink-3">Proposé par l&apos;IA : rien n&apos;est modifié avant que tu appliques.</p>
      <button
        type="button"
        disabled={occupe || choisies.length === 0}
        onClick={() => onAppliquer(choisies)}
        className={primaryButton}
      >
        {occupe
          ? "Application…"
          : choisies.length <= 1
            ? `Replanifier ${choisies.length} tâche`
            : `Replanifier ${choisies.length} tâches`}
      </button>
    </div>
  );
}

/**
 * Assistant IA de la Revue. Lance la demande à l'ouverture (l'utilisateur vient
 * de cliquer sur un bouton précis). Bilan et résumé sont en lecture seule ; la
 * replanification montre ses dates avant d'écrire quoi que ce soit.
 */
export function AssistantRevueModal({
  mode,
  onClose,
  onApplied,
  onEchecApplication,
}: {
  mode: ModeAssistantRevue;
  onClose: () => void;
  onApplied: (nb: number) => void;
  /** L'écriture a échoué, peut-être en partie : à l'appelant de relire les tâches. */
  onEchecApplication: (message: string) => void;
}) {
  const [etat, setEtat] = useState<Etat>({ phase: "chargement", regeneration: false });
  const [erreurApplication, setErreurApplication] = useState<string | null>(null);
  const contenuRef = useRef<HTMLDivElement>(null);
  // Le bouton touché disparaît ou se désactive : le focus reste dans la fenêtre.
  const garderFocus = () => contenuRef.current?.focus({ preventScroll: true });

  function lire(regenerer: boolean): Promise<Etat> {
    const erreur = "L'assistant n'a pas pu répondre. Réessaie.";
    if (mode === "replanifier") {
      return runAction(() => proposerReplanification(regenerer), { silencieux: true, erreur }).then(
        (r): Etat =>
          r.ok
            ? { phase: "replanification", propositions: r.data.propositions }
            : { phase: "erreur", message: messageLecture(r.error) }
      );
    }
    if (mode === "semaine") {
      return runAction(() => analyserSemaine(regenerer), { silencieux: true, erreur }).then(
        (r): Etat => (r.ok ? { phase: "analyse", analyse: r.data } : { phase: "erreur", message: messageLecture(r.error) })
      );
    }
    return runAction(() => synthetiserRevue(mode, regenerer), { silencieux: true, erreur }).then(
      (r): Etat => (r.ok ? { phase: "synthese", synthese: r.data } : { phase: "erreur", message: messageLecture(r.error) })
    );
  }

  useEffect(() => {
    // Annulation propre à CETTE exécution de l'effet (StrictMode en développement).
    let annule = false;
    void lire(false).then((suivant) => {
      if (!annule) setEtat(suivant);
    });
    return () => {
      annule = true;
    };
    // Lancé une seule fois à l'ouverture de la fenêtre.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function relancer() {
    garderFocus();
    setErreurApplication(null);
    setEtat({ phase: "chargement", regeneration: true });
    void lire(true).then(setEtat);
  }

  // La liste entière reste affichée pendant l'écriture et après un échec : les
  // propositions décochées ne sont pas perdues.
  function appliquer(propositions: PropositionReplanification[], choisies: PropositionReplanification[]) {
    garderFocus();
    setErreurApplication(null);
    setEtat({ phase: "application", propositions });
    void runAction(() => appliquerReplanification(choisies.map((p) => ({ id: p.id, echeance: p.nouvelle }))), {
      silencieux: true,
      erreur: "La replanification n'a pas pu être appliquée. Réessaie.",
    }).then((r) => {
      if (r.ok) {
        onApplied(r.data.nb);
        return;
      }
      setErreurApplication(r.error);
      setEtat({ phase: "replanification", propositions });
      onEchecApplication(r.error);
    });
  }

  const enCours = etat.phase === "chargement" || etat.phase === "application";

  return (
    <Modal title={TITRES[mode]} onClose={onClose}>
      <div ref={contenuRef} tabIndex={-1} className="flex flex-col gap-4 outline-none">
        <div aria-live="polite" aria-busy={enCours} className="flex flex-col gap-4">
          {etat.phase === "chargement" && (
            <div className="flex flex-col gap-3">
              <p className="text-label text-ink">{MESSAGES_CHARGEMENT[mode]}</p>
              <Squelette />
            </div>
          )}

          {etat.phase === "synthese" && (
            <div className="flex flex-col gap-3">
              {etat.synthese.resume && (
                <p className="text-body leading-relaxed text-ink">{etat.synthese.resume}</p>
              )}
              {etat.synthese.points.length > 0 && (
                <ul className="flex list-disc flex-col gap-1.5 pl-5 text-label leading-relaxed text-ink marker:text-ink-3">
                  {etat.synthese.points.map((point, index) => (
                    <li key={index}>{point}</li>
                  ))}
                </ul>
              )}
              <p className="text-caption text-ink-3">Généré par IA à partir de ton agenda et de tes tâches.</p>
            </div>
          )}

          {etat.phase === "analyse" && (
            <div className="flex flex-col gap-4">
              {etat.analyse.resume && (
                <p className="text-body leading-relaxed text-ink">{etat.analyse.resume}</p>
              )}
              {etat.analyse.constats.length > 0 && (
                <section aria-label="Ce qui ressort" className="flex flex-col gap-1.5">
                  <h3 className="text-label font-medium text-ink-2">Ce qui ressort</h3>
                  <ul className="flex list-disc flex-col gap-1.5 pl-5 text-label leading-relaxed text-ink marker:text-ink-3">
                    {etat.analyse.constats.map((constat, index) => (
                      <li key={index}>{constat}</li>
                    ))}
                  </ul>
                </section>
              )}
              {etat.analyse.pistes.length > 0 && (
                <section aria-label="Pistes pour la semaine" className="flex flex-col gap-1.5">
                  <h3 className="text-label font-medium text-ink-2">Pistes pour la semaine</h3>
                  <ol className="flex list-decimal flex-col gap-1.5 pl-5 text-label leading-relaxed text-ink marker:font-semibold marker:text-kcal">
                    {etat.analyse.pistes.map((piste, index) => (
                      <li key={index}>{piste}</li>
                    ))}
                  </ol>
                </section>
              )}
              <p className="text-caption text-ink-3">
                Généré par IA à partir de tes tâches, de ton agenda, de tes habitudes, de ta santé et de tes notes de la
                semaine. Ce sont des constats, pas des conseils médicaux.
              </p>
            </div>
          )}

          {(etat.phase === "replanification" || etat.phase === "application") && (
            <ListeReplanification
              propositions={etat.propositions}
              occupe={etat.phase === "application"}
              onAppliquer={(choisies) => appliquer(etat.propositions, choisies)}
            />
          )}

          {etat.phase === "erreur" && (
            <p role="alert" className={errorText}>
              {etat.message}
            </p>
          )}
          {erreurApplication && (
            <p role="alert" className={errorText}>
              {erreurApplication}
            </p>
          )}
        </div>

        {!enCours && (
          <div className="flex gap-2">
            <button type="button" onClick={relancer} className={`${secondaryButton} flex-1`}>
              {etat.phase === "erreur" ? "Réessayer" : "Régénérer"}
            </button>
            {/* Même gabarit que « Régénérer » : deux boutons de même hauteur et même graisse. */}
            <button type="button" onClick={onClose} className={secondaryButton}>
              Fermer
            </button>
          </div>
        )}

      </div>
    </Modal>
  );
}
