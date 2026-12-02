import type { CaseState } from "@inquest/contracts";

const VARIANTS: Record<CaseState, { label: string; className: string }> = {
  draft: { label: "Open", className: "border-rule text-ash" },
  running: {
    label: "Deliberating",
    className: "border-[rgba(199,160,58,0.45)] text-seal",
  },
  deliberating: {
    label: "Deliberating",
    className: "border-[rgba(199,160,58,0.45)] text-seal",
  },
  provisional: {
    label: "Awaiting signature",
    className: "border-[rgba(199,160,58,0.45)] text-seal",
  },
  sealed: { label: "Sealed", className: "border-rule text-bone" },
  hung: { label: "Hung jury", className: "border-[rgba(179,43,43,0.5)] text-crimson" },
};

export function StatusChip({
  state,
  outcome,
}: {
  state: CaseState;
  outcome?: string | null;
}) {
  const variant = VARIANTS[state];
  const label =
    state === "sealed" && outcome ? `Sealed · ${outcome}` : variant.label;
  return (
    <span
      className={`whitespace-nowrap border px-2.5 py-1.5 font-mono text-[10px] uppercase tracking-[0.14em] ${variant.className}`}
    >
      {label}
    </span>
  );
}
