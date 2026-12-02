import { describe, expect, it } from "vitest";
import type { TribunalEvent } from "@inquest/contracts";
import { InMemoryCaseRepository } from "../src/inmemory.ts";
import { PHASE_ORDER } from "../src/phases.ts";
import { runTribunal } from "../src/run.ts";
import {
  CaseNotDraftError,
  type CaseRepository,
  type ModelClient,
  type ModelRequest,
  type Msg,
  type RunDeps,
} from "../src/types.ts";
import { CASE_ID, makeCase, makeExhibits, testConfig } from "./fixtures.ts";

class ScriptedModel implements ModelClient {
  calls: ModelRequest[] = [];
  constructor(private replies: string[]) {}

  async complete(req: ModelRequest): Promise<string> {
    this.calls.push(req);
    const reply = this.replies.shift();
    if (reply === undefined) throw new Error("scripted model exhausted");
    return reply;
  }
}

function makeDeps(model: ModelClient, repo: CaseRepository): RunDeps {
  let counter = 0;
  const events: TribunalEvent[] = [];
  return {
    repo,
    model,
    config: testConfig,
    newId: () => `ID-${String(++counter).padStart(3, "0")}`,
    now: () => "2026-12-01T12:00:00.000Z",
    emit: (e) => events.push(e),
  };
}

function seededRepo(): InMemoryCaseRepository {
  const repo = new InMemoryCaseRepository();
  const c = makeCase();
  repo.cases.set(CASE_ID, c);
  repo.exhibitsByCase.set(CASE_ID, makeExhibits());
  return repo;
}

const turnReply = (text: string, citations: string[]) =>
  JSON.stringify({ text, citations });

const voteReply = (
  outcome: string,
  confidence: number,
  rationale: string,
  citations: string[],
) => JSON.stringify({ outcome, confidence, rationale, citations });

const happyReplies = (): string[] => [
  turnReply("The lease lists a working oven and no pre-existing damage.", ["E1"]),
  turnReply("The oven was replaced on 12 March; the invoice is attached.", ["E7"]),
  turnReply("The move-in photograph predates any reported fault.", ["E3"]),
  turnReply("The photograph does not show the oven interior.", ["E3"]),
  turnReply("The invoice postdates the lease and proves nothing about handover condition.", ["E7"]),
  turnReply("The tenancy required a working oven at handover; the lease is explicit.", ["E1"]),
  turnReply("Wear and tear is excluded under the same clause.", ["E1"]),
  turnReply("The claim concerns a broken appliance, not wear.", ["E1"]),
  voteReply("refund", 0.9, "The lease condition is explicit.", ["E1", "E3"]),
  voteReply("refund", 0.85, "The photograph predates the fault.", ["E3"]),
  voteReply("partial", 0.9, "The invoice muddies fault.", ["E7"]),
  voteReply("refund", 0.75, "Handover condition was documented.", ["E1"]),
  JSON.stringify({
    findings: [
      { text: "The lease lists a working oven as a condition of the tenancy.", citations: ["E1"] },
      { text: "The move-in photograph shows the unit before any reported damage.", citations: ["E3"] },
      { text: "The replacement invoice postdates the lease and does not establish fault.", citations: ["E7"] },
    ],
  }),
];

describe("runTribunal — scripted happy path", () => {
  it("runs all five phases to a cited provisional verdict", async () => {
    const repo = seededRepo();
    const model = new ScriptedModel(happyReplies());
    const deps = makeDeps(model, repo);
    await runTribunal(deps, CASE_ID);

    const caseRecord = repo.cases.get(CASE_ID);
    expect(caseRecord?.state).toBe("provisional");

    const verdict = repo.verdictsByCase.get(CASE_ID);
    expect(verdict?.status).toBe("provisional");
    expect(verdict?.outcome).toBe("refund");
    expect(verdict?.majority).toBe(3);
    expect(verdict?.minority).toBe(1);
    expect(verdict?.findings.length).toBe(3);
    expect(verdict?.dissent).toEqual({
      juror: 3,
      text: "The invoice muddies fault.",
    });

    const turns = repo.turnsByCase.get(CASE_ID) ?? [];
    expect(turns.length).toBe(13);
    expect(turns.map((t) => t.index)).toEqual([...Array(13).keys()]);
    const last = turns[12];
    expect(last?.role).toBe("clerk");
    expect(last?.discarded).toBe(false);
    expect(last?.text).toBe("Verdict prepared. Awaiting human signature.");
  });

  it("emits phases in non-decreasing order and every event shape", async () => {
    const repo = seededRepo();
    const model = new ScriptedModel(happyReplies());
    const events: TribunalEvent[] = [];
    let counter = 0;
    await runTribunal(
      {
        repo,
        model,
        config: testConfig,
        newId: () => `ID-${String(++counter)}`,
        now: () => "2026-12-01T12:00:00.000Z",
        emit: (e) => events.push(e),
      },
      CASE_ID,
    );

    const phases = events
      .filter((e): e is Extract<TribunalEvent, { type: "phase" }> => e.type === "phase")
      .map((e) => e.phase);
    const ranks = phases.map((p) => PHASE_ORDER.indexOf(p));
    expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
    expect(phases).toEqual([
      "opening",
      "evidence",
      "examination",
      "deliberation",
      "verdict",
    ]);

    const turnEvents = events.filter(
      (e): e is Extract<TribunalEvent, { type: "turn" }> => e.type === "turn",
    );
    expect(turnEvents.length).toBe(13);
    expect(events.at(-1)?.type).toBe("done");
    const verdictEvent = events.find(
      (e): e is Extract<TribunalEvent, { type: "verdict" }> => e.type === "verdict",
    );
    expect(verdictEvent).toMatchObject({
      outcome: "refund",
      majority: 3,
      minority: 1,
      status: "provisional",
    });
  });

  it("commits only citations that belong to the case (invariant 1)", async () => {
    const repo = seededRepo();
    const model = new ScriptedModel(happyReplies());
    await runTribunal(makeDeps(model, repo), CASE_ID);

    const exhibitIds = new Set(makeExhibits().map((e) => e.id));
    for (const turn of repo.turnsByCase.get(CASE_ID) ?? []) {
      for (const citation of turn.citations) {
        expect(exhibitIds.has(citation)).toBe(true);
      }
    }
    const verdict = repo.verdictsByCase.get(CASE_ID);
    for (const finding of verdict?.findings ?? []) {
      expect(finding.citations.length).toBeGreaterThan(0);
      for (const citation of finding.citations) {
        expect(exhibitIds.has(citation)).toBe(true);
      }
    }
  });

  it("never shows one juror's vote to another (jury independence)", async () => {
    const repo = seededRepo();
    const model = new ScriptedModel(happyReplies());
    await runTribunal(makeDeps(model, repo), CASE_ID);

    const juryCalls = model.calls.slice(8, 12);
    expect(juryCalls.length).toBe(4);
    for (const call of juryCalls) {
      const content = call.messages.map((m: Msg) => m.content).join("\n");
      expect(content).not.toContain("[deliberation/jury");
      expect(content).not.toContain("The lease condition is explicit.");
      expect(content).not.toContain("The photograph predates the fault.");
      expect(content).not.toContain("The invoice muddies fault.");
      expect(content).toContain("Vote independently");
    }
  });

  it("refuses a second run on a non-draft case", async () => {
    const repo = seededRepo();
    const model = new ScriptedModel(happyReplies());
    await runTribunal(makeDeps(model, repo), CASE_ID);
    await expect(
      runTribunal(makeDeps(new ScriptedModel(happyReplies()), repo), CASE_ID),
    ).rejects.toThrow(CaseNotDraftError);
  });
});

describe("runTribunal — adversarial model", () => {
  it("commits an uncited turn as discarded after one corrective retry", async () => {
    const repo = seededRepo();
    const script = happyReplies();
    script[0] = JSON.stringify({
      text: "The landlord was always going to keep the deposit.",
      citations: [],
    });
    script.splice(1, 0, JSON.stringify({ text: "Fine: the lease.", citations: [] }));
    const model = new ScriptedModel(script);
    await runTribunal(makeDeps(model, repo), CASE_ID);

    const turns = repo.turnsByCase.get(CASE_ID) ?? [];
    const discarded = turns.filter((t) => t.discarded);
    expect(discarded.length).toBe(1);
    expect(discarded[0]?.index).toBe(0);
    expect(discarded[0]?.citations).toEqual([]);
    expect(model.calls.length).toBe(14);
  });

  it("survives a juror failure and continues with the others", async () => {
    const repo = seededRepo();
    const script = happyReplies();
    script[10] = "this is not json";
    const deps = makeDeps(new ScriptedModel(script), repo);
    const events: TribunalEvent[] = [];
    deps.emit = (e) => events.push(e);
    await runTribunal(deps, CASE_ID);

    const errors = events.filter((e) => e.type === "error");
    expect(errors.length).toBe(1);
    const verdict = repo.verdictsByCase.get(CASE_ID);
    expect(verdict?.majority).toBe(3);
    expect(verdict?.minority).toBe(1);
    expect(repo.cases.get(CASE_ID)?.state).toBe("provisional");
  });

  it("hangs on a tied jury with a descriptive outcome and empty findings", async () => {
    const repo = seededRepo();
    const script = happyReplies();
    script[9] = voteReply("partial", 0.9, "The invoice muddies fault.", ["E7"]);
    const deps = makeDeps(new ScriptedModel(script), repo);
    await runTribunal(deps, CASE_ID);

    expect(repo.cases.get(CASE_ID)?.state).toBe("hung");
    const verdict = repo.verdictsByCase.get(CASE_ID);
    expect(verdict?.status).toBe("hung");
    expect(verdict?.findings).toEqual([]);
    expect(verdict?.majority).toBe(2);
    expect(verdict?.minority).toBe(2);
    expect(verdict?.dissent?.juror).toBe(2);
  });

  it("hangs when every juror fails", async () => {
    const repo = seededRepo();
    const script = happyReplies();
    script[8] = "nope";
    script[9] = "nope";
    script[10] = "nope";
    script[11] = "nope";
    const deps = makeDeps(new ScriptedModel(script), repo);
    const events: TribunalEvent[] = [];
    deps.emit = (e) => events.push(e);
    await runTribunal(deps, CASE_ID);

    expect(repo.cases.get(CASE_ID)?.state).toBe("hung");
    const verdict = repo.verdictsByCase.get(CASE_ID);
    expect(verdict?.majority).toBe(0);
    expect(verdict?.minority).toBe(4);
    expect(events.filter((e) => e.type === "error").length).toBe(4);
  });

  it("hangs with a clerk failure instead of inventing a verdict", async () => {
    const repo = seededRepo();
    const script = happyReplies();
    script[12] = "clerk is confused";
    const deps = makeDeps(new ScriptedModel(script), repo);
    const events: TribunalEvent[] = [];
    deps.emit = (e) => events.push(e);
    await runTribunal(deps, CASE_ID);

    expect(repo.cases.get(CASE_ID)?.state).toBe("hung");
    const verdict = repo.verdictsByCase.get(CASE_ID);
    expect(verdict?.status).toBe("hung");
    expect(verdict?.findings).toEqual([]);
    expect(
      events.some(
        (e) => e.type === "error" && e.scope === "clerk",
      ),
    ).toBe(true);
  });
});
