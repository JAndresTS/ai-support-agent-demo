import type { LlmProvider, Message, ModelReply } from "../types.ts";

const call = (name: string, args: unknown): ModelReply => ({ text: "", toolCalls: [{ name, args }] });
const say = (text: string): ModelReply => ({ text, toolCalls: [] });

/** Keyword rules, not an LLM. Lets the demo and tests run offline with the same results every time. */
export class MockProvider implements LlmProvider {
  async generate(_system: string, messages: Message[]): Promise<ModelReply> {
    const last = messages.at(-1);
    if (last?.role === "tool") return say(`Result: ${JSON.stringify(last.results.map((r) => r.output))}`);
    const text = last?.role === "user" ? last.text : "";

    if (/\b(human|person|agent)\b/i.test(text)) return call("request_human", {});

    const orderId = text.match(/ORD-\d{4}/i)?.[0].toUpperCase();
    if (orderId) {
      const verificationCode = text.match(/demo-\d{4}/i)?.[0].toLowerCase();
      return verificationCode
        ? call("get_order_status", { orderId, verificationCode })
        : say("Please send your verification code.");
    }

    const booking = text.match(/book (SLOT-\d+) for ([\p{L} ]+)/iu);
    if (booking) return call("book_appointment", { slotId: booking[1]!.toUpperCase(), customerName: booking[2] });

    const product = text.match(/\b(lamp|chair|keyboard)\b/i)?.[0];
    if (product) return call("search_products", { query: product });

    return say("I can help with products, orders and appointments.");
  }
}
