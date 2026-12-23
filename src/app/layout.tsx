import type { Metadata, Viewport } from "next";
import { Sora, Inter } from "next/font/google";
import { SpeedInsights } from "@vercel/speed-insights/next";
import { ServiceWorkerRegister } from "@/components/ServiceWorkerRegister";
import { Suspense } from "react";
import { AppResumeRefresh } from "@/components/AppResumeRefresh";
import { THEME_COLOR_CLAIR, THEME_COLOR_SOMBRE, themeInitScript } from "@/lib/theme";
import "./globals.css";

const sora = Sora({
  variable: "--font-sora",
  weight: ["600", "700"],
  subsets: ["latin"],
});

const inter = Inter({
  variable: "--font-inter",
  weight: ["400", "500", "600", "700"],
  subsets: ["latin"],
});

export const metadata: Metadata = {
  // Chaque page donne son nom : onglet, historique et lecteur d'écran au changement d'écran.
  title: { default: "Kilio", template: "%s · Kilio" },
  description: "Liste de courses, recettes, suivi calorique et placard",
  manifest: "/manifest.json",
  // App personnelle : pas d'indexation.
  robots: { index: false, follow: false, nocache: true },
  appleWebApp: {
    capable: true,
    statusBarStyle: "default",
    title: "Kilio",
  },
};

export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  // Étend la page sous les encoches : la safe-area (env(safe-area-inset-*)) est utilisée dans le CSS.
  viewportFit: "cover",
  // Chrome Android : le clavier redimensionne la page (dvh compris) au lieu de
  // se superposer, donc les feuilles et formulaires restent entièrement visibles.
  // Sans effet sur iOS Safari, qui garde son comportement natif.
  interactiveWidget: "resizes-content",
  themeColor: [
    // Fond réel de l'app (T16) ; themeInitScript et basculerTheme alignent
    // ensuite ces balises sur le thème choisi dans l'app.
    { media: "(prefers-color-scheme: light)", color: THEME_COLOR_CLAIR },
    { media: "(prefers-color-scheme: dark)", color: THEME_COLOR_SOMBRE },
  ],
};

// Aucune lecture de requête ici (layout racine = coquille statique de toute
// l'app) : la classe `dark` est posée par themeInitScript avant le premier
// paint, à partir du cookie de thème (voir lib/theme.ts).
export default function RootLayout({ children }: LayoutProps<"/">) {
  return (
    <html
      lang="fr"
      suppressHydrationWarning
      className={`${sora.variable} ${inter.variable} h-full antialiased`}
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: themeInitScript }} />
      </head>
      <body className="h-full flex flex-col overflow-hidden bg-background text-ink font-sans">
        {children}
        <ServiceWorkerRegister />
        {/* usePathname() : inconnu au build sur les routes à paramètre. */}
        <Suspense fallback={null}>
          <AppResumeRefresh />
        </Suspense>
        <SpeedInsights />
      </body>
    </html>
  );
}
