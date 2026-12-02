import { notFound } from "next/navigation";
import { depositConfig } from "@/config/instantiation";
import { DrizzleCaseRepository } from "@/db/repository";
import { TribunalView } from "@/components/tribunal-view";

export const dynamic = "force-dynamic";

export default async function CasePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const repo = new DrizzleCaseRepository();

  let snapshot;
  try {
    const caseRecord = await repo.getCase(id);
    const exhibits = await repo.getExhibits(id);
    const turns = await repo.getTurns(id);
    const votes = await repo.getVotes(id);
    const verdict = await repo.getVerdict(id);
    snapshot = { case: caseRecord, exhibits, turns, votes, verdict };
  } catch {
    notFound();
  }

  return (
    <TribunalView
      snapshot={snapshot}
      roleLabels={depositConfig.roleLabels}
      jurorCount={depositConfig.jurorCount}
    />
  );
}
