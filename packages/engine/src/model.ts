import type { ModelClient, ModelRequest } from "./types.ts";

export class ModelTimeoutError extends Error {
  constructor(timeoutMs: number) {
    super(`model call exceeded ${timeoutMs}ms`);
    this.name = "ModelTimeoutError";
  }
}

export function withTimeout<T>(promise: Promise<T>, timeoutMs: number): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => {
      reject(new ModelTimeoutError(timeoutMs));
    }, timeoutMs);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (error) => {
        clearTimeout(timer);
        reject(error);
      },
    );
  });
}

export interface WithBoundsOptions {
  timeoutMs?: number;
  retries?: number;
}

export function withBounds(
  model: ModelClient,
  options: WithBoundsOptions = {},
): ModelClient {
  const timeoutMs = options.timeoutMs ?? 45_000;
  const retries = options.retries ?? 1;
  return {
    async complete(req: ModelRequest) {
      let lastError: unknown = new Error("model call never attempted");
      for (let attempt = 0; attempt <= retries; attempt++) {
        try {
          return await withTimeout(model.complete(req), timeoutMs);
        } catch (error) {
          lastError = error;
        }
      }
      throw lastError;
    },
  };
}
