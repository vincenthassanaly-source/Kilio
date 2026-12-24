"use client";

import { useRef, useState, useTransition } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { modifierMolecule } from "@/app/actions/pharmacie";
import { Modal } from "@/components/Modal";
import { showToast } from "@/components/toast/toast-store";
import { useBackClose } from "@/hooks/useBackClose";
import { runAction } from "@/lib/actions/runAction";
import { queryKeys } from "@/lib/query/keys";
import { errorText, input, label, primaryButton } from "@/lib/ui";
import type { PharmaMolecule } from "@/lib/pharmacie/referentiel";
import { SaisieReprise } from "../../../SaisieReprise";
import { useRendreFocus } from "../../../useRendreFocus";
import { useSaisieGardee } from "../../../useSaisieGardee";

// Correction rapide des textes d'une molécule. Les ajouts (classes, molécules,
// protocoles) passent par le chat ; ici seulement les indications et les
// particularités, qui sont les champs qu'on retouche le plus souvent.
export function MoleculeEditeur({ molecule, onClose }: { molecule: PharmaMolecule; onClose: () => void }) {
  const queryClient = useQueryClient();
  const garde = useSaisieGardee(`molecule-${molecule.id}`, {
    indications: molecule.indications.join("\n"),
    particularites: molecule.particularites ?? "",
  });
  const [indications, setIndications] = useState(garde.initiale.indications);
  const [particularites, setParticularites] = useState(garde.initiale.particularites);
  const [erreur, setErreur] = useState<string | null>(null);
  const [enCours, startTransition] = useTransition();

  const enregistrerRef = useRef<HTMLButtonElement>(null);

  function fermer() {
    garde.quitter({ indications, particularites }, enCours);
    onClose();
  }

  function repartirDeLaFiche() {
    setIndications(garde.depart.indications);
    setParticularites(garde.depart.particularites);
    garde.repartir();
  }

  useBackClose(true, fermer);
  useRendreFocus(enCours, enregistrerRef);

  function enregistrer(e: React.FormEvent) {
    e.preventDefault();
    setErreur(null);
    startTransition(async () => {
      const resultat = await runAction(
        () => modifierMolecule(molecule.id, { indications: indications.split("\n"), particularites }),
        { silencieux: true, onError: setErreur }
      );
      if (!resultat.ok) return garde.signalerEchec(resultat.error);
      garde.oublier();
      await queryClient.invalidateQueries({ queryKey: queryKeys.pharmacieReferentiel });
      showToast("Fiche enregistrée");
      if (!garde.estFermee()) onClose();
    });
  }

  return (
    <Modal title={`Modifier ${molecule.dci}`} onClose={fermer}>
      <form onSubmit={enregistrer} className="flex flex-col gap-3.5">
        {garde.reprise && <SaisieReprise libelle="Repartir de la fiche" onRepartir={repartirDeLaFiche} />}
        <label className="flex flex-col gap-1.5">
          <span className={label}>Indications (une par ligne)</span>
          <textarea
            value={indications}
            onChange={(e) => setIndications(e.target.value)}
            rows={4}
            className={`${input} resize-y leading-[1.5]`}
            required
          />
        </label>
        <label className="flex flex-col gap-1.5">
          <span className={label}>Particularités</span>
          <textarea
            value={particularites}
            onChange={(e) => setParticularites(e.target.value)}
            rows={5}
            className={`${input} resize-y leading-[1.5]`}
          />
        </label>
        {erreur && (
          <p role="alert" className={errorText}>
            {erreur}
          </p>
        )}
        <button ref={enregistrerRef} type="submit" disabled={enCours} aria-busy={enCours} className={`${primaryButton} min-h-11 self-end disabled:active:scale-100`}>
          {enCours ? "Enregistrement…" : "Enregistrer"}
        </button>
      </form>
    </Modal>
  );
}
