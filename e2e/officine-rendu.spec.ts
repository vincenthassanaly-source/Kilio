// Officine : rendus que jsdom ne peut pas vérifier (hauteurs calculées, couleurs résolues).
// Données : partie B des fixtures du faux Supabase (rural, semaine 40), voir gen-officine-fixtures.ts.
import { test, expect, type Locator, type Page } from "@playwright/test";

const PARTIE_A = "/officine/00000000-0000-4000-8000-0000000f0001";
const PARTIE_B = "/officine/00000000-0000-4000-8000-0000000f0002";

/** Choisit une action du menu « … » de la partie ; elle s'ouvre dans une feuille. */
async function gerer(page: Page, action: RegExp) {
  await page.getByRole("button", { name: "Gérer la partie" }).click();
  await page.getByRole("menuitem", { name: action }).click();
  return page.getByRole("dialog");
}

/** Copie de la partie B (semaine 40) : les autres tests lisent B tel quel. */
async function copierB(page: Page) {
  await page.goto(PARTIE_B);
  await (await gerer(page, /^Créer une copie/)).getByRole("button", { name: "Créer la copie" }).click();
  await expect(page).toHaveURL(/\/officine\/(?!00000000-0000-4000-8000-0000000f0002)[0-9a-f-]{36}$/, { timeout: 10000 });
  await expect(page.getByText(/Année 1 · semaine 40/).first()).toBeVisible();
}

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

test.describe("Choix et gestion d'une partie", () => {
  test("réglage enregistré tout seul, renommage, et retour arrière confirmé", async ({ page }, testInfo) => {
    const nom = `Copie réglages ${testInfo.project.name}`;
    // On travaille sur une copie de la partie B : les autres tests lisent B tel quel.
    await copierB(page);

    // Réglage : plus de bouton « Enregistrer », la valeur s'enregistre seule et survit au rechargement.
    await page.getByRole("button", { name: "Décider" }).click();
    await expect(page.getByRole("button", { name: /Enregistrer/ })).toHaveCount(0);
    await page.getByRole("slider", { name: "Stock visé" }).fill("60");
    // Statut à côté du curseur réglé (et non sous le troisième, hors de vue), repères sous la piste, effet chiffré.
    const groupeStock = page.getByRole("group", { name: "Stock visé" });
    await expect(groupeStock.getByRole("status")).toContainText("Enregistré", { timeout: 10000 });
    await expect(groupeStock.getByRole("status").locator("svg")).toBeInViewport();
    await expect(groupeStock.getByText("secteur 44 j")).toBeVisible();
    // L'effet est montré par des barres, et dit en une phrase au lecteur d'écran.
    await expect(groupeStock.getByText(/^Sur 13 semaines, par rapport à la moyenne du secteur : ≈\s.* de stock en plus/)).toBeAttached();
    await expect(groupeStock.locator("[data-effet]").getByText("Stock", { exact: true })).toBeVisible();
    await page.reload();
    await page.getByRole("button", { name: "Décider" }).click();
    await expect(page.getByRole("slider", { name: "Stock visé" })).toHaveValue("60");

    // Renommage : le titre de la partie change.
    const renommer = await gerer(page, /^Renommer/);
    await renommer.getByLabel("Nom de la partie").fill(nom);
    await renommer.getByRole("button", { name: "Renommer" }).click();
    await expect(page.getByRole("heading", { name: nom, level: 1 })).toBeVisible();
    await expect(page.getByRole("dialog")).toHaveCount(0);

    // Retour arrière : semaine cible choisie, la feuille dit ce qui sera effacé, puis l'en-tête recule.
    const revenir = await gerer(page, /^Revenir en arrière/);
    await expect(revenir.getByLabel("Revenir à", { exact: true })).toHaveValue("36");
    await expect(revenir).toContainText("efface définitivement 4 semaines jouées");
    await revenir.getByRole("button", { name: "Revenir à Année 1 · semaine 36" }).click();
    await expect(page.getByText(/Année 1 · semaine 36/).first()).toBeVisible({ timeout: 10000 });
    await expect(page.getByRole("status").filter({ hasText: "Partie ramenée à « Année 1 · semaine 36 »." })).toBeVisible({ timeout: 10000 });
    // On relit la semaine rétablie, et le focus ne retombe pas sur la page : il revient au menu.
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.getByRole("region", { name: "Ce qui compte cette semaine" })).toBeVisible();
    await expect(page).not.toHaveURL(/onglet=/);
    await expect(page.getByRole("button", { name: "Gérer la partie" })).toBeFocused();
  });

  test("copier depuis « Décider », puis supprimer la copie, ramène à la liste sans rouvrir de feuille", async ({ page }) => {
    await page.goto("/officine");
    await copierB(page);
    const copie = new URL(page.url()).pathname;
    await page.getByRole("button", { name: "Décider" }).click();
    const feuille = await gerer(page, /^Supprimer la partie/);
    await expect(feuille).toContainText("tout son historique");
    await feuille.getByRole("button", { name: "Supprimer", exact: true }).click();
    await expect(page).toHaveURL(/\/officine$/, { timeout: 10000 });
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page.locator(`a[href="${copie}"]`)).toHaveCount(0);
  });
});

test.describe("Onglet de la partie", () => {
  test("l'onglet choisi est dans l'adresse et survit au rechargement", async ({ page }) => {
    await page.goto(PARTIE_B);
    await page.getByRole("button", { name: /^Livres/ }).click();
    await expect(page).toHaveURL(/[?&]onglet=livres/);
    await expect(page.getByText(/Exercice 2027/).first()).toBeVisible({ timeout: 15000 });

    await page.reload();
    // Sans re-cliquer : on revient sur les Livres, pas sur « Ma semaine ».
    await expect(page.getByText(/Exercice 2027/).first()).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("heading", { name: "Compte de résultat" })).toBeVisible();

    await page.getByRole("button", { name: "Ma semaine" }).click();
    await expect(page).not.toHaveURL(/onglet=/);
  });

  test("Glossaire : la recherche « trésorerie » trouve des notions, et le sens des niveaux de confiance est écrit", async ({ page }) => {
    await page.goto(`${PARTIE_B}?onglet=livres&vue=glossaire`);
    const legende = page.getByRole("button", { name: /^D'où viennent les chiffres et les règles \?/ });
    await expect(legende).toBeVisible({ timeout: 15000 });
    // Le dépliant de la légende a une zone de toucher d'au moins 44 px.
    expect((await legende.boundingBox())!.height).toBeGreaterThanOrEqual(44);
    await legende.click();
    await expect(page.getByText(/Hypothèse du jeu/).first()).toBeVisible();
    await page.getByLabel("Rechercher une notion").fill("trésorerie");
    // Avant : 0 résultat. Maintenant : les notions qui parlent de trésorerie (BFR, CAF, fonds de roulement…), annoncées comme telles.
    await expect(page.getByText(/Besoin en fonds de roulement|BFR/).first()).toBeVisible();
    await expect(page.getByText("Aucune notion ne porte ce nom. Celles qui en parlent :")).toBeVisible();
    await expect(page.getByText("Aucune notion ne correspond à cette recherche.")).toHaveCount(0);
    // Singulier : « fond de roulement » trouve « Fonds de roulement », en tête.
    await page.getByLabel("Rechercher une notion").fill("fond de roulement");
    await expect(page.getByRole("button", { name: /^Fonds de roulement/ })).toBeVisible();
  });

  test("un tap sur un chiffre ouvre son explication dans une feuille, sans changer d'onglet ; le retour la referme", async ({ page }) => {
    await page.goto("/officine");
    await page.goto(PARTIE_B);
    // Badges et sources n'apparaissent que dans les feuilles.
    await expect(page.getByRole("button", { name: /^Ce que tu gagnes sur les ventes/ })).toBeVisible({ timeout: 15000 });
    await expect(page.getByText(/^(Source officielle|Source fiable|À recouper|Hypothèse du jeu)/)).toHaveCount(0);

    await page.getByRole("button", { name: /^Ce que tu gagnes sur les ventes/ }).click();
    const feuille = page.getByRole("dialog", { name: "Ce que tu gagnes sur les ventes" });
    await expect(feuille.getByText(/moyenne CGP 2024/).first()).toBeVisible();
    await feuille.getByRole("button", { name: "Règles, sources et fiabilité" }).click();
    await expect(feuille.getByText(/^Source fiable/).first()).toBeVisible();
    // Une notion voisine s'ouvre dans la même feuille.
    await feuille.getByRole("button", { name: "Marge dégressive lissée" }).click();
    await expect(page.getByRole("dialog", { name: "Marge dégressive lissée" })).toBeVisible();

    await page.goBack();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await expect(page).toHaveURL(new RegExp(`${PARTIE_B}$`));
    await expect(page.getByRole("button", { name: /^Ce que tu gagnes sur les ventes/ })).toBeFocused();
  });

  test("les trois chiffres clés vivent dans une seule carte, sans carte imbriquée (ni ombre ni fond propre)", async ({ page }) => {
    await page.goto(PARTIE_B);
    const ligne = page.getByRole("button", { name: /^Ce que tu as vendu/ });
    await expect(ligne).toBeVisible({ timeout: 15000 });
    const style = await ligne.evaluate((el) => ({ ombre: getComputedStyle(el).boxShadow, fond: getComputedStyle(el).backgroundColor }));
    expect(style.ombre).toBe("none");
    expect(style.fond).toBe("rgba(0, 0, 0, 0)");
  });

  for (const [ancienne, nouvelle, repere] of [
    ["reglages", /onglet=decider$/, "Tes choix"],
    ["fournisseurs", /onglet=decider$/, "Tes laboratoires"],
    ["compta", /onglet=livres$/, "Compte de résultat"],
    ["comprendre", /onglet=livres&vue=glossaire$/, "Glossaire"],
  ] as const) {
    test(`l'ancienne adresse ?onglet=${ancienne} mène au bon endroit`, async ({ page }) => {
      await page.goto(`${PARTIE_B}?onglet=${ancienne}`);
      await expect(page.getByRole("heading", { name: repere, exact: true })).toBeInViewport({ timeout: 15000 });
      await expect(page).toHaveURL(nouvelle);
    });
  }

  test("les curseurs de « Décider » ont une zone de toucher d'au moins 44 px et un texte lu avec son unité", async ({ page }) => {
    await page.goto(`${PARTIE_B}?onglet=decider`);
    const stock = page.getByRole("slider", { name: "Stock visé" });
    await expect(stock).toBeVisible({ timeout: 15000 });
    const boite = await stock.boundingBox();
    expect(boite?.height ?? 0).toBeGreaterThanOrEqual(44);
    await expect(stock).toHaveAttribute("aria-valuetext", /\d+ jours/);
    await expect(page.getByRole("slider", { name: "Prix de la vente libre" })).toHaveAttribute("aria-valuetext", /prix de référence/);
  });

  test("les noms accessibles des onglets commencent par le mot affiché", async ({ page }) => {
    await page.goto(PARTIE_B);
    for (const mot of ["Ma semaine", "Décider", "Livres"]) {
      await expect(page.getByRole("button", { name: new RegExp(`^${mot}`) })).toBeVisible();
    }
  });
});

test.describe("Labos", () => {
  test("avertit d'une promesse intenable, puis confirme l'accord enregistré", async ({ page }) => {
    await copierB(page);

    await page.getByRole("button", { name: "Décider" }).click();
    // La règle complète est repliée après les laboratoires.
    await page.getByRole("button", { name: /^Tenir sa promesse : la règle/ }).click({ timeout: 15000 });
    await expect(page.getByText(/La relation \(0 à 100\) mesure la confiance/)).toBeVisible();

    await page.getByRole("button", { name: /^Générika Santé/ }).click();
    const curseur = page.getByLabel("Part des génériques que tu promets en direct à Générika Santé");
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

test.describe("Ma semaine après une série de semaines", () => {
  test("+13 semaines : « Ma semaine » résume la période au lieu de ne montrer que la dernière semaine", async ({ page }) => {
    await copierB(page);

    await page.getByRole("button", { name: "+13 semaines" }).click();
    await expect(page.getByRole("heading", { name: "Pendant ces 13 semaines" })).toBeVisible({ timeout: 30000 });
    await expect(page.getByText("(trésorerie) :").first()).toBeVisible();
    // Évolution de la trésorerie « avant → après » (les alertes de la période ne s'affichent que s'il y en a : aucune de la semaine 41 à 53 sur B).
    await expect(page.getByText(/→/).first()).toBeVisible();
    await expect(page.getByRole("region", { name: /^Semaine du/ }).getByText(/écarts avec la semaine précédente/)).toBeVisible();
  });
});

test.describe("Compta par exercice", () => {
  test("lignes de l'EBE, période libellée, et exercice clos toujours lisible après le 31 décembre", async ({ page }) => {
    // Copie de la partie B (semaine 40), puis +13 semaines pour passer la clôture du 31/12/2027.
    await copierB(page);

    await page.getByRole("button", { name: /^Livres/ }).click();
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
    await page.goto(`${PARTIE_B}?onglet=livres`);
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
    await page.goto(`${PARTIE_B}?onglet=livres`);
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

test.describe("Lisibilité de « Ma semaine »", () => {
  /** Nombre de lignes occupées par chaque chiffre-clé de « Ma semaine ». */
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
      expect(lignes.length).toBe(3);
      expect(lignes.filter((l) => l.lignes > 1)).toEqual([]);
    });
  }

  test("partie jouée à 320 px : les trois chiffres clés, puis les autres une fois ouverts, tiennent sur une ligne", async ({ page }) => {
    await page.setViewportSize({ width: 320, height: 800 });
    await page.goto(PARTIE_B);
    await expect(page.getByText("(trésorerie) :").first()).toBeVisible({ timeout: 15000 });
    const lignes = await lignesDesChiffres(page);
    expect(lignes.length).toBe(3);
    expect(lignes.filter((l) => l.lignes > 1)).toEqual([]);
    await page.getByRole("button", { name: /^Les autres chiffres/ }).click();
    await expect(page.getByText("couverture du stock")).toBeVisible();
    const toutes = await lignesDesChiffres(page);
    expect(toutes.length).toBe(9);
    expect(toutes.filter((l) => l.lignes > 1)).toEqual([]);
  });

  test("les chiffres à toucher font au moins 44 px et leurs zones ne se recouvrent pas", async ({ page }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await page.goto(PARTIE_B);
    await page.getByRole("button", { name: /^Les autres chiffres/ }).click();
    const stock = (await page.getByRole("button", { name: /^Ton stock d'avance/ }).boundingBox())!;
    const service = (await page.getByRole("button", { name: /^Les demandes servies tout de suite/ }).boundingBox())!;
    expect(stock.height).toBeGreaterThanOrEqual(44);
    expect(service.height).toBeGreaterThanOrEqual(44);
    expect(stock.y + stock.height).toBeLessThanOrEqual(service.y + 0.5);
  });

  test("ventes, semaine ordinaire : une phrase dit le profil habituel, sans barres identiques à chaque semaine", async ({ page }) => {
    await page.goto(PARTIE_B);
    await page.getByRole("button", { name: /^Ventes de la semaine/ }).click();
    await expect(page.getByText(/^Semaine ordinaire : le chiffre d'affaires suit le profil habituel/)).toBeVisible({ timeout: 15000 });
    await expect(page.getByRole("list", { name: "Chiffre d'affaires par jour" })).toHaveCount(0);
  });

  test("+13 depuis la reprise : le résumé part de la situation de départ, et la chute de trésorerie de fin de mois est expliquée", async ({ page }) => {
    await page.goto(PARTIE_A);
    await expect(page.getByRole("heading", { name: "Ton officine à la reprise" })).toBeVisible({ timeout: 15000 });
    const depart = (await page.getByRole("button", { name: /^Ce que tu as en banque/ }).locator(".font-display").textContent())!.replace(/\s+/g, " ");
    await (await gerer(page, /^Créer une copie/)).getByRole("button", { name: "Créer la copie" }).click();
    await expect(page).toHaveURL(/\/officine\/(?!00000000-0000-4000-8000-0000000f0001)[0-9a-f-]{36}$/, { timeout: 10000 });

    await page.getByRole("button", { name: "+13 semaines" }).click();
    const resume = page.getByRole("region", { name: "Pendant ces 13 semaines" });
    await expect(resume).toBeVisible({ timeout: 30000 });
    // Avant : la carte ne donnait que les chiffres de la dernière semaine, sans point de départ.
    expect((await resume.textContent())!.replace(/\s+/g, " ")).toContain(`${depart} →`);
    await expect(resume.getByText(/situation de reprise/)).toBeVisible();
    await expect(resume.getByText(/semaine incomplète/)).toBeVisible(); // lundi de Pâques 2027
    // Semaine 13 (fin mars) : salaires et échéance du prêt font baisser la trésorerie, et l'écran dit pourquoi.
    const retenir = page.getByRole("region", { name: "Ce qui a changé" });
    await expect(retenir.getByText(/^Ta banque : [+−].*€ cette semaine\. D'où vient l'écart :$/)).toBeVisible();
    await expect(retenir.getByText("Mensualité d'emprunt")).toBeVisible();
    await expect(retenir.getByText("Rien à signaler cette semaine.")).toHaveCount(0);

    // Semaine du lundi de Pâques : elle s'écarte du profil habituel, les barres par jour apparaissent.
    await page.getByRole("button", { name: /^Ventes de la semaine/ }).click();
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

test.describe("Contraste de la partie B", () => {
  test("le terme exact, en petit sous un chiffre à toucher, a un contraste de texte d'au moins 4,5:1 (AA)", async ({ page }) => {
    await page.goto(PARTIE_B);
    const lien = page.getByText("(marge brute globale) :").first();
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
  test("un réglage suivi d'un changement d'onglet immédiat n'est ni oublié ni réécrit par le réglage suivant", async ({ page }) => {
    await copierB(page);
    await page.getByRole("button", { name: "Décider", exact: true }).click();
    await page.getByRole("slider", { name: "Stock visé" }).fill("90");
    // Moins de 500 ms plus tard : on change d'onglet, puis on revient.
    await page.getByRole("button", { name: /^Livres/ }).click();
    await page.getByRole("button", { name: "Décider", exact: true }).click();
    await expect(page.getByRole("slider", { name: "Stock visé" })).toHaveValue("90");

    // Le réglage suivant ne réécrit pas l'ancien stock en base.
    await page.getByRole("slider", { name: "Génériques achetés en direct" }).fill("0.35");
    await expect(page.getByRole("group", { name: "Génériques achetés en direct" }).getByRole("status")).toContainText("Enregistré", { timeout: 10000 });
    await page.reload();
    await page.getByRole("button", { name: "Décider", exact: true }).click();
    await expect(page.getByRole("slider", { name: "Stock visé" })).toHaveValue("90");
    await expect(page.getByRole("slider", { name: "Génériques achetés en direct" })).toHaveValue("0.35");
  });

  test("« Semaine jouée » n'est annoncé qu'une fois la nouvelle semaine affichée, et l'onglet reste dans l'adresse", async ({ page }) => {
    await copierB(page);
    await page.getByRole("button", { name: /^Livres/ }).click();
    await expect(page).toHaveURL(/[?&]onglet=livres/);
    await expect(page.getByText(/Exercice 2027/).first()).toBeVisible({ timeout: 15000 });

    await page.getByRole("button", { name: "+4 semaines" }).click();
    await page.getByRole("status").filter({ hasText: "4 semaines jouées." }).waitFor({ timeout: 30000 });
    // Lu sans attendre : au moment de l'annonce, l'en-tête montre déjà la nouvelle semaine.
    expect(await page.locator("header p").first().textContent()).toContain("semaine 44");

    // Régression : la revalidation de l'action serveur remettait l'adresse de la dernière navigation (sans l'onglet).
    await page.waitForTimeout(1000);
    await expect(page).toHaveURL(/[?&]onglet=livres/);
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

  test("le bouton de « Ma semaine » mène à « Décider », et le retour y ramène à la même hauteur, sans quitter la partie", async ({ page }) => {
    await page.goto("/officine");
    await page.goto(PARTIE_B);
    const agir = page.getByRole("region", { name: "Ce qui compte cette semaine" }).getByRole("button");
    await expect(agir).toBeVisible({ timeout: 15000 });
    const main = page.locator("main");
    await main.evaluate((m) => (m.scrollTop = 60));
    const y = await main.evaluate((m) => m.scrollTop);
    await agir.click();
    await expect(page.getByRole("heading", { name: "Tes choix" })).toBeInViewport();
    await expect(page).toHaveURL(/onglet=decider$/);
    await page.goBack();
    await expect(page).toHaveURL(new RegExp(`${PARTIE_B}$`));
    await expect(agir).toBeVisible();
    expect(Math.abs((await main.evaluate((m) => m.scrollTop)) - y)).toBeLessThan(5);
  });

  test("« Relever ma part d'achat direct » amène le curseur à l'écran, sous les onglets, avec le focus", async ({ page }) => {
    await page.goto(`${PARTIE_B}?onglet=decider`);
    await page.getByRole("button", { name: /^Biopharm Génériques/ }).click({ timeout: 15000 });
    await page.getByLabel("Part des génériques que tu promets en direct à Biopharm Génériques").fill("100");
    await page.getByRole("button", { name: "Relever ma part d'achat direct pour Biopharm Génériques" }).click();
    const curseur = page.getByRole("slider", { name: "Génériques achetés en direct" });
    await expect(curseur).toBeFocused();
    const titre = (await page.getByText("Génériques achetés en direct", { exact: true }).boundingBox())!;
    const onglets = (await page.getByRole("group", { name: "Sections de la partie" }).boundingBox())!;
    expect(titre.y).toBeGreaterThanOrEqual(onglets.y + onglets.height);
    await expect(curseur).toBeInViewport();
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
    await page.goto(`${PARTIE_B}?onglet=decider`);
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

    // La confirmation de suppression s'ouvre dans une feuille, au-dessus de la barre de jeu : son bouton se touche.
    await page.locator("main").evaluate((m) => (m.scrollTop = 0));
    const feuille = await gerer(page, /^Supprimer la partie/);
    await feuille.getByRole("button", { name: "Supprimer", exact: true }).click({ trial: true });
    await feuille.getByRole("button", { name: "Annuler" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
    await page.screenshot({ path: testInfo.outputPath("decider.png") });
    await page.goto(PARTIE_B);
    await expect(barre).toBeVisible({ timeout: 15000 });
    await page.screenshot({ path: testInfo.outputPath("ma-semaine.png") });
  });
});
