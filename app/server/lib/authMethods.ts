import type { Prisma } from "@prisma/client";
import prisma from "./prisma.js";

/**
 * How an account can log in:
 *   - with a passkey, which is enough on its own;
 *   - with the password and a TOTP code (2FA).
 *
 * An account can have both, and any number of passkeys. A password alone is
 * only accepted until a first method is set up.
 */

/** The part of a transaction used here. */
type Transaction = Pick<
  typeof prisma,
  "user" | "webAuthnCredential" | "webAuthnChallenge"
>;

/** What must be read from a user to know its methods and its onboarding. */
export const accountSelect = {
  passwordChangeRequired: true,
  totpSecret: true,
  _count: { select: { webauthnCredentials: true } },
} satisfies Prisma.UserSelect;

export type Account = Prisma.UserGetPayload<{ select: typeof accountSelect }>;

export const hasTotp = (account: Pick<Account, "totpSecret">): boolean =>
  account.totpSecret !== null;

export const hasPasskey = (account: Pick<Account, "_count">): boolean =>
  account._count.webauthnCredentials > 0;

export const hasAuthMethod = (
  account: Pick<Account, "totpSecret" | "_count">,
): boolean => hasTotp(account) || hasPasskey(account);

/** True until the password is changed and a first method is set up. */
export const needsOnboarding = (account: Account): boolean =>
  account.passwordChangeRequired || !hasAuthMethod(account);

/** Columns of a user without 2FA. */
export const TOTP_DISABLED = {
  totpSecret: null,
  totpPendingSecret: null,
  totpBackupCodes: [],
  totpEnabledAt: null,
} satisfies Prisma.UserUpdateInput;

/** Removes every passkey and the 2FA of a user. */
export const removeAllAuthMethods = async (
  tx: Transaction,
  userId: string,
): Promise<void> => {
  await tx.webAuthnCredential.deleteMany({ where: { userId } });
  await tx.webAuthnChallenge.deleteMany({ where: { userId } });
  await tx.user.update({ where: { id: userId }, data: TOTP_DISABLED });
};

export class LastAuthMethodError extends Error {}

/**
 * Runs a removal, and cancels it if it leaves the account without any method.
 * The user is locked, so that two removals at once cannot both succeed.
 */
export const removeAuthMethod = <T>(
  userId: string,
  remove: (tx: Transaction) => Promise<T>,
): Promise<T> =>
  prisma.$transaction(async (tx) => {
    await tx.$queryRaw`SELECT "id" FROM "User" WHERE "id" = ${userId} FOR UPDATE`;
    const result = await remove(tx);
    const account = await tx.user.findUniqueOrThrow({
      where: { id: userId },
      select: accountSelect,
    });
    if (!hasAuthMethod(account)) throw new LastAuthMethodError();
    return result;
  });
