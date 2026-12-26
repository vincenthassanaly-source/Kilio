import { EcranMemo } from "./EcranMemo";
import { MemoView } from "./MemoView";

// Shell serveur : le titre est statique ; les fiches sont chargées côté client.
export default function MemoPage() {
  return (
    <EcranMemo>
      <h1 className="font-display text-[29px] leading-[1.1] font-bold tracking-[-0.03em]">Mémo</h1>
      <MemoView />
    </EcranMemo>
  );
}
