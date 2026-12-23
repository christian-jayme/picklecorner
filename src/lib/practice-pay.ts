import "server-only";
import { randomUUID } from "node:crypto";
import type { CheckoutOptions, LineItem, PaidPayment } from "./payments";

/**
 * A stand-in for a payment provider while developing without an account. It only ever runs under `next dev`:
 * a production build ignores the setting, so nobody can book for free on the public site.
 */
export const practicePay = process.env.NODE_ENV === "development" && process.env.PAYMENTS_PRACTICE === "1" && !process.env.PAYMONGO_SECRET_KEY && !process.env.HITPAY_API_KEY;

export interface PracticeOrder {
  reference: string;
  items: LineItem[];
  successUrl: string;
  cancelUrl: string;
  paidWith?: string;
}

// Kept on globalThis so orders survive a hot reload
const store = globalThis as typeof globalThis & { practiceOrders?: Map<string, PracticeOrder> };
const orders = (store.practiceOrders ??= new Map());

export const isPracticeId = (id: string) => id.startsWith("practice_");

export function createPracticeOrder({ reference, lineItems, successUrl, cancelUrl }: CheckoutOptions) {
  const id = `practice_${randomUUID()}`;
  orders.set(id, { reference, items: lineItems, successUrl, cancelUrl });
  return { id, checkoutUrl: new URL(`/practice-pay?id=${id}`, successUrl).href };
}

export const getPracticeOrder = (id: string) => (practicePay ? orders.get(id) : undefined);

export function findPracticePayment(id: string): PaidPayment | undefined {
  const method = getPracticeOrder(id)?.paidWith;
  return method ? { id, method, fee: null } : undefined;
}
