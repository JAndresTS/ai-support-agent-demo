import { createHash } from "node:crypto";
import express, { type ErrorRequestHandler } from "express";
import { z } from "zod";
import type { Agent, AgentReply } from "./agent.ts";
import { isValidSignature } from "./signature.ts";

const id = z.string().regex(/^[\w-]{1,64}$/);
const payloadSchema = z.strictObject({
  messageId: id,
  conversationId: id,
  text: z.string().trim().min(1).max(1000),
});
const MAX_SEEN = 1000;

export function createApp(agent: Pick<Agent, "handle">, secret: string) {
  if (secret.length < 16) throw new Error("WEBHOOK_SECRET must have at least 16 characters");
  const app = express();
  app.disable("x-powered-by");
  const seen = new Map<string, { hash: string; result: Promise<AgentReply> }>();

  app.get("/health", (_req, res) => { res.json({ ok: true }); });

  app.post("/webhook", express.raw({ type: "application/json", limit: "16kb" }), async (req, res) => {
    // Check the signature on the exact bytes received, before parsing them.
    const body: unknown = req.body;
    if (!Buffer.isBuffer(body) || !isValidSignature(body, req.get("x-signature-256"), secret)) {
      res.status(401).json({ error: "invalid_signature" });
      return;
    }

    let json: unknown;
    try { json = JSON.parse(body.toString("utf8")); } catch { json = undefined; }
    const payload = payloadSchema.safeParse(json);
    if (!payload.success) {
      res.status(400).json({ error: "invalid_payload" });
      return;
    }

    // Webhooks get redelivered, so duplicates share the first result, even while it is running.
    const { messageId, conversationId, text } = payload.data;
    const hash = createHash("sha256").update(JSON.stringify([conversationId, text])).digest("hex");
    let entry = seen.get(messageId);
    if (entry && entry.hash !== hash) {
      res.status(409).json({ error: "message_id_reused" });
      return;
    }
    if (!entry) {
      entry = { hash, result: agent.handle(conversationId, messageId, text) };
      seen.set(messageId, entry);
      if (seen.size > MAX_SEEN) seen.delete(seen.keys().next().value!);
    }

    try {
      res.json(await entry.result);
    } catch (error) {
      if (seen.get(messageId) === entry) seen.delete(messageId); // Allow a retry.
      console.error("agent_error", error instanceof Error ? error.name : "unknown");
      res.status(502).json({ error: "agent_unavailable" });
    }
  });

  const onError: ErrorRequestHandler = (error, _req, res, _next) => {
    const tooLarge = error?.type === "entity.too.large";
    res.status(tooLarge ? 413 : 400).json({ error: tooLarge ? "payload_too_large" : "bad_request" });
  };
  app.use(onError);
  return app;
}
