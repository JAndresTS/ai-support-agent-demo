import { z } from "zod";
import type { Store } from "./store.ts";
import type { ToolCall, ToolSpec } from "./types.ts";

/** Set by the server. The model can never choose these values. */
export interface ToolContext { store: Store; conversationId: string; messageId: string }

const schemas = {
  search_products: z.strictObject({ query: z.string().trim().min(2).max(60) }),
  get_order_status: z.strictObject({
    orderId: z.string().regex(/^ORD-\d{4}$/),
    verificationCode: z.string().min(1).max(40),
  }),
  book_appointment: z.strictObject({
    slotId: z.string().regex(/^SLOT-\d+$/),
    customerName: z.string().trim().min(2).max(60),
  }),
  request_human: z.strictObject({}),
};

const str = (description: string) => ({ type: "STRING", description });
const object = (properties: Record<string, unknown>) =>
  ({ type: "OBJECT", properties, required: Object.keys(properties) });

export const toolSpecs: ToolSpec[] = [
  { name: "search_products", description: "Search products by name.",
    parameters: object({ query: str("Product name, for example: lamp") }) },
  { name: "get_order_status", description: "Get an order status. Needs the customer's verification code.",
    parameters: object({ orderId: str("Like ORD-1234"), verificationCode: str("Code given by the customer") }) },
  { name: "book_appointment", description: "Book a slot the customer explicitly asked for.",
    parameters: object({ slotId: str("Like SLOT-1"), customerName: str("Customer name") }) },
  { name: "request_human", description: "Hand the conversation to a person.",
    parameters: { type: "OBJECT", properties: {} } },
];

const invalid = { ok: false, error: "invalid_arguments" };

/** Model output is untrusted input: validate it before doing anything. */
export function runTool(call: ToolCall, ctx: ToolContext): Record<string, unknown> {
  switch (call.name) {
    case "search_products": {
      const args = schemas.search_products.safeParse(call.args);
      return args.success ? { ok: true, products: ctx.store.searchProducts(args.data.query) } : invalid;
    }
    case "get_order_status": {
      const args = schemas.get_order_status.safeParse(call.args);
      if (!args.success) return invalid;
      const order = ctx.store.getOrderStatus(args.data.orderId, args.data.verificationCode);
      return order ? { ok: true, order } : { ok: false, error: "not_found_or_not_verified" };
    }
    case "book_appointment": {
      const args = schemas.book_appointment.safeParse(call.args);
      if (!args.success) return invalid;
      const { slotId, customerName } = args.data;
      const key = JSON.stringify([ctx.conversationId, ctx.messageId, slotId]);
      const result = ctx.store.book(slotId, customerName, key);
      return result.ok ? result : { ok: false, error: "slot_unavailable" };
    }
    case "request_human": {
      if (!schemas.request_human.safeParse(call.args).success) return invalid;
      ctx.store.requestHandoff(ctx.conversationId);
      return { ok: true };
    }
    default:
      return { ok: false, error: "unknown_tool" };
  }
}
