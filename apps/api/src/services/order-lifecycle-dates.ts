import { SYSTEM_SITUATION_CODES } from "@pedidos/shared";
import type { Prisma } from "@prisma/client";
import { prisma } from "../db.js";
import { decToNum } from "../util/money.js";

type Db = Prisma.TransactionClient | typeof prisma;

export type OrderLifecycleDateField =
  | "emittedAt"
  | "invoicedAt"
  | "deliveredAt"
  | "settledAt";

function roundMoney(n: number): number {
  return Math.round(n * 100) / 100;
}

type PaymentSlice = { amount: number; at: Date };

/** Data em que o pedido ficou totalmente recebido (sem rateio). */
export function settlementDateFromPayments(
  totalDue: number,
  payments: PaymentSlice[],
): Date | null {
  const due = roundMoney(totalDue);
  if (due <= 0) return null;
  const ordered = [...payments]
    .filter((p) => p.amount > 0 && !Number.isNaN(p.at.getTime()))
    .sort((a, b) => a.at.getTime() - b.at.getTime());
  let acc = 0;
  for (const p of ordered) {
    acc = roundMoney(acc + p.amount);
    if (acc + 1e-6 >= due) return p.at;
  }
  return null;
}

/** Grava data/hora do evento só na primeira ocorrência. */
export async function stampOrderLifecycleDate(
  orderId: string,
  field: OrderLifecycleDateField,
  at: Date,
  db: Db = prisma,
): Promise<void> {
  await db.order.updateMany({
    where: { id: orderId, [field]: null },
    data: { [field]: at },
  });
}

export async function stampOrderEmittedAt(
  orderId: string,
  at: Date = new Date(),
  db: Db = prisma,
): Promise<void> {
  await stampOrderLifecycleDate(orderId, "emittedAt", at, db);
}

export async function stampOrderInvoicedAt(
  orderId: string,
  at: Date = new Date(),
  db: Db = prisma,
): Promise<void> {
  await stampOrderLifecycleDate(orderId, "invoicedAt", at, db);
}

export async function stampOrderDeliveredAt(
  orderId: string,
  at: Date = new Date(),
  db: Db = prisma,
): Promise<void> {
  await stampOrderLifecycleDate(orderId, "deliveredAt", at, db);
}

export function shouldStampDelivered(situationCode: string | null | undefined) {
  return situationCode === SYSTEM_SITUATION_CODES.DELIVERED;
}

export async function stampOrderSettledIfComplete(
  orderId: string,
  db: Db = prisma,
): Promise<void> {
  const order = await db.order.findFirst({
    where: { id: orderId, settledAt: null },
    select: {
      totalAmount: true,
      receipts: { select: { amount: true, receivedAt: true } },
      receivables: {
        select: {
          amount: true,
          paidAmount: true,
          paidAt: true,
          status: true,
          updatedAt: true,
        },
      },
    },
  });
  if (!order) return;

  const due = roundMoney(decToNum(order.totalAmount));
  const payments = order.receipts.map((r) => ({
    amount: roundMoney(decToNum(r.amount)),
    at: r.receivedAt,
  }));
  const activeRec = order.receivables.filter((r) => r.status !== "CANCELLED");
  for (const rec of order.receivables) {
    const paid = roundMoney(decToNum(rec.paidAmount));
    if (paid <= 0) continue;
    payments.push({
      amount: paid,
      at: rec.paidAt ?? rec.updatedAt,
    });
  }
  let at = settlementDateFromPayments(due, payments);
  const allTitlesSettled =
    activeRec.length > 0 && activeRec.every((r) => r.status === "PAID");
  if (!at && allTitlesSettled) {
    const dates = activeRec
      .map((r) => r.paidAt ?? r.updatedAt)
      .filter((d): d is Date => d != null);
    if (dates.length) {
      at = new Date(Math.max(...dates.map((d) => d.getTime())));
    }
  }
  if (!at) return;
  await stampOrderLifecycleDate(orderId, "settledAt", at, db);
}
