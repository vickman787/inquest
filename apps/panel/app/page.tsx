import Link from "next/link";
import { CaseRow } from "@inquest/ui";
import { panelConfig } from "@/config/instantiation";
import { DrizzleCaseRepository } from "@/db/repository";

export const dynamic = "force-dynamic";

export default async function DocketPage() {
  const repo = new DrizzleCaseRepository();
  const items = await repo.listDocket(panelConfig.caseType);
  const awaiting = items.filter((item) => item.state === "provisional").length;

  return (
    <div className="relative z-[2] flex min-h-screen flex-col">
      <nav className="flex items-center justify-between border-b border-rule px-10 py-[22px]">
        <div className="flex items-center gap-3"><svg width="24" height="24" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="58" r="52" fill="none" stroke="#C7A03A" stroke-width="5"/><rect x="53" y="27" width="14" height="62" fill="#EDE7DA"/><rect x="40" y="27" width="40" height="13" fill="#EDE7DA"/><rect x="40" y="72" width="40" height="13" fill="#EDE7DA"/><circle cx="60" cy="106" r="7" fill="#B32B2B"/></svg><span className="font-serif text-[26px] tracking-[0.18em]">INQUEST</span></div>
        <div className="flex gap-6 font-mono text-[11px] tracking-[0.16em] text-ash">
          <span className="py-1.5 text-bone">Docket</span>
          <a href="/protocol" className="py-1.5 hover:text-bone">Protocol</a>
        </div>
      </nav>
      <main className="mx-auto w-full max-w-[1240px] flex-1 px-10 pb-20 pt-[52px]">
        <div className="mb-[18px] font-mono text-[11px] uppercase tracking-[0.2em] text-ash">
          The Docket
        </div>
        <div className="mb-[10px] flex flex-wrap items-end justify-between gap-6">
          <div>
            <h1 className="font-serif text-[56px] font-normal leading-none tracking-[-0.01em]">
              Cases awaiting judgment
            </h1>
            <p className="mb-[34px] mt-4 max-w-[56ch] text-[15px] leading-[1.8] text-ash">
              Four agents argue. A jury decides. A person seals it. Nothing in
              this record can be changed afterwards.
            </p>
          </div>
          <Link
            href="/file"
            className="mb-[34px] border border-seal bg-seal px-[22px] py-[14px] font-mono text-[11px] uppercase tracking-[0.16em] text-[#0B0B0C] transition-colors hover:bg-[#D8B24C]"
          >
            File a case
          </Link>
        </div>
        <div className="font-mono text-[12px] tracking-[0.1em] text-ash">
          {items.length} {items.length === 1 ? "case" : "cases"} · {awaiting}{" "}
          awaiting signature
        </div>
        {items.length === 0 ? (
          <div className="mt-[18px] border border-rule">
            <div className="flex items-center justify-between gap-6 px-6 py-[22px] text-[13px] text-ash">
              <span>No cases yet. Open the first one.</span>
              <Link
                href="/file"
                className="border border-seal px-4 py-2 font-mono text-[10px] uppercase tracking-[0.14em] text-seal transition-colors hover:bg-seal hover:text-[#0B0B0C]"
              >
                File a case
              </Link>
            </div>
          </div>
        ) : (
          <div className="mt-[18px] border border-rule">
            {items.map((item) => (
              <CaseRow
                key={item.id}
                item={item}
                partyLabels={{
                  claimant: "Candidate",
                  respondent: "Hiring manager",
                }}
              />
            ))}
          </div>
        )}
      </main>
    </div>
  );
}
