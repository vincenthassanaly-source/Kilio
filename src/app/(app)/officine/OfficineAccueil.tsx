"use client";

import { useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { AnimatePresence } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { creerPartie, listerParties } from "@/app/actions/officine";
import { ErrorInline } from "@/components/ErrorInline";
import { Modal } from "@/components/Modal";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { useBackClose } from "@/hooks/useBackClose";
import { runAction } from "@/lib/actions/runAction";
import { lireResultat } from "@/lib/films/lire";
import { dateLongue, periodeDeJeu } from "@/lib/officine/format";
import { TYPOLOGIES, type Typologie } from "@/lib/officine/scenarios/typologies";
import { queryKeys } from "@/lib/query/keys";
import { addCard, addCardSousTitre, addCardTitre, card, emptyState, input, label, metaText, primaryButton } from "@/lib/ui";

function NouvellePartie({ onClose }: { onClose: () => void }) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const [nom, setNom] = useState("");
  const [typologie, setTypologie] = useState<Typologie>("urbain");
  const [graine, setGraine] = useState("");
  const [enCours, setEnCours] = useState(false);

  async function creer(e: React.FormEvent) {
    e.preventDefault();
    if (enCours) return;
    setEnCours(true);
    const valeurGraine = graine.trim() === "" ? undefined : Number(graine);
    const resultat = await runAction(() => creerPartie({ nom: nom.trim(), typologie, graine: valeurGraine }));
    // Le bouton reste verrouillé jusqu'à la navigation : un second tap créerait un doublon.
    if (!resultat.ok) {
      setEnCours(false);
      return;
    }
    // La liste se rafraîchit à l'arrivée sur l'écran : ne pas attendre ce rechargement pour naviguer (il se met en pause hors ligne).
    void queryClient.invalidateQueries({ queryKey: queryKeys.officine });
    const url = `/officine/${resultat.data.id}`;
    // useBackClose referme la feuille par un history.back() asynchrone ; naviguer avant ferait annuler le push par ce retour
    // arrière (l'écran revenait sur la liste, feuille ouverte). On attend son popstate, avec un repli si aucun n'arrive.
    let fait = false;
    const aller = () => {
      if (fait) return;
      fait = true;
      window.removeEventListener("popstate", aller);
      clearTimeout(repli);
      router.push(url);
    };
    const repli = setTimeout(aller, 400);
    window.addEventListener("popstate", aller);
    onClose();
  }

  return (
    <Modal title="Nouvelle partie" onClose={onClose}>
      <form onSubmit={creer} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1.5">
          <label htmlFor="officine-nom" className={label}>
            Nom de la partie
          </label>
          <input id="officine-nom" className={input} value={nom} onChange={(e) => setNom(e.target.value)} placeholder="Ma première officine" maxLength={60} required />
        </div>

        <fieldset className="flex flex-col gap-2">
          <legend className={label}>Type d&apos;officine</legend>
          {(Object.values(TYPOLOGIES)).map((t) => (
            <label key={t.id} className={`${card} flex cursor-pointer items-center gap-3`}>
              <input type="radio" name="typologie" value={t.id} checked={typologie === t.id} onChange={() => setTypologie(t.id)} className="accent-[var(--accent-officine)]" />
              <span className="flex flex-col">
                <span className="text-body font-semibold text-ink">{t.libelle}</span>
                <span className={metaText}>{t.zoneCgp}</span>
              </span>
            </label>
          ))}
        </fieldset>

        <div className="flex flex-col gap-1.5">
          <label htmlFor="officine-graine" className={label}>
            Graine du hasard (facultatif)
          </label>
          <input id="officine-graine" className={input} inputMode="numeric" value={graine} onChange={(e) => setGraine(e.target.value.replace(/\D/g, ""))} placeholder="Aléatoire" />
          <p className={metaText}>Deux parties avec la même graine et les mêmes choix donnent exactement les mêmes résultats.</p>
        </div>

        <button type="submit" className={primaryButton} disabled={enCours || nom.trim() === ""}>
          Reprendre cette officine
        </button>
      </form>
    </Modal>
  );
}

/** Liste des parties et création d'une nouvelle. */
export function OfficineAccueil() {
  const [creation, setCreation] = useState(false);
  useBackClose(creation, () => setCreation(false));
  const { data, isPending, error, refetch } = useQuery({
    queryKey: queryKeys.officineParties,
    queryFn: () => lireResultat(listerParties()),
  });

  return (
    <div className="flex flex-col gap-3">
      <button type="button" className={addCard} onClick={() => setCreation(true)}>
        <span className="flex flex-col items-start">
          <span className={addCardTitre}>Ajouter une partie</span>
          <span className={addCardSousTitre}>Reprenez une officine et pilotez-la semaine après semaine</span>
        </span>
      </button>

      {isPending ? (
        <div className="flex flex-col gap-3" aria-hidden="true">
          <Skeleton className="h-[84px] w-full rounded-row" />
          <Skeleton className="h-[84px] w-full rounded-row" />
        </div>
      ) : error ? (
        <ErrorInline niveau={2} message={error.message} retry={() => void refetch()} />
      ) : data.length === 0 ? (
        <p className={emptyState}>Aucune partie pour le moment. Créez-en une pour apprendre la gestion d&apos;une pharmacie.</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {data.map((p) => (
            <li key={p.id}>
              <Link href={`/officine/${p.id}`} className={`${card} flex flex-col gap-0.5`}>
                <span className="text-body font-semibold text-ink">{p.nom}</span>
                <span className={metaText}>
                  {TYPOLOGIES[p.typologie].libelle} · {periodeDeJeu(p.semaine)}
                </span>
                <span className={metaText}>Prochaine semaine : {dateLongue(p.dateJeu)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}

      <AnimatePresence>{creation ? <NouvellePartie onClose={() => setCreation(false)} /> : null}</AnimatePresence>
    </div>
  );
}
