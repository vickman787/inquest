import { NextResponse } from "next/server";
import type {
  Case,
  Exhibit,
  Turn,
  Verdict,
  Vote,
} from "@inquest/contracts";
import { DrizzleCaseRepository } from "@/db/repository";

const ROLE_LABEL: Record<string, string> = {
  advocate: "Advocate",
  challenger: "Challenger",
  jury: "Member",
  clerk: "Chair",
};

const OUTCOME_LABEL: Record<string, string> = {
  refund: "Refund",
  partial: "Partial refund",
  forfeit: "Forfeit",
  hire: "Hire",
  hold: "Hold",
  reject: "Reject",
};

function transcriptSection(turns: Turn[]): string {
  const byPhase = new Map<string, Turn[]>();
  for (const turn of turns) {
    const list = byPhase.get(turn.phase) ?? [];
    list.push(turn);
    byPhase.set(turn.phase, list);
  }
  const lines: string[] = ["## Transcript"];
  for (const [phase, list] of byPhase) {
    lines.push("", `### ${phase.charAt(0).toUpperCase()}${phase.slice(1)}`);
    for (const turn of list) {
      const label = turn.role === "jury" ? turn.agentName : ROLE_LABEL[turn.role] ?? turn.agentName;
      const citations =
        turn.citations.length > 0 ? ` [${turn.citations.join(", ")}]` : "";
      const discarded = turn.discarded ? " ⚠ uncited" : "";
      lines.push(`- **${label}** (${turn.agentName}): ${turn.text}${citations}${discarded}`);
    }
  }
  return lines.join("\n");
}

function verdictSection(verdict: Verdict): string {
  const lines: string[] = [
    "## Verdict",
    "",
    `- Status: ${verdict.status}`,
    `- Outcome: ${OUTCOME_LABEL[verdict.outcome] ?? verdict.outcome}`,
    `- Majority: ${verdict.majority}–${verdict.minority}`,
  ];
  if (verdict.signedBy) {
    lines.push(
      `- Signed by: ${verdict.signedBy} at ${verdict.signedAt ?? "unknown time"}`,
    );
  }
  if (verdict.recordHash) {
    lines.push(`- Record hash: ${verdict.recordHash}`);
  }
  if (verdict.findings.length > 0) {
    lines.push("", "### Findings");
    verdict.findings.forEach((finding, i) => {
      lines.push(
        `${i + 1}. ${finding.text} [${finding.citations.join(", ")}]`,
      );
    });
  }
  if (verdict.dissent) {
    lines.push(
      "",
      `### Dissent — Juror ${verdict.dissent.juror}`,
      "",
      verdict.dissent.text,
    );
  }
  return lines.join("\n");
}

function hungSection(votes: Vote[]): string {
  const lines: string[] = [
    "## Verdict",
    "",
    "Hung jury. No majority after deliberation. This case needs a human ruling.",
  ];
  if (votes.length > 0) {
    lines.push("", "### Votes");
    for (const vote of votes) {
      lines.push(
        `- Juror ${vote.juror}: ${OUTCOME_LABEL[vote.outcome] ?? vote.outcome} (confidence ${vote.confidence.toFixed(2)}) — ${vote.rationale}`,
      );
    }
  }
  return lines.join("\n");
}

function evidenceSection(exhibits: Exhibit[]): string {
  const lines: string[] = ["## Evidence appendix"];
  for (const exhibit of exhibits) {
    lines.push(
      "",
      `- **${exhibit.id} — ${exhibit.label}**`,
      `  - File: ${exhibit.filename} (${exhibit.mimeType}, ${exhibit.bytes} bytes)`,
      `  - SHA-256: ${exhibit.sha256}`,
      `  - Excerpt: ${exhibit.excerpt}`,
    );
  }
  return lines.join("\n");
}

export async function GET(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const format = new URL(request.url).searchParams.get("format");
  if (format !== "md") {
    return NextResponse.json(
      { error: "unsupported format; only format=md is available" },
      { status: 400 },
    );
  }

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
    return NextResponse.json({ error: "case not found" }, { status: 404 });
  }

  const markdown = [
    `# Inquest — ${caseRecord.id} · ${caseRecord.title}`,
    "",
    `Case type: ${caseRecord.type}`,
    `Claimant: ${caseRecord.claimantName} <${caseRecord.claimantEmail}>`,
    `Respondent: ${caseRecord.respondentName} <${caseRecord.respondentEmail}>`,
    `Filed: ${caseRecord.createdAt}`,
    `State: ${caseRecord.state}`,
    "",
    "## Claim",
    "",
    `**What was promised.** ${caseRecord.promise}`,
    "",
    `**What actually happened.** ${caseRecord.actual}`,
    "",
    transcriptSection(turns),
    "",
    verdict
      ? verdict.status === "hung"
        ? hungSection(votes)
        : verdictSection(verdict)
      : "## Verdict",
    "",
    evidenceSection(exhibits),
    "",
  ].join("\n");

  return new Response(markdown, {
    headers: {
      "content-type": "text/markdown; charset=utf-8",
      "content-disposition": `attachment; filename="${caseRecord.id}.md"`,
    },
  });
}
