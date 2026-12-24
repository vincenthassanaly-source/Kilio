"use client";

import { useEffect, useId, useRef, useState } from "react";
import { createEvenement, updateEvenement, type Evenement } from "@/app/actions/evenements";
import { FREQUENCE_LABELS } from "@/lib/date/recurrence";
import type { Enums } from "@/lib/supabase/types";
import { Switch } from "@/components/Switch";
import { showErrorToast } from "@/components/toast/toast-store";
import { runAction } from "@/lib/actions/runAction";
import { DUREES_EVENEMENT, dureeEvenement, dureeParDefaut } from "@/lib/evenements/compute";
import { libelleDuree } from "@/lib/taches/compute";
import { heureParis } from "@/lib/date/paris";
import { dangerButton, errorText, input, label as labelClass, primaryButton } from "@/lib/ui";

const RAPPELS: { valeur: string; label: string; journeeEntiere?: boolean }[] = [
  { valeur: "", label: "Aucun rappel" },
  { valeur: "0", label: "À l'heure" },
  { valeur: "5", label: "5 min avant" },
  { valeur: "15", label: "15 min avant" },
  { valeur: "30", label: "30 min avant" },
  { valeur: "60", label: "1 h avant" },
  { valeur: "1440", label: "La veille", journeeEntiere: true },
];

// Prochaine demi-heure pleine : un rendez-vous se saisit rarement « maintenant ».
function heureParDefaut(): string {
  const [h, m] = heureParis().split(":").map(Number);
  const minutes = Math.min(Math.ceil((h * 60 + m + 1) / 30) * 30, 23 * 60 + 30);
  return `${String(Math.floor(minutes / 60)).padStart(2, "0")}:${String(minutes % 60).padStart(2, "0")}`;
}

/**
 * Formulaire d'un événement léger : titre, date, heure, durée. Sert à la
 * création et à la modification (`evenement` fourni). La suppression est
 * déléguée à l'appelant (`onSupprimer`) qui gère l'annulation.
 */
export function EvenementForm({
  evenement,
  dateParDefaut,
  heureInitiale,
  onSaved,
  onSupprimer,
}: {
  evenement?: Evenement;
  dateParDefaut: string;
  // Heure préremplie (création depuis un créneau de la grille « HH:MM »).
  heureInitiale?: string;
  onSaved: () => void;
  onSupprimer?: () => void;
}) {
  const uid = useId();
  const titreRef = useRef<HTMLInputElement>(null);
  const [titre, setTitre] = useState(evenement?.titre ?? "");
  // Occurrence d'une série : on édite la série, donc sa date de départ.
  const [date, setDate] = useState(evenement?.dateOrigine ?? evenement?.date ?? dateParDefaut);
  const [journeeEntiere, setJourneeEntiere] = useState(evenement?.toute_la_journee ?? false);
  const [rappel, setRappel] = useState(evenement?.rappel_minutes != null ? String(evenement.rappel_minutes) : "");
  const [frequence, setFrequence] = useState<string>(evenement?.recurrence_frequence ?? "");
  const [finRecurrence, setFinRecurrence] = useState(evenement?.recurrence_fin ?? "");
  const [notes, setNotes] = useState(evenement?.notes ?? "");
  // Rappel, répétition et notes : repliés pour un ajout rapide, ouverts s'ils sont déjà réglés.
  const [optionsOuvertes, setOptionsOuvertes] = useState(
    evenement?.rappel_minutes != null || Boolean(evenement?.recurrence_frequence) || Boolean(evenement?.notes)
  );
  // Une journée entière est enregistrée 00:00 – 23:59 : si on la repasse en
  // horaire, on part de l'heure et de la durée par défaut, pas de ces bornes.
  const horaire = evenement && !evenement.toute_la_journee ? evenement : null;
  const [heure, setHeure] = useState(() => (horaire ? horaire.heure.slice(0, 5) : (heureInitiale ?? heureParDefaut())));
  const [duree, setDuree] = useState(() =>
    String((horaire && dureeEvenement(horaire.heure, horaire.heure_fin)) || dureeParDefaut(heure))
  );
  const [erreur, setErreur] = useState<string | null>(null);
  // Titre manquant : erreur de champ, affichée sous le champ Titre ; `erreur`
  // ne porte que l'échec d'enregistrement, affiché près du bouton.
  const [titreManquant, setTitreManquant] = useState(false);
  const [enCours, setEnCours] = useState(false);
  // Feuille refermée pendant l'envoi : l'échec n'a plus de place dans le formulaire.
  const affiche = useRef(true);
  useEffect(() => {
    affiche.current = true;
    return () => {
      affiche.current = false;
    };
  }, []);

  // Durée existante hors de la liste proposée (saisie ailleurs) : conservée.
  const dureesProposees: number[] = [...DUREES_EVENEMENT];
  if (!dureesProposees.includes(Number(duree))) dureesProposees.push(Number(duree));
  dureesProposees.sort((a, b) => a - b);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (enCours) return;
    if (!titre.trim()) {
      setTitreManquant(true);
      titreRef.current?.focus();
      return;
    }
    setTitreManquant(false);
    setErreur(null);
    setEnCours(true);
    const donnees = {
      titre,
      date,
      heure,
      dureeMinutes: Number(duree),
      toute_la_journee: journeeEntiere,
      rappelMinutes: rappel ? Number(rappel) : null,
      recurrenceFrequence: (frequence || null) as Enums<"frequence_recurrence"> | null,
      recurrenceFin: frequence ? finRecurrence || null : null,
      notes,
    };
    // `silencieux` : l'erreur s'affiche ici, sous les champs, la saisie reste.
    const resultat = await runAction(
      () => (evenement ? updateEvenement(evenement.id, donnees) : createEvenement(donnees)),
      { silencieux: true, erreur: "L'enregistrement a échoué. Réessaie." }
    );
    setEnCours(false);
    if (resultat.ok) onSaved();
    else if (affiche.current) setErreur(resultat.error);
    else showErrorToast(`« ${titre.trim()} » : ${resultat.error}`);
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-3.5" noValidate>
      {evenement?.recurrence_frequence && (
        <p className="rounded-xl bg-surface-alt px-3.5 py-2.5 text-small text-ink-2">
          Événement répété : modifier ou supprimer s&apos;applique à toute la série.
        </p>
      )}
      <div className="flex flex-col gap-1">
        <label htmlFor={`${uid}-titre`} className={labelClass}>
          Titre
        </label>
        <input
          id={`${uid}-titre`}
          ref={titreRef}
          value={titre}
          onChange={(e) => setTitre(e.target.value)}
          placeholder="Dentiste, appel, déjeuner…"
          autoComplete="off"
          autoFocus={!evenement}
          aria-invalid={titreManquant ? true : undefined}
          aria-describedby={titreManquant ? `${uid}-erreur` : undefined}
          className={input}
        />
        {/* Message d'erreur collé au champ qu'il concerne (et non au bas du
            formulaire, hors de vue sur mobile quand « Rappel, répétition, notes »
            est ouvert). */}
        {titreManquant && (
          <p id={`${uid}-erreur`} role="alert" className={errorText}>
            Le titre est requis.
          </p>
        )}
      </div>

      <div className="flex min-h-11 items-center justify-between gap-3">
        <span className="text-label font-medium text-ink">Journée entière</span>
        <Switch
          checked={journeeEntiere}
          label="Journée entière"
          onToggle={() => {
            const suivant = !journeeEntiere;
            setJourneeEntiere(suivant);
            // « La veille » est le seul rappel d'une journée entière.
            if (suivant && rappel && rappel !== "1440") setRappel("1440");
          }}
        />
      </div>

      <div className={journeeEntiere ? "flex flex-col gap-1" : "grid grid-cols-2 gap-3"}>
        <div className="flex flex-col gap-1">
          <label htmlFor={`${uid}-date`} className={labelClass}>
            {evenement?.recurrence_frequence ? "Première date" : "Date"}
          </label>
          <input id={`${uid}-date`} type="date" value={date} onChange={(e) => setDate(e.target.value)} className={input} />
        </div>
        {!journeeEntiere && (
          <div className="flex flex-col gap-1">
            <label htmlFor={`${uid}-heure`} className={labelClass}>
              Heure
            </label>
            <input id={`${uid}-heure`} type="time" value={heure} onChange={(e) => setHeure(e.target.value)} className={`${input} tabular-nums`} />
          </div>
        )}
      </div>

      {!journeeEntiere && (
        <div className="flex flex-col gap-1">
          <label htmlFor={`${uid}-duree`} className={labelClass}>
            Durée
          </label>
          <select id={`${uid}-duree`} value={duree} onChange={(e) => setDuree(e.target.value)} className={input}>
            {dureesProposees.map((d) => (
              <option key={d} value={d}>
                {libelleDuree(d)}
              </option>
            ))}
          </select>
        </div>
      )}

      <div className="flex flex-col gap-3">
        <button
          type="button"
          aria-expanded={optionsOuvertes}
          aria-controls={`${uid}-options`}
          onClick={() => setOptionsOuvertes((v) => !v)}
          className="relative flex min-h-11 items-center justify-between gap-2 text-left text-label font-semibold text-kcal focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2"
        >
          <span>
            Rappel, répétition, notes
            {!optionsOuvertes && (rappel || frequence || notes.trim()) && (
              <span className="ml-2 text-small font-medium text-ink-2">
                {[rappel ? "rappel" : null, frequence ? FREQUENCE_LABELS[frequence as Enums<"frequence_recurrence">].toLowerCase() : null, notes.trim() ? "notes" : null]
                  .filter(Boolean)
                  .join(" · ")}
              </span>
            )}
          </span>
          <svg aria-hidden width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" className={`shrink-0 transition-transform duration-150 ease-[var(--ease-out)] ${optionsOuvertes ? "rotate-90" : ""}`}>
            <path d="M9 5l7 7-7 7" />
          </svg>
        </button>
        {optionsOuvertes && (
          <div id={`${uid}-options`} className="flex flex-col gap-3.5">
            <div className="flex flex-col gap-1">
              <label htmlFor={`${uid}-rappel`} className={labelClass}>
                Rappel
              </label>
              <select id={`${uid}-rappel`} value={rappel} onChange={(e) => setRappel(e.target.value)} className={input}>
                {RAPPELS.filter((r) => (journeeEntiere ? r.valeur === "" || r.journeeEntiere : true)).map((r) => (
                  <option key={r.valeur} value={r.valeur}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div className={frequence ? "grid grid-cols-2 gap-3" : "flex flex-col gap-1"}>
              <div className="flex flex-col gap-1">
                <label htmlFor={`${uid}-freq`} className={labelClass}>
                  Répétition
                </label>
                <select id={`${uid}-freq`} value={frequence} onChange={(e) => setFrequence(e.target.value)} className={input}>
                  <option value="">Aucune</option>
                  {(Object.keys(FREQUENCE_LABELS) as Enums<"frequence_recurrence">[]).map((f) => (
                    <option key={f} value={f}>
                      {FREQUENCE_LABELS[f]}
                    </option>
                  ))}
                </select>
              </div>
              {frequence && (
                <div className="flex flex-col gap-1">
                  <label htmlFor={`${uid}-finrec`} className={labelClass}>
                    Jusqu&apos;au (facultatif)
                  </label>
                  <input id={`${uid}-finrec`} type="date" value={finRecurrence} min={date} onChange={(e) => setFinRecurrence(e.target.value)} className={input} />
                </div>
              )}
            </div>

            <div className="flex flex-col gap-1">
              <label htmlFor={`${uid}-notes`} className={labelClass}>
                Notes (facultatif)
              </label>
              <textarea
                id={`${uid}-notes`}
                rows={2}
                value={notes}
                onChange={(e) => setNotes(e.target.value)}
                placeholder="Adresse, chose à apporter…"
                className={input}
              />
            </div>
          </div>
        )}
      </div>

      {erreur && (
        <p role="alert" className={errorText}>
          {erreur}
        </p>
      )}

      <div className="flex items-center gap-2.5">
        <button type="submit" disabled={enCours} className={`${primaryButton} flex-1`}>
          {enCours ? "Enregistrement…" : evenement ? "Enregistrer" : "Ajouter"}
        </button>
        {evenement && onSupprimer && (
          <button type="button" onClick={onSupprimer} disabled={enCours} className={dangerButton}>
            Supprimer
          </button>
        )}
      </div>
    </form>
  );
}
