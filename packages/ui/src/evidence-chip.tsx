"use client";

import type { Exhibit } from "@inquest/contracts";
import { EvidencePopover } from "./evidence-popover.tsx";

export function EvidenceChip({ exhibit }: { exhibit: Exhibit }) {
  return (
    <EvidencePopover exhibit={exhibit}>
      <span className="ml-1">[{exhibit.id}]</span>
    </EvidencePopover>
  );
}
