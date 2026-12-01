import "server-only";
import { Prisma, type BalanceTransaction } from "@prisma/client";
import { db } from "./db";

// Guthaben (Wallet). User.balanceCents spiegelt die Summe aller BalanceTransaction-Beträge.
// Jede Buchung wird zusammen mit der Kontostand-Aktualisierung in EINER Transaktion geschrieben,
// damit Kontostand und Buchungen nie auseinanderlaufen. Beträge in Cent:
//   positiv = Gutschrift (TOPUP, REFERRAL, REFUND, ADMIN+)
//   negativ = Belastung (PURCHASE, ADMIN-)

export type BalanceTxType = "TOPUP" | "PURCHASE" | "REFERRAL" | "ADMIN" | "REFUND";

export type BalanceTransactionRow = BalanceTransaction;

export interface AppendOptions {
  userId: string;
  /** Vorzeichenbehaftet: positiv = Gutschrift, negativ = Belastung. */
  amountCents: number;
  type: BalanceTxType;
  orderId?: string | null;
  /** Eindeutig – verhindert doppelte Buchungen bei Webhook-Wiederholungen. */
  stripeSessionId?: string | null;
  note?: string | null;
  /** Läuft innerhalb einer bestehenden Transaktion mit, falls übergeben. */
  tx?: Prisma.TransactionClient;
}

export interface AppendResult {
  transaction: BalanceTransactionRow;
  balanceCents: number;
}

/** Aktuellen Kontostand lesen (gespiegelter Wert aus User.balanceCents). */
export async function getBalance(userId: string): Promise<number> {
  const user = await db.user.findUnique({ where: { id: userId }, select: { balanceCents: true } });
  return user?.balanceCents ?? 0;
}

/** Buchungsverlauf, neueste zuerst. */
export async function listTransactions(userId: string, take = 100): Promise<BalanceTransactionRow[]> {
  return db.balanceTransaction.findMany({
    where: { userId },
    orderBy: { createdAt: "desc" },
    take,
  });
}

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

/**
 * Schreibt eine Buchung UND aktualisiert den gespiegelten Kontostand in einer Transaktion.
 * Wirft bei doppelter stripeSessionId (P2002) – für den idempotenten Fall siehe appendIfNew().
 */
export async function appendTransaction(opts: AppendOptions): Promise<AppendResult> {
  const run = async (client: Prisma.TransactionClient): Promise<AppendResult> => {
    const transaction = await client.balanceTransaction.create({
      data: {
        userId: opts.userId,
        amountCents: opts.amountCents,
        type: opts.type,
        orderId: opts.orderId ?? null,
        stripeSessionId: opts.stripeSessionId ?? null,
        note: opts.note ?? null,
      },
    });
    const user = await client.user.update({
      where: { id: opts.userId },
      data: { balanceCents: { increment: opts.amountCents } },
      select: { balanceCents: true },
    });
    return { transaction, balanceCents: user.balanceCents };
  };

  return opts.tx ? run(opts.tx) : db.$transaction(run);
}

/**
 * Idempotente Buchung: Existiert bereits eine Buchung mit derselben stripeSessionId,
 * passiert nichts (false). Sonst wird gebucht (true). Für Webhook-Wiederholungen.
 */
export async function appendIfNew(opts: AppendOptions): Promise<boolean> {
  try {
    await appendTransaction(opts);
    return true;
  } catch (err) {
    if (isUniqueViolation(err)) return false;
    throw err;
  }
}

/** Guthaben aufladen (Stripe-Zahlung erfolgreich). Idempotent über die stripeSessionId. */
export async function topUpBalance(opts: {
  userId: string;
  amountCents: number;
  stripeSessionId: string;
  note?: string | null;
}): Promise<boolean> {
  if (opts.amountCents <= 0) return false;
  return appendIfNew({
    userId: opts.userId,
    amountCents: opts.amountCents,
    type: "TOPUP",
    stripeSessionId: opts.stripeSessionId,
    note: opts.note ?? null,
  });
}

/** Guthaben für einen Kauf belasten (negativer Betrag). Idempotent über die stripeSessionId. */
export async function spendBalance(opts: {
  userId: string;
  amountCents: number; // positiver Betrag, der abgezogen wird
  orderId: string;
  stripeSessionId: string;
  note?: string | null;
}): Promise<boolean> {
  if (opts.amountCents <= 0) return false;
  return appendIfNew({
    userId: opts.userId,
    amountCents: -Math.abs(opts.amountCents),
    type: "PURCHASE",
    orderId: opts.orderId,
    stripeSessionId: opts.stripeSessionId,
    note: opts.note ?? null,
  });
}

/** Guthaben zurückbuchen (z. B. bei Erstattung). Idempotent über die stripeSessionId. */
export async function refundBalance(opts: {
  userId: string;
  amountCents: number;
  orderId?: string | null;
  stripeSessionId: string;
  note?: string | null;
}): Promise<boolean> {
  if (opts.amountCents <= 0) return false;
  return appendIfNew({
    userId: opts.userId,
    amountCents: Math.abs(opts.amountCents),
    type: "REFUND",
    orderId: opts.orderId ?? null,
    stripeSessionId: opts.stripeSessionId,
    note: opts.note ?? null,
  });
}

/** Empfehlungsprämie gutschreiben. Idempotent über die (synthetische) stripeSessionId. */
export async function awardReferral(opts: {
  userId: string;
  amountCents: number;
  stripeSessionId: string;
  orderId?: string | null;
  note?: string | null;
}): Promise<boolean> {
  if (opts.amountCents <= 0) return false;
  return appendIfNew({
    userId: opts.userId,
    amountCents: Math.abs(opts.amountCents),
    type: "REFERRAL",
    orderId: opts.orderId ?? null,
    stripeSessionId: opts.stripeSessionId,
    note: opts.note ?? null,
  });
}
