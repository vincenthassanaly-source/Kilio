"use client";

import { useId, useMemo, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getContacts, supprimerContact } from "@/app/actions/carnet-adresses";
import { ErrorInline } from "@/components/ErrorInline";
import { PlusIcon } from "@/components/icons";
import { Modal } from "@/components/Modal";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { showToast } from "@/components/toast/toast-store";
import { useBackClose } from "@/hooks/useBackClose";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { useMasques } from "@/lib/actions/elementsMasques";
import { filtrerContacts, grouperParRole, rolesConnus, type Contact } from "@/lib/carnet-adresses/contacts";
import { isNetworkError } from "@/lib/network";
import { queryKeys } from "@/lib/query/keys";
import { addCard, addCardIcon, addCardSousTitre, addCardTitre, emptyState, errorText, inputAvecIcone, pillTag, sectionTitle, textButton, rangeePills, zoneTapPillRangee } from "@/lib/ui";
import { ContactForm } from "./ContactForm";
import { ContactLigne } from "./ContactLigne";
import { RechercheIcon } from "./icones";

// Pastilles de filtre : même gabarit et mêmes états que les filtres de Films.
const chipBase = pillTag.replace("bg-surface-alt", "").replace("text-ink-2", "").replace("font-semibold", "");
const CHIP_ACTIF = "bg-kcal-soft text-kcal font-bold";
const CHIP_INACTIF = "bg-surface-alt text-ink-2 font-semibold";

const TYPE_MASQUE = "contact";

/**
 * Lecture pour TanStack Query : le message levé s'affiche tel quel. Une coupure
 * réseau fait lever la Server Action elle-même, avec un message technique en
 * anglais (« Failed to fetch »), remplacé ici.
 */
async function chargerContacts(): Promise<Contact[]> {
  let resultat: Awaited<ReturnType<typeof getContacts>>;
  try {
    resultat = await getContacts();
  } catch (err) {
    throw new Error(
      isNetworkError(err)
        ? "Pas de connexion : impossible de charger le carnet d'adresses."
        : "Impossible de charger le carnet d'adresses. Réessaie."
    );
  }
  if (!resultat.ok) throw new Error(resultat.error);
  return resultat.data;
}

/** `null` : feuille fermée ; `"nouveau"` : création ; un contact : modification. */
type Feuille = Contact | "nouveau" | null;

export function CarnetView() {
  const queryClient = useQueryClient();
  const [recherche, setRecherche] = useState("");
  const [role, setRole] = useState("");
  const [feuille, setFeuille] = useState<Feuille>(null);
  const masques = useMasques(TYPE_MASQUE);

  const requete = useQuery({ queryKey: queryKeys.contacts, queryFn: chargerContacts });

  // Un contact en cours de suppression (toast « Annuler ») disparaît tout de suite.
  const contacts = useMemo(() => (requete.data ?? []).filter((c) => !masques.has(c.id)), [requete.data, masques]);
  const roles = useMemo(() => rolesConnus(contacts), [contacts]);
  // Un rôle choisi qui n'existe plus (dernier contact supprimé) ne filtre plus rien.
  const roleActif = roles.includes(role) ? role : "";
  const visibles = useMemo(() => filtrerContacts(contacts, recherche, roleActif), [contacts, recherche, roleActif]);
  const rechercheActive = recherche.trim() !== "" || roleActif !== "";
  const idSection = useId();
  // Annoncé aux lecteurs d'écran à chaque frappe ou filtre : la liste change
  // sans que le focus bouge.
  const annonce = requete.isLoading
    ? "Chargement du carnet d'adresses…"
    : !rechercheActive || !requete.data
      ? ""
      : visibles.length === 0
        ? "Aucun contact trouvé"
        : `${visibles.length} contact${visibles.length > 1 ? "s" : ""} trouvé${visibles.length > 1 ? "s" : ""}`;

  // Hors ligne dès l'ouverture : la lecture attend le réseau, sans erreur.
  const enPause = !requete.data && requete.fetchStatus === "paused";

  function effacerRecherche() {
    setRecherche("");
    setRole("");
  }

  const fermer = () => setFeuille(null);
  // Le retour système ferme la feuille au lieu de quitter l'écran.
  useBackClose(feuille !== null, fermer);

  function apresEnregistrement(contact: Contact) {
    const avant = queryClient.getQueryData<Contact[]>(queryKeys.contacts);
    if (avant) {
      // Une relecture partie avant l'écriture effacerait la modification à son retour.
      void queryClient.cancelQueries({ queryKey: queryKeys.contacts });
      queryClient.setQueryData<Contact[]>(
        queryKeys.contacts,
        [...avant.filter((c) => c.id !== contact.id), contact].sort((a, b) => a.nom.localeCompare(b.nom, "fr"))
      );
    } else {
      // Liste jamais chargée (hors ligne, erreur) : y écrire ce seul contact le
      // ferait passer pour tout le carnet.
      void queryClient.invalidateQueries({ queryKey: queryKeys.contacts });
    }
    const creation = !avant?.some((c) => c.id === contact.id);
    // Un contact ajouté sous un filtre qui l'exclut semblerait perdu.
    if (creation && filtrerContacts([contact], recherche, roleActif).length === 0) effacerRecherche();
    showToast(creation ? "Contact ajouté" : "Contact enregistré");
  }

  function supprimer(contact: Contact) {
    fermer();
    supprimerAvecAnnulation({
      texte: `${contact.nom} supprimé`,
      ariaLabel: `Annuler la suppression de ${contact.nom}`,
      masque: { type: TYPE_MASQUE, id: contact.id },
      supprimer: () => supprimerContact(contact.id),
      erreur: `Impossible de supprimer ${contact.nom}. Réessaie.`,
      onSupprime: () => void queryClient.invalidateQueries({ queryKey: queryKeys.contacts }),
    });
  }

  return (
    <div className="flex flex-col gap-4">
      <button type="button" onClick={() => setFeuille("nouveau")} className={addCard}>
        <span className={addCardIcon}>
          <PlusIcon />
        </span>
        <span className="flex flex-col">
          <span className={addCardTitre}>Ajouter un contact</span>
          <span className={addCardSousTitre}>Une phrase suffit, ou remplis la fiche</span>
        </span>
      </button>

      <p role="status" aria-live="polite" className="sr-only">
        {annonce}
      </p>

      {/* Relecture en échec : la liste déjà chargée reste utilisable (appeler, itinéraire). */}
      {requete.error && requete.data && (
        <p role="status" className={errorText}>
          Actualisation impossible : derniers contacts chargés affichés.
        </p>
      )}

      {requete.error && !requete.data ? (
        <ErrorInline niveau={2} message={requete.error.message} retry={() => void requete.refetch()} />
      ) : enPause ? (
        <p role="status" className={emptyState}>
          Pas de connexion : le carnet s&apos;affichera dès le retour du réseau.
        </p>
      ) : !requete.data ? (
        <div className="flex flex-col gap-3" aria-hidden="true">
          <Skeleton className="h-12 w-full rounded-2xl" />
          {Array.from({ length: 4 }).map((_, i) => (
            <Skeleton key={i} className="h-24 w-full rounded-row" />
          ))}
        </div>
      ) : contacts.length === 0 ? (
        <p className={emptyState}>Aucun contact pour l&apos;instant. Ajoute un médecin, un dentiste, un artisan : tout ce que tu veux retrouver vite.</p>
      ) : (
        <>
          <div className="relative">
            <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-ink-3">
              <RechercheIcon />
            </span>
            <input
              type="search"
              value={recherche}
              onChange={(e) => setRecherche(e.target.value)}
              placeholder="Nom, rôle, ville ou numéro…"
              aria-label="Chercher un contact"
              autoComplete="off"
              enterKeyHint="search"
              className={`${inputAvecIcone} w-full`}
            />
          </div>

          {roles.length > 1 && (
            <div role="group" aria-label="Filtrer par rôle" className={`-mx-4 ${rangeePills} flex gap-2 overflow-x-auto px-4 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden`}>
              <button
                type="button"
                onClick={() => setRole("")}
                aria-pressed={roleActif === ""}
                className={`${chipBase} ${zoneTapPillRangee} ${roleActif === "" ? CHIP_ACTIF : CHIP_INACTIF}`}
              >
                Tous
              </button>
              {roles.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r === roleActif ? "" : r)}
                  aria-pressed={r === roleActif}
                  className={`${chipBase} ${zoneTapPillRangee} whitespace-nowrap ${r === roleActif ? CHIP_ACTIF : CHIP_INACTIF}`}
                >
                  {r}
                </button>
              ))}
            </div>
          )}

          {visibles.length === 0 ? (
            <div className={`${emptyState} flex flex-col items-center gap-1`}>
              <p>Aucun contact ne correspond à cette recherche.</p>
              <button type="button" onClick={effacerRecherche} className={textButton}>
                Effacer la recherche
              </button>
            </div>
          ) : rechercheActive ? (
            // Liste à plat : la pastille de rôle remplace le titre de groupe,
            // sauf sous un filtre de rôle où elle répéterait la pastille active.
            <ul className="flex flex-col gap-2.5">
              {visibles.map((c) => (
                <ContactLigne key={c.id} contact={c} afficherRole={roleActif === ""} onModifier={() => setFeuille(c)} />
              ))}
            </ul>
          ) : (
            <div className="flex flex-col gap-5">
              {grouperParRole(visibles).map((groupe, i) => (
                <section key={groupe.role || "sans-role"} aria-labelledby={`${idSection}-${i}`} className="flex flex-col gap-2.5">
                  <h2 id={`${idSection}-${i}`} className={sectionTitle}>
                    {groupe.role || "Sans rôle"}
                  </h2>
                  <ul className="flex flex-col gap-2.5">
                    {groupe.contacts.map((c) => (
                      <ContactLigne key={c.id} contact={c} afficherRole={false} onModifier={() => setFeuille(c)} />
                    ))}
                  </ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}

      <AnimatePresence>
        {feuille !== null && (
          <Modal key={feuille === "nouveau" ? feuille : feuille.id} title={feuille === "nouveau" ? "Nouveau contact" : "Modifier le contact"} onClose={fermer}>
            <ContactForm
              contact={feuille === "nouveau" ? null : feuille}
              roles={roles}
              onFerme={fermer}
              onEnregistre={apresEnregistrement}
              onSupprimer={supprimer}
            />
          </Modal>
        )}
      </AnimatePresence>
    </div>
  );
}
