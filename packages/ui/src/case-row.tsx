import Link from "next/link";
import type { CaseListItem } from "@inquest/contracts";
import { StatusChip } from "./status-chip.tsx";

const TYPE_LABEL: Record<CaseListItem["type"], string> = {
  deposit: "Deposit",
  panel: "Panel",
};

export function CaseRow({
  item,
  partyLabels,
}: {
  item: CaseListItem;
  partyLabels?: { claimant: string; respondent: string };
}) {
  const labels = partyLabels ?? {
    claimant: "Claimant",
    respondent: "Respondent",
  };
  const href =
    item.state === "sealed" || item.state === "hung"
      ? `/case/${item.id}/verdict`
      : `/case/${item.id}`;
  return (
    <Link
      href={href}
      className="grid grid-cols-[1fr_auto] items-center gap-x-6 gap-y-2 border-b border-rule px-6 py-[22px] transition-colors last:border-b-0 hover:bg-cell"
    >
      <div className="font-mono text-[12px] tracking-[0.12em] text-bone">
        {item.id}{" "}
        <span className="text-ash">
          · {TYPE_LABEL[item.type]} · {item.title}
        </span>
      </div>
      <StatusChip state={item.state} outcome={item.outcome} />
      <div className="col-start-1 text-[13px] text-ash">
        {labels.claimant} {item.claimantName} · {labels.respondent}{" "}
        {item.respondentName}
      </div>
    </Link>
  );
}
