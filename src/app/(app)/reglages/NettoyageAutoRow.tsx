"use client";

import { useState } from "react";
import { updateReglagesNettoyage } from "@/app/actions/nettoyage";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Switch } from "@/components/Switch";
import { useBackClose } from "@/hooks/useBackClose";
import { showToast } from "@/components/toast/toast-store";
import { errorText, input } from "@/lib/ui";
import { DELAI_MAX_JOURS } from "@/lib/nettoyage";
import type { Tables } from "@/lib/supabase/types";
import { Pastille, ReglageDetail, ReglageEntete } from "./ReglageUi";
import { useReglage } from "./useReglage";

// Ce que la fonction planifiée supprime (supabase/functions/nettoyage-auto,
// constante TABLES) : à tenir aligné avec elle.
const ELEMENTS_NETTOYES = [
  "les tâches et sous-tâches faites",
  "les articles de courses pris",
  "les items de notes cochés",
];

// Même borne que l'action serveur : au-delà, la date limite calculée par la
// fonction planifiée peut devenir invalide et plus rien ne serait nettoyé.
const delaiValide = (delai: string) => /^[1-9]\d*$/.test(delai) && Number(delai) <= DELAI_MAX_JOURS;

/** « 07 » devient « 7 » et un délai démesuré le maximum ; 0 ou vide restent invalides (délai précédent rétabli). */
function normaliserDelai(delai: string): string {
  const jours = Number(delai);
  return Number.isInteger(jours) ? String(Math.min(jours, DELAI_MAX_JOURS)) : delai;
}

function NettoyageIcon() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="var(--accent-kcal)" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M5 7h14" />
      <path d="M9 7V5.5A1.5 1.5 0 0 1 10.5 4h3A1.5 1.5 0 0 1 15 5.5V7" />
      <path d="M6.5 7l.8 11a2 2 0 0 0 2 1.8h5.4a2 2 0 0 0 2-1.8l.8-11" />
      <path d="M10 11v5M14 11v5" />
    </svg>
  );
}

function formatDerniereExecution(iso: string) {
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

export function NettoyageAutoRow({ reglages }: { reglages: Tables<"reglages_nettoyage"> }) {
  const { valeur, erreur, saisir, demander } = useReglage({
    serveur: { actif: reglages.actif, delai: String(reglages.delai_jours) },
    enregistrer: ({ actif, delai }) => updateReglagesNettoyage(actif, Number(delai)),
    valide: ({ delai }) => delaiValide(delai),
    // Même retour que les heures de rappel : le délai s'enregistre au blur.
    onEnregistre: (suivant, precedent) => {
      if (suivant.delai !== precedent.delai) showToast("Délai enregistré");
    },
  });
  const { actif, delai } = valeur;
  const delaiAffiche = delaiValide(delai) ? Number(delai) : reglages.delai_jours;
  // Confirmation avant activation (constat T2 : le réglage s'activait en un
  // tap sans dire qu'il supprime des données chaque jour). La fermeture passe par
  // l'état et non par `history.back()` : un double tap reculait deux fois et
  // quittait Réglages.
  const [confirmationOuverte, setConfirmationOuverte] = useState(false);
  const fermerConfirmation = () => setConfirmationOuverte(false);
  useBackClose(confirmationOuverte, fermerConfirmation);

  function toggle() {
    if (actif) demander({ actif: false });
    else setConfirmationOuverte(true);
  }

  function confirmerActivation() {
    demander({ actif: true });
    fermerConfirmation();
  }

  return (
    <div className="flex flex-col gap-2 py-3.5">
      <ReglageEntete
        icone={
          <Pastille>
            <NettoyageIcon />
          </Pastille>
        }
        titre="Nettoyage automatique"
        action={<Switch checked={actif} onToggle={toggle} label="Nettoyage automatique des éléments terminés" />}
      />
      <ReglageDetail>
        <p className="text-small leading-snug text-ink-2">
          {actif
            ? `Chaque jour, supprime définitivement ce qui est terminé depuis plus de ${delaiAffiche} jour${delaiAffiche > 1 ? "s" : ""} : tâches, sous-tâches, courses et items de notes.`
            : "Désactivé : rien n'est supprimé automatiquement."}
        </p>
        {actif && (
          <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
            <label htmlFor="delai-nettoyage" className="flex-[1_1_min-content] text-small text-ink-2">
              Supprimer les items faits après (jours)
            </label>
            <input
              id="delai-nettoyage"
              type="number"
              inputMode="numeric"
              min={1}
              max={DELAI_MAX_JOURS}
              step={1}
              value={delai}
              onChange={(e) => saisir({ delai: e.target.value })}
              onBlur={() => {
                saisir({ delai: normaliserDelai(delai) });
                demander();
              }}
              className={`${input} min-h-11 w-16 shrink-0 text-center tabular-nums`}
            />
          </div>
        )}
        {reglages.derniere_execution && (
          <p className="text-caption text-ink-3">
            Dernier nettoyage : {formatDerniereExecution(reglages.derniere_execution)}
          </p>
        )}
        {erreur && (
          <p role="alert" className={errorText}>
            {erreur}
          </p>
        )}
      </ReglageDetail>

      <ConfirmDialog
        open={confirmationOuverte}
        titre="Activer le nettoyage automatique ?"
        confirmer="Activer le nettoyage"
        onConfirm={confirmerActivation}
        onClose={fermerConfirmation}
      >
        <p>
          Une fois par jour, Kilio supprimera <strong className="text-ink">définitivement</strong> ce qui est terminé
          depuis plus de {delaiAffiche} jour{delaiAffiche > 1 ? "s" : ""} :
        </p>
        <ul className="list-disc pl-5 text-ink">
          {ELEMENTS_NETTOYES.map((e) => (
            <li key={e}>{e}</li>
          ))}
        </ul>
        <p>Les éléments en cours ne sont jamais touchés. Le délai reste modifiable ensuite.</p>
      </ConfirmDialog>
    </div>
  );
}
