"use client";

import { useId, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { useQueryClient } from "@tanstack/react-query";
import { enregistrerFiche, supprimerFiche } from "@/app/actions/memo";
import { Modal } from "@/components/Modal";
import { showToast } from "@/components/toast/toast-store";
import { useBackClose } from "@/hooks/useBackClose";
import { useViewTransitionNavigate } from "@/hooks/useViewTransitionNavigate";
import { useMasques } from "@/lib/actions/elementsMasques";
import { runAction } from "@/lib/actions/runAction";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { calculer, concerne, lirePoids, nombre, resumeDose, tranche } from "@/lib/memo/posologie";
import { categoriesDe } from "@/lib/memo/recherche";
import type { Fiche, LigneDose, MemoSnapshot } from "@/lib/memo/types";
import { modifierMemo } from "@/lib/memo/useMemoSnapshot";
import { queryKeys } from "@/lib/query/keys";
import { card, dangerButton, emptyState, ghostButton, input, label, primaryButton, screenTitle, sectionTitle } from "@/lib/ui";
import { AvecMemo } from "../EtatMemo";
import { FicheForm } from "../FicheForm";
import { TYPE_MASQUE } from "../MemoView";

export function FicheView({ ficheId }: { ficheId: string }) {
  const masques = useMasques(TYPE_MASQUE);
  return (
    <AvecMemo>
      {(snapshot) => {
        const fiche = masques.has(ficheId) ? undefined : snapshot.fiches.find((f) => f.id === ficheId);
        if (!fiche) {
          return (
            <>
              <h1 className={screenTitle}>Mémo introuvable</h1>
              <p className={emptyState} role="status">
                Cette fiche n&apos;existe plus.
              </p>
            </>
          );
        }
        return <Contenu key={fiche.id} fiche={fiche} snapshot={snapshot} />;
      }}
    </AvecMemo>
  );
}

function Contenu({ fiche, snapshot }: { fiche: Fiche; snapshot: MemoSnapshot }) {
  const queryClient = useQueryClient();
  const naviguer = useViewTransitionNavigate();
  const idPoids = useId();
  const [saisiePoids, setSaisiePoids] = useState("");
  const [edition, setEdition] = useState(false);
  const [validation, setValidation] = useState(false);
  useBackClose(edition, () => setEdition(false));
  const poids = lirePoids(saisiePoids);
  const calculable = fiche.lignes.length > 0;
  const concernees = poids === null ? [] : fiche.lignes.filter((l) => concerne(l, poids));

  function remplacer(nouvelle: Fiche) {
    void queryClient.cancelQueries({ queryKey: queryKeys.memo });
    modifierMemo(queryClient, (s) => ({ ...s, fiches: s.fiches.map((f) => (f.id === nouvelle.id ? nouvelle : f)) }));
  }

  async function valider() {
    setValidation(true);
    const resultat = await runAction(() => enregistrerFiche({ ...fiche, a_verifier: false }, fiche.id), {
      erreur: "Impossible de valider la fiche. Réessaie.",
    });
    setValidation(false);
    if (resultat.ok) remplacer(resultat.data);
  }

  function supprimer() {
    supprimerAvecAnnulation({
      texte: `« ${fiche.titre} » supprimé`,
      ariaLabel: `Annuler la suppression de ${fiche.titre}`,
      masque: { type: TYPE_MASQUE, id: fiche.id },
      supprimer: () => supprimerFiche(fiche.id),
      erreur: `Impossible de supprimer « ${fiche.titre} ». Réessaie.`,
      onSupprime: () => void queryClient.invalidateQueries({ queryKey: queryKeys.memo }),
    });
    naviguer("/memo");
  }

  return (
    <>
      <div className="flex flex-col gap-1">
        {fiche.categorie && <p className="text-small text-ink-3">{fiche.categorie}</p>}
        <h1 className={`${screenTitle} [overflow-wrap:anywhere]`}>{fiche.titre}</h1>
      </div>

      {fiche.a_verifier && (
        <div role="note" className="flex flex-col gap-2 rounded-card border border-alert/40 bg-[color-mix(in_oklch,var(--accent-alert)_8%,var(--surface))] p-4">
          <p className="text-label font-semibold text-alert">À vérifier : fiche pré-remplie que tu n&apos;as pas encore relue.</p>
          <button type="button" onClick={() => void valider()} disabled={validation} className={`${ghostButton} self-start`}>
            Je l&apos;ai vérifiée
          </button>
        </div>
      )}

      {calculable && (
        <div className="flex flex-col gap-1">
          <label htmlFor={idPoids} className={label}>
            Poids (kg)
          </label>
          <input
            id={idPoids}
            value={saisiePoids}
            onChange={(e) => setSaisiePoids(e.target.value)}
            inputMode="decimal"
            autoComplete="off"
            placeholder="14"
            className={`${input} w-full`}
          />
          <p role="status" className="text-small text-ink-2">
            {saisiePoids.trim() === ""
              ? "Tape le poids pour voir la dose."
              : poids === null
                ? "Poids non reconnu."
                : concernees.length === 0
                  ? `Aucune ligne pour ${nombre(poids)} kg.`
                  : `Doses pour ${nombre(poids)} kg.`}
          </p>
        </div>
      )}

      {calculable && (
        <section aria-label="Posologie">
          <ul className="flex flex-col gap-2">
            {fiche.lignes.map((ligne) => (
              <Ligne key={ligne.id} ligne={ligne} poids={poids} fiche={fiche} />
            ))}
          </ul>
        </section>
      )}

      {fiche.contenu && <p className={`${card} whitespace-pre-wrap break-words text-body text-ink`}>{fiche.contenu}</p>}

      {fiche.questions.length > 0 && (
        <section className="flex flex-col gap-2">
          <h2 className={sectionTitle}>À retenir</h2>
          <dl className={`${card} flex flex-col gap-3`}>
            {fiche.questions.map((q) => (
              <div key={q.id}>
                <dt className="text-label font-semibold text-ink">{q.question}</dt>
                <dd className="whitespace-pre-wrap text-label text-ink-2">{q.reponse}</dd>
              </div>
            ))}
          </dl>
        </section>
      )}

      {(fiche.source_libelle || fiche.source_url) && (
        <p className="break-words text-small text-ink-2">
          Source :{" "}
          {fiche.source_url ? (
            <a href={fiche.source_url} target="_blank" rel="noopener noreferrer" className="underline">
              {fiche.source_libelle || fiche.source_url}
            </a>
          ) : (
            fiche.source_libelle
          )}
        </p>
      )}

      <div className="flex justify-end gap-2">
        <button type="button" onClick={supprimer} className={dangerButton}>
          Supprimer
        </button>
        <button type="button" onClick={() => setEdition(true)} className={`${primaryButton} text-label`}>
          Modifier
        </button>
      </div>

      <AnimatePresence>
        {edition && (
          <Modal key="edition" title="Modifier le mémo" onClose={() => setEdition(false)}>
            <FicheForm
              fiche={fiche}
              categories={categoriesDe(snapshot.fiches)}
              onFerme={() => setEdition(false)}
              onEnregistre={(f) => {
                remplacer(f);
                showToast("Fiche enregistrée");
              }}
            />
          </Modal>
        )}
      </AnimatePresence>
    </>
  );
}

function Ligne({ ligne, poids, fiche }: { ligne: LigneDose; poids: number | null; fiche: Fiche }) {
  const active = poids !== null && concerne(ligne, poids);
  const calcul = active ? calculer(ligne, poids, fiche.concentrations) : null;
  const titre = [ligne.libelle, tranche(ligne)].filter(Boolean).join(" · ");
  return (
    <li
      aria-current={active || undefined}
      className={`flex flex-col gap-1 rounded-row border p-3.5 ${
        active ? "border-kcal bg-kcal-soft" : poids !== null ? "border-line bg-surface opacity-60" : "border-line bg-surface"
      }`}
    >
      {titre && <p className="text-small font-semibold text-ink-2">{titre}</p>}
      {calcul?.parPrise && (
        <p className="font-display text-heading font-bold tabular-nums text-ink">{calcul.parPrise} par prise</p>
      )}
      {calcul?.volumes.map((v) => (
        <p key={v} className="text-body font-semibold tabular-nums text-ink">
          {v}
        </p>
      ))}
      {calcul?.parJour && <p className="text-label tabular-nums text-ink">soit {calcul.parJour} par jour</p>}
      {calcul?.plafonne && <p className="text-label font-semibold text-alert">Dose plafonnée au maximum.</p>}
      <p className={`break-words ${calcul ? "text-small text-ink-2" : "text-body text-ink"}`}>{resumeDose(ligne)}</p>
    </li>
  );
}
