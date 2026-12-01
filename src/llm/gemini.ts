import { z } from "zod";
import type { LlmProvider, Message, ModelReply, ToolSpec } from "../types.ts";

const responseSchema = z.object({
  candidates: z.array(z.object({
    content: z.looseObject({
      parts: z.array(z.looseObject({
        text: z.string().optional(),
        thought: z.boolean().optional(),
        functionCall: z.looseObject({
          id: z.string().optional(),
          name: z.string(),
          args: z.unknown().optional(),
        }).optional(),
      })),
    }),
  })).min(1),
});

export class GeminiProvider implements LlmProvider {
  constructor(
    private readonly apiKey: string,
    private readonly model: string,
    private readonly fetchFn: typeof fetch = fetch,
  ) {}

  async generate(system: string, messages: Message[], tools: ToolSpec[]): Promise<ModelReply> {
    const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(this.model)}:generateContent`;
    const response = await this.fetchFn(url, {
      method: "POST",
      // The key goes in a header because URLs often end up in logs.
      headers: { "content-type": "application/json", "x-goog-api-key": this.apiKey },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: system }] },
        contents: messages.map(toContent),
        tools: [{ functionDeclarations: tools }],
      }),
      signal: AbortSignal.timeout(20_000),
    });
    // Leave out the response body: it could repeat customer text in the logs.
    if (!response.ok) throw new Error(`Gemini request failed with status ${response.status}`);

    const { content } = responseSchema.parse(await response.json()).candidates[0]!;
    return {
      text: content.parts.filter((p) => !p.thought).map((p) => p.text ?? "").join(""),
      toolCalls: content.parts.flatMap(({ functionCall: f }) =>
        f ? [{ id: f.id, name: f.name, args: f.args ?? {} }] : []),
      raw: content,
    };
  }
}

function toContent(message: Message): unknown {
  switch (message.role) {
    case "user":
      return { role: "user", parts: [{ text: message.text }] };
    case "assistant":
      return message.raw ?? { role: "model", parts: [{ text: message.text }] };
    case "tool":
      return {
        role: "user",
        parts: message.results.map((r) => ({ functionResponse: { id: r.id, name: r.name, response: r.output } })),
      };
  }
}
