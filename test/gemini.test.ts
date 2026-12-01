import assert from "node:assert/strict";
import { test } from "node:test";
import { GeminiProvider } from "../src/llm/gemini.ts";
import { toolSpecs } from "../src/tools.ts";

// These tests replace fetch, so they never contact Google or need a key.
test("the key stays out of the URL and model messages are sent back unchanged", async () => {
  const content = {
    role: "model",
    parts: [{ functionCall: { id: "call-1", name: "search_products", args: { query: "lamp" } }, thoughtSignature: "sig" }],
  };
  const requests: { url: string; init: RequestInit }[] = [];
  const fakeFetch = (async (url: string, init: RequestInit) => {
    requests.push({ url, init });
    return Response.json({ candidates: [{ content }] });
  }) as unknown as typeof fetch;

  const gemini = new GeminiProvider("fake-key", "demo-model", fakeFetch);
  const first = await gemini.generate("rules", [{ role: "user", text: "lamp?" }], toolSpecs);
  assert.deepEqual(first.toolCalls, [{ id: "call-1", name: "search_products", args: { query: "lamp" } }]);

  await gemini.generate("rules", [
    { role: "user", text: "lamp?" },
    { role: "assistant", ...first },
    { role: "tool", results: [{ id: "call-1", name: "search_products", output: { ok: true } }] },
  ], toolSpecs);

  assert.ok(requests.every((r) => !r.url.includes("fake-key")));
  const sent = JSON.parse(String(requests[1]!.init.body));
  assert.deepEqual(sent.contents[1], content);
  assert.equal(sent.contents[2].parts[0].functionResponse.id, "call-1");
});

test("API errors do not include the response body", async () => {
  const fakeFetch = (async () => new Response("customer text", { status: 429 })) as typeof fetch;
  await assert.rejects(
    new GeminiProvider("fake-key", "demo-model", fakeFetch).generate("", [], []),
    (error: Error) => error.message.includes("429") && !error.message.includes("customer text"),
  );
});
