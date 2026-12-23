import type { Metadata } from "next";
import { connection } from "next/server";
import { EditionEntrainement } from "../../EditionEntrainement";

export const metadata: Metadata = { title: "Modifier la séance" };

export default async function ModifierEntrainementPage({ params }: { params: Promise<{ id: string }> }) {
  await connection();
  const { id } = await params;
  return <EditionEntrainement id={id} />;
}
