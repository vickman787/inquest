import { describe, expect, it, vi } from "vitest";
import {
  ModelTimeoutError,
  withBounds,
  withTimeout,
} from "../src/model.ts";
import type { ModelClient, ModelRequest } from "../src/types.ts";

const req: ModelRequest = { system: "s", messages: [] };

describe("withTimeout", () => {
  it("rejects with ModelTimeoutError when the model never answers", async () => {
    vi.useFakeTimers();
    const promise = withTimeout(new Promise<string>(() => {}), 45_000);
    const assertion = expect(promise).rejects.toThrow(ModelTimeoutError);
    await vi.advanceTimersByTimeAsync(45_000);
    await assertion;
    vi.useRealTimers();
  });

  it("passes the value through when the model answers in time", async () => {
    const value = await withTimeout(
      Promise.resolve("reply"),
      45_000,
    );
    expect(value).toBe("reply");
  });
});

describe("withBounds", () => {
  it("returns the first successful reply", async () => {
    const model: ModelClient = {
      complete: async () => "first reply",
    };
    await expect(withBounds(model).complete(req)).resolves.toBe("first reply");
  });

  it("retries exactly once after a transport failure", async () => {
    let calls = 0;
    const model: ModelClient = {
      complete: async () => {
        calls++;
        if (calls === 1) throw new Error("transport");
        return "second reply";
      },
    };
    await expect(withBounds(model).complete(req)).resolves.toBe("second reply");
    expect(calls).toBe(2);
  });

  it("gives up after the retry and throws the last error", async () => {
    let calls = 0;
    const model: ModelClient = {
      complete: async () => {
        calls++;
        throw new Error(`failure ${calls}`);
      },
    };
    await expect(withBounds(model).complete(req)).rejects.toThrow(
      "failure 2",
    );
    expect(calls).toBe(2);
  });

  it("times out twice and then throws", async () => {
    vi.useFakeTimers();
    const model: ModelClient = {
      complete: () => new Promise<string>(() => {}),
    };
    const bounded = withBounds(model, { timeoutMs: 45_000 });
    const promise = bounded.complete(req);
    const assertion = expect(promise).rejects.toThrow(ModelTimeoutError);
    await vi.advanceTimersByTimeAsync(45_000);
    await vi.advanceTimersByTimeAsync(45_000);
    await assertion;
    vi.useRealTimers();
  });
});
