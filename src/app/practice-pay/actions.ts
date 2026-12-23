"use server";

import { getPracticeOrder } from "@/lib/practice-pay";

const METHODS = ["qrph", "gcash", "paymaya", "card"];

/** Marks a practice order as paid. Does nothing unless practice payments are on. */
export async function payPracticeOrder(id: string, method: string): Promise<{ error?: string }> {
  const order = getPracticeOrder(id);
  if (!order || !METHODS.includes(method)) return { error: "This practice payment has expired. Book again to start a new one." };
  order.paidWith = method;
  return {};
}
