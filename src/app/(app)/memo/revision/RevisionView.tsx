"use client";

import { useMemo, useState, type ReactNode } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { noterCarte } from "@/app/actions/memo";
import { TransitionLink } from "@/components/TransitionLink";
import { showErrorToast } from "@/components/toast/toast-store";
import { avecRevision, cartesARevoir, cartesDe, type Carte } from "@/lib/memo/cartes";
import { formaterDelai, pluriel } from "@/lib/memo/format";
import { noterEnTete, seanceInitiale, type EtatSeance } from "@/lib/memo/seanceRevision";
import { NOTES_REVISION, prochainEtatCarte, type NoteRevision } from "@/lib/memo/srs";
import { nombre, unites } from "@/lib/memo/posologie";
import type { LigneDose, MemoSnapshot } from "@/lib/memo/types";
import { modifierMemo } from "@/lib/memo/useMemoSnapshot";
import { estPannePassagere } from "@/lib/network";
import { enqueueAction } from "@/lib/offline/queue";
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
      <div className="flex flex-1 flex-col gap-3">
        <Retour />
        <div role="status" className="mt-6 flex flex-col gap-2">
          <p className="font-display text-[29px] leading-tight font-bold">{total === 0 ? "Rien à réviser" : "Séance terminée, bien joué."}</p>
          <p className="text-body text-(--m-clair)">
            {total === 0 ? "Tu es à jour, reviens plus tard." : `${pluriel(etat.fait, "carte revue", "cartes revues")}.`}
          </p>
        </div>
        <div className="mt-auto flex flex-col gap-2.5">
          {restantes > 0 && (
            <button type="button" onClick={() => setEtat(seanceInitiale(idsDeSeance([...cartes.values()])))} className={`${PLEIN} ${ANNEAU}`}>
              Continuer ({pluriel(restantes, "carte")})
            </button>
          )}
          <TransitionLink href="/memo" className={`${CREUX} justify-center ${ANNEAU}`}>
            Retour au Mémo
          </TransitionLink>
        </div>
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

  const ligne = carte.cle.startsWith("l:")
    ? snapshot.fiches.find((f) => f.id === carte.fiche_id)?.lignes.find((l) => `l:${l.id}` === carte.cle)
    : undefined;

  return (
    <section className="flex flex-1 flex-col gap-4" aria-label="Carte de révision">
      <Retour>
        <p className="text-body font-semibold tabular-nums">
          {etat.fait} / {total}
        </p>
      </Retour>
      <p className="mt-4 font-display text-[29px] leading-tight font-bold tracking-[-0.02em] break-words text-balance">{carte.question}</p>
      {revele && (
        <div role="status" className="border-t-2 border-(--m-trait) pt-4">
          {ligne ? <Reponse ligne={ligne} /> : <p className="text-[19px] whitespace-pre-wrap break-words">{carte.reponse}</p>}
        </div>
      )}
      <div className="mt-auto flex flex-col gap-2.5">
        <TransitionLink href={`/memo/${carte.fiche_id}`} className={`inline-flex min-h-11 items-center self-center rounded-xl px-3 text-body font-semibold underline underline-offset-4 ${ANNEAU}`}>
          Ouvrir la fiche
        </TransitionLink>
        {revele ? (
          <ul className="grid grid-cols-2 gap-2.5">
            {NOTES_REVISION.map((note) => (
              <li key={note}>
                <button type="button" onClick={() => void noter(carte, note)} className={`${note === "bien" ? PLEIN : CREUX} w-full flex-col items-start ${ANNEAU}`}>
                  <span>{LIBELLES[note]}</span>
                  <span className="text-small font-normal">{formaterDelai(prochainEtatCarte(carte, note, new Date()))}</span>
                </button>
              </li>
            ))}
          </ul>
        ) : (
          <button type="button" onClick={() => setReveleeId(carte.id)} className={`${PLEIN} ${ANNEAU}`}>
            Voir la réponse
          </button>
        )}
      </div>
    </section>
  );
}

const ANNEAU = "focus-visible:outline-3 focus-visible:outline-offset-2 focus-visible:outline-(--m-focus)";
const BOUTON = "flex min-h-15 rounded-[18px] px-4 py-2 text-[17px] leading-tight font-bold transition-transform active:scale-[0.97]";
const PLEIN = `${BOUTON} items-center justify-center bg-(--m-encre) text-(--m-fond)`;
const CREUX = `${BOUTON} items-center bg-(--m-bouton)`;

function Retour({ children }: { children?: ReactNode }) {
  return (
    <div className="flex h-11 items-center justify-between">
      <TransitionLink href="/memo" className={`-ml-2 flex min-h-11 items-center gap-1 rounded-xl pr-3 text-body font-semibold ${ANNEAU}`}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M15 6l-6 6 6 6" />
        </svg>
        <span className="sr-only">Retour vers</span> Mémo
      </TransitionLink>
      {children}
    </div>
  );
}

/** La dose d'une ligne en très grand, le reste en liste (même contenu que la réponse écrite). */
function Reponse({ ligne }: { ligne: LigneDose }) {
  const parKg = ligne.type === "par_kg" && ligne.mg_par_kg !== null;
  const unite = parKg ? null : unites(ligne.dose);
  const gros = parKg
    ? `${nombre(ligne.mg_par_kg!)}${ligne.mg_par_kg_max && ligne.mg_par_kg_max !== ligne.mg_par_kg ? ` à ${nombre(ligne.mg_par_kg_max)}` : ""}`
    : (unite?.[0] ?? null);
  const prises = ligne.prises_par_jour;
  const details = [
    !parKg && ligne.dose,
    prises && (parKg ? `${nombre(prises)} prise${prises > 1 ? "s" : ""} par jour` : `Jusqu'à ${nombre(prises)} fois par jour`),
    ligne.max_mg_prise && `max ${nombre(ligne.max_mg_prise)} mg par prise`,
    ligne.max_mg_jour && `max ${nombre(ligne.max_mg_jour)} mg par jour`,
    ligne.note,
  ].filter((d): d is string => Boolean(d));

  return (
    <div className="flex flex-col gap-1.5">
      {gros && (
        <p className="flex flex-wrap items-baseline gap-x-2 font-display">
          <b className={`leading-none font-bold tracking-[-0.04em] tabular-nums ${gros.length <= 3 ? "text-[96px]" : "text-[56px]"}`}>{gros}</b>
          <span className="text-[34px] font-semibold">{parKg ? `mg/kg/${ligne.base === "jour" ? "jour" : "prise"}` : unite?.[1]}</span>
        </p>
      )}
      {details.map((d) => (
        <p key={d} className="text-[19px] leading-snug font-semibold">
          {d}
        </p>
      ))}
    </div>
  );
}
