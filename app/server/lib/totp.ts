import { randomInt } from "node:crypto";
import bcrypt from "bcryptjs";
import speakeasy from "speakeasy";
import prisma from "./prisma.js";

const BACKUP_CODE_COUNT = 10;
const BACKUP_CODE_LENGTH = 6;
const BACKUP_CODE_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789";

export const isValidTotp = (secret: string, code: unknown): boolean =>
  typeof code === "string" &&
  /^\d{6}$/.test(code) &&
  speakeasy.totp.verify({
    secret,
    encoding: "base32",
    token: code,
    window: 1,
  });

export const generateBackupCodes = (): string[] =>
  Array.from({ length: BACKUP_CODE_COUNT }, () =>
    Array.from(
      { length: BACKUP_CODE_LENGTH },
      () => BACKUP_CODE_ALPHABET[randomInt(BACKUP_CODE_ALPHABET.length)],
    ).join(""),
  );

/**
 * Checks the second step of a login: a TOTP code, or a backup code, which is
 * then consumed.
 */
export const verifySecondFactor = async (
  userId: string,
  code: unknown,
): Promise<boolean> => {
  if (typeof code !== "string" || !/^[A-Z0-9]{6}$/.test(code)) return false;

  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: { totpSecret: true, totpBackupCodes: true },
  });
  if (!user?.totpSecret) return false;
  if (isValidTotp(user.totpSecret, code)) return true;

  for (const backupCode of user.totpBackupCodes) {
    if (await bcrypt.compare(code, backupCode)) {
      await prisma.user.update({
        where: { id: userId },
        data: {
          totpBackupCodes: {
            set: user.totpBackupCodes.filter((c) => c !== backupCode),
          },
        },
      });
      return true;
    }
  }
  return false;
};
