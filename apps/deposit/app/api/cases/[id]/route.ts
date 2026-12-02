import { NextResponse } from "next/server";
import { CaseDetailSchema } from "@inquest/contracts";
import { DrizzleCaseRepository } from "@/db/repository";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const repo = new DrizzleCaseRepository();
  try {
    const caseRecord = await repo.getCase(id);
    const exhibits = await repo.getExhibits(id);
    const turns = await repo.getTurns(id);
    const votes = await repo.getVotes(id);
    const verdict = await repo.getVerdict(id);
    const detail = CaseDetailSchema.parse({
      case: caseRecord,
      exhibits,
      turns,
      votes,
      verdict,
    });
    return NextResponse.json(detail);
  } catch {
    return NextResponse.json({ error: "case not found" }, { status: 404 });
  }
}
