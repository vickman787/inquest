export const metadata = { title: "Protocol — Inquest" };

const PRIMITIVES = [
  {
    n: "01",
    title: "Roles",
    body: "Advocate, challenger, jury, clerk. Each an independent agent with its own context.",
  },
  {
    n: "02",
    title: "Rounds",
    body: "Opening, evidence, examination, deliberation. Every claim must cite an exhibit.",
  },
  {
    n: "03",
    title: "Verdict",
    body: "Majority with dissent recorded. A hung jury escalates instead of guessing.",
  },
  {
    n: "04",
    title: "Signature",
    body: "A human seals it. Sealed records are immutable and exportable.",
  },
];

const MAPPING: { primitive: string; deposit: string; panel: string }[] = [
  {
    primitive: "Roles",
    deposit: "Claimant · Respondent · Jury · Clerk",
    panel: "Advocate · Challenger · Committee · Chair",
  },
  {
    primitive: "Exhibits",
    deposit: "Lease, photographs, invoices",
    panel: "CV, work sample, interview notes",
  },
  {
    primitive: "Outcomes",
    deposit: "Refund · Partial refund · Forfeit",
    panel: "Hire · Hold · Reject",
  },
  {
    primitive: "Signature",
    deposit: "Property manager",
    panel: "Hiring chair",
  },
];

export default function ProtocolPage() {
  return (
    <div className="relative z-[2] flex min-h-screen flex-col">
      <nav className="flex items-center justify-between border-b border-rule px-10 py-[22px]">
        <div className="flex items-center gap-3"><svg width="24" height="24" viewBox="0 0 120 120" aria-hidden="true"><circle cx="60" cy="58" r="52" fill="none" stroke="#C7A03A" stroke-width="5"/><rect x="53" y="27" width="14" height="62" fill="#EDE7DA"/><rect x="40" y="27" width="40" height="13" fill="#EDE7DA"/><rect x="40" y="72" width="40" height="13" fill="#EDE7DA"/><circle cx="60" cy="106" r="7" fill="#B32B2B"/></svg><span className="font-serif text-[26px] tracking-[0.18em]">INQUEST</span></div>
        <div className="flex gap-6 font-mono text-[11px] tracking-[0.16em] text-ash">
          <a href="/" className="py-1.5 hover:text-bone">
            Docket
          </a>
          <span aria-current="page" className="py-1.5 text-bone">
            Protocol
          </span>
        </div>
      </nav>

      <main className="mx-auto w-full max-w-[1240px] flex-1 px-10 pb-20 pt-[52px]">
        <div className="mb-[18px] font-mono text-[11px] uppercase tracking-[0.2em] text-ash">
          Skeleton Crew
        </div>
        <h1 className="mb-[10px] font-serif text-[56px] font-normal leading-none tracking-[-0.01em]">
          One engine, two courts
        </h1>
        <p className="mb-[34px] max-w-[56ch] text-[15px] leading-[1.8] text-ash">
          Inquest is a protocol, not an app. The same four moving parts produce
          a deposit tribunal and a hiring panel. Nothing in the engine knows
          what a lease or a CV is.
        </p>

        <div className="grid gap-px border border-rule bg-rule md:grid-cols-4">
          {PRIMITIVES.map((p) => (
            <div key={p.n} className="bg-cell p-6">
              <div className="mb-2.5 font-mono text-[10px] uppercase tracking-[0.16em] text-seal">
                {p.n}
              </div>
              <h4 className="mb-2 font-serif text-[22px] font-normal">
                {p.title}
              </h4>
              <p className="text-[12.5px] leading-[1.7] text-ash">{p.body}</p>
            </div>
          ))}
        </div>

        <table className="mt-8 w-full border-collapse text-[13px]">
          <thead>
            <tr>
              <th className="border-b border-rule py-3 text-left font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
                Primitive
              </th>
              <th className="border-b border-rule py-3 text-left font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
                Inquest Deposit
              </th>
              <th className="border-b border-rule py-3 text-left font-mono text-[10px] uppercase tracking-[0.16em] text-ash">
                Inquest Panel
              </th>
            </tr>
          </thead>
          <tbody>
            {MAPPING.map((row) => (
              <tr key={row.primitive}>
                <td className="border-b border-rule py-4 text-bone">
                  {row.primitive}
                </td>
                <td className="border-b border-rule py-4 text-ash">
                  {row.deposit}
                </td>
                <td className="border-b border-rule py-4 text-ash">
                  {row.panel}
                </td>
              </tr>
            ))}
          </tbody>
        </table>

        <p className="mt-8 max-w-[56ch] text-[13px] leading-[1.8] text-ash">
          The engine is domain-blind by construction: it validates citations,
          runs the five phases, tallies the jury, and hashes the record —
          role names, outcome sets, and prompts arrive as configuration from
          each application.
        </p>
      </main>
    </div>
  );
}
