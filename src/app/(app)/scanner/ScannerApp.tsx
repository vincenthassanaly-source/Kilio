"use client";

import { supprimerAvecAnnulation } from "@/lib/actions/suppressionDifferee";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  ajouterPage,
  listerPages,
  supprimerPage,
  viderBrouillon,
  type PageBrouillon,
} from "@/lib/scanner/brouillon";
import type { Quad } from "@/lib/scanner/geometrie";
import { chargerImage, creerPage, prechargerOpenCvSiPossible } from "@/lib/scanner/traitement";
import { card, errorText, ghostButton, primaryButton, secondaryButton } from "@/lib/ui";
import { ApercuPage } from "./ApercuPage";
import { EditeurCoins } from "./EditeurCoins";
import { ExportPanel } from "./ExportPanel";
import { Viseur } from "./Viseur";

/**
 * Miniature d'une page : l'URL d'objet est créée dans l'effet et publiée au
 * frame suivant, puis révoquée au nettoyage (sûr même quand React rejoue les
 * effets en mode strict : un nettoyage avant publication annule la publication).
 */
function Miniature({ page, numero }: { page: PageBrouillon; numero: number }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const objet = URL.createObjectURL(page.traite);
    const frame = requestAnimationFrame(() => setUrl(objet));
    return () => {
      cancelAnimationFrame(frame);
      URL.revokeObjectURL(objet);
    };
  }, [page.traite]);
  const ratio = { aspectRatio: `${page.largeur} / ${page.hauteur}` };
  return url ? (
    // eslint-disable-next-line @next/next/no-img-element -- miniature locale (blob:)
    <img src={url} alt={`Page ${numero}`} className="w-full rounded-lg border border-line bg-white object-contain" style={ratio} />
  ) : (
    <div className="w-full rounded-lg border border-line bg-surface-alt" style={ratio} />
  );
}

export function ScannerApp() {
  const [pagesBrutes, setPages] = useState<PageBrouillon[]>([]);
  // Pages supprimées pendant le délai du toast « Annuler » : masquées à l'affichage
  // seulement, le brouillon local est relu tel quel (rien n'est encore effacé).
  const [masquees, setMasquees] = useState<ReadonlySet<string>>(() => new Set());
  const pages = pagesBrutes.filter((p) => !masquees.has(p.id));
  const [charge, setCharge] = useState(false);
  const [viseurOuvert, setViseurOuvert] = useState(false);
  /** Photos en attente de recadrage (la première est à l'écran). */
  const [file, setFile] = useState<{ id: number; image: ImageData }[]>([]);
  const prochainId = useRef(0);
  /** Page à remplacer par la prochaine validée (« Reprendre »). */
  const [remplacerId, setRemplacerId] = useState<string | null>(null);
  const [enCours, setEnCours] = useState(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [importEnCours, setImportEnCours] = useState(false);
  const [erreurRecadrage, setErreurRecadrage] = useState<string | null>(null);
  /** Index de la page ouverte en aperçu agrandi, ou null. */
  const [apercu, setApercu] = useState<number | null>(null);
  const importRef = useRef<HTMLInputElement>(null);

  const recharger = useCallback(async () => {
    setPages(await listerPages());
  }, []);

  // OpenCV (~10 Mo, mis en cache par le service worker) se charge dès l'ouverture de /scanner, pour
  // être prêt quand le viseur s'ouvre ; jamais si le navigateur demande d'économiser les données.
  useEffect(() => prechargerOpenCvSiPossible(), []);

  useEffect(() => {
    let annule = false;
    listerPages()
      .then((p) => {
        if (!annule) setPages(p);
      })
      .catch(() => {
        if (!annule) setErreur("Le brouillon local est inaccessible (navigation privée ?). Les pages ne seront pas conservées.");
      })
      .finally(() => {
        if (!annule) setCharge(true);
      });
    return () => {
      annule = true;
    };
  }, []);

  function ouvrirViseur(idARemplacer: string | null = null) {
    setErreur(null);
    setRemplacerId(idARemplacer);
    setViseurOuvert(true);
  }

  function fermerViseur() {
    setViseurOuvert(false);
    setRemplacerId(null);
  }

  function mettreEnFile(images: ImageData[]) {
    if (images.length === 0) return;
    setErreurRecadrage(null);
    const nouvelles = images.map((image) => ({ id: prochainId.current++, image }));
    setFile((f) => [...f, ...nouvelles]);
  }

  async function surImport(e: React.ChangeEvent<HTMLInputElement>) {
    const fichiers = Array.from(e.target.files ?? []);
    e.target.value = "";
    if (fichiers.length === 0) return;
    setErreur(null);
    setImportEnCours(true);
    try {
      const images: ImageData[] = [];
      for (const f of fichiers) images.push(await chargerImage(f));
      mettreEnFile(images);
    } catch {
      setErreur("Impossible de lire cette image.");
    } finally {
      setImportEnCours(false);
    }
  }

  async function valider(quad: Quad) {
    const source = file[0]?.image;
    if (!source) return;
    setEnCours(true);
    setErreurRecadrage(null);
    try {
      // Un seul filtre, « Magique » : papier blanc, texte noir, couleurs conservées.
      const page = await creerPage(source, quad);
      await ajouterPage(page, remplacerId ?? undefined);
      await recharger();
      // Une page « reprise » est remplacée : on revient à la liste.
      if (remplacerId) fermerViseur();
      setRemplacerId(null);
      setFile((f) => f.slice(1));
    } catch {
      setErreurRecadrage("Le traitement de la page a échoué. Réessaie.");
    } finally {
      setEnCours(false);
    }
  }

  function annulerRecadrage() {
    // Annuler abandonne la photo en cours ; les suivantes de la file restent à traiter.
    setFile((f) => f.slice(1));
  }

  // Suppression différée : la page disparaît tout de suite, « Annuler » la
  // recharge depuis le brouillon local (rien n'a encore été effacé), l'effacement
  // n'a lieu qu'à l'expiration du toast.
  function supprimer(id: string) {
    const retirer = () =>
      setMasquees((m) => {
        const suivant = new Set(m);
        suivant.delete(id);
        return suivant;
      });
    supprimerAvecAnnulation({
      texte: "Page supprimée",
      ariaLabel: "Annuler la suppression de la page",
      masquer: () => setMasquees((m) => new Set(m).add(id)),
      restaurer: retirer,
      supprimer: async () => {
        await supprimerPage(id);
        await recharger();
      },
      erreur: "Impossible de supprimer la page. Réessaie.",
      onSupprime: retirer,
    });
  }

  async function vider() {
    await viderBrouillon();
    await recharger();
  }

  const ouvrirSelecteur = () => importRef.current?.click();

  return (
    <div className="flex flex-col gap-4">
      <input
        ref={importRef}
        type="file"
        accept="image/*"
        multiple
        className="hidden"
        onChange={surImport}
        aria-label="Importer des photos"
      />

      <p className="text-sm text-ink-2">Tes pages restent sur cet appareil jusqu&apos;à ce que tu les envoies dans Documents ou que tu les partages.</p>

      <div className="grid grid-cols-2 gap-2">
        <button type="button" className={primaryButton} onClick={() => ouvrirViseur()} disabled={importEnCours}>
          Scanner
        </button>
        <button type="button" className={secondaryButton} onClick={ouvrirSelecteur} disabled={importEnCours}>
          Importer
        </button>
      </div>

      {importEnCours && (
        <p role="status" className="text-sm text-ink-2">
          Lecture des photos…
        </p>
      )}

      {erreur && <p role="alert" className={errorText}>{erreur}</p>}

      {charge && pages.length === 0 && (
        <div className={`${card} flex flex-col items-center gap-2 py-8 text-center`}>
          <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="var(--ink-3)" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
            <path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2" />
            <path d="M8 9h8M8 12h8M8 15h5" />
          </svg>
          <p className="text-body font-bold text-ink">Aucune page pour l&apos;instant.</p>
          <p className="text-sm text-ink-2 text-pretty">Appuie sur «&nbsp;Scanner&nbsp;» pour commencer.</p>
        </div>
      )}

      {pages.length > 0 && (
        <ol className="flex flex-col gap-3" aria-label="Pages scannées">
          {pages.map((p, i) => (
            // Une ligne = une page : rayon de ligne de liste (20 px), sans `active:scale` puisque
            // la ligne porte ses propres contrôles (miniature, Reprendre, Supprimer).
            <li key={p.id} className="flex gap-3 rounded-row border border-line bg-surface p-3.5 shadow-card">
              <div className="w-24 shrink-0">
                <button
                  type="button"
                  onClick={() => setApercu(i)}
                  aria-label={`Agrandir la page ${i + 1}`}
                  className="block w-full rounded-lg transition-transform duration-150 ease-[var(--ease-out)] active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                >
                  <Miniature page={p} numero={i + 1} />
                </button>
              </div>
              <div className="flex min-w-0 flex-1 flex-col justify-between gap-2">
                <p className="text-body font-semibold text-ink tabular-nums">Page {i + 1}</p>
                <div className="flex items-center gap-2">
                  <button type="button" className={ghostButton} onClick={() => ouvrirViseur(p.id)}>
                    Reprendre
                  </button>
                  {/* Suppression annulable (toast) : texte neutre, rouge au survol seulement (modèle Courses). */}
                  <button
                    type="button"
                    onClick={() => supprimer(p.id)}
                    aria-label={`Supprimer la page ${i + 1}`}
                    className="flex min-h-11 items-center justify-center rounded-xl px-2.5 text-label font-medium text-ink-2 transition-[color,background-color,transform] duration-150 ease-[var(--ease-out)] hover:bg-surface-alt hover:text-alert active:scale-[0.97] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-kcal focus-visible:ring-offset-2 focus-visible:ring-offset-surface"
                  >
                    Supprimer
                  </button>
                </div>
              </div>
            </li>
          ))}
        </ol>
      )}

      {pages.length > 0 && <ExportPanel pages={pages} onVider={vider} />}

      {apercu !== null && pages.length > 0 && (
        <ApercuPage pages={pages} indexInitial={apercu} onClose={() => setApercu(null)} />
      )}

      {viseurOuvert && (
        <Viseur
          nombrePages={pages.length}
          remplacePage={remplacerId ? pages.findIndex((p) => p.id === remplacerId) + 1 || undefined : undefined}
          enPause={file.length > 0}
          onCapture={(image) => mettreEnFile([image])}
          onImporter={ouvrirSelecteur}
          onClose={fermerViseur}
        />
      )}

      {file.length > 0 && (
        <EditeurCoins
          cle={file[0].id}
          source={file[0].image}
          restantes={file.length - 1}
          enCours={enCours}
          erreur={erreurRecadrage}
          remplace={remplacerId !== null}
          onValider={valider}
          onAnnuler={annulerRecadrage}
          onFermer={() => {
            // Retour navigateur ou Échap : on abandonne toute la file (le
            // viseur éventuel reste ouvert dessous, avec sa page à remplacer).
            setFile([]);
          }}
        />
      )}
    </div>
  );
}
