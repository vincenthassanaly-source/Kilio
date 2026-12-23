"use client";

import { useId, useMemo, useState } from "react";
import { AnimatePresence } from "framer-motion";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { getContacts, supprimerContact } from "@/app/actions/carnet-adresses";
import { ErrorInline } from "@/components/ErrorInline";
import { PlusIcon } from "@/components/icons";
import { Modal } from "@/components/Modal";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { useBackClose } from "@/hooks/useBackClose";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { useMasques } from "@/lib/actions/elementsMasques";
import { filtrerContacts, grouperParRole, rolesConnus, type Contact } from "@/lib/carnet-adresses/contacts";
import { lireResultat } from "@/lib/films/lire";
import { queryKeys } from "@/lib/query/keys";
import { addCard, addCardIcon, addCardSousTitre, addCardTitre, emptyState, inputAvecIcone, pillTag, sectionTitle, textButton, zoneTapPill } from "@/lib/ui";
import { ContactForm } from "./ContactForm";
import { ContactLigne } from "./ContactLigne";
import { RechercheIcon } from "./icones";

// Pastilles de filtre : même gabarit et mêmes états que les filtres de Films.
const chipBase = pillTag.replace("bg-surface-alt", "").replace("text-ink-2", "").replace("font-semibold", "");
const CHIP_ACTIF = "bg-kcal-soft text-kcal font-bold";
const CHIP_INACTIF = "bg-surface-alt text-ink-2 font-semibold";

const TYPE_MASQUE = "contact";

/** `null` : feuille fermée ; `"nouveau"` : création ; un contact : modification. */
type Feuille = Contact | "nouveau" | null;

export function CarnetView() {
  const queryClient = useQueryClient();
  const [recherche, setRecherche] = useState("");
  const [role, setRole] = useState("");
  const [feuille, setFeuille] = useState<Feuille>(null);
  const masques = useMasques(TYPE_MASQUE);

  const requete = useQuery({ queryKey: queryKeys.contacts, queryFn: () => lireResultat(getContacts()) });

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
  const annonceResultats = !rechercheActive
    ? ""
    : visibles.length === 0
      ? "Aucun contact trouvé"
      : `${visibles.length} contact${visibles.length > 1 ? "s" : ""} trouvé${visibles.length > 1 ? "s" : ""}`;

  function effacerRecherche() {
    setRecherche("");
    setRole("");
  }

  const fermer = () => setFeuille(null);
  // Le retour système ferme la feuille au lieu de quitter l'écran.
  useBackClose(feuille !== null, fermer);

  function apresEnregistrement(contact: Contact) {
    queryClient.setQueryData<Contact[]>(queryKeys.contacts, (avant = []) =>
      [...avant.filter((c) => c.id !== contact.id), contact].sort((a, b) => a.nom.localeCompare(b.nom, "fr"))
    );
    // Enregistrement terminé après coup : une autre fiche ouverte entre-temps reste ouverte.
    setFeuille((courante) => (courante === feuille ? null : courante));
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

      {requete.error ? (
        <ErrorInline niveau={2} message={requete.error.message} retry={() => void requete.refetch()} />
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
              placeholder="Nom, rôle, ville, numéro…"
              aria-label="Chercher un contact"
              autoComplete="off"
              enterKeyHint="search"
              className={`${inputAvecIcone} w-full`}
            />
          </div>

          {roles.length > 1 && (
            <div role="group" aria-label="Filtrer par rôle" className="-mx-4 -my-2.5 flex gap-2 overflow-x-auto px-4 py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              <button
                type="button"
                onClick={() => setRole("")}
                aria-pressed={roleActif === ""}
                className={`${chipBase} ${zoneTapPill} ${roleActif === "" ? CHIP_ACTIF : CHIP_INACTIF}`}
              >
                Tous
              </button>
              {roles.map((r) => (
                <button
                  key={r}
                  type="button"
                  onClick={() => setRole(r === roleActif ? "" : r)}
                  aria-pressed={r === roleActif}
                  className={`${chipBase} ${zoneTapPill} max-w-60 ${r === roleActif ? CHIP_ACTIF : CHIP_INACTIF}`}
                >
                  <span className="block truncate">{r}</span>
                </button>
              ))}
            </div>
          )}

          <p role="status" aria-live="polite" className="sr-only">
            {annonceResultats}
          </p>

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
                  <h2 id={`${idSection}-${i}`} className={`${sectionTitle} break-words`}>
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
          <Modal key="feuille-contact" title={feuille === "nouveau" ? "Nouveau contact" : "Modifier le contact"} onClose={fermer}>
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
