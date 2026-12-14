// Officine : rendus que jsdom ne peut pas vérifier (hauteurs calculées, couleurs résolues).
// Données : partie B des fixtures du faux Supabase (rural, semaine 40), voir gen-officine-fixtures.ts.
import { test, expect, type Locator, type Page } from "@playwright/test";

const PARTIE_A = "/officine/00000000-0000-4000-8000-0000000f0001";
const PARTIE_B = "/officine/00000000-0000-4000-8000-0000000f0002";

test.describe("Création d'une partie", () => {
  test("arrive sur la partie créée, feuille fermée, et n'en crée qu'une même avec un second tap", async ({ page }, testInfo) => {
    // Nom propre à chaque projet : le faux Supabase garde les parties créées d'un projet à l'autre.
    const nom = `Création e2e ${testInfo.project.name}`;
    await page.addInitScript(() => Object.defineProperty(navigator, "onLine", { get: () => true }));
    await page.goto("/officine");
    await page.getByRole("button", { name: /Ajouter une partie/ }).click();
    await page.getByLabel("Nom de la partie").fill(nom);
    const creer = page.getByRole("button", { name: "Ajouter", exact: true });
    await creer.click();
    // Régression : useBackClose annulait la navigation (history.back) et la feuille restait ouverte sur la liste.
    await creer.click({ timeout: 500 }).catch(() => {});

    await expect(page).toHaveURL(/\/officine\/[0-9a-f-]{36}$/, { timeout: 10000 });
    await expect(page.getByRole("heading", { name: nom })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    await page.goto("/officine");
    await expect(page.getByRole("link", { name: new RegExp(nom) })).toHaveCount(1);
  });
});

test.describe("Accueil : feuille « Nouvelle partie »", () => {
  async function ouvrirFeuille(page: Page, theme: "light" | "dark", baseURL: string | undefined) {
    await page.context().addCookies([{ name: "kilio-theme", value: theme, url: baseURL! }]);
    await page.goto("/officine");
    await page.getByRole("button", { name: /Ajouter une partie/ }).click();
    await expect(page.getByRole("dialog")).toBeVisible();
  }

  for (const theme of ["light", "dark"] as const) {
    test(`thème ${theme} : les contrôles natifs suivent le thème (radio non cochée pas en disque blanc en sombre)`, async ({ page, baseURL }) => {
      await ouvrirFeuille(page, theme, baseURL);
      // Sans color-scheme, Chromium dessine les radios (et cases, curseurs, calendriers) en clair même sur fond sombre.
      const schemas = await page.evaluate(() => ({
        racine: getComputedStyle(document.documentElement).colorScheme,
        radio: getComputedStyle(document.querySelector<HTMLInputElement>('input[type="radio"]:not(:checked)')!).colorScheme,
      }));
      expect(schemas.racine).toBe(theme);
      expect(schemas.radio).toBe(theme);
    });
  }

  test("type d'officine : une ligne de données par carte, et la carte choisie se distingue des autres", async ({ page, baseURL }) => {
    await ouvrirFeuille(page, "dark", baseURL);
    const groupe = page.getByRole("group", { name: "Type d'officine" });
    // Plus de sous-titre de zonage CGP tautologique ou contradictoire.
    await expect(groupe.getByText("Gros bourg")).toHaveCount(0);
    await expect(groupe.getByText(/M€/)).toHaveCount(4);
    await expect(groupe.getByText(/loyer/i)).toHaveCount(4);

    await groupe.getByText("Centre commercial").click();
    const bordures = await page.evaluate(() =>
      [...document.querySelectorAll<HTMLInputElement>('input[name="typologie"]')].map((r) => ({
        coche: r.checked,
        bordure: getComputedStyle(r.closest("label")!).borderColor,
      })),
    );
    const choisie = bordures.find((b) => b.coche)!;
    const autres = bordures.filter((b) => !b.coche);
    expect(autres).toHaveLength(3);
    for (const a of autres) expect(a.bordure).not.toBe(choisie.bordure);
    // DESIGN.md : jamais la couleur du module pour l'élément actif ; la carte choisie prend le vert Kcal, comme les
    // autres cartes à cocher de l'app (Revue, huiles essentielles).
    // Témoins : bordure Kcal des cartes cochées de l'app et bordure teinte officine. La comparaison est refaite jusqu'à la
    // fin de la transition de couleur de la carte.
    const teintes = () =>
      page.evaluate(() => {
        const temoin = (classe: string, style = "") => {
          const el = document.createElement("span");
          el.className = classe;
          el.setAttribute("style", style);
          document.body.append(el);
          const couleur = getComputedStyle(el).borderColor;
          el.remove();
          return couleur;
        };
        return {
          kcal: temoin("border border-kcal/50"),
          officine: temoin("border", "border-color: var(--accent-officine)"),
          choisie: getComputedStyle(document.querySelector('input[name="typologie"]:checked')!.closest("label")!).borderColor,
        };
      });
    await expect.poll(async () => { const t = await teintes(); return t.choisie === t.kcal; }).toBe(true);
    const t = await teintes();
    expect(t.choisie).not.toBe(t.officine);
  });

  test("graine : repliée d'emblée, refuse au lieu de réécrire, et un message juste au-delà de 2 147 483 647", async ({ page, baseURL }) => {
    await ouvrirFeuille(page, "light", baseURL);
    const graine = page.getByLabel(/Graine du hasard/);
    const message = page.getByText("La graine est un nombre entier de 0 à 2 147 483 647.");
    const ajouter = page.getByRole("button", { name: "Ajouter", exact: true });
    await expect(graine).toBeHidden();
    await page.getByText("Options avancées").click();
    await expect(graine).toBeVisible();

    await page.getByLabel("Nom de la partie").fill("Graine trop grande");
    // Collage avec espaces : ni tronqué par une longueur maximale, ni accepté.
    await graine.fill("12 345 678 901");
    await expect(graine).toHaveValue("12 345 678 901");
    await expect(message).toBeVisible();
    await expect(graine).toHaveAttribute("aria-invalid", "true");
    await expect(ajouter).toBeDisabled();
    await expect(page.getByText(/entier positif/)).toHaveCount(0);

    // Replier les options ne doit pas cacher la raison du bouton désactivé.
    await page.getByText("Options avancées").click();
    await expect(graine).toBeVisible();
    await expect(message).toBeVisible();

    // « 1.5 » et « -5 » ne deviennent plus 15 et 5 en silence.
    for (const colle of ["1.5", "-5"]) {
      await graine.fill(colle);
      await expect(graine).toHaveValue(colle);
      await expect(message).toBeVisible();
      await expect(ajouter).toBeDisabled();
    }

    await graine.fill("12 345");
    await expect(message).toHaveCount(0);
    await expect(ajouter).toBeEnabled();
  });

  test("libellés de la charte, pastille « + » et bouton « Ajout… » pendant la création", async ({ page, baseURL }) => {
    await page.context().addCookies([{ name: "kilio-theme", value: "light", url: baseURL! }]);
    await page.addInitScript(() => Object.defineProperty(navigator, "onLine", { get: () => true }));
    await page.goto("/officine");
    const ajouter = page.getByRole("button", { name: /Ajouter une partie/ });
    await expect(ajouter.locator("svg")).toHaveCount(1);
    await expect(ajouter).toContainText("Reprends une officine");
    await ajouter.click();
    await expect(page.getByRole("dialog").getByText(/Reprendre cette officine|Créez|Reprenez/)).toHaveCount(0);

    // Création ralentie : le bouton doit dire qu'il travaille.
    await page.route("**/officine", async (route) => {
      if (route.request().method() === "POST") await new Promise((r) => setTimeout(r, 1500));
      await route.continue();
    });
    await page.getByLabel("Nom de la partie").fill(`Ajout lent ${test.info().project.name}`);
    await page.getByRole("button", { name: "Ajouter", exact: true }).click();
    const enCours = page.getByRole("button", { name: "Ajout…" });
    await expect(enCours).toBeVisible();
    await expect(enCours).toHaveAttribute("aria-busy", "true");
    await expect(page).toHaveURL(/\/officine\/[0-9a-f-]{36}$/, { timeout: 10000 });
  });
});

test.describe("Réglages et gestion d'une partie", () => {
  test("réglage enregistré tout seul, renommage, et retour arrière confirmé", async ({ page }, testInfo) => {
    const nom = `Copie réglages ${testInfo.project.name}`;
    // On travaille sur une copie de la partie B : les autres tests lisent B tel quel.
    await page.goto(PARTIE_B);
    await page.getByRole("button", { name: "Réglages" }).click();
    await page.getByRole("button", { name: /Créer une copie/ }).click();
    await expect(page).toHaveURL(/\/officine\/(?!00000000-0000-4000-8000-0000000f0002)[0-9a-f-]{36}$/, { timeout: 10000 });
    await expect(page.getByText(/Année 1 · semaine 40/).first()).toBeVisible();

    // Réglage : plus de bouton « Enregistrer », la valeur s'enregistre seule et survit au rechargement.
    await page.getByRole("button", { name: "Réglages" }).click();
    await expect(page.getByRole("button", { name: /Enregistrer/ })).toHaveCount(0);
    await page.getByRole("slider", { name: "Stock visé" }).fill("60");
    // Statut à côté du curseur réglé (et non sous le troisième, hors de vue), repères sous la piste, effet chiffré.
    const groupeStock = page.getByRole("group", { name: "Stock visé" });
    await expect(groupeStock.getByRole("status")).toContainText("Enregistré", { timeout: 10000 });
    await expect(groupeStock.getByText("✓")).toBeInViewport();
    await expect(groupeStock.getByText("moyenne CGP 44 j")).toBeVisible();
    await expect(groupeStock.getByText(/Sur 13 semaines, par rapport à la moyenne CGP : ≈\s.* de stock en plus/)).toBeVisible();
    await page.reload();
    await page.getByRole("button", { name: "Réglages" }).click();
    await expect(page.getByRole("slider", { name: "Stock visé" })).toHaveValue("60");

    // Renommage : le titre de la partie change.
    await page.getByLabel("Nom de la partie").fill(nom);
    await page.getByRole("button", { name: "Renommer" }).click();
    await expect(page.getByRole("heading", { name: nom, level: 1 })).toBeVisible();

    // Retour arrière : semaine cible choisie, confirmation qui dit ce qui sera effacé, puis l'en-tête recule.
    await expect(page.getByLabel("Revenir à", { exact: true })).toHaveValue("36");
    await page.getByRole("button", { name: /Revenir en arrière/ }).click();
    await expect(page.getByRole("alert").filter({ hasText: "efface définitivement" })).toContainText("efface définitivement 4 semaines jouées");
    await page.getByRole("button", { name: "Revenir à Année 1 · semaine 36" }).click();
    await expect(page.getByText(/Année 1 · semaine 36/).first()).toBeVisible({ timeout: 10000 });
    // Le focus ne retombe pas sur la page : il va sur la phrase qui confirme le retour.
    await expect(page.getByText("Partie ramenée à « Année 1 · semaine 36 ».")).toBeFocused({ timeout: 10000 });
  });
});

test.describe("Onglet de la partie", () => {
  test("l'onglet choisi est dans l'adresse et survit au rechargement", async ({ page }) => {
    await page.goto(PARTIE_B);
    await page.getByRole("button", { name: "Compta" }).click();
    await expect(page).toHaveURL(/[?&]onglet=compta/);
    await expect(page.getByText(/Exercice 2027/).first()).toBeVisible({ timeout: 15000 });

    await page.reload();
    // Sans re-cliquer : on revient sur la Compta, pas sur le Bord.
    await expect(page.getByText(/Exercice 2027/).first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("heading", { name: "Compte de résultat" })).toBeVisible();

    await page.getByRole("button", { name: /^Bord/ }).click();
    await expect(page).not.toHaveURL(/onglet=/);
  });

  test("Savoir : la recherche « trésorerie » trouve des notions, et le sens des niveaux de confiance est écrit", async ({ page }) => {
    await page.goto(`${PARTIE_B}?onglet=comprendre`);
    const legende = page.getByText("D'où viennent les chiffres et les règles ?");
    await expect(legende).toBeVisible({ timeout: 15000 });
    // Le dépliant de la légende a une zone de toucher de 44 px (le `summary` natif n'en faisait que 20).
    const hauteur = await legende.evaluate((el) => (el.closest("summary") as HTMLElement).getBoundingClientRect().height);
    expect(hauteur).toBeGreaterThanOrEqual(44);
    await page.getByRole("button", { name: "Glossaire", exact: true }).click();
    await page.getByLabel("Rechercher une notion").fill("trésorerie");
    // Avant : 0 résultat. Maintenant : les notions qui parlent de trésorerie (BFR, CAF, fonds de roulement…), annoncées comme telles.
    await expect(page.getByText(/Besoin en fonds de roulement|BFR/).first()).toBeVisible();
    await expect(page.getByText("Aucune notion ne porte ce nom. Celles qui en parlent :")).toBeVisible();
    await expect(page.getByText("Aucune notion ne correspond à cette recherche.")).toHaveCount(0);
    // Singulier : « fond de roulement » trouve « Fonds de roulement », en tête.
    await page.getByLabel("Rechercher une notion").fill("fond de roulement");
    await expect(page.getByRole("button", { name: /^Fonds de roulement/ })).toBeVisible();
  });

  test("Savoir : les cartes d'indicateurs ne sont pas des cartes dans la carte (ni ombre ni fond propre)", async ({ page }) => {
    await page.goto(`${PARTIE_B}?onglet=comprendre`);
    const carte = page.locator("#indicateur-chiffreAffaires");
    await expect(carte).toBeVisible({ timeout: 15000 });
    const style = await carte.evaluate((el) => ({ ombre: getComputedStyle(el).boxShadow, fond: getComputedStyle(el).backgroundColor }));
    expect(style.ombre).toBe("none");
    expect(style.fond).toBe("rgba(0, 0, 0, 0)");
  });

  test("les curseurs de Réglages ont une zone de toucher d'au moins 44 px et un texte lu avec son unité", async ({ page }) => {
    await page.goto(`${PARTIE_B}?onglet=reglages`);
    const stock = page.getByRole("slider", { name: "Stock visé" });
    await expect(stock).toBeVisible({ timeout: 15000 });
    const boite = await stock.boundingBox();
    expect(boite?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expect(stock).toHaveAttribute("aria-valuetext", /\d+ jours/);
    await expect(page.getByRole("slider", { name: "Prix de la vente libre" })).toHaveAttribute("aria-valuetext", /prix de référence/);
  });

  test("les noms accessibles des onglets commencent par le mot affiché", async ({ page }) => {
    await page.goto(PARTIE_B);
    for (const mot of ["Bord", "Réglages", "Labos", "Compta", "Savoir"]) {
      await expect(page.getByRole("button", { name: new RegExp(`^${mot}`) })).toBeVisible();
    }
  });
});

test.describe("Labos", () => {
  test("avertit d'une promesse intenable, puis confirme l'accord enregistré", async ({ page }) => {
    await page.goto(PARTIE_B);
    await page.getByRole("button", { name: "Réglages" }).click();
    await page.getByRole("button", { name: /Créer une copie/ }).click();
    await expect(page).toHaveURL(/\/officine\/(?!00000000-0000-4000-8000-0000000f0002)[0-9a-f-]{36}$/, { timeout: 10000 });

    await page.getByRole("button", { name: /^Labos/ }).click();
    // La règle complète est repliée après les laboratoires.
    await page.getByText("Engagement de volume : la règle et la sanction").click({ timeout: 15000 });
    await expect(page.getByText(/La relation \(0 à 100\) mesure la confiance/)).toBeVisible();

    const curseur = page.getByLabel("Part des génériques que tu promets en direct").first();
    await curseur.fill("100");
    // Espaces insécables avant « % » : `\s` les couvre.
    await expect(page.getByText(/100\s% promis contre .* achetés en direct/).first()).toBeVisible();

    await page.getByRole("button", { name: "Voir sa proposition de Générika Santé" }).click();
    // Promesse intenable : plus de gros bouton vert, la sanction est chiffrée juste au-dessus, et l'accord dit ce qu'il engage.
    const accepter = page.getByRole("button", { name: /^Accepter quand même .* contre 100 % d'achat direct chez Générika Santé$/ });
    await expect(accepter).toBeInViewport();
    // Sanction du lot 13 : remise de la part réellement tenue moins 3 points (bien plus que 3 points d'écart), et trop-perçu refacturé.
    await expect(page.getByText(/^Promesse intenable .*remise −\d+,\d\spoints .*refacturée/)).toBeVisible();
    await expect(page.getByText(/^En acceptant : .*Année 2 · semaine 0/)).toBeVisible();
    await accepter.click();
    await expect(page.getByText(/Accord enregistré : remise .*engagement 100\s%/)).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/ne renégociera qu'à partir de/).first()).toBeVisible();
  });
});

test.describe("Bord après une série de semaines", () => {
  test("+13 semaines : le Bord résume la période au lieu de ne montrer que la dernière semaine", async ({ page }) => {
    await page.goto(PARTIE_B);
    await page.getByRole("button", { name: "Réglages" }).click();
    await page.getByRole("button", { name: /Créer une copie/ }).click();
    await expect(page).toHaveURL(/\/officine\/(?!00000000-0000-4000-8000-0000000f0002)[0-9a-f-]{36}$/, { timeout: 10000 });

    await page.getByRole("button", { name: "+13 semaines" }).click();
    await expect(page.getByRole("heading", { name: "Pendant ces 13 semaines" })).toBeVisible({ timeout: 30000 });
    await expect(page.getByText("Trésorerie", { exact: true }).first()).toBeVisible();
    // Évolution de la trésorerie « avant → après » (les alertes de la période ne s'affichent que s'il y en a : aucune de la semaine 41 à 53 sur B).
    await expect(page.getByText(/→/).first()).toBeVisible();
    await expect(page.getByText(/vs semaine précédente/).first()).toBeVisible();
  });
});

test.describe("Compta par exercice", () => {
  test("lignes de l'EBE, période libellée, et exercice clos toujours lisible après le 31 décembre", async ({ page }) => {
    // Copie de la partie B (semaine 40), puis +13 semaines pour passer la clôture du 31/12/2027.
    await page.goto(PARTIE_B);
    await page.getByRole("button", { name: "Réglages" }).click();
    await page.getByRole("button", { name: /Créer une copie/ }).click();
    await expect(page).toHaveURL(/\/officine\/(?!00000000-0000-4000-8000-0000000f0002)[0-9a-f-]{36}$/, { timeout: 10000 });

    await page.getByRole("button", { name: "Compta" }).click();
    await expect(page.getByText(/Exercice 2027 \(en cours\)/)).toBeVisible({ timeout: 15000 });
    await expect(page.getByText("Impôts et taxes", { exact: true })).toBeVisible();
    await expect(page.getByText("Cotisations de l'exploitant", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "+13 semaines" }).click();
    await expect(page.getByRole("status").filter({ hasText: "13 semaines jouées." })).toBeVisible({ timeout: 30000 });
    const exercice = page.getByRole("combobox", { name: "Exercice" });
    await expect(exercice).toHaveValue("2028", { timeout: 15000 });
    // L'exercice 2028 commence le 1er janvier (et non « du 8 janv. au 8 janv. »).
    await expect(page.getByText(/^du 1er janv\. au \d+ janv\. 2028, cumul de l'exercice$/)).toBeVisible();

    // L'exercice clos reste lisible : sa clôture ne solde plus son compte de résultat à zéro.
    await exercice.selectOption("2027");
    await expect(page.getByText(/au 31 déc\. 2027, cumul de l'exercice/)).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/Aucune vente pour le moment/)).toHaveCount(0);
    await expect(page.getByText("Excédent brut d'exploitation", { exact: true })).toBeVisible();

    await page.getByRole("button", { name: "Bilan" }).click();
    await expect(page.getByText(/bilan arrêté au 31 déc\. 2027/)).toBeVisible();
    await expect(page.getByText("Résultat des exercices clos")).toBeVisible();
  });
});

test.describe("Compta lisible", () => {
  test("mobile : le compte de résultat commence dans le premier écran, au-dessus de la barre de jeu", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "mesure propre à l'écran de 390 × 844");
    await page.goto(`${PARTIE_B}?onglet=compta`);
    const ca = page.getByText("Chiffre d'affaires", { exact: true });
    await expect(ca).toBeVisible({ timeout: 15000 });
    // Barre de jeu (elle remplace la navigation du bas) : le contenu qui passe dessous n'est pas lisible.
    const barre = await page.getByRole("group", { name: "Jouer des semaines" }).boundingBox();
    const limite = (barre?.y ?? 844) - 140;
    // Le CA et les premières lignes de la cascade lisibles sans défiler (avant : CA vers 600 px, juste au-dessus de la barre).
    expect((await ca.boundingBox())?.y ?? 9999).toBeLessThan(540);
    expect((await page.getByText("Coût d'achat des marchandises vendues", { exact: true }).boundingBox())?.y ?? 9999).toBeLessThan(limite);
  });

  test("le journal se lit par pièce équilibrée et dit qu'il est tronqué ; la vue survit au rechargement", async ({ page }) => {
    await page.goto(`${PARTIE_B}?onglet=compta`);
    await page.getByRole("button", { name: "Journal" }).click();
    const pieces = page.getByRole("article");
    await expect(pieces.first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/pièces les plus récentes sur \d+/)).toBeVisible();
    const sens = await pieces.first().locator("[data-sens]").evaluateAll((els) => els.map((e) => e.getAttribute("data-sens")).join(""));
    expect(sens).toMatch(/^D+C+$/);
    await page.reload();
    await expect(page.getByRole("article").first()).toBeVisible({ timeout: 15000 });
  });
});

test.describe("Courbes et montants", () => {
  test("les courbes écrivent leurs valeurs, leurs dates et leur échelle sous le trait", async ({ page }) => {
    await page.goto(PARTIE_B);
    const courbe = page.getByRole("img", { name: /^Évolution de la trésorerie\./ });
    await expect(courbe).toBeVisible({ timeout: 15000 });
    // Le nom accessible porte les repères (avant : « Évolution de la trésorerie » et rien d'autre).
    await expect(courbe).toHaveAttribute("aria-label", /Semaine du .* : .*€ → semaine du .* : .*€\. Plus bas .*€ \(semaine du .*\) · plus haut .*€ \(semaine du .*\)/);
    // Et les mêmes repères sont écrits sous la courbe, visibles de tous, plus bas et plus haut datés.
    await expect(page.getByText(/^Plus bas .*€ \(semaine du .*\) · plus haut .*€ \(semaine du .*\)$/).first()).toBeVisible();
    // Échelle lisible : le bas du cadre est écrit « 0 € » (la base de l'échelle qui part de zéro), et une ligne de base le trace.
    const echelle = page.getByTestId("echelle").first();
    await expect(echelle.locator("span").last()).toHaveText(/^0\s€$/);
    await expect(echelle.locator("span").first()).toHaveText(/\d.*€/);
    expect(await courbe.locator("line").count()).toBe(1);
    await expect(page.getByRole("heading", { name: /^Sur les \d+ dernières semaines$/ })).toBeVisible();
  });

  test("un montant à 8 chiffres ne déborde pas de sa carte à 360 px", async ({ page }) => {
    await page.setViewportSize({ width: 360, height: 800 });
    await page.goto("/officine/00000000-0000-4000-8000-0000000f0001");
    await expect(page.getByRole("heading", { level: 2 }).first()).toBeVisible({ timeout: 15000 });
    // Aucune partie de test n'a un montant aussi grand : on en simule un (espaces insécables, comme `eurosEntiers`), la seule
    // façon de vérifier que la mise en page coupe au lieu de déborder.
    const debordements = await page.evaluate(() => {
      const valeurs = [...document.querySelectorAll<HTMLElement>('[class*="font-display"][class*="tabular-nums"]')];
      for (const el of valeurs) el.textContent = "12 345 678 €";
      return {
        nombre: valeurs.length,
        deborde: valeurs
          // Le <p> garde la largeur de sa carte même quand son texte la dépasse : c'est scrollWidth (contenu) contre clientWidth (boîte) qui le révèle.
          .map((el) => ({ texte: el.textContent, depasse: el.scrollWidth > el.clientWidth + 0.5 }))
          .filter((m) => m.depasse),
      };
    });
    expect(debordements.nombre).toBeGreaterThan(0);
    expect(debordements.deborde).toEqual([]);
  });
});

test.describe("Lisibilité du Bord", () => {
  /** Nombre de lignes occupées par chaque chiffre-clé des tuiles du Bord. */
  const lignesDesChiffres = (page: Page) =>
    page.evaluate(() =>
      [...document.querySelectorAll<HTMLElement>('[class*="font-display"][class*="tabular-nums"]')].map((el) => ({
        texte: el.textContent,
        lignes: Math.round(el.getBoundingClientRect().height / parseFloat(getComputedStyle(el).lineHeight)),
      })),
    );

  for (const largeur of [320, 390]) {
    test(`départ : les montants à 7 chiffres tiennent sur une ligne, sans « € » seul à la ligne (${largeur} px)`, async ({ page }) => {
      await page.setViewportSize({ width: largeur, height: 844 });
      await page.goto(PARTIE_A);
      await expect(page.getByRole("heading", { name: "Ton officine à la reprise" })).toBeVisible({ timeout: 15000 });
      const lignes = await lignesDesChiffres(page);
      expect(lignes.length).toBe(6);
      expect(lignes.filter((l) => l.lignes > 1)).toEqual([]);
    });
  }

  test("partie jouée à 320 px : la tuile Trésorerie et les autres chiffres tiennent sur une ligne", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(PARTIE_B);
    await expect(page.getByText("Trésorerie", { exact: true }).first()).toBeVisible({ timeout: 15000 });
    const lignes = await lignesDesChiffres(page);
    expect(lignes.length).toBe(6);
    expect(lignes.filter((l) => l.lignes > 1)).toEqual([]);
  });

  test("carte Stock : les zones de toucher des deux liens « Comprendre » ne se recouvrent pas", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(PARTIE_B);
    const rotation = page.getByRole("button", { name: "Comprendre : Rotation et jours de stock" });
    const service = page.getByRole("button", { name: "Comprendre : Taux de service" });
    await expect(rotation).toBeVisible({ timeout: 15000 });
    // Zone de toucher = la boîte du bouton étendue par son pseudo-élément `::after` (inset négatif).
    const zone = (el: HTMLElement) => {
      const r = el.getBoundingClientRect();
      const a = getComputedStyle(el, "::after");
      return { haut: r.top + parseFloat(a.top), bas: r.bottom - parseFloat(a.bottom), gauche: r.left + parseFloat(a.left), droite: r.right - parseFloat(a.right) };
    };
    const z1 = await rotation.evaluate(zone);
    const z2 = await service.evaluate(zone);
    expect(z1.bas - z1.haut).toBeGreaterThanOrEqual(43.5);
    const recouvrement = Math.max(0, Math.min(z1.bas, z2.bas) - Math.max(z1.haut, z2.haut)) * Math.max(0, Math.min(z1.droite, z2.droite) - Math.max(z1.gauche, z2.gauche));
    expect(recouvrement).toBe(0);
  });

  test("ventes, semaine ordinaire : une phrase dit le profil habituel, sans barres identiques à chaque semaine", async ({ page }) => {
    await page.goto(PARTIE_B);
    await expect(page.getByText(/^Semaine ordinaire : le chiffre d'affaires suit le profil habituel/)).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("list", { name: "Chiffre d'affaires par jour" })).toHaveCount(0);
  });

  test("+13 depuis la reprise : le résumé part de la situation de départ, et la chute de trésorerie de fin de mois est expliquée", async ({ page }) => {
    await page.goto(PARTIE_A);
    await expect(page.getByRole("heading", { name: "Ton officine à la reprise" })).toBeVisible({ timeout: 15000 });
    const depart = (await page.getByText("Trésorerie", { exact: true }).locator("xpath=following-sibling::p[1]").textContent())!.replace(/\s+/g, " ");
    await page.getByRole("button", { name: "Réglages" }).click();
    await page.getByRole("button", { name: /Créer une copie/ }).click();
    await expect(page).toHaveURL(/\/officine\/(?!00000000-0000-4000-8000-0000000f0001)[0-9a-f-]{36}$/, { timeout: 10000 });

    await page.getByRole("button", { name: "+13 semaines" }).click();
    const resume = page.getByRole("region", { name: "Pendant ces 13 semaines" });
    await expect(resume).toBeVisible({ timeout: 30000 });
    // Avant : la carte ne donnait que les chiffres de la dernière semaine, sans point de départ.
    expect((await resume.textContent())!.replace(/\s+/g, " ")).toContain(`${depart} →`);
    await expect(resume.getByText(/situation de reprise/)).toBeVisible();
    await expect(resume.getByText(/semaine incomplète/)).toBeVisible(); // lundi de Pâques 2027
    // Semaine 13 (fin mars) : salaires et échéance du prêt font baisser la trésorerie, et le Bord dit pourquoi.
    const retenir = page.getByRole("region", { name: "À retenir" });
    await expect(retenir.getByText(/^Trésorerie : [+−].*€ cette semaine\. D'où vient l'écart :$/)).toBeVisible();
    await expect(retenir.getByText("Mensualité d'emprunt")).toBeVisible();
    await expect(retenir.getByText("Rien à signaler cette semaine.")).toHaveCount(0);

    // Semaine du lundi de Pâques : elle s'écarte du profil habituel, les barres par jour apparaissent.
    await expect(page.getByText(/^Semaine particulière : officine fermée .*Lundi de Pâques/)).toBeVisible();
    const liste = page.getByRole("list", { name: "Chiffre d'affaires par jour" });
    await expect(liste).toBeVisible();
    // Montants du jour le plus fort et du plus faible écrits au-dessus des barres.
    const montants = liste.locator("[data-montant]");
    await expect(montants).toHaveCount(2);
    for (const m of await montants.all()) {
      await expect(m).toBeVisible();
      await expect(m).toHaveText(/^\d+(,\d)?\sk€$/);
    }
    await verifierHauteursDesBarres(liste);
  });
});

/** Les barres des ventes ont des hauteurs proportionnelles aux montants (semaine avec un jour férié : lundi fermé). */
async function verifierHauteursDesBarres(liste: Locator) {
  const barres = liste.getByRole("img");
  await expect(barres).toHaveCount(7);
  const mesures: { nom: string; hauteur: number }[] = [];
  for (let i = 0; i < 7; i++) {
    const barre = barres.nth(i);
    const boite = await barre.boundingBox();
    mesures.push({ nom: (await barre.getAttribute("aria-label")) ?? "", hauteur: boite?.height ?? 0 });
  }

  const ouvertes = mesures.filter((m) => !m.nom.endsWith("fermé"));
  expect(ouvertes.length).toBe(5);
  // Régression : toutes les barres étaient écrasées à la même hauteur (90 px) par la colonne flex.
  expect(new Set(ouvertes.map((m) => Math.round(m.hauteur))).size).toBeGreaterThanOrEqual(3);
  // La plus haute remplit la zone (hauteur de 7 rem moins la lettre du jour), les autres restent plus basses.
  const hauteurs = ouvertes.map((m) => m.hauteur);
  expect(Math.max(...hauteurs)).toBeGreaterThan(Math.min(...hauteurs) + 2);
  expect(Math.max(...hauteurs)).toBeGreaterThan(70);
}

test.describe("Bord de la partie B", () => {
  test("les liens « Comprendre » ont un contraste de texte d'au moins 4,5:1 (AA)", async ({ page }) => {
    await page.goto(PARTIE_B);
    const lien = page.getByRole("button", { name: /Comprendre|Rotation|Taux de service/ }).first();
    await expect(lien).toBeVisible();

    const contraste = await lien.evaluate((el) => {
      // Couleur résolue en sRGB via un canvas (les couleurs oklch() ne se lisent pas directement).
      const enRgb = (css: string): [number, number, number, number] => {
        const c = document.createElement("canvas");
        c.width = c.height = 1;
        const ctx = c.getContext("2d", { willReadFrequently: true })!;
        ctx.clearRect(0, 0, 1, 1);
        ctx.fillStyle = css;
        ctx.fillRect(0, 0, 1, 1);
        const [r, g, b, a] = ctx.getImageData(0, 0, 1, 1).data;
        return [r, g, b, a / 255];
      };
      const luminance = ([r, g, b]: number[]) => {
        const l = [r, g, b].map((v) => {
          const s = v / 255;
          return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
        });
        return 0.2126 * l[0] + 0.7152 * l[1] + 0.0722 * l[2];
      };
      const texte = enRgb(getComputedStyle(el).color);
      let fond: [number, number, number, number] = [255, 255, 255, 1];
      for (let n: Element | null = el; n; n = n.parentElement) {
        const c = enRgb(getComputedStyle(n).backgroundColor);
        if (c[3] > 0.99) {
          fond = c;
          break;
        }
      }
      const [a, b] = [luminance(texte), luminance(fond)].sort((x, y) => y - x);
      return (a + 0.05) / (b + 0.05);
    });

    expect(contraste).toBeGreaterThanOrEqual(4.5);
  });
});

test.describe("Fiabilité de l'état de la partie", () => {
  /** Copie de la partie B (semaine 40) : les autres tests lisent B tel quel. */
  async function copierB(page: Page) {
    await page.goto(PARTIE_B);
    await page.getByRole("button", { name: "Réglages" }).click();
    await page.getByRole("button", { name: /Créer une copie/ }).click();
    await expect(page).toHaveURL(/\/officine\/(?!00000000-0000-4000-8000-0000000f0002)[0-9a-f-]{36}$/, { timeout: 10000 });
    await expect(page.getByText(/Année 1 · semaine 40/).first()).toBeVisible();
  }

  test("un réglage suivi d'un changement d'onglet immédiat n'est ni oublié ni réécrit par le réglage suivant", async ({ page }) => {
    await copierB(page);
    await page.getByRole("button", { name: "Réglages", exact: true }).click();
    await page.getByRole("slider", { name: "Stock visé" }).fill("90");
    // Moins de 500 ms plus tard : on change d'onglet, puis on revient.
    await page.getByRole("button", { name: /^Labos/ }).click();
    await page.getByRole("button", { name: "Réglages", exact: true }).click();
    await expect(page.getByRole("slider", { name: "Stock visé" })).toHaveValue("90");

    // Le réglage suivant ne réécrit pas l'ancien stock en base.
    await page.getByRole("slider", { name: "Génériques achetés en direct" }).fill("0.35");
    await expect(page.getByRole("group", { name: "Génériques achetés en direct" }).getByRole("status")).toContainText("Enregistré", { timeout: 10000 });
    await page.reload();
    await page.getByRole("button", { name: "Réglages", exact: true }).click();
    await expect(page.getByRole("slider", { name: "Stock visé" })).toHaveValue("90");
    await expect(page.getByRole("slider", { name: "Génériques achetés en direct" })).toHaveValue("0.35");
  });

  test("« Semaine jouée » n'est annoncé qu'une fois la nouvelle semaine affichée, et l'onglet reste dans l'adresse", async ({ page }) => {
    await copierB(page);
    await page.getByRole("button", { name: "Compta" }).click();
    await expect(page).toHaveURL(/[?&]onglet=compta/);
    await expect(page.getByText(/Exercice 2027/).first()).toBeVisible({ timeout: 15000 });

    await page.getByRole("button", { name: "+4 semaines" }).click();
    await page.getByRole("status").filter({ hasText: "4 semaines jouées." }).waitFor({ timeout: 30000 });
    // Lu sans attendre : au moment de l'annonce, l'en-tête montre déjà la nouvelle semaine.
    expect(await page.locator("header p").first().textContent()).toContain("semaine 44");

    // Régression : la revalidation de l'action serveur remettait l'adresse de la dernière navigation (sans l'onglet).
    await page.waitForTimeout(1000);
    await expect(page).toHaveURL(/[?&]onglet=compta/);
    await page.reload();
    await expect(page.getByRole("heading", { name: "Compte de résultat" })).toBeVisible({ timeout: 15000 });
  });

  test("le titre du document nomme la partie, et le garde après une semaine jouée (revalidation serveur)", async ({ page }) => {
    await copierB(page);
    const nom = (await page.getByRole("heading", { level: 1 }).textContent())!.trim();
    await expect(page).toHaveTitle(`${nom} · Officine`, { timeout: 15000 });
    await page.getByRole("button", { name: "Semaine suivante" }).click();
    await page.getByRole("status").filter({ hasText: "Semaine jouée." }).waitFor({ timeout: 30000 });
    await page.waitForTimeout(1500);
    await expect(page).toHaveTitle(`${nom} · Officine`);
  });

  test("le retour après « Comprendre » ramène au Bord, sans quitter la partie", async ({ page }) => {
    await page.goto("/officine");
    await page.goto(PARTIE_B);
    await page.getByRole("button", { name: /^Comprendre : / }).first().click();
    await expect(page.getByRole("heading", { name: "Glossaire" })).toBeVisible();
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`${PARTIE_B}$`));
    await expect(page.getByText(/^Semaine ordinaire : /)).toBeVisible();
  });

  test("la notion ouverte par « Comprendre » reste en haut de l'écran quand les chiffres comptables arrivent", async ({ page }) => {
    // La comptabilité n'est chargée qu'à l'arrivée sur Savoir : elle arrive après le saut et ajoute la carte EBE au-dessus de la notion.
    await page.goto(PARTIE_B);
    const lien = page.getByRole("button", { name: /^Comprendre : / }).last();
    const nom = ((await lien.getAttribute("aria-label")) ?? "").replace("Comprendre : ", "");
    await lien.click();
    const notion = page.getByRole("button", { name: new RegExp(`^${nom}`), expanded: true });
    // La carte EBE vit dans la vue « Ma semaine », masquée ici : elle est seulement attachée.
    await expect(page.locator("#indicateur-ebe")).toBeAttached({ timeout: 15000 });
    await page.waitForTimeout(500);
    const haut = (await notion.boundingBox())?.y ?? -1;
    expect(haut).toBeGreaterThanOrEqual(0);
    expect(haut).toBeLessThan(80);
    await expect(notion).toBeFocused(); // le focus a suivi le saut
  });

  test("une partie introuvable a un titre et un chemin vers la liste, sans « Réessayer » inutile", async ({ page }) => {
    await page.goto("/officine/00000000-0000-4000-8000-00000000dead");
    await expect(page.getByRole("heading", { level: 1, name: "Partie introuvable" })).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("button", { name: "Réessayer" })).toHaveCount(0);
    await page.getByRole("link", { name: /Voir mes parties/ }).click();
    await expect(page).toHaveURL(/\/officine$/);
  });
});

test.describe("Partie en main", () => {
  test("barre de jeu à la place de la navigation, onglets collés en haut, et un balayage sur un curseur ne le dérègle pas", async ({ page }, testInfo) => {
    test.skip(testInfo.project.name !== "mobile", "gestes tactiles");
    await page.goto(`${PARTIE_B}?onglet=reglages`);
    const curseur = page.getByRole("slider", { name: "Stock visé" });
    await expect(curseur).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("navigation", { name: "Navigation principale" })).toHaveCount(0);
    const barre = page.getByRole("group", { name: "Jouer des semaines" });
    await expect(barre).toBeInViewport();

    // Balayage vertical parti du curseur : la page défile, la valeur ne bouge pas.
    const avant = await curseur.inputValue();
    const boite = (await curseur.boundingBox())!;
    const cdp = await page.context().newCDPSession(page);
    const x = Math.round(boite.x + boite.width * 0.8);
    const y = Math.round(boite.y + boite.height / 2);
    // Événements tactiles bruts : `synthesizeScrollGesture` ne fait pas défiler en mode sans écran.
    await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y }] });
    for (let i = 1; i <= 15; i++) await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: y - i * 15 }] });
    await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
    await page.waitForTimeout(800);
    expect(await curseur.inputValue()).toBe(avant);
    expect(await page.locator("main").evaluate((m) => m.scrollTop)).toBeGreaterThan(100);

    // Tout en bas, les onglets restent en haut de l'écran et la barre de jeu en bas.
    await page.locator("main").evaluate((m) => (m.scrollTop = m.scrollHeight));
    const onglets = (await page.getByRole("group", { name: "Sections de la partie" }).boundingBox())!;
    expect(onglets.y).toBeGreaterThanOrEqual(0);
    expect(onglets.y).toBeLessThan(24);
    await expect(barre).toBeInViewport();

    // La confirmation de suppression s'ouvre au-dessus de la barre de jeu.
    await page.getByRole("button", { name: "Supprimer la partie" }).click();
    // Attente : le défilement est posé par un effet, après l'apparition des boutons.
    await expect
      .poll(async () => {
        const confirmer = (await page.getByRole("button", { name: "Supprimer", exact: true }).boundingBox())!;
        return confirmer.y + confirmer.height - (await barre.boundingBox())!.y;
      })
      .toBeLessThanOrEqual(0);
    await page.getByRole("button", { name: "Annuler" }).click();
    await page.screenshot({ path: testInfo.outputPath("reglages-bas.png") });
    await page.goto(PARTIE_B);
    await expect(barre).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: testInfo.outputPath("bord.png") });
  });
});
