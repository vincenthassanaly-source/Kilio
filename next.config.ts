import type { NextConfig } from "next";

// Rig instant() (voir instant-nav.rig.md) : ces deux variables ne sont
// posées que par la commande de build du rig local, jamais sur Vercel.
// E2E_SUPABASE_URL pointe vers le faux Supabase de e2e/mock-supabase.mjs
// (le sandbox cloud bloque l'accès sortant à Supabase) ; EXPOSE_TESTING_API
// compile l'API de test utilisée par instant() de @next/playwright.
const e2eSupabaseUrl = process.env.E2E_SUPABASE_URL;
const exposeTestingApi = process.env.EXPOSE_TESTING_API === "1";

const supabaseUrl = e2eSupabaseUrl ?? "https://vsmtkopkqasrdnjceegp.supabase.co";

const nextConfig: NextConfig = {
  cacheComponents: true,
  // Chaque <Link> précharge la coquille partagée de sa route (App Shell) ;
  // <Link prefetch={true}> résout en plus le contenu propre à son URL.
  // Voir reports/2026-09-24-partial-prefetching-coquilles-journal-budget.md.
  partialPrefetching: true,
  // Le module « Vider ma tête » s'appelle désormais « Journal » : les anciens
  // liens (rappels déjà envoyés, raccourcis) redirigent en permanence.
  async redirects() {
    return [
      { source: "/vider-ma-tete", destination: "/journal", permanent: true },
      { source: "/vider-ma-tete/:path*", destination: "/journal/:path*", permanent: true },
      // Module Scanner retiré : ses pages s'enregistraient dans Documents.
      { source: "/scanner", destination: "/documents", permanent: true },
      { source: "/scanner/:path*", destination: "/documents", permanent: true },
    ];
  },
  // En-têtes de durcissement (audit 2026-11-07) : aucun n'altère le rendu.
  // CSP limitée aux directives sans effet sur les scripts et les styles : la
  // politique complète (nonces) est à arbitrer, voir
  // reports/2026-12-24-securite-accessibilite.md.
  async headers() {
    return [
      {
        source: "/(.*)",
        headers: [
          { key: "X-Content-Type-Options", value: "nosniff" },
          { key: "X-Frame-Options", value: "SAMEORIGIN" },
          {
            key: "Content-Security-Policy",
            value: "base-uri 'self'; object-src 'none'; form-action 'self'; frame-ancestors 'self'",
          },
          { key: "Cross-Origin-Opener-Policy", value: "same-origin-allow-popups" },
          { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
          // Caméra (scanner, photos) réservée à l'app ; le reste est coupé.
          { key: "Permissions-Policy", value: "camera=(self), microphone=(), geolocation=(), payment=(), usb=()" },
          // App privée : jamais indexée (voir aussi src/app/robots.ts).
          { key: "X-Robots-Tag", value: "noindex, nofollow, noarchive" },
        ],
      },
      {
        // Le navigateur doit toujours revalider le service worker pour que les
        // mises à jour (CACHE_NAME) se propagent sans délai.
        source: "/sw.js",
        headers: [
          { key: "Cache-Control", value: "no-cache, no-store, must-revalidate" },
          { key: "Content-Type", value: "application/javascript; charset=utf-8" },
        ],
      },
    ];
  },
  env: {
    NEXT_PUBLIC_SUPABASE_URL: supabaseUrl,
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "vsmtkopkqasrdnjceegp.supabase.co",
        pathname: "/storage/v1/object/public/**",
      },
    ],
  },
  experimental: {
    exposeTestingApiInProductionBuild: exposeTestingApi,
    serverActions: {
      // Défaut Next.js : 1 Mo, largement dépassé par une photo prise
      // directement avec l'appareil d'un téléphone (souvent 2-5 Mo), ce qui
      // rejette la requête HTTP (413) avant même l'exécution de
      // createTache/uploadTacheImages. 4 Mo laisse de la marge sous la
      // limite dure de Vercel pour les Serverless Functions (4.5 Mo, non
      // configurable) une fois l'overhead multipart pris en compte.
      bodySizeLimit: "4mb",
    },
  },
};

export default nextConfig;
