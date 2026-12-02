import { z } from "zod";

export interface Msg {
  role: "system" | "user" | "assistant";
  content: string;
}

export interface ModelRequest {
  system: string;
  messages: Msg[];
  json?: boolean;
}

export interface ModelClient {
  complete(req: ModelRequest): Promise<string>;
}

const CompletionResponse = z.object({
  choices: z
    .array(z.object({ message: z.object({ content: z.string() }) }))
    .min(1),
});

function joinUrl(base: string, path: string): string {
  return new URL(path, base.endsWith("/") ? base : `${base}/`).toString();
}

export function createModelClient(env: {
  baseUrl: string;
  apiKey: string;
  model: string;
}): ModelClient {
  return {
    async complete(req) {
      const res = await fetch(joinUrl(env.baseUrl, "chat/completions"), {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${env.apiKey}`,
        },
        body: JSON.stringify({
          model: env.model,
          messages: [{ role: "system", content: req.system }, ...req.messages],
          ...(req.json ? { response_format: { type: "json_object" } } : {}),
        }),
      });
      if (!res.ok) {
        throw new Error(`model request failed: ${res.status} ${await res.text()}`);
      }
      const parsed = CompletionResponse.safeParse(await res.json());
      if (!parsed.success) {
        throw new Error("model response failed validation");
      }
      const text = parsed.data.choices[0]?.message.content ?? "";
      if (!text) throw new Error("model returned empty content");
      return text;
    },
  };
}
