"use client";

import { useMemo, useState } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { noterCarte } from "@/app/actions/memo";
import { TransitionLink } from "@/components/TransitionLink";
import { showErrorToast } from "@/components/toast/toast-store";
import { avecRevision, cartesARevoir, cartesDe, type Carte } from "@/lib/memo/cartes";
import { formaterDelai, pluriel } from "@/lib/memo/format";
import { noterEnTete, seanceInitiale, type EtatSeance } from "@/lib/memo/seanceRevision";
import { NOTES_REVISION, prochainEtatCarte, type NoteRevision } from "@/lib/memo/srs";
import type { MemoSnapshot } from "@/lib/memo/types";
import { modifierMemo } from "@/lib/memo/useMemoSnapshot";
import { estPannePassagere } from "@/lib/network";
import { enqueueAction } from "@/lib/offline/queue";
import { card, primaryButton, secondaryButton, textButton } from "@/lib/ui";
import { AvecMemo } from "../EtatMemo";

const TAILLE_SEANCE = 20;

const LIBELLES: Record<NoteRevision, string> = {
  "a-revoir": "À revoir",
  difficile: "Difficile",
  bien: "Bien",
  facile: "Facile",
};

export function RevisionView() {
  return <AvecMemo>{(snapshot) => <Seance snapshot={snapshot} />}</AvecMemo>;
}

const idsDeSeance = (cartes: Carte[]) => cartesARevoir(cartes, new Date()).slice(0, TAILLE_SEANCE).map((c) => c.id);

function Seance({ snapshot }: { snapshot: MemoSnapshot }) {
  const queryClient = useQueryClient();
  const cartes = useMemo(() => new Map(cartesDe(snapshot).map((c) => [c.id, c])), [snapshot]);
  // File figée à l'ouverture : noter une carte ne réordonne pas la séance.
  const [etat, setEtat] = useState<EtatSeance>(() => seanceInitiale(idsDeSeance([...cartes.values()])));
  const [reveleeId, setReveleeId] = useState<string | null>(null);

  // Une carte peut disparaître en cours de séance (fiche modifiée) : on passe à la suivante.
  const file = etat.file.filter((id) => cartes.has(id));
  const carte = file.length > 0 ? cartes.get(file[0]) : undefined;
  const total = etat.fait + file.length;

  if (!carte) {
    const restantes = cartesARevoir([...cartes.values()], new Date()).length;
    return (
      <div className={`${card} flex flex-col gap-3`} role="status">
        <p className="text-body font-bold text-ink">{total === 0 ? "Rien à réviser" : "Séance terminée, bien joué."}</p>
        <p className="text-label text-ink-2">
          {total === 0 ? "Tu es à jour, reviens plus tard." : `${pluriel(etat.fait, "carte revue", "cartes revues")}.`}
        </p>
        {restantes > 0 && (
          <button type="button" onClick={() => setEtat(seanceInitiale(idsDeSeance([...cartes.values()])))} className={primaryButton}>
            Continuer ({pluriel(restantes, "carte")})
          </button>
        )}
        <TransitionLink href="/memo" className={`${secondaryButton} text-center`}>
          Retour au Mémo
        </TransitionLink>
      </div>
    );
  }

  const revele = reveleeId === carte.id;

  async function noter(c: Carte, note: NoteRevision) {
    const maintenant = new Date();
    const quand = maintenant.toISOString();
    const suivant = prochainEtatCarte(c, note, maintenant);
    setReveleeId(null);
    setEtat((e) => noterEnTete(e, note, c.id));
    modifierMemo(queryClient, (s) => avecRevision(s, { fiche_id: c.fiche_id, cle: c.cle, reponse: c.reponse, ...suivant }));
    const args = [c.fiche_id, c.cle, note, c.reponse, quand] as const;
    try {
      await noterCarte(...args);
    } catch (err) {
      // `noterCarte` est idempotente : elle se rejoue sans compter la note deux fois.
      if (estPannePassagere(err)) await enqueueAction("memo", "noterCarte", [...args]);
      else showErrorToast("La note n'a pas pu être enregistrée.");
    }
  }

  return (
    <section className="flex flex-col gap-4" aria-label="Carte de révision">
      <p className="text-small text-ink-2 tabular-nums">
        {etat.fait} / {total}
      </p>
      <div className={`${card} flex min-h-40 flex-col gap-3`}>
        <p className="break-words text-body font-semibold text-ink">{carte.question}</p>
        {revele && (
          <p role="status" className="whitespace-pre-wrap break-words border-t border-line pt-3 text-body text-ink">
            {carte.reponse}
          </p>
        )}
      </div>
      {revele ? (
        <ul className="grid grid-cols-2 gap-2">
          {NOTES_REVISION.map((note) => (
            <li key={note}>
              <button
                type="button"
                onClick={() => void noter(carte, note)}
                className={`${note === "bien" ? primaryButton : secondaryButton} flex min-h-14 w-full flex-col items-center justify-center`}
              >
                <span>{LIBELLES[note]}</span>
                <span className="text-micro font-semibold opacity-80">
                  {formaterDelai(prochainEtatCarte(carte, note, new Date()))}
                </span>
              </button>
            </li>
          ))}
        </ul>
      ) : (
        <button type="button" onClick={() => setReveleeId(carte.id)} className={`${primaryButton} min-h-12 w-full`}>
          Voir la réponse
        </button>
      )}
      <TransitionLink href={`/memo/${carte.fiche_id}`} className={`${textButton} self-center`}>
        Ouvrir la fiche
      </TransitionLink>
    </section>
  );
}
