/** In-memory store. Every product, order and time slot here is made up. */
export class Store {
  private readonly products = [
    { sku: "LAMP-01", name: "Desk lamp", priceUsd: 25, stock: 8 },
    { sku: "CHAIR-01", name: "Office chair", priceUsd: 120, stock: 0 },
    { sku: "KEYB-01", name: "Wireless keyboard", priceUsd: 40, stock: 15 },
  ];
  private readonly orders = [
    { id: "ORD-1001", verificationCode: "demo-4821", status: "shipped" },
    { id: "ORD-1002", verificationCode: "demo-7390", status: "processing" },
  ];
  private readonly slots = new Set(["SLOT-1", "SLOT-2"]);
  private readonly bookings = new Map<string, { slotId: string; customerName: string }>();
  private readonly handoffs = new Set<string>();

  searchProducts(query: string) {
    const q = query.toLowerCase();
    return this.products.filter((p) => p.name.toLowerCase().includes(q));
  }

  /** Unknown orders and wrong codes look identical, so order IDs cannot be probed. */
  getOrderStatus(orderId: string, verificationCode: string) {
    const order = this.orders.find((o) => o.id === orderId && o.verificationCode === verificationCode);
    return order ? { id: order.id, status: order.status } : undefined;
  }

  /** Retrying with the same key returns the first booking instead of making another. */
  book(slotId: string, customerName: string, idempotencyKey: string) {
    const previous = this.bookings.get(idempotencyKey);
    if (previous) return { ok: true as const, booking: previous };
    if (!this.slots.delete(slotId)) return { ok: false as const };
    const booking = { slotId, customerName };
    this.bookings.set(idempotencyKey, booking);
    return { ok: true as const, booking };
  }

  get bookingCount() { return this.bookings.size; }
  requestHandoff(conversationId: string) { this.handoffs.add(conversationId); }
  isHandedOff(conversationId: string) { return this.handoffs.has(conversationId); }
}
