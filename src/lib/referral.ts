import "server-only";
import { randomBytes } from "node:crypto";
import { Prisma } from "@prisma/client";
import { db } from "./db";
import { getInt, SETTING_KEYS } from "./settings";
import { awardReferral } from "./balance";

// Empfehlungsprogramm:
//  - Jeder User kann einen eindeutigen Empfehlungscode bekommen (ensureReferralCode).
//  - Meldet sich jemand mit ?ref=CODE an, wird der Werber als referredBy gespeichert
//    (recordReferralSignup – vom Registrierungsablauf aufgerufen).
//  - Bei der ERSTEN bezahlten Bestellung der geworbenen Person werden Prämien gutgeschrieben:
//      Werber        → referralRewardCents
//      Geworbene(r)  → referralFriendCents
//    Beide als Guthaben-Buchung (REFERRAL), idempotent über eine synthetische stripeSessionId.

const ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"; // ohne 0/O/1/I

function randomCode(): string {
  const bytes = randomBytes(8);
  let code = "";
  for (let i = 0; i < 8; i++) code += ALPHABET[bytes[i] % ALPHABET.length];
  return code;
}

function isUniqueViolation(err: unknown): boolean {
  return err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002";
}

/** Stellt sicher, dass der User einen Empfehlungscode hat, und gibt ihn zurück. */
export async function ensureReferralCode(userId: string): Promise<string> {
  const existing = await db.user.findUnique({ where: { id: userId }, select: { referralCode: true } });
  if (existing?.referralCode) return existing.referralCode;

  for (let attempt = 0; attempt < 8; attempt++) {
    const code = randomCode();
    try {
      const updated = await db.user.update({
        where: { id: userId },
        data: { referralCode: code },
        select: { referralCode: true },
      });
      return updated.referralCode as string;
    } catch (err) {
      if (isUniqueViolation(err)) {
        // Entweder kollidierte der Code, oder der User bekam parallel schon einen – neu lesen.
        const again = await db.user.findUnique({ where: { id: userId }, select: { referralCode: true } });
        if (again?.referralCode) return again.referralCode;
        continue;
      }
      throw err;
    }
  }
  throw new Error("Konnte keinen eindeutigen Empfehlungscode erzeugen.");
}

/** Sucht den Werber zu einem Empfehlungscode (Großschreibung egal). */
export async function findReferrerByCode(code: string): Promise<{ id: string } | null> {
  const normalized = (code ?? "").trim().toUpperCase();
  if (!normalized) return null;
  return db.user.findUnique({ where: { referralCode: normalized }, select: { id: true } });
}

/**
 * Hält bei der Registrierung fest, wer wen geworben hat. Nur, wenn der neue User noch keinen
 * Werber hat und sich nicht selbst wirbt. Gibt true zurück, wenn gespeichert wurde.
 */
export async function recordReferralSignup(newUserId: string, refCode: string): Promise<boolean> {
  const referrer = await findReferrerByCode(refCode);
  if (!referrer || referrer.id === newUserId) return false;
  const res = await db.user.updateMany({
    where: { id: newUserId, referredById: null },
    data: { referredById: referrer.id },
  });
  return res.count > 0;
}

/** Übersicht fürs Kundenkonto: Anzahl geworbener User und verdiente Prämien. */
export async function getReferralStats(userId: string): Promise<{ invited: number; earnedCents: number }> {
  const [invited, earned] = await Promise.all([
    db.user.count({ where: { referredById: userId } }),
    db.balanceTransaction.aggregate({
      where: { userId, type: "REFERRAL" },
      _sum: { amountCents: true },
    }),
  ]);
  return { invited, earnedCents: earned._sum.amountCents ?? 0 };
}

/**
 * Schreibt die Empfehlungsprämien gut, wenn dies die ERSTE bezahlte Bestellung der
 * geworbenen Person ist. Idempotent: pro Bestellsession wird jede Prämie nur einmal gebucht.
 */
export async function awardReferralIfEligible(opts: {
  referredUserId: string;
  stripeSessionId: string;
  orderId: string;
  isFirstPaidOrder: boolean;
}): Promise<void> {
  if (!opts.isFirstPaidOrder) return;

  const user = await db.user.findUnique({
    where: { id: opts.referredUserId },
    select: { referredById: true },
  });
  if (!user?.referredById) return;

  const [rewardCents, friendCents] = await Promise.all([
    getInt(SETTING_KEYS.referralRewardCents),
    getInt(SETTING_KEYS.referralFriendCents),
  ]);

  if (rewardCents > 0) {
    await awardReferral({
      userId: user.referredById,
      amountCents: rewardCents,
      stripeSessionId: `referral-reward:${opts.stripeSessionId}`,
      orderId: opts.orderId,
      note: `Empfehlungsprämie (geworbener Kauf)`,
    });
  }
  if (friendCents > 0) {
    await awardReferral({
      userId: opts.referredUserId,
      amountCents: friendCents,
      stripeSessionId: `referral-friend:${opts.stripeSessionId}`,
      orderId: opts.orderId,
      note: `Willkommensguthaben (Empfehlung)`,
    });
  }
}
