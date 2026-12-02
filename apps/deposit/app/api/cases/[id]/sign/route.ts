import { NextResponse } from "next/server";
import { z } from "zod";
import { SealedCaseError } from "@inquest/engine";
import { DrizzleCaseRepository } from "@/db/repository";

const SignBodySchema = z.strictObject({
  name: z.string().min(1, "Type your full name.").max(120),
});

export async function POST(
  request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json(
      { error: "the request body must be JSON" },
      { status: 400 },
    );
  }
  const parsed = SignBodySchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json(
      { errors: { name: parsed.error.issues[0]?.message ?? "invalid name" } },
      { status: 400 },
    );
  }

  const repo = new DrizzleCaseRepository();
  let caseState: string;
  let verdictStatus: string | null;
  try {
    const caseRecord = await repo.getCase(id);
    caseState = caseRecord.state;
    const verdict = await repo.getVerdict(id);
    verdictStatus = verdict?.status ?? null;
  } catch {
    return NextResponse.json({ error: "case not found" }, { status: 404 });
  }

  if (caseState === "sealed" || verdictStatus === "sealed") {
    return NextResponse.json(
      { error: "this record is already sealed" },
      { status: 409 },
    );
  }
  if (caseState !== "provisional" || verdictStatus !== "provisional") {
    return NextResponse.json(
      {
        error: `case is ${caseState}; only a provisional verdict can be sealed`,
      },
      { status: 409 },
    );
  }

  try {
    const sealed = await repo.sealVerdict({
      caseId: id,
      name: parsed.data.name,
      signedAt: new Date().toISOString(),
    });
    return NextResponse.json(sealed);
  } catch (error) {
    if (error instanceof SealedCaseError) {
      return NextResponse.json(
        { error: "this record is already sealed" },
        { status: 409 },
      );
    }
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "sealing failed" },
      { status: 409 },
    );
  }
}
