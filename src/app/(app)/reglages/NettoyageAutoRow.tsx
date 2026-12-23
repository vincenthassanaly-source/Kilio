"use client";

import { useState, useTransition } from "react";
import { updateReglagesNettoyage } from "@/app/actions/nettoyage";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { Switch } from "@/components/Switch";
import { useBackClose } from "@/hooks/useBackClose";
import { useUneFois } from "@/hooks/useUneFois";
import { showToast } from "@/components/toast/toast-store";
import { runAction } from "@/lib/actions/runAction";
import { errorText, input } from "@/lib/ui";
import type { Tables } from "@/lib/supabase/types";
import { Pastille, ReglageDetail, ReglageEntete } from "./ReglageUi";

// Ce que la fonction planifiée supprime (supabase/functions/nettoyage-auto,
// constante TABLES) : à tenir aligné avec elle.
const ELEMENTS_NETTOYES = [
  "les tâches et sous-tâches faites",
  "les articles de courses pris",
  "les items de notes cochés",
];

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

/** Dix ans : au-delà, c'est une faute de frappe (et la base finit par refuser le nombre). */
const DELAI_MAX_JOURS = 3650;

function formatDerniereExecution(iso: string) {
  return new Date(iso).toLocaleDateString("fr-FR", {
    day: "numeric",
    month: "short",
    year: "numeric",
    // Serveur en UTC, téléphone à Paris : sans fuseau, la date pouvait changer d'un jour à l'hydratation.
    timeZone: "Europe/Paris",
  });
}

export function NettoyageAutoRow({ reglages }: { reglages: Tables<"reglages_nettoyage"> }) {
  const [actif, setActif] = useState(reglages.actif);
  const [delaiJours, setDelaiJours] = useState(String(reglages.delai_jours));
  // Dernier délai enregistré (et non celui reçu au chargement) : référence pour
  // ignorer un blur sans changement, rétablir une saisie invalide et revenir en
  // arrière après un échec, même après une première modification.
  const [delaiEnregistre, setDelaiEnregistre] = useState(reglages.delai_jours);
  const [error, setError] = useState<string | null>(null);
  const [, startTransition] = useTransition();
  // Confirmation avant activation (constat T2 : le réglage s'activait en un
  // tap sans dire qu'il supprime des données chaque jour).
  const [confirmationOuverte, setConfirmationOuverte] = useState(false);
  useBackClose(confirmationOuverte, () => setConfirmationOuverte(false));
  const delaiAffiche = Number(delaiJours) || delaiEnregistre;

  // Contrat T1 : l'échec revient en message lisible et l'interrupteur (et le
  // délai, CLICK-PATH-704) reprennent leur position précédente.
  function persister(
    nextActif: boolean,
    nextDelaiJours: number,
    precedentActif: boolean,
    precedentDelaiJours: number
  ) {
    setError(null);
    setDelaiEnregistre(nextDelaiJours);
    startTransition(async () => {
      const resultat = await runAction(() => updateReglagesNettoyage(nextActif, nextDelaiJours), {
        silencieux: true,
        erreur: "Le réglage n'a pas pu être enregistré. Réessaie.",
        onError: (message) => {
          setError(message);
          setActif(precedentActif);
          setDelaiJours(String(precedentDelaiJours));
          setDelaiEnregistre(precedentDelaiJours);
        },
      });
      // Même retour que les heures de rappel : le délai s'enregistre au blur,
      // sans bouton, rien ne confirmait sinon la prise en compte.
      if (resultat.ok && nextDelaiJours !== precedentDelaiJours) showToast("Délai enregistré");
    });
  }

  function toggle() {
    if (!actif) {
      setConfirmationOuverte(true);
      return;
    }
    setActif(false);
    persister(false, delaiEnregistre, true, delaiEnregistre);
  }

  function confirmerActivation() {
    setActif(true);
    persister(true, delaiEnregistre, false, delaiEnregistre);
    setConfirmationOuverte(false);
  }
  // Un second tap pendant l'animation de fermeture est ignoré.
  const confirmerUneFois = useUneFois(confirmerActivation);

  function validerDelai() {
    const parsed = Number(delaiJours);
    if (!Number.isInteger(parsed) || parsed < 1 || parsed > DELAI_MAX_JOURS) {
      setDelaiJours(String(delaiEnregistre));
      if (parsed > DELAI_MAX_JOURS) setError(`Le délai va de 1 à ${DELAI_MAX_JOURS} jours.`);
      return;
    }
    // « 07 » devient « 7 » ; un blur sans changement n'envoie rien.
    setDelaiJours(String(parsed));
    if (parsed === delaiEnregistre) return;
    persister(actif, parsed, actif, delaiEnregistre);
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
          <div className="flex items-center justify-between gap-3">
            <label htmlFor="delai-nettoyage" className="text-small text-ink-2">
              Supprimer les items faits après (jours)
            </label>
            <input
              id="delai-nettoyage"
              type="number"
              inputMode="numeric"
              min={1}
              max={DELAI_MAX_JOURS}
              step={1}
              value={delaiJours}
              onChange={(e) => {
                setDelaiJours(e.target.value);
                setError(null);
              }}
              onBlur={validerDelai}
              className={`${input} min-h-11 w-16 shrink-0 text-center tabular-nums`}
            />
          </div>
        )}
        {reglages.derniere_execution && (
          <p className="text-caption text-ink-3">
            Dernier nettoyage : {formatDerniereExecution(reglages.derniere_execution)}
          </p>
        )}
        {error && (
          <p role="alert" className={errorText}>
            {error}
          </p>
        )}
      </ReglageDetail>

      <ConfirmDialog
        open={confirmationOuverte}
        titre="Activer le nettoyage automatique ?"
        confirmer="Activer le nettoyage"
        onConfirm={confirmerUneFois}
        onClose={() => setConfirmationOuverte(false)}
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
