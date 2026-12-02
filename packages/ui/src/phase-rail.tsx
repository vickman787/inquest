import type { Phase } from "@inquest/contracts";

const ORDER: readonly Phase[] = [
  "opening",
  "evidence",
  "examination",
  "deliberation",
  "verdict",
];

const LABELS: Record<Phase, string> = {
  opening: "Opening",
  evidence: "Evidence",
  examination: "Examination",
  deliberation: "Deliberation",
  verdict: "Verdict",
};

export function PhaseRail({
  phase,
  hung,
}: {
  phase: Phase;
  hung: boolean;
}) {
  const current = ORDER.indexOf(phase);
  return (
    <nav aria-label="Phases">
      {ORDER.map((p, i) => {
        const done = i < current;
        const active = i === current && !hung;
        const last = i === ORDER.length - 1;
        const textClass = done
          ? "text-bone opacity-100"
          : active
            ? "text-seal opacity-100"
            : "text-ash opacity-55";
        return (
          <div
            key={p}
            className={`relative py-2.5 pl-4 font-mono text-[10.5px] uppercase tracking-[0.14em] ${textClass}`}
          >
            <span
              aria-hidden
              className={`absolute left-0 top-0 h-full w-px ${done || active ? "bg-seal" : "bg-rule"}`}
              style={
                active ? { boxShadow: "0 0 12px rgba(199,160,58,0.6)" } : undefined
              }
            />
            {hung && last ? (
              <span className="text-crimson opacity-100">Hung</span>
            ) : (
              LABELS[p]
            )}
            {active && (
              <span role="status" className="sr-only">{`Phase: ${LABELS[p]}`}</span>
            )}
          </div>
        );
      })}
    </nav>
  );
}
