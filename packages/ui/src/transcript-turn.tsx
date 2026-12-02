"use client";

import { useEffect, useState } from "react";
import type { Exhibit, Turn } from "@inquest/contracts";
import { EvidenceChip } from "./evidence-chip.tsx";

export function TranscriptTurn({
  turn,
  exhibits,
  animate,
}: {
  turn: Pick<Turn, "role" | "agentName" | "text" | "citations" | "discarded">;
  exhibits: Map<string, Exhibit>;
  animate: boolean;
}) {
  const total = turn.text.length;
  const [shown, setShown] = useState(animate ? 0 : total);

  useEffect(() => {
    if (!animate) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      setShown(total);
      return;
    }
    const charsPerTick = Math.max(1, Math.ceil((total * 18) / 600));
    let cursor = 0;
    const timer = setInterval(() => {
      cursor += charsPerTick;
      if (cursor >= total) {
        setShown(total);
        clearInterval(timer);
      } else {
        setShown(cursor);
      }
    }, 18);
    return () => clearInterval(timer);
  }, [animate, total]);

  const procedural = turn.role === "clerk" && turn.citations.length === 0;

  return (
    <div className="mb-5">
      <div className="mb-1.5 font-mono text-[10px] uppercase tracking-[0.14em] text-ash">
        {turn.agentName}
      </div>
      {procedural ? (
        <p className="font-mono text-[11px] uppercase tracking-[0.08em] text-ash">
          {turn.text.slice(0, shown)}
        </p>
      ) : (
        <p className="text-[15px] leading-[1.75] text-bone">
          {turn.text.slice(0, shown)}
          {shown >= total && (
            <>
              {turn.citations.map((id) => {
                const exhibit = exhibits.get(id);
                return exhibit ? (
                  <EvidenceChip key={id} exhibit={exhibit} />
                ) : (
                  <span
                    key={id}
                    className="ml-1 font-mono text-[11px] text-ash"
                  >
                    [{id}]
                  </span>
                );
              })}
              {turn.discarded && (
                <span className="ml-2 font-mono text-[10px] uppercase tracking-[0.14em] text-crimson">
                  ⚠ uncited
                </span>
              )}
            </>
          )}
        </p>
      )}
    </div>
  );
}
