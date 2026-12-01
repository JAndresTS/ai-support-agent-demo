import { GeminiProvider } from "./llm/gemini.ts";
import { MockProvider } from "./llm/mock.ts";
import type { LlmProvider } from "./types.ts";

export function createProvider(env: NodeJS.ProcessEnv): LlmProvider {
  const name = env.LLM_PROVIDER || "mock";
  if (name === "mock") return new MockProvider();
  if (name !== "gemini") throw new Error("LLM_PROVIDER must be mock or gemini");
  if (!env.GEMINI_API_KEY || !env.GEMINI_MODEL) {
    throw new Error("GEMINI_API_KEY and GEMINI_MODEL are required for gemini");
  }
  return new GeminiProvider(env.GEMINI_API_KEY, env.GEMINI_MODEL);
}
