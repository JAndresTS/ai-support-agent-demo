import { createHmac, timingSafeEqual } from "node:crypto";

export const sign = (body: string | Buffer, secret: string) =>
  `sha256=${createHmac("sha256", secret).update(body).digest("hex")}`;

export function isValidSignature(body: Buffer, header: string | undefined, secret: string): boolean {
  if (!header) return false;
  const received = Buffer.from(header);
  const expected = Buffer.from(sign(body, secret));
  return received.length === expected.length && timingSafeEqual(received, expected);
}
