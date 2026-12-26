import { EcranMemo } from "./EcranMemo";
import { MemoSkeleton } from "./EtatMemo";

export default function MemoLoading() {
  return (
    <EcranMemo>
      <h1 className="font-display text-[29px] leading-[1.1] font-bold tracking-[-0.03em]">Mémo</h1>
      <MemoSkeleton />
    </EcranMemo>
  );
}
