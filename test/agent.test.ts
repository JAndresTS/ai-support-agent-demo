import assert from "node:assert/strict";
import { test } from "node:test";
import { Agent } from "../src/agent.ts";
import { MockProvider } from "../src/llm/mock.ts";
import { Store } from "../src/store.ts";
import { runTool } from "../src/tools.ts";
import type { LlmProvider } from "../src/types.ts";

const context = (store = new Store()) => ({ store, conversationId: "c1", messageId: "m1" });

test("an order needs its own verification code", () => {
  const order = (orderId: string, verificationCode: string) =>
    runTool({ name: "get_order_status", args: { orderId, verificationCode } }, context());
  assert.deepEqual(order("ORD-1001", "demo-4821"), { ok: true, order: { id: "ORD-1001", status: "shipped" } });
  // Someone else's valid code and an unknown order give the same answer.
  assert.deepEqual(order("ORD-1001", "demo-7390"), order("ORD-9999", "demo-4821"));
  assert.equal(order("ORD-1001", "demo-7390").ok, false);
});

test("invalid arguments, extra fields and unknown tools are rejected", () => {
  assert.equal(runTool({ name: "search_products", args: { query: 5 } }, context()).error, "invalid_arguments");
  assert.equal(runTool({ name: "request_human", args: { conversationId: "c2" } }, context()).error, "invalid_arguments");
  assert.equal(runTool({ name: "delete_orders", args: {} }, context()).error, "unknown_tool");
});

test("a retried booking is made once and a taken slot is refused", () => {
  const ctx = context();
  const call = { name: "book_appointment", args: { slotId: "SLOT-1", customerName: "Ana Demo" } };
  assert.deepEqual(runTool(call, ctx), runTool(call, ctx));
  assert.equal(ctx.store.bookingCount, 1);
  assert.equal(runTool(call, { ...ctx, messageId: "m2" }).error, "slot_unavailable");
});

test("after a handoff the model is no longer called", async () => {
  let calls = 0;
  const mock = new MockProvider();
  const llm: LlmProvider = { generate: (system, messages) => { calls++; return mock.generate(system, messages); } };
  const agent = new Agent(llm, new Store());
  assert.equal((await agent.handle("c1", "m1", "I want a person")).handoff, true);
  assert.equal((await agent.handle("c1", "m2", "lamp")).handoff, true);
  assert.equal(calls, 1);
});

test("a model that never stops calling tools is cut off", async () => {
  let calls = 0;
  const llm: LlmProvider = {
    async generate() {
      calls++;
      return { text: "", toolCalls: [{ name: "search_products", args: { query: "lamp" } }] };
    },
  };
  assert.equal((await new Agent(llm, new Store()).handle("c1", "m1", "hi")).handoff, true);
  assert.equal(calls, 4);
});

test("conversations do not share history", async () => {
  const sizes: number[] = [];
  const llm: LlmProvider = {
    async generate(_system, messages) { sizes.push(messages.length); return { text: "ok", toolCalls: [] }; },
  };
  const agent = new Agent(llm, new Store());
  await agent.handle("c1", "m1", "one");
  await agent.handle("c1", "m2", "two");
  await agent.handle("c2", "m3", "three");
  assert.deepEqual(sizes, [1, 3, 1]);
});
