import { NextResponse } from "next/server";
import { runTribunal } from "@inquest/engine";
import { depositConfig } from "@/config/instantiation";
import { DrizzleCaseRepository } from "@/db/repository";
import { createModelClient } from "@/lib/model";
import { runManager } from "@/server/run-manager";

export async function POST(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const { id } = await context.params;
  const repo = new DrizzleCaseRepository();

  let caseState: string;
  try {
    const caseRecord = await repo.getCase(id);
    caseState = caseRecord.state;
  } catch {
    return NextResponse.json({ error: "case not found" }, { status: 404 });
  }

  if (caseState !== "draft") {
    return NextResponse.json(
      { error: `case is ${caseState}; only a draft case can be run` },
      { status: 409 },
    );
  }

  try {
    runManager.begin(id);
  } catch {
    return NextResponse.json(
      { error: "a tribunal run is already active for this case" },
      { status: 409 },
    );
  }

  const baseUrl = process.env.LLM_BASE_URL;
  const apiKey = process.env.LLM_API_KEY;
  const model = process.env.LLM_MODEL;
  if (!baseUrl || !apiKey || !model) {
    return NextResponse.json(
      { error: "model access is not configured" },
      { status: 500 },
    );
  }

  const client = createModelClient({ baseUrl, apiKey, model });

  void runTribunal(
    {
      repo,
      model: client,
      config: depositConfig,
      newId: () => crypto.randomUUID(),
      now: () => new Date().toISOString(),
      emit: (event) => runManager.publish(id, event),
    },
    id,
  ).catch((error: unknown) => {
    runManager.publish(id, {
      type: "error",
      scope: "run",
      message: error instanceof Error ? error.message : "the run failed",
    });
    runManager.publish(id, { type: "done" });
  });

  return NextResponse.json({ ok: true });
}
