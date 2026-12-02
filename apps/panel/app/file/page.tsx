import { IntakeForm } from "@/components/intake-form";
import { panelConfig } from "@/config/instantiation";

export const metadata = { title: "File a case — Inquest" };

export default function FilePage() {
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
        <div className="mb-[18px] font-mono text-[11px] uppercase tracking-[0.2em] text-ash">
          New case
        </div>
        <h1 className="mb-[10px] font-serif text-[56px] font-normal leading-none tracking-[-0.01em]">
          File a case
        </h1>
        <p className="mb-[40px] max-w-[56ch] text-[15px] leading-[1.8] text-ash">
          State the claim once. The tribunal will examine it from every side.
        </p>
        <div className="grid gap-10 lg:grid-cols-[1fr_320px]">
          <IntakeForm
            copy={{
              caseTypeLabel: "Panel decision",
              claimantLabel: "Candidate",
              respondentLabel: "Hiring manager",
              promisePlaceholder: "What the role requires",
              actualPlaceholder: "What the candidate's record shows",
            }}
          />
          <aside className="h-max border border-rule p-6">
            <h3 className="mb-[18px] font-mono text-[10px] uppercase tracking-[0.18em] text-ash">
              What happens next
            </h3>
            <ol>
              {[
                ["Opening", "Both parties state their case in one turn each."],
                ["Evidence", "Each claim must cite an attached exhibit."],
                ["Examination", "Agents cross-examine contradictory claims."],
                ["Deliberation", "The jury weighs findings in private."],
                ["Verdict", "You review and sign. Only then is it sealed."],
              ].map(([title, line], i) => (
                <li
                  key={title}
                  className="border-b border-rule py-3 text-[13px] leading-[1.6] text-ash last:border-b-0"
                >
                  <span className="mr-2.5 font-mono text-[10px] tracking-[0.1em] text-seal">
                    {String(i + 1).padStart(2, "0")}
                  </span>
                  <b className="mb-0.5 block font-medium text-bone">{title}</b>
                  {line}
                </li>
              ))}
            </ol>
            <p className="mt-4 text-[12px] leading-[1.6] text-ash">
              The tribunal sits as{" "}
              {panelConfig.roleLabels.advocate} vs{" "}
              {panelConfig.roleLabels.challenger}, with{" "}
              {panelConfig.jurorCount} independent jurors and a{" "}
              {panelConfig.roleLabels.clerk}.
            </p>
          </aside>
        </div>
      </main>
    </div>
  );
}
