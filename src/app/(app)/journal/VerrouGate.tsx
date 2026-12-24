"use client";

import { useCallback, useEffect, useRef, useState, type ReactNode } from "react";
import { browserSupportsWebAuthn, startAuthentication, startRegistration } from "@simplewebauthn/browser";
import {
  etatVerrou,
  optionsConnexion,
  optionsInscription,
  prolongerSession,
  verifierConnexion,
  verifierInscription,
  type EtatVerrou,
} from "@/app/actions/verrou";
import { BackLink } from "@/components/BackLink";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { isNetworkError } from "@/lib/network";
import { errorText, input, label, primaryButton, screenTitle } from "@/lib/ui";

// Le module n'affiche rien (pas même un titre) tant que le serveur n'a pas ouvert la session de
// 15 minutes : l'écran ci-dessous la demande avec l'empreinte du téléphone. Le vrai verrou est
// côté serveur (chaque Server Action du module refuse sans session) ; ceci n'est que l'accès.

// Le serveur renouvelle la session à chaque action ; ce rappel couvre une lecture sans action.
const DELAI_PROLONGATION_MS = 4 * 60 * 1000;
// Vérifie régulièrement que la session tient toujours (fin des 15 minutes).
const DELAI_VERIFICATION_MS = 60 * 1000;

type Phase = { nom: "chargement" } | { nom: "erreur"; message: string } | { nom: "ferme"; etat: EtatVerrou } | { nom: "ouvert" };

function Cadenas() {
  return (
    <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <rect x="5" y="11" width="14" height="9" rx="2" />
      <path d="M8 11V8a4 4 0 0 1 8 0v3" />
    </svg>
  );
}

/** Message lisible pour une erreur du navigateur pendant la lecture biométrique. */
function messagePourErreur(erreur: unknown): string {
  const nom = erreur instanceof Error ? erreur.name : "";
  if (nom === "NotAllowedError" || nom === "AbortError") return "Lecture annulée ou expirée. Réessaie.";
  if (nom === "InvalidStateError") return "Ce téléphone est déjà enregistré.";
  if (isNetworkError(erreur)) return "Impossible de joindre le serveur. Vérifie ta connexion.";
  if (nom === "NotSupportedError" || nom === "SecurityError") return "Ce navigateur ne peut pas utiliser l'empreinte ici.";
  return "La lecture a échoué. Réessaie.";
}

/** État du verrou d'après le serveur, ou « injoignable » quand il n'a pas pu répondre (hors ligne, erreur de base). */
async function lirePhase(): Promise<Phase | { nom: "injoignable"; message: string }> {
  try {
    const resultat = await etatVerrou();
    if (!resultat.ok) return { nom: "injoignable", message: resultat.error };
    return resultat.data.ouvert ? { nom: "ouvert" } : { nom: "ferme", etat: resultat.data };
  } catch {
    return { nom: "injoignable", message: "Impossible de joindre le serveur. Vérifie ta connexion." };
  }
}

export function VerrouGate({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>({ nom: "chargement" });
  const [message, setMessage] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  // Code d'enregistrement du premier appareil : jamais gardé au-delà de l'écran.
  const [code, setCode] = useState("");
  const dernierePing = useRef(0);
  // « Réessayer » (serveur injoignable) : jamais désactivé, pour garder le focus ; le libellé le dit.
  const [reessai, setReessai] = useState(false);
  const boutonRef = useRef<HTMLButtonElement>(null);
  const codeRef = useRef<HTMLInputElement>(null);
  // Le bouton (et le champ du code) se désactivent pendant la lecture : après un échec, le focus
  // clavier revient au champ du code, ou au bouton, au lieu de rester perdu sur la page.
  const rendreFocus = useRef(false);
  useEffect(() => {
    if (enCours || !rendreFocus.current) return;
    rendreFocus.current = false;
    const actif = document.activeElement;
    if (actif && actif !== document.body && actif !== boutonRef.current && actif !== codeRef.current) return;
    (codeRef.current ?? boutonRef.current)?.focus();
  }, [enCours]);

  // Une session déjà ouverte ou un écran de verrouillage déjà affiché ne sont pas remplacés par
  // une erreur passagère : seul le premier chargement montre l'erreur.
  const verifier = useCallback(async () => {
    const suivante = await lirePhase();
    setPhase((p) => {
      if (suivante.nom !== "injoignable") return suivante;
      return p.nom === "chargement" || p.nom === "erreur" ? { nom: "erreur", message: suivante.message } : p;
    });
  }, []);

  useEffect(() => {
    let annule = false;
    void lirePhase().then((suivante) => {
      if (annule) return;
      setPhase(suivante.nom === "injoignable" ? { nom: "erreur", message: suivante.message } : suivante);
    });
    return () => {
      annule = true;
    };
  }, []);

  // Session ouverte : renouvelée pendant l'activité, et surveillée pour reverrouiller à l'échéance.
  const ouvert = phase.nom === "ouvert";
  useEffect(() => {
    if (!ouvert) return;
    dernierePing.current = Date.now();
    const surActivite = () => {
      if (Date.now() - dernierePing.current < DELAI_PROLONGATION_MS) return;
      dernierePing.current = Date.now();
      void prolongerSession().catch(() => undefined);
    };
    const surVisibilite = () => {
      if (document.visibilityState === "visible") void verifier();
    };
    const intervalle = window.setInterval(() => void verifier(), DELAI_VERIFICATION_MS);
    window.addEventListener("pointerdown", surActivite);
    window.addEventListener("keydown", surActivite);
    document.addEventListener("visibilitychange", surVisibilite);
    return () => {
      window.clearInterval(intervalle);
      window.removeEventListener("pointerdown", surActivite);
      window.removeEventListener("keydown", surActivite);
      document.removeEventListener("visibilitychange", surVisibilite);
    };
  }, [ouvert, verifier]);

  async function deverrouiller(inscrit: boolean, automatique = false) {
    setMessage(null);
    if (!browserSupportsWebAuthn()) {
      setMessage("Ce navigateur ne gère pas l'empreinte. Ouvre Kilio depuis Chrome ou Safari.");
      return;
    }
    setEnCours(true);
    try {
      if (inscrit) {
        const options = await optionsConnexion();
        if (!options.ok) return setMessage(options.error);
        const reponse = await startAuthentication({ optionsJSON: options.data });
        const verifiee = await verifierConnexion(reponse);
        if (!verifiee.ok) return setMessage(verifiee.error);
      } else {
        const options = await optionsInscription(code);
        if (!options.ok) return setMessage(options.error);
        const reponse = await startRegistration({ optionsJSON: options.data });
        const verifiee = await verifierInscription(reponse);
        if (!verifiee.ok) return setMessage(verifiee.error);
        setCode("");
      }
      setPhase({ nom: "ouvert" });
    } catch (erreur) {
      // Lancement automatique refusé (navigateur qui exige un geste, lecture
      // fermée) : pas de message d'échec, le bouton « Déverrouiller » reste le repli.
      const nom = erreur instanceof Error ? erreur.name : "";
      if (automatique && (nom === "NotAllowedError" || nom === "AbortError" || nom === "SecurityError")) return;
      setMessage(messagePourErreur(erreur));
    } finally {
      setEnCours(false);
    }
  }

  // Téléphone déjà enregistré : la lecture biométrique part dès l'ouverture,
  // sans attendre un tap sur « Déverrouiller » (une seule tentative par
  // montage ; en cas d'échec, le bouton reste là).
  const tentativeAuto = useRef(false);
  const fermeInscrit = phase.nom === "ferme" && phase.etat.configure && phase.etat.inscrit;
  useEffect(() => {
    if (!fermeInscrit || tentativeAuto.current || !browserSupportsWebAuthn()) return;
    tentativeAuto.current = true;
    void deverrouiller(true, true);
    // eslint-disable-next-line react-hooks/exhaustive-deps -- une seule tentative à l'ouverture
  }, [fermeInscrit]);

  if (phase.nom === "ouvert") return <>{children}</>;

  // Même silhouette que la coque de chargement (lien de retour, titre, feuille) mais sans aucun
  // texte : la page ne saute pas entre la coque, cette attente et l'écran déverrouillé.
  if (phase.nom === "chargement") {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <span className="sr-only" role="status">
          Ouverture du Journal…
        </span>
        <div className="h-5" aria-hidden="true" />
        <Skeleton className="h-[1.925rem] w-36 rounded-xl" />
        <Skeleton className="h-[60vh] w-full rounded-card" />
      </div>
    );
  }

  if (phase.nom === "erreur") {
    return (
      <div className="flex flex-col items-start gap-4">
        <BackLink href="/plus">Plus</BackLink>
        <h1 className={screenTitle}>Journal</h1>
        <p className={errorText} role="alert">
          {phase.message}
        </p>
        <button
          type="button"
          aria-busy={reessai}
          className={`${primaryButton} min-h-11`}
          onClick={() => {
            if (reessai) return;
            setReessai(true);
            void verifier().finally(() => setReessai(false));
          }}
        >
          {reessai ? "Nouvel essai…" : "Réessayer"}
        </button>
      </div>
    );
  }

  const { configure, inscrit, inscriptionOuverte } = phase.etat;
  const codeRequis = configure && !inscrit;
  return (
    <div className="flex flex-col items-center gap-4 px-2 pb-10 text-center">
      <div className="-mx-2 self-start">
        <BackLink href="/plus">Plus</BackLink>
      </div>
      <span className="mt-6 flex h-20 w-20 items-center justify-center rounded-full bg-surface-alt text-ink-2">
        <Cadenas />
      </span>
      <h1 className={screenTitle}>{inscrit ? "Le Journal est verrouillé" : "Protège ton Journal"}</h1>
      <p className="max-w-sm text-label leading-snug text-ink-2 text-pretty">
        {!configure
          ? "Le verrou n'est pas encore configuré côté serveur (variable VIDAGE_SESSION_SECRET)."
          : inscrit
            ? "Déverrouille avec ton empreinte ou ton visage. Si la lecture échoue, le code du téléphone fonctionne aussi."
            : !inscriptionOuverte
              ? "L'enregistrement est fermé : il manque la variable VIDAGE_INSCRIPTION_CODE côté serveur (16 caractères minimum)."
              : "Entre ton code d'enregistrement, puis enregistre l'empreinte ou le visage de ce téléphone. Seul cet appareil pourra ouvrir le module."}
      </p>
      {codeRequis && inscriptionOuverte && (
        <div className="flex w-full max-w-xs flex-col gap-1.5">
          <label htmlFor="verrou-code" className={label}>
            Code d&apos;enregistrement
          </label>
          <input
            ref={codeRef}
            id="verrou-code"
            type="password"
            className={`${input} w-full text-center`}
            autoComplete="off"
            enterKeyHint="go"
            value={code}
            disabled={enCours}
            onChange={(e) => setCode(e.target.value)}
            // Entrée lance l'enregistrement, comme le bouton (clavier physique et touche « OK » du téléphone).
            onKeyDown={(e) => {
              if (e.key !== "Enter" || enCours || code.trim() === "") return;
              e.preventDefault();
              rendreFocus.current = true;
              void deverrouiller(false);
            }}
          />
        </div>
      )}
      {configure && (codeRequis ? inscriptionOuverte : true) && (
        <button
          ref={boutonRef}
          type="button"
          className={`${primaryButton} min-h-11 px-6`}
          disabled={enCours || (codeRequis && code.trim() === "")}
          aria-busy={enCours}
          onClick={() => {
            rendreFocus.current = true;
            void deverrouiller(inscrit);
          }}
        >
          {enCours ? "Lecture en cours…" : inscrit ? "Déverrouiller" : "Enregistrer mon empreinte"}
        </button>
      )}
      <p className={`${errorText} min-h-5`} role="alert">
        {message}
      </p>
    </div>
  );
}
