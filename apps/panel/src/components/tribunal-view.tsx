"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type {
  Case,
  Exhibit,
  Phase,
  Role,
  Turn,
  Verdict,
  Vote,
} from "@inquest/contracts";
import {
  AgentCard,
  JumpToLivePill,
  PhaseRail,
  StatusChip,
  TranscriptTurn,
} from "@inquest/ui";

type AgentStatus = "idle" | "speaking" | "failed";

interface Snapshot {
  case: Case;
  exhibits: Exhibit[];
  turns: Turn[];
  votes: Vote[];
  verdict: Verdict | null;
}

interface LiveTurn {
  role: Role;
  agentName: string;
  text: string;
  citations: string[];
  discarded: boolean;
}

const TYPE_LABEL: Record<string, string> = {
  deposit: "Deposit",
  panel: "Panel",
};

export function TribunalView({
  snapshot,
  roleLabels,
  jurorCount,
}: {
  snapshot: Snapshot;
  roleLabels: { advocate: string; challenger: string; jury: string; clerk: string };
  jurorCount: number;
}) {
  const caseRecord = snapshot.case;
  const [liveTurns, setLiveTurns] = useState<LiveTurn[]>([]);
  const [phase, setPhase] = useState<Phase | null>(null);
  const [verdictEvent, setVerdictEvent] = useState<{
    outcome: string;
    majority: number;
    minority: number;
    status: "provisional" | "hung";
  } | null>(null);
  const [finished, setFinished] = useState(false);
  const [running, setRunning] = useState(
    caseRecord.state === "running" || caseRecord.state === "deliberating",
  );
  const [beginning, setBeginning] = useState(false);
  const [agents, setAgents] = useState<Record<Role, AgentStatus>>({
    advocate: "idle",
    challenger: "idle",
    jury: "idle",
    clerk: "idle",
  });

  const transcriptRef = useRef<HTMLDivElement>(null);
  const followingRef = useRef(true);
  const [following, setFollowing] = useState(true);

  const exhibitById = useMemo(
    () => new Map(snapshot.exhibits.map((e) => [e.id, e])),
    [snapshot.exhibits],
  );

  const hung = caseRecord.state === "hung" || verdictEvent?.status === "hung";
  const verdict =
    finished && !verdictEvent ? snapshot.verdict : (verdictEvent ?? null);

  useEffect(() => {
    if (caseRecord.state === "running" || caseRecord.state === "deliberating") {
      openStream();
    }
    if (
      caseRecord.state === "provisional" ||
      caseRecord.state === "hung" ||
      caseRecord.state === "sealed"
    ) {
      setPhase("verdict");
    }
    if (caseRecord.state === "hung") setFinished(true);
    if (caseRecord.state === "provisional" || caseRecord.state === "sealed") {
      setFinished(true);
    }
  }, [caseRecord.state]);

  const scrollToLive = useCallback(() => {
    const box = transcriptRef.current;
    if (!box) return;
    followingRef.current = true;
    setFollowing(true);
    box.scrollTo({ top: box.scrollHeight, behavior: "smooth" });
  }, []);

  const openStream = useCallback(() => {
    const source = new EventSource(`/api/cases/${caseRecord.id}/stream`);
    source.addEventListener("phase", (event) => {
      const data = JSON.parse((event as MessageEvent).data) as { phase: Phase };
      setPhase(data.phase);
    });
    source.addEventListener("turn", (event) => {
      const data = JSON.parse((event as MessageEvent).data) as LiveTurn;
      setLiveTurns((prev) => [...prev, data]);
      setAgents((prev) => ({ ...prev, [data.role]: "idle" }));
      if (followingRef.current) {
        requestAnimationFrame(() => {
          const box = transcriptRef.current;
          if (box) box.scrollTop = box.scrollHeight;
        });
      }
    });
    source.addEventListener("error", (event) => {
      const raw = (event as MessageEvent).data;
      if (typeof raw !== "string") return;
      const data = JSON.parse(raw) as {
        scope: string;
        message: string;
      };
      if (data.scope === "advocate" || data.scope === "challenger" || data.scope === "jury" || data.scope === "clerk") {
        setAgents((prev) => ({ ...prev, [data.scope]: "failed" }));
      }
    });
    source.addEventListener("verdict", (event) => {
      const data = JSON.parse((event as MessageEvent).data) as {
        outcome: string;
        majority: number;
        minority: number;
        status: "provisional" | "hung";
      };
      setVerdictEvent(data);
      setAgents({ advocate: "idle", challenger: "idle", jury: "idle", clerk: "idle" });
    });
    source.addEventListener("done", () => {
      source.close();
      setFinished(true);
      setRunning(false);
    });
  }, [caseRecord.id]);

  const begin = async () => {
    if (beginning) return;
    setBeginning(true);
    setRunning(true);
    openStream();
    try {
      const response = await fetch(`/api/cases/${caseRecord.id}/run`, {
        method: "POST",
      });
      if (!response.ok) {
        setAgents({ advocate: "failed", challenger: "failed", jury: "failed", clerk: "failed" });
      }
    } catch {
      setAgents({ advocate: "failed", challenger: "failed", jury: "failed", clerk: "failed" });
    } finally {
      setBeginning(false);
    }
  };

  const totalTurns = snapshot.turns.length + liveTurns.length;

  return (
    <div className="relative z-[2] flex min-h-screen flex-col">
      <nav className="flex items-center justify-between border-b border-rule px-10 py-[22px]">
        <div className="flex items-center gap-3"><svg width="24" height="24" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="58" r="52" fill="none" stroke="#C7A03A" stroke-width="5"/><rect x="53" y="27" width="14" height="62" fill="#EDE7DA"/><rect x="40" y="27" width="40" height="13" fill="#EDE7DA"/><rect x="40" y="72" width="40" height="13" fill="#EDE7DA"/><circle cx="60" cy="106" r="7" fill="#B32B2B"/></svg><span className="font-serif text-[26px] tracking-[0.18em]">INQUEST</span></div>
        <div className="flex gap-6 font-mono text-[11px] tracking-[0.16em] text-ash">
          <a href="/" className="py-1.5 hover:text-bone">
            Docket
          </a>
          <a href="/protocol" className="py-1.5 hover:text-bone">Protocol</a>
        </div>
      </nav>

      <main className="mx-auto w-full max-w-[1240px] flex-1 px-10 pb-20 pt-[52px]">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-5 border-b border-rule pb-4">
          <div className="font-mono text-[11px] uppercase tracking-[0.14em] text-ash">
            {caseRecord.id} · {TYPE_LABEL[caseRecord.type]} · {caseRecord.title}
          </div>
          <div className="flex items-center gap-3">
            {phase && (
              <b className="font-mono text-[11px] uppercase tracking-[0.14em] text-bone">
                {hung ? "Hung" : phase}
              </b>
            )}
            <StatusChip state={caseRecord.state} outcome={snapshot.verdict?.outcome ?? null} />
          </div>
        </div>

        <div className="grid border border-rule md:grid-cols-[200px_1fr_248px]">
          <div className="border-b border-rule p-5 md:border-b-0 md:border-r">
            <h4 className="mb-[18px] font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
              Phases
            </h4>
            <PhaseRail phase={phase ?? "opening"} hung={hung} />
            <div className="mt-7 border-t border-rule pt-4">
              <div className="font-mono text-[10px] uppercase leading-[1.8] tracking-[0.14em] text-ash">
                {hung
                  ? "No majority after deliberation. This case needs a human ruling."
                  : verdict?.status === "provisional"
                    ? "The tribunal has ruled. Only a person can seal it."
                    : caseRecord.state === "sealed"
                      ? "Sealed. This record can no longer be changed."
                      : "Awaiting the tribunal"}
              </div>
              {(verdict?.status === "provisional" ||
                caseRecord.state === "provisional") && (
                <a
                  href={`/case/${caseRecord.id}/verdict`}
                  className="mt-3.5 block border border-seal bg-seal px-4 py-2.5 text-center font-mono text-[10px] uppercase tracking-[0.14em] text-[#0B0B0C] transition-colors hover:bg-[#D8B24C]"
                >
                  Review verdict
                </a>
              )}
            </div>
          </div>

          <div className="relative min-h-[420px] p-5 md:p-6">
            <div
              ref={transcriptRef}
              role="log"
              aria-live="polite"
              onPointerEnter={() => {
                followingRef.current = false;
                setFollowing(false);
              }}
              onPointerLeave={() => {
                followingRef.current = true;
                setFollowing(true);
                const box = transcriptRef.current;
                if (box) box.scrollTop = box.scrollHeight;
              }}
              onScroll={(event) => {
                const box = event.currentTarget;
                const atBottom =
                  box.scrollHeight - box.scrollTop - box.clientHeight < 40;
                followingRef.current = atBottom;
                setFollowing(atBottom);
              }}
              className="max-h-[560px] overflow-y-auto"
            >
              {snapshot.turns.map((turn) => (
                <TranscriptTurn
                  key={turn.id}
                  turn={turn}
                  exhibits={exhibitById}
                  animate={false}
                />
              ))}
              {liveTurns.map((turn, i) => (
                <TranscriptTurn
                  key={`live-${i}`}
                  turn={turn}
                  exhibits={exhibitById}
                  animate={true}
                />
              ))}
              {!running && !finished && caseRecord.state === "draft" && (
                <div className="py-16 text-center">
                  <p className="mb-6 text-[15px] text-ash">
                    The case is filed. The tribunal has not convened.
                  </p>
                  <button
                    type="button"
                    onClick={begin}
                    disabled={beginning}
                    className="border border-seal bg-seal px-[22px] py-[14px] font-mono text-[11px] uppercase tracking-[0.16em] text-[#0B0B0C] transition-colors hover:bg-[#D8B24C] disabled:opacity-50"
                  >
                    {beginning ? "Convening…" : "Begin tribunal"}
                  </button>
                </div>
              )}
              {running && liveTurns.length === 0 && snapshot.turns.length === 0 && (
                <p className="py-16 text-center font-mono text-[11px] uppercase tracking-[0.14em] text-ash">
                  The agents are being sworn in…
                </p>
              )}
              {finished && hung && (
                <p className="mt-6 border border-[rgba(179,43,43,0.5)] p-4 font-mono text-[11px] uppercase leading-[1.8] tracking-[0.14em] text-crimson">
                  Hung jury. No majority after deliberation. This case needs a
                  human ruling.
                </p>
              )}
              {finished && verdict?.status === "provisional" && (
                <p className="mt-6 border border-[rgba(199,160,58,0.45)] p-4 font-mono text-[11px] uppercase leading-[1.8] tracking-[0.14em] text-seal">
                  The tribunal has ruled. Only a person can seal it.
                </p>
              )}
            </div>
            <JumpToLivePill visible={!following && running} onClick={scrollToLive} />
          </div>

          <div className="border-t border-rule p-5 md:border-l md:border-t-0">
            <h4 className="mb-[18px] font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
              Agents
            </h4>
            <AgentCard name={roleLabels.advocate} status={agents.advocate} />
            <AgentCard name={roleLabels.challenger} status={agents.challenger} />
            <AgentCard name={roleLabels.jury} status={agents.jury} />
            <AgentCard name={roleLabels.clerk} status={agents.clerk} />
            <div className="mt-[18px] font-mono text-[10px] uppercase tracking-[0.12em] text-ash">
              {totalTurns} turns · {jurorCount} jurors
            </div>
          </div>
        </div>
      </main>
    </div>
  );
}
