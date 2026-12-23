import type { Metadata } from "next";
import { screenTitle } from "@/lib/ui";
import { WishlistView } from "./WishlistView";

export const metadata: Metadata = { title: "Wishlist" };

// Shell serveur : le titre est statique (coquille instantanée) ; les articles
// sont chargés côté client via TanStack Query.
export default function WishlistPage() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={screenTitle}>Wishlist</h1>
      <WishlistView />
    </div>
  );
}
