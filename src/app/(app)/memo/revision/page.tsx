import { EcranMemo } from "../EcranMemo";
import { RevisionView } from "./RevisionView";

export default function RevisionPage() {
  return (
    <EcranMemo>
      <h1 className="sr-only">Révision</h1>
      <RevisionView />
    </EcranMemo>
  );
}
