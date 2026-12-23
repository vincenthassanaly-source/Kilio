import type { Metadata } from "next";
import { RevisionView } from "./RevisionView";

export const metadata: Metadata = { title: "Révision" };

export default function RevisionPage() {
  return <RevisionView />;
}
