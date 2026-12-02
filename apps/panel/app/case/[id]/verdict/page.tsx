import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import type {
  Case,
  Exhibit,
  Turn,
  Verdict,
  Vote,
} from "@inquest/contracts";
import { FindingItem, SignatureField, VerdictSeal } from "@inquest/ui";
import { DrizzleCaseRepository } from "@/db/repository";

export const dynamic = "force-dynamic";

const OUTCOME_LABEL: Record<string, string> = {
  refund: "Refund",
  partial: "Partial refund",
  forfeit: "Forfeit",
  hire: "Hire",
  hold: "Hold",
  reject: "Reject",
};

export default async function VerdictPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const repo = new DrizzleCaseRepository();

  let caseRecord: Case;
  let exhibits: Exhibit[];
  let turns: Turn[];
  let votes: Vote[];
  let verdict: Verdict | null;
  try {
    caseRecord = await repo.getCase(id);
    exhibits = await repo.getExhibits(id);
    turns = await repo.getTurns(id);
    votes = await repo.getVotes(id);
    verdict = await repo.getVerdict(id);
  } catch {
    notFound();
  }

  if (
    caseRecord.state === "draft" ||
    caseRecord.state === "running" ||
    caseRecord.state === "deliberating"
  ) {
    redirect(`/case/${id}`);
  }

  const exhibitsById = new Map(exhibits.map((e) => [e.id, e]));
  const sealed = caseRecord.state === "sealed";
  const hung = caseRecord.state === "hung";
  const outcomeLabel = verdict ? OUTCOME_LABEL[verdict.outcome] ?? verdict.outcome : "";
  const exportHref = `/api/cases/${id}/export?format=md`;

  return (
    <div className="relative z-[2] flex min-h-screen flex-col">
      <nav className="flex items-center justify-between border-b border-rule px-10 py-[22px]">
        <div className="flex items-center gap-3"><svg width="24" height="24" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="58" r="52" fill="none" stroke="#C7A03A" stroke-width="5"/><rect x="53" y="27" width="14" height="62" fill="#EDE7DA"/><rect x="40" y="27" width="40" height="13" fill="#EDE7DA"/><rect x="40" y="72" width="40" height="13" fill="#EDE7DA"/><circle cx="60" cy="106" r="7" fill="#B32B2B"/></svg><span className="font-serif text-[26px] tracking-[0.18em]">INQUEST</span></div>
        <div className="flex gap-6 font-mono text-[11px] tracking-[0.16em] text-ash">
          <a href="/" className="py-1.5 hover:text-bone">
            Docket
          </a>
          <a href="/protocol" className="py-1.5 hover:text-bone">
            Protocol
          </a>
        </div>
      </nav>

      <main className="mx-auto w-full max-w-[1240px] flex-1 px-10 pb-20 pt-[52px]">
        <div className="mb-[18px] font-mono text-[11px] uppercase tracking-[0.2em] text-ash">
          {caseRecord.id} ·{" "}
          {hung ? "Hung jury" : sealed ? "Sealed" : "Sealed pending signature"}
        </div>

        {hung ? (
          <div className="border border-[rgba(179,43,43,0.5)] p-6">
            <VerdictSeal text="HUNG JURY" />
            <p className="mt-6 max-w-[56ch] text-[15px] leading-[1.8] text-bone">
              No majority after deliberation. This case needs a human ruling.
            </p>
            {votes.length > 0 && (
              <div className="mt-8 border border-rule">
                {votes.map((vote) => (
                  <div
                    key={vote.id}
                    className="grid grid-cols-[90px_140px_1fr] gap-4 border-b border-rule px-5 py-3.5 text-[13px] last:border-b-0"
                  >
                    <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-ash">
                      Juror {vote.juror}
                    </span>
                    <span className="font-mono text-[11px] uppercase tracking-[0.12em] text-bone">
                      {OUTCOME_LABEL[vote.outcome] ?? vote.outcome}
                    </span>
                    <span className="leading-[1.6] text-ash">
                      {vote.rationale}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        ) : (
          verdict && (
            <div className="relative border border-rule bg-cell px-6 py-12 md:px-12">
              <VerdictSeal text="SEALED" />
              <div className="mt-6 font-serif text-[44px] font-normal leading-[1.05]">
                {outcomeLabel}
              </div>
              <div className="mt-2 font-mono text-[11px] uppercase tracking-[0.18em] text-ash">
                {verdict.majority}–{verdict.minority} majority ·{" "}
                {sealed ? "record sealed" : "awaiting signature"}
              </div>

              <div className="mt-[38px]">
                <h4 className="mb-4 font-mono text-[10px] uppercase tracking-[0.18em] text-ash">
                  Findings
                </h4>
                {verdict.findings.map((finding, i) => (
                  <FindingItem
                    key={`${i}-${finding.text.slice(0, 24)}`}
                    finding={finding}
                    number={i + 1}
                    exhibits={exhibitsById}
                  />
                ))}
              </div>

              {verdict.dissent && (
                <div className="mt-8 border-l-2 border-crimson pl-4 text-[13.5px] leading-[1.8] text-ash">
                  <b className="mb-2 block font-mono text-[10px] uppercase tracking-[0.16em] text-crimson">
                    Dissent — Juror {verdict.dissent.juror}
                  </b>
                  {verdict.dissent.text}
                </div>
              )}

              {sealed ? (
                <>
                  <div className="mt-11 flex flex-wrap items-end gap-3.5">
                    <div className="min-w-[240px] flex-1">
                      <label className="mb-2.5 block font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
                        Signed by
                      </label>
                      <div className="w-full border border-rule bg-cell2 px-4 py-3.5 text-[15px] text-bone">
                        {verdict.signedBy}
                      </div>
                    </div>
                    <span className="border border-rule px-[22px] py-[14px] font-mono text-[11px] uppercase tracking-[0.16em] text-ash">
                      Sealed
                    </span>
                  </div>
                  <p className="mt-[18px] font-mono text-[11px] uppercase tracking-[0.14em] text-seal">
                    Sealed. This record can no longer be changed.
                  </p>
                  <p className="mt-2 font-mono text-[11px] uppercase tracking-[0.14em] text-ash">
                    record hash {verdict.recordHash?.slice(0, 4)}…
                    {verdict.recordHash?.slice(-4)} · signed at{" "}
                    {verdict.signedAt?.slice(0, 10)}
                  </p>
                </>
              ) : (
                <SignatureField caseId={caseRecord.id} />
              )}

              <div className="mt-8">
                <a
                  href={exportHref}
                  className="font-mono text-[10px] uppercase tracking-[0.14em] text-ash underline decoration-dotted hover:text-bone"
                >
                  Export markdown
                </a>
              </div>
            </div>
          )
        )}

        {hung && (
          <div className="mt-8">
            <a
              href={exportHref}
              className="font-mono text-[10px] uppercase tracking-[0.14em] text-ash underline decoration-dotted hover:text-bone"
            >
              Export markdown
            </a>
          </div>
        )}

        <div className="mt-10">
          <Link
            href={`/case/${caseRecord.id}`}
            className="font-mono text-[10px] uppercase tracking-[0.14em] text-ash hover:text-bone"
          >
            ← Back to the transcript ({turns.length} turns)
          </Link>
        </div>
      </main>
    </div>
  );
}
