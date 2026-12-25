import { screenTitle } from "@/lib/ui";
import { SqueletteMissions } from "./missions/SqueletteMissions";

export default function OfficineLoading() {
  return (
    <div className="flex flex-col gap-4">
      <h1 className={screenTitle}>Officine</h1>
      <SqueletteMissions />
    </div>
  );
}
