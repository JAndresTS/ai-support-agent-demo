import assert from "node:assert/strict";
import type { AddressInfo } from "node:net";
import { test } from "node:test";
import type { AgentReply } from "../src/agent.ts";
import { createApp } from "../src/app.ts";
import { sign } from "../src/signature.ts";

const secret = "test-only-not-a-real-secret";
const ok: AgentReply = { reply: "ok", handoff: false, toolsUsed: [] };
const message = { messageId: "m1", conversationId: "c1", text: "hello" };

async function withServer(
  handle: () => Promise<AgentReply>,
  run: (send: (body: unknown, signature?: string) => Promise<Response>) => Promise<void>,
) {
  const server = createApp({ handle }, secret).listen(0, "127.0.0.1");
  await new Promise((resolve) => server.once("listening", resolve));
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/webhook`;
  try {
    await run((data, signature) => {
      const body = typeof data === "string" ? data : JSON.stringify(data);
      return fetch(url, {
        method: "POST", body,
        headers: { "content-type": "application/json", "x-signature-256": signature ?? sign(body, secret) },
      });
    });
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }
}

test("the server refuses a missing or short secret", () => {
  assert.throws(() => createApp({ handle: async () => ok }, ""));
});

test("bad signatures never reach the agent", async () => {
  let calls = 0;
  await withServer(async () => { calls++; return ok; }, async (send) => {
    assert.equal((await send(message, "sha256=wrong")).status, 401);
    assert.equal((await send(message, sign("another body", secret))).status, 401);
  });
  assert.equal(calls, 0);
});

test("bad JSON, bad fields and large bodies are rejected", async () => {
  await withServer(async () => ok, async (send) => {
    assert.equal((await send("{")).status, 400);
    assert.equal((await send({ ...message, admin: true })).status, 400);
    assert.equal((await send({ ...message, text: "x".repeat(20_000) })).status, 413);
  });
});

test("simultaneous duplicates run once and a reused ID is refused", async () => {
  let calls = 0;
  const slow = async () => { calls++; await new Promise((r) => setTimeout(r, 30)); return ok; };
  await withServer(slow, async (send) => {
    const responses = await Promise.all([send(message), send(message)]);
    assert.deepEqual(responses.map((r) => r.status), [200, 200]);
    assert.equal((await send({ ...message, text: "different" })).status, 409);
  });
  assert.equal(calls, 1);
});

test("a failure hides details and can be retried", async (t) => {
  t.mock.method(console, "error", () => {});
  let calls = 0;
  const flaky = async () => { if (++calls === 1) throw new Error("private detail"); return ok; };
  await withServer(flaky, async (send) => {
    const failed = await send(message);
    assert.equal(failed.status, 502);
    assert.deepEqual(await failed.json(), { error: "agent_unavailable" });
    assert.equal((await send(message)).status, 200);
  });
});
