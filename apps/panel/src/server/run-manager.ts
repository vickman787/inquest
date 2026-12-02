import type { TribunalEvent } from "@inquest/contracts";

type Subscriber = (name: string, data: string) => void;

class CaseRun {
  readonly subscribers = new Set<Subscriber>();
  active = false;
  finished = false;
}

class RunManager {
  private readonly runs = new Map<string, CaseRun>();

  private ensure(caseId: string): CaseRun {
    const existing = this.runs.get(caseId);
    if (existing) return existing;
    const run = new CaseRun();
    this.runs.set(caseId, run);
    return run;
  }

  begin(caseId: string): void {
    const run = this.ensure(caseId);
    if (run.active) {
      throw new Error(`a tribunal run is already active for case ${caseId}`);
    }
    run.active = true;
  }

  subscribe(caseId: string, subscriber: Subscriber): () => void {
    const run = this.ensure(caseId);
    if (run.finished) {
      subscriber("done", "{}");
      return () => {};
    }
    run.subscribers.add(subscriber);
    return () => {
      run.subscribers.delete(subscriber);
    };
  }

  publish(caseId: string, event: TribunalEvent): void {
    const run = this.ensure(caseId);
    const { type, ...data } = event;
    if (type === "done") {
      run.finished = true;
      run.active = false;
    }
    for (const subscriber of run.subscribers) {
      try {
        subscriber(type, JSON.stringify(data));
      } catch {
        continue;
      }
    }
    if (type === "done") {
      run.subscribers.clear();
    }
  }
}

const globalStore = globalThis as { __inquestRunManager?: RunManager };

export const runManager: RunManager =
  globalStore.__inquestRunManager ?? new RunManager();
globalStore.__inquestRunManager = runManager;
