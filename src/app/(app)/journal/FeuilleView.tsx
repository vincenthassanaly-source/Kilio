"use client";

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import {
  ajouterTexte,
  enregistrerApercu,
  enregistrerTranscription,
  getFeuille,
  supprimerTranscription,
  transcrireFeuille,
  validerTranscription,
  type FeuilleVidage,
} from "@/app/actions/vidage";
import { ConfirmDialog } from "@/components/ConfirmDialog";
import { SegmentedControl } from "@/components/SegmentedControl";
import { Skeleton } from "@/components/skeletons/Skeleton";
import { showErrorToast, showToast } from "@/components/toast/toast-store";
import { TransitionLink } from "@/components/TransitionLink";
import { useBackClose } from "@/hooks/useBackClose";
import { runAction } from "@/lib/actions/runAction";
import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { genererApercu, genererTranches } from "@/lib/vidage/apercu";
import {
  ajouter,
  annuler,
  gommer,
  historiqueVide,
  peutAnnuler,
  peutRetablir,
  retablir,
  type Historique,
} from "@/lib/vidage/historique";
import {
  EVENEMENT_FEUILLE_EN_ATTENTE,
  EVENEMENT_FEUILLE_FUSIONNEE,
  choisirFeuille,
  compterFeuillesEnAttente,
  ecrireFeuilleLocale,
  fusionnerTraits,
  lireFeuilleLocale,
  memoriserFeuilleServeur,
  synchroniserFeuilles,
} from "@/lib/vidage/local";
import { HAUTEUR_MIN, hauteurRequise, type Epaisseur, type Trait } from "@/lib/vidage/traits";
import { eyebrow, ghostButton, screenTitle } from "@/lib/ui";
import { BarreOutils } from "./BarreOutils";
import { FeuilleCanvas, type Outil } from "./FeuilleCanvas";
import { MenuFeuille } from "./MenuFeuille";
import { SaisieClavier } from "./SaisieClavier";
import { TranscriptionDialog } from "./TranscriptionDialog";
import { BackLink } from "@/components/BackLink";

// Suppressions du texte du jour encore annulables, par jour. Hors du composant : le délai continue si
// l'écran est quitté puis rouvert (Calendrier, reverrouillage), et une note ajoutée alors doit encore
// pouvoir l'annuler, sinon elle partirait avec l'ancien texte.
const suppressionsTexte = new Map<string, { annuler: () => void }>();

type Dialogue = "proposition" | "texte" | "effacer" | null;
type Mode = "stylo" | "clavier";

type Props = {
  jour: string;
  aujourdhui: string;
  retour: { href: string; libelle: string };
};

const CLE_DOIGT = "kilio:vidage-doigt";
// Au-delà, on affiche la feuille locale (ou vide) sans attendre le serveur.
const DELAI_SERVEUR_MS = 4_000;
// Pause d'écriture avant de régénérer l'aperçu image du calendrier.
const DELAI_APERCU_MS = 8_000;
const DELAI_ATTENTE_LONGUE_MS = 10_000;

// Préférence « écrire aussi au doigt » : localStorage via useSyncExternalStore (jamais lue au
// rendu serveur), avec une copie en mémoire si le stockage est indisponible.
let doigtMemoire: boolean | null = null;
const ecouteursDoigt = new Set<() => void>();

function lireDoigt(): boolean {
  if (doigtMemoire !== null) return doigtMemoire;
  try {
    return localStorage.getItem(CLE_DOIGT) === "1";
  } catch {
    return false;
  }
}

function ecrireDoigt(valeur: boolean) {
  doigtMemoire = valeur;
  try {
    localStorage.setItem(CLE_DOIGT, valeur ? "1" : "0");
  } catch {
    // Préférence non mémorisée : valable jusqu'à la fermeture de l'application.
  }
  ecouteursDoigt.forEach((ecouteur) => ecouteur());
}

function abonnerDoigt(ecouteur: () => void) {
  ecouteursDoigt.add(ecouteur);
  return () => {
    ecouteursDoigt.delete(ecouteur);
  };
}

function libelleJour(jour: string): string {
  const texte = new Intl.DateTimeFormat("fr-FR", { weekday: "long", day: "numeric", month: "long", timeZone: "UTC" }).format(
    new Date(`${jour}T12:00:00Z`)
  );
  return texte.charAt(0).toUpperCase() + texte.slice(1);
}

async function chargerServeur(jour: string): Promise<FeuilleVidage | null> {
  let minuteur: ReturnType<typeof setTimeout> | undefined;
  try {
    const attente = new Promise<null>((resolve) => {
      minuteur = setTimeout(() => resolve(null), DELAI_SERVEUR_MS);
    });
    const resultat = await Promise.race([getFeuille(jour), attente]);
    return resultat?.ok ? resultat.data : null;
  } catch {
    // Hors ligne : la copie locale prend le relais.
    return null;
  } finally {
    clearTimeout(minuteur);
  }
}

/** Envoie l'aperçu une fois la feuille reçue par le serveur (sinon il n'y aurait rien à relier). */
async function envoyerApercu(jour: string, traits: Trait[]): Promise<void> {
  if (traits.length === 0 || !navigator.onLine) return;
  try {
    const { restantes } = await synchroniserFeuilles();
    if (restantes > 0) return;
    const blob = await genererApercu(traits);
    if (!blob) return;
    const formData = new FormData();
    formData.set("apercu", new File([blob], `${jour}.png`, { type: "image/png" }));
    await enregistrerApercu(jour, formData);
  } catch {
    // L'aperçu n'est qu'une vignette : on réessaiera à la prochaine pause d'écriture.
  }
}

/**
 * Page du jour du Journal : écriture manuscrite, sauvegarde locale à chaque trait (la
 * synchronisation vers le serveur est faite par VidageSync). Des modifications
 * locales non envoyées priment toujours sur la version du serveur.
 */
export function FeuilleView({ jour, retour }: Props) {
  const [pret, setPret] = useState(false);
  const [historique, setHistorique] = useState<Historique>(() => historiqueVide());
  const [outil, setOutil] = useState<Outil>("stylo");
  const [epaisseur, setEpaisseur] = useState<Epaisseur>(2);
  const [enAttente, setEnAttente] = useState(0);
  // Attente d'envoi qui dure (> 10 s) : seule elle justifie d'en parler, la pause de 2 s avant
  // chaque envoi est normale.
  const [attenteLongue, setAttenteLongue] = useState(false);
  const [horsLigne, setHorsLigne] = useState(false);
  const [dialogue, setDialogue] = useState<Dialogue>(null);
  const [mode, setMode] = useState<Mode>("stylo");
  // Texte du jour : transcriptions validées et notes tapées, avec leur heure. Indépendant de la
  // feuille, qui est vidée à chaque validation.
  const [transcription, setTranscription] = useState<string | null>(null);
  // Texte qui vient d'être lu par Gemini, en attente de validation (jamais enregistré avant).
  const [proposition, setProposition] = useState<string | null>(null);
  const [enTranscription, setEnTranscription] = useState(false);

  // Texte du jour pas encore lu : serveur muet à l'ouverture, ou pas interrogé car la feuille locale
  // attendait son envoi. Sans relecture, « Texte du jour » manquait au menu alors qu'il existe.
  const [texteInconnu, setTexteInconnu] = useState(false);
  useEffect(() => {
    if (!texteInconnu) return;
    let actif = true;
    const lire = () =>
      void chargerServeur(jour).then((serveur) => {
        if (!actif || !serveur) return;
        setTexteInconnu(false);
        setTranscription((courant) => courant ?? serveur.transcription);
      });
    lire();
    window.addEventListener("online", lire);
    return () => {
      actif = false;
      window.removeEventListener("online", lire);
    };
  }, [texteInconnu, jour]);
  useBackClose(dialogue === "effacer", () => setDialogue(null));

  const derniersEcrits = useRef<Trait[] | null>(null);
  const traitsCourants = useRef<Trait[]>([]);
  const minuteurApercu = useRef<number | undefined>(undefined);
  const apercuAFaire = useRef(false);
  // Le serveur n'a pas répondu à l'ouverture et il n'y avait pas de copie locale : la feuille part
  // d'un état « inconnu ». Chaque écriture locale le dit, pour que l'envoi relise le serveur et
  // fusionne au lieu de l'écraser (audit C-1). Levé quand la fusion est intégrée à l'écran.
  const baseInconnue = useRef(false);

  const traits = historique.traits;
  const hauteur = useMemo(() => hauteurRequise(traits), [traits]);

  const ecritAuDoigt = useSyncExternalStore(abonnerDoigt, lireDoigt, () => false);

  // Chargement : la copie locale non envoyée prime ; sinon le serveur, avec repli local.
  useEffect(() => {
    let annule = false;
    (async () => {
      const local = await lireFeuilleLocale(jour);
      let serveur: FeuilleVidage | null = null;
      if (local?.a_envoyer !== 1) {
        serveur = await chargerServeur(jour);
        if (serveur) void memoriserFeuilleServeur(serveur);
      }
      if (annule) return;
      const choix = choisirFeuille(local, serveur, HAUTEUR_MIN);
      derniersEcrits.current = choix.traits;
      traitsCourants.current = choix.traits;
      // « vide » = ni copie locale ni réponse du serveur (getFeuille répond `ok` même sans ligne).
      baseInconnue.current = choix.source === "vide" || (local?.a_envoyer === 1 && local.base_inconnue === 1);
      setHistorique(historiqueVide(choix.traits));
      setTranscription(serveur?.transcription ?? null);
      setTexteInconnu(serveur === null);
      setPret(true);
      // À chaque ouverture : l'aperçu du calendrier se refait à partir des traits, donc
      // une vignette abîmée (ou d'une ancienne version) se répare en ouvrant la feuille.
      if (choix.traits.length > 0) void envoyerApercu(jour, choix.traits);
    })();
    return () => {
      annule = true;
    };
  }, [jour]);

  // Chaque modification est écrite sur le téléphone aussitôt ; VidageSync l'envoie après une pause.
  useEffect(() => {
    if (!pret || traits === derniersEcrits.current) return;
    derniersEcrits.current = traits;
    traitsCourants.current = traits;
    void ecrireFeuilleLocale(jour, traits, hauteur, baseInconnue.current);
    apercuAFaire.current = true;
    window.clearTimeout(minuteurApercu.current);
    minuteurApercu.current = window.setTimeout(() => {
      apercuAFaire.current = false;
      void envoyerApercu(jour, traitsCourants.current);
    }, DELAI_APERCU_MS);
  }, [pret, traits, hauteur, jour]);

  // Fusion avec le serveur terminée (voir synchroniserFeuilles) : les traits qu'il contenait
  // rejoignent la feuille ouverte, qui ne part plus d'un état inconnu. Le trait en cours d'écriture
  // ou ajouté entre-temps est conservé (fusionnerTraits ne retire jamais rien).
  useEffect(() => {
    const surFusion = (e: Event) => {
      const detail = (e as CustomEvent<{ jour: string; traits: Trait[] }>).detail;
      if (!pret || detail.jour !== jour) return;
      baseInconnue.current = false;
      const fusionnes = fusionnerTraits(detail.traits, traitsCourants.current);
      if (fusionnes.length !== traitsCourants.current.length) setHistorique(historiqueVide(fusionnes));
    };
    window.addEventListener(EVENEMENT_FEUILLE_FUSIONNEE, surFusion);
    return () => window.removeEventListener(EVENEMENT_FEUILLE_FUSIONNEE, surFusion);
  }, [jour, pret]);

  // En quittant l'écran, l'aperçu en attente part tout de suite.
  useEffect(
    () => () => {
      window.clearTimeout(minuteurApercu.current);
      if (apercuAFaire.current) void envoyerApercu(jour, traitsCourants.current);
    },
    [jour]
  );

  // Indicateur d'envoi : relevé à chaque écriture, puis à intervalle régulier.
  useEffect(() => {
    let actif = true;
    let depuis: number | null = null;
    const relever = () =>
      void compterFeuillesEnAttente().then((n) => {
        if (!actif) return;
        setEnAttente(n);
        if (n === 0) depuis = null;
        else depuis ??= Date.now();
        setAttenteLongue(depuis !== null && Date.now() - depuis > DELAI_ATTENTE_LONGUE_MS);
      });
    relever();
    const intervalle = window.setInterval(relever, 2_500);
    window.addEventListener(EVENEMENT_FEUILLE_EN_ATTENTE, relever);
    return () => {
      actif = false;
      window.clearInterval(intervalle);
      window.removeEventListener(EVENEMENT_FEUILLE_EN_ATTENTE, relever);
    };
  }, []);

  // Connexion de l'appareil : « Gardé sur ton téléphone » ne s'affiche que hors ligne.
  useEffect(() => {
    const maj = () => setHorsLigne(!navigator.onLine);
    maj();
    window.addEventListener("online", maj);
    window.addEventListener("offline", maj);
    return () => {
      window.removeEventListener("online", maj);
      window.removeEventListener("offline", maj);
    };
  }, []);

  const surTrait = useCallback((trait: Trait) => setHistorique((h) => ajouter(h, trait)), []);
  const surGomme = useCallback((indices: number[]) => setHistorique((h) => gommer(h, indices)), []);

  // Effacer toute la feuille = gommer tous les traits : annulable (« Annuler ») tant que
  // l'écran reste ouvert, et la feuille vide est supprimée côté serveur par la synchro (le
  // texte du jour, lui, n'est jamais touché).
  function effacerFeuille() {
    setHistorique((h) => gommer(h, h.traits.map((_, indice) => indice)));
    setDialogue(null);
  }

  async function transcrire() {
    const depart = traitsCourants.current;
    setEnTranscription(true);
    try {
      // La feuille doit d'abord être arrivée sur le serveur : c'est lui qui garde le texte.
      const envoi = await synchroniserFeuilles();
      if (envoi.restantes > 0) {
        showErrorToast(envoi.refus[0] ?? "La feuille n'est pas encore envoyée au serveur : vérifie ta connexion puis réessaie.");
        return;
      }
      const tranches = await genererTranches(depart);
      if (!tranches) {
        showErrorToast("Il n'y a rien à transcrire : la feuille est vide.");
        return;
      }
      const formData = new FormData();
      tranches.blobs.forEach((blob, i) => formData.append("tranche", new File([blob], `tranche-${i + 1}.png`, { type: "image/png" })));
      const resultat = await runAction(() => transcrireFeuille(jour, formData), { erreur: "La transcription a échoué. Réessaie." });
      if (!resultat.ok) return;
      // Écrit pendant l'attente : le texte ne correspondrait plus à la feuille.
      if (traitsCourants.current !== depart) {
        showErrorToast("La feuille a changé pendant la transcription. Relance-la.");
        return;
      }
      setProposition(resultat.data.texte);
      setDialogue("proposition");
      showToast(tranches.tronquee ? "Texte transcrit. La feuille est longue : la fin n'a pas été lue." : "Texte transcrit");
    } finally {
      setEnTranscription(false);
    }
  }

  // Fermer sans valider ne change rien : la feuille garde ses traits, le texte du jour reste tel quel.
  function fermerProposition() {
    setDialogue(null);
    setProposition(null);
  }

  // Valider ajoute le texte au texte du jour puis vide la feuille, sans retour possible (pas
  // d'historique : le manuscrit n'est pas gardé).
  async function validerProposition(texte: string): Promise<boolean> {
    suppressionsTexte.get(jour)?.annuler();
    const resultat = await runAction(() => validerTranscription(jour, texte), {
      erreur: "Le texte n'a pas pu être ajouté. Réessaie.",
    });
    if (!resultat.ok) return false;
    window.clearTimeout(minuteurApercu.current);
    apercuAFaire.current = false;
    setHistorique(historiqueVide());
    setTranscription(resultat.data.texte);
    fermerProposition();
    showToast("Texte ajouté à ta journée");
    return true;
  }

  // Note tapée au clavier : elle rejoint le texte du jour, la feuille n'est pas touchée.
  async function ajouterNote(texte: string): Promise<boolean> {
    suppressionsTexte.get(jour)?.annuler();
    const resultat = await runAction(() => ajouterTexte(jour, texte), { erreur: "Le texte n'a pas pu être ajouté. Réessaie." });
    if (!resultat.ok) return false;
    setTranscription(resultat.data.texte);
    showToast("Texte ajouté à ta journée");
    return true;
  }

  // Fermer la fenêtre du texte du jour enregistre les corrections ; si l'enregistrement échoue, elle reste ouverte.
  async function fermerTexte(texte: string): Promise<boolean> {
    if (texte === transcription) {
      setDialogue(null);
      return true;
    }
    const resultat = await runAction(() => enregistrerTranscription(jour, texte), {
      erreur: "Le texte n'a pas pu être enregistré. Réessaie.",
    });
    if (!resultat.ok) return false;
    const propre = texte.trim();
    setTranscription(propre === "" ? null : propre);
    setDialogue(null);
    showToast(propre === "" ? "Texte supprimé" : "Texte enregistré");
    return true;
  }

  // Suppression différée du texte du jour : il disparaît tout de suite, « Annuler »
  // le ramène pendant le délai du toast, le serveur n'est appelé qu'ensuite. Si du
  // texte est ajouté entre-temps (note, transcription), la suppression est annulée
  // d'office : elle emporterait aussi ce nouveau texte, qui rejoint l'ancien côté serveur.
  function supprimerTexte() {
    const avant = transcription;
    if (avant === null) return;
    const suppression = supprimerAvecAnnulation({
      texte: "Texte du jour supprimé",
      ariaLabel: "Annuler la suppression du texte du jour",
      masquer: () => {
        setTranscription(null);
        setDialogue(null);
      },
      restaurer: () => setTranscription((courant) => courant ?? avant),
      supprimer: () => supprimerTranscription(jour),
      erreur: "Le texte n'a pas pu être supprimé. Réessaie.",
    });
    suppressionsTexte.set(jour, suppression);
  }

  const statut = enTranscription
    ? "Transcription en cours…"
    : enAttente > 0 && (horsLigne || attenteLongue)
      ? "Gardé sur ton téléphone, envoi dès que le réseau revient"
      : traits.length > 0
        ? "Enregistré"
        : "";

  // « Enregistré » est un état de fond : pas d'annonce vocale à chaque pause d'écriture.
  const statutTransitoire = statut === "Enregistré";

  return (
    <div className="flex flex-col gap-4">
      <BackLink href={retour.href}>{retour.libelle}</BackLink>

      <div className="flex items-start justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className={screenTitle}>Journal</h1>
          {/* Statut sur la ligne de la date (« Jeudi 12 novembre · Enregistré ») :
              une ligne de moins au-dessus de la feuille, rien ne bouge quand il change. */}
          <p className={`${eyebrow} min-h-5`}>
            {libelleJour(jour)}
            <span role="status" aria-live={statutTransitoire ? "off" : "polite"} data-testid="vidage-statut">
              {mode === "stylo" && statut ? ` · ${statut}` : ""}
            </span>
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          {/* Sur un jour ouvert depuis le Calendrier, le lien de retour y mène déjà : pas de second bouton. */}
          {retour.href !== "/journal/calendrier" && (
            <TransitionLink href="/journal/calendrier" className={`${ghostButton} inline-flex min-h-11 items-center`}>
              Calendrier
            </TransitionLink>
          )}
          <MenuFeuille
            aTexte={transcription !== null}
            enTranscription={enTranscription}
            peutEffacer={traits.length > 0}
            onVoirTexte={() => setDialogue("texte")}
            onEffacer={() => setDialogue("effacer")}
            doigt={mode === "stylo" ? { actif: ecritAuDoigt, onBasculer: () => ecrireDoigt(!ecritAuDoigt) } : undefined}
          />
        </div>
      </div>

      <SegmentedControl
        ariaLabel="Mode d'écriture"
        className="self-start"
        options={[
          { value: "stylo", label: "Stylo" },
          { value: "clavier", label: "Clavier" },
        ]}
        value={mode}
        onChange={setMode}
      />

      {mode === "clavier" ? (
        <SaisieClavier jour={jour} onAjouter={ajouterNote} />
      ) : pret ? (
        <FeuilleCanvas
          traits={traits}
          hauteur={hauteur}
          outil={outil}
          epaisseur={epaisseur}
          ecritAuDoigt={ecritAuDoigt}
          onTrait={surTrait}
          onGomme={surGomme}
        />
      ) : (
        <div aria-busy="true">
          <span className="sr-only" role="status">
            Chargement de la feuille…
          </span>
          <Skeleton className="h-[60vh] w-full rounded-card" />
        </div>
      )}

      <ConfirmDialog
        open={dialogue === "effacer"}
        titre="Effacer la feuille ?"
        confirmer="Effacer la feuille"
        onConfirm={effacerFeuille}
        onClose={() => setDialogue(null)}
      >
        <p>Tout ce que tu as écrit au stylo sur la feuille du {libelleJour(jour).toLowerCase()} sera retiré. Ton texte du jour est conservé.</p>
        <p>Tu pourras revenir en arrière avec « Annuler » tant que tu restes sur cet écran.</p>
      </ConfirmDialog>

      <TranscriptionDialog
        open={dialogue === "proposition" ? proposition !== null : dialogue === "texte" && transcription !== null}
        mode={dialogue === "proposition" ? "proposition" : "texte"}
        texte={(dialogue === "proposition" ? proposition : transcription) ?? ""}
        onFermer={(texte) => (dialogue === "proposition" ? fermerProposition() : fermerTexte(texte))}
        onValider={validerProposition}
        onSupprimer={supprimerTexte}
      />

      {mode === "stylo" && (
        <BarreOutils
          outil={outil}
          onOutil={setOutil}
          epaisseur={epaisseur}
          onEpaisseur={setEpaisseur}
          peutAnnuler={peutAnnuler(historique)}
          peutRetablir={peutRetablir(historique)}
          onAnnuler={() => setHistorique(annuler)}
          onRetablir={() => setHistorique(retablir)}
          peutTranscrire={traits.length > 0}
          enTranscription={enTranscription}
          onTranscrire={() => void transcrire()}
        />
      )}
    </div>
  );
}
