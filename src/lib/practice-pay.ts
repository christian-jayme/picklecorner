import "server-only";
import { randomUUID } from "node:crypto";
import type { LineItem } from "./paymongo";

/**
 * A stand-in for PayMongo while developing without an account. It only ever runs under `next dev`:
 * a production build ignores the setting, so nobody can book for free on the public site.
 */
export const practicePay = process.env.NODE_ENV === "development" && process.env.PAYMENTS_PRACTICE === "1" && !process.env.PAYMONGO_SECRET_KEY;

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

export function createPracticeOrder(order: PracticeOrder) {
  const id = `practice_${randomUUID()}`;
  orders.set(id, order);
  return { id, checkoutUrl: new URL(`/practice-pay?id=${id}`, order.successUrl).href };
}

export const getPracticeOrder = (id: string) => (practicePay ? orders.get(id) : undefined);
