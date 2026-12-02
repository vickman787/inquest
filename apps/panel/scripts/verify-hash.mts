import { computeRecordHash } from "@inquest/engine";
import { DrizzleCaseRepository } from "../src/db/repository.ts";

const caseId = process.argv[2];
if (!caseId) throw new Error("usage: node scripts/verify-hash.mts <caseId>");

const repo = new DrizzleCaseRepository();
const caseRecord = await repo.getCase(caseId);
const exhibits = await repo.getExhibits(caseId);
const turns = await repo.getTurns(caseId);
const votes = await repo.getVotes(caseId);
const verdict = await repo.getVerdict(caseId);
if (!verdict) throw new Error(`case ${caseId} has no verdict`);

if (verdict.status !== "sealed") {
  console.log(`verdict is ${verdict.status}; hashing applies only to sealed records`);
} else {
  const computed = computeRecordHash({
    case: caseRecord,
    exhibits,
    turns,
    votes,
    verdict,
  });
  const stored = verdict.recordHash ?? "";
  console.log(`case ${caseId} · verdict ${verdict.status} · ${turns.length} turns · ${votes.length} votes`);
  console.log(`stored:   ${stored}`);
  console.log(`computed: ${computed}`);
  console.log(
    computed === stored
      ? "MATCH — the sealed record is byte-identical to its hashed content"
      : "MISMATCH — the record changed after sealing",
  );
}
