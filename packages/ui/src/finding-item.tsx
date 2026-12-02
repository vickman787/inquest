import type { Exhibit, Finding } from "@inquest/contracts";
import { EvidenceChip } from "./evidence-chip.tsx";

export function FindingItem({
  finding,
  number,
  exhibits,
}: {
  finding: Finding;
  number: number;
  exhibits: Map<string, Exhibit>;
}) {
  return (
    <div className="flex gap-3.5 border-b border-rule py-3.5 text-[14.5px] leading-[1.7] text-bone">
      <span className="pt-0.5 font-mono text-[11px] text-seal">
        {String(number).padStart(2, "0")}
      </span>
      <div>
        {finding.text}
        {finding.citations.map((id) => {
          const exhibit = exhibits.get(id);
          return exhibit ? <EvidenceChip key={id} exhibit={exhibit} /> : null;
        })}
      </div>
    </div>
  );
}
