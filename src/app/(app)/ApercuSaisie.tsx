"use client";

import { useId, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { getListes } from "@/app/actions/taches";
import { CrossIcon } from "@/components/icons";
import { SegmentedControl, type SegmentOption } from "@/components/SegmentedControl";
import { ChampsContact, ChampsFilm, ChampsWishlist } from "./ChampsDestination";
import { DESTINATIONS } from "@/lib/captures/destinations";
import { queryKeys } from "@/lib/query/keys";
import {
  changerDestination,
  erreurElement,
  HEURE_PROPOSEE_PAR_DEFAUT,
  libelleRappel,
  listeParDefaut,
  TYPES_DESTINATION,
  type ElementSaisie,
  type FrequenceSaisie,
} from "@/lib/saisie/compute";
import { FREQUENCE_LABELS } from "@/lib/date/recurrence";
import { DUREES_EVENEMENT, DUREE_EVENEMENT_PAR_DEFAUT } from "@/lib/evenements/compute";
import { libelleDuree } from "@/lib/taches/compute";
import { ajouterEtiquette } from "@/lib/wishlist/envies";
import { errorText, input, label as labelClass, primaryButton, secondaryButton } from "@/lib/ui";

// Marge basse du contenu de `Modal` (components/Modal.tsx), à garder alignée.
const MARGE_BAS_MODAL = "(env(safe-area-inset-bottom) + 20px)";
const TYPES: SegmentOption<ElementSaisie["type"]>[] = TYPES_DESTINATION.map((value) => ({
  value,
  label: DESTINATIONS[value].libelle,
}));
const puce = "rounded-full bg-surface-alt px-2 py-0.5 text-micro font-semibold text-ink-2";

function Puce({ children }: { children: string }) {
  return <span className={puce}>{children}</span>;
}

/** Champs d'une tâche ou d'un événement. */
function ChampsDates({
  e,
  listes,
  onChange,
}: {
  e: ElementSaisie;
  listes: { id: string; nom: string }[];
  onChange: (patch: Partial<ElementSaisie>) => void;
}) {
  const uid = useId();
  const evenement = e.type === "evenement";
  const dateManquante = evenement && !e.date;
  const rappels: { valeur: string; label: string }[] = e.touteLaJournee
    ? [
        { valeur: "", label: "Aucun rappel" },
        { valeur: "1440", label: libelleRappel(1440, true) },
      ]
    : [
        { valeur: "", label: "Aucun rappel" },
        ...[0, 5, 15, 30, 60, 1440].map((m) => ({ valeur: String(m), label: libelleRappel(m) })),
      ];

  function changerJourneeEntiere(valeur: boolean) {
    if (valeur) {
      onChange({
        touteLaJournee: true,
        heure: "",
        heureProposee: false,
        rappelMinutes: e.rappelMinutes === 1440 ? 1440 : null,
        rappelOrigine: e.rappelMinutes === 1440 ? e.rappelOrigine : null,
      });
    } else {
      onChange({
        touteLaJournee: false,
        heure: e.heure || HEURE_PROPOSEE_PAR_DEFAUT,
        heureProposee: !e.heure,
      });
    }
  }

  return (
    <>
      <div className="grid grid-cols-2 gap-3">
        <div className="flex flex-col gap-1">
          <label htmlFor={`${uid}-date`} className={labelClass}>
            Date
          </label>
          <input
            id={`${uid}-date`}
            type="date"
            value={e.date}
            aria-invalid={dateManquante}
            aria-describedby={dateManquante ? `${uid}-date-erreur` : undefined}
            onChange={(ev) => onChange({ date: ev.target.value })}
            className={`${input} tabular-nums ${dateManquante ? "border-alert" : ""}`}
          />
          {dateManquante && (
            <span id={`${uid}-date-erreur`} className={errorText}>
              À préciser
            </span>
          )}
        </div>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${uid}-heure`} className={`${labelClass} flex items-center gap-1.5`}>
            Heure {e.heureProposee && <Puce>proposée</Puce>}
          </label>
          <input
            id={`${uid}-heure`}
            type="time"
            value={e.heure}
            disabled={e.touteLaJournee}
            onChange={(ev) => {
              const heure = ev.target.value;
              onChange({
                heure,
                heureProposee: false,
                ...(heure === "" ? { rappelMinutes: null, rappelOrigine: null } : {}),
              });
            }}
            className={`${input} tabular-nums disabled:opacity-50`}
          />
        </div>
      </div>

      {/* Case de 20 px (comme l'assistant des notes) : 16 px se perdait à côté
          des champs ; toute la ligne de 44 px reste cliquable. */}
      <label className="flex min-h-11 cursor-pointer items-center gap-2.5 self-start text-small text-ink">
        <input
          type="checkbox"
          checked={e.touteLaJournee}
          onChange={(ev) => changerJourneeEntiere(ev.target.checked)}
          className="h-5 w-5 shrink-0 cursor-pointer accent-kcal"
        />
        Toute la journée
      </label>

      {evenement && !e.touteLaJournee && (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${uid}-duree`} className={labelClass}>
            Durée
          </label>
          <select
            id={`${uid}-duree`}
            value={e.dureeMinutes ?? DUREE_EVENEMENT_PAR_DEFAUT}
            onChange={(ev) => onChange({ dureeMinutes: Number(ev.target.value) })}
            className={input}
          >
            {[...new Set<number>([...DUREES_EVENEMENT, e.dureeMinutes ?? DUREE_EVENEMENT_PAR_DEFAUT])]
              .sort((a, b) => a - b)
              .map((d) => (
                <option key={d} value={d}>
                  {libelleDuree(d)}
                </option>
              ))}
          </select>
        </div>
      )}

      {!evenement && (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${uid}-liste`} className={`${labelClass} flex items-center gap-1.5`}>
            Liste {e.listeDeduite && <Puce>déduite</Puce>}
          </label>
          <select
            id={`${uid}-liste`}
            value={e.listeId || listeParDefaut(listes)}
            onChange={(ev) => onChange({ listeId: ev.target.value, listeDeduite: false })}
            className={input}
          >
            {listes.map((l) => (
              <option key={l.id} value={l.id}>
                {l.nom}
              </option>
            ))}
          </select>
        </div>
      )}

      {(e.heure || e.touteLaJournee) && (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${uid}-rappel`} className={`${labelClass} flex items-center gap-1.5`}>
            Rappel
            {e.rappelOrigine === "defaut" && <Puce>par défaut</Puce>}
            {e.rappelOrigine === "arrondi" && <Puce>arrondi</Puce>}
          </label>
          <select
            id={`${uid}-rappel`}
            value={e.rappelMinutes === null ? "" : String(e.rappelMinutes)}
            onChange={(ev) =>
              onChange({
                rappelMinutes: ev.target.value === "" ? null : Number(ev.target.value),
                rappelOrigine: null,
              })
            }
            className={input}
          >
            {rappels.map((r) => (
              <option key={r.valeur} value={r.valeur}>
                {r.label}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-frequence`} className={labelClass}>
          Répétition
        </label>
        <select
          id={`${uid}-frequence`}
          value={e.frequence}
          onChange={(ev) =>
            onChange({
              frequence: ev.target.value as FrequenceSaisie | "",
              finRecurrence: ev.target.value ? e.finRecurrence : "",
            })
          }
          className={input}
        >
          <option value="">Aucune</option>
          {(Object.keys(FREQUENCE_LABELS) as FrequenceSaisie[]).map((f) => (
            <option key={f} value={f}>
              {FREQUENCE_LABELS[f]}
            </option>
          ))}
        </select>
      </div>

      {e.frequence && (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${uid}-fin`} className={labelClass}>
            Répéter jusqu&apos;au (facultatif)
          </label>
          <input
            id={`${uid}-fin`}
            type="date"
            value={e.finRecurrence}
            min={e.date || undefined}
            onChange={(ev) => onChange({ finRecurrence: ev.target.value })}
            className={`${input} tabular-nums`}
          />
        </div>
      )}

      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-notes`} className={labelClass}>
          Notes (facultatif)
        </label>
        <textarea
          id={`${uid}-notes`}
          rows={2}
          maxLength={1000}
          value={e.notes}
          onChange={(ev) => onChange({ notes: ev.target.value })}
          className={input}
        />
      </div>

      {!evenement && <Tags e={e} />}

      {!evenement && e.sousTaches.length > 0 && (
        <div className="flex flex-col gap-0.5">
          <span className={labelClass}>Sous-tâches</span>
          <ul className="flex flex-col" aria-label="Sous-tâches">
            {e.sousTaches.map((s, i) => (
              <li key={`${i}-${s}`} className="-mr-2.5 flex min-h-11 items-center gap-2.5 text-small text-ink">
                <span aria-hidden className="h-1.5 w-1.5 shrink-0 rounded-full bg-ink-3" />
                <span className="min-w-0 flex-1 truncate">{s}</span>
                <button
                  type="button"
                  aria-label={`Retirer la sous-tâche « ${s} »`}
                  onClick={() => onChange({ sousTaches: e.sousTaches.filter((_, j) => j !== i) })}
                  className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl text-ink-2 transition-colors hover:bg-surface-alt hover:text-alert focus-visible:text-alert focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
                >
                  <CrossIcon size={14} />
                </button>
              </li>
            ))}
          </ul>
        </div>
      )}
    </>
  );
}

function Tags({ e }: { e: ElementSaisie }) {
  if (e.tagIds.length === 0 && e.nouveauxTags.length === 0) return null;
  return (
    <p className="text-small text-ink-2">
      Tags :{" "}
      {[
        ...e.nouveauxTags.map((t) => `${t} (nouveau)`),
        ...(e.tagIds.length > 0 ? [`${e.tagIds.length} existant${e.tagIds.length > 1 ? "s" : ""}`] : []),
      ].join(", ")}
    </p>
  );
}

/**
 * « Changer » : destination et champs d'une capture. Rien n'est écrit tant que
 * « Valider » n'est pas pressé ; en cas d'échec la feuille reste ouverte, avec le
 * message et ce qui a été corrigé.
 */
export function ApercuSaisie({
  initial,
  source,
  erreurInitiale = null,
  onValider,
  onAnnuler,
}: {
  initial: ElementSaisie;
  /** Texte que l'élément représente : contenu proposé si on choisit « Note ». */
  source: string;
  erreurInitiale?: string | null;
  /** Renvoie le message d'erreur, ou `null` si l'élément est classé. */
  onValider: (e: ElementSaisie) => Promise<string | null>;
  onAnnuler: () => void;
}) {
  const uid = useId();
  const [e, setElement] = useState(initial);
  // Texte brut : une ligne vide ou une virgule en cours de frappe ne doit pas sauter.
  const [articles, setArticles] = useState(initial.articles.join("\n"));
  // Étiquette tapée mais pas encore ajoutée : elle compte aussi.
  const [etiquetteEnCours, setEtiquetteEnCours] = useState("");
  const [erreur, setErreur] = useState(erreurInitiale);
  const [enCours, setEnCours] = useState(false);
  const { data: listes = [] } = useQuery({ queryKey: queryKeys.listes, queryFn: getListes });

  function maj(patch: Partial<ElementSaisie>) {
    setElement((prev) => ({ ...prev, ...patch }));
    setErreur(null);
  }

  function changerType(type: ElementSaisie["type"]) {
    if (type === e.type) return;
    const suivant = changerDestination(e, type, source);
    setElement(suivant);
    setArticles(suivant.articles.join("\n"));
    setErreur(null);
  }

  async function valider() {
    if (enCours) return;
    // Une destination changée en tâche n'a pas encore de liste : celle affichée par défaut.
    const pret =
      e.type === "tache" && !e.listeId
        ? { ...e, listeId: listeParDefaut(listes) }
        : e.type === "wishlist"
          ? { ...e, etiquettes: ajouterEtiquette(e.etiquettes, etiquetteEnCours, []) }
          : e;
    const invalide = erreurElement(pret);
    if (invalide) {
      setErreur(invalide);
      return;
    }
    setEnCours(true);
    const echec = await onValider(pret);
    setEnCours(false);
    setErreur(echec);
  }

  return (
    <div className="flex flex-col gap-3.5">
      {/* Sept destinations : le contrôle passe sur deux lignes sur un téléphone. */}
      <SegmentedControl
        ariaLabel="Destination"
        taille="sm"
        options={TYPES}
        value={e.type}
        onChange={changerType}
        className="flex-wrap [&>button]:whitespace-nowrap [&>button]:px-2.5"
      />

      {e.type === "courses" ? (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${uid}-articles`} className={labelClass}>
            Articles (un par ligne)
          </label>
          <textarea
            id={`${uid}-articles`}
            rows={4}
            value={articles}
            onChange={(ev) => {
              setArticles(ev.target.value);
              maj({ articles: ev.target.value.split("\n").map((a) => a.trim()).filter(Boolean) });
            }}
            className={input}
          />
        </div>
      ) : e.type === "wishlist" ? (
        <ChampsWishlist e={e} onChange={maj} brouillon={etiquetteEnCours} onBrouillon={setEtiquetteEnCours} />
      ) : e.type === "film" ? (
        <ChampsFilm e={e} onChange={maj} />
      ) : e.type === "contact" ? (
        <ChampsContact e={e} onChange={maj} />
      ) : (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${uid}-titre`} className={labelClass}>
            Titre
          </label>
          <input
            id={`${uid}-titre`}
            value={e.titre}
            maxLength={200}
            onChange={(ev) => maj({ titre: ev.target.value })}
            className={input}
          />
        </div>
      )}

      {e.type === "note" && (
        <>
          <div className="flex flex-col gap-1">
            <label htmlFor={`${uid}-contenu`} className={labelClass}>
              Contenu
            </label>
            <textarea
              id={`${uid}-contenu`}
              rows={5}
              value={e.notes}
              onChange={(ev) => maj({ notes: ev.target.value })}
              className={input}
            />
          </div>
          <Tags e={e} />
        </>
      )}

      {(e.type === "tache" || e.type === "evenement") && <ChampsDates e={e} listes={listes} onChange={maj} />}

      {erreur && (
        <p role="alert" className={errorText}>
          {erreur}
        </p>
      )}

      {/* Barre collée au bas de la feuille : elle absorbe la marge basse de
          `Modal` (zone sûre + 20 px) pour que les champs ne défilent plus
          visibles sous les boutons, et se détache par un filet comme l'en-tête. */}
      <div
        className="sticky -mx-4 flex gap-2 border-t border-line bg-surface px-4 pt-3"
        style={{ bottom: `calc(-1 * ${MARGE_BAS_MODAL})`, paddingBottom: `calc${MARGE_BAS_MODAL}`, marginBottom: `calc(-1 * ${MARGE_BAS_MODAL})` }}
      >
        <button type="button" onClick={onAnnuler} disabled={enCours} className={`${secondaryButton} min-h-11 flex-1`}>
          Annuler
        </button>
        <button type="button" onClick={valider} disabled={enCours} aria-busy={enCours} className={`${primaryButton} min-h-11 flex-1`}>
          {enCours ? "Ajout…" : "Valider"}
        </button>
      </div>
    </div>
  );
}
