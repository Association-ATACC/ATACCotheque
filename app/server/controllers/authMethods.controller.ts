import { Request, Response } from "express";
import bcrypt from "bcryptjs";
import QRCode from "qrcode";
import speakeasy from "speakeasy";
import {
  generateRegistrationOptions,
  verifyRegistrationResponse,
  type AuthenticatorTransportFuture,
  type RegistrationResponseJSON,
} from "@simplewebauthn/server";
import {
  WEBAUTHN_ORIGIN as ORIGIN,
  WEBAUTHN_RP_ID as RP_ID,
} from "../config/env.js";
import {
  LastAuthMethodError,
  TOTP_DISABLED,
  removeAuthMethod,
} from "../lib/authMethods.js";
import { changePassword } from "../lib/password.js";
import prisma from "../lib/prisma.js";
import { generateBackupCodes, isValidTotp } from "../lib/totp.js";
import { isRecentLogin, refreshSession } from "../utils/jwtHelper.js";

const RP_NAME = "ATACCothèque";
const CHALLENGE_TTL_MS = 5 * 60 * 1000;
const MAX_NAME_LENGTH = 50;

const LAST_METHOD_ERROR =
  "C'est votre dernier moyen de connexion. Ajoutez-en un autre avant de le supprimer.";

/** Trimmed name of a passkey, or null if it is not usable. */
const parseName = (value: unknown): string | null => {
  const name = typeof value === "string" ? value.trim() : "";
  return name && name.length <= MAX_NAME_LENGTH ? name : null;
};

/** Changes can complete the onboarding, which the session must reflect. */
const completeOnboarding = async (req: Request, res: Response) => {
  if (req.jwtPayload && !req.jwtPayload.onboardingComplete) {
    await refreshSession(res, req.jwtPayload);
  }
};

/** GET /auth-methods: how the current user can log in. */
export const getAuthMethods = async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.userId },
    select: {
      lastPasswordChange: true,
      totpSecret: true,
      totpEnabledAt: true,
      totpBackupCodes: true,
      webauthnCredentials: {
        select: {
          id: true,
          name: true,
          backedUp: true,
          createdAt: true,
          lastUsedAt: true,
        },
        orderBy: { createdAt: "asc" },
      },
    },
  });
  if (!user) return res.status(404).json({ error: "Utilisateur non trouvé" });

  return res.status(200).json({
    passwordChangedAt: user.lastPasswordChange,
    passkeys: user.webauthnCredentials,
    totp: {
      enabled: user.totpSecret !== null,
      enabledAt: user.totpEnabledAt,
      backupCodesLeft: user.totpBackupCodes.length,
    },
    recentLogin: isRecentLogin(req.jwtPayload),
  });
};

/**
 * PUT /auth-methods/password: changes the password, at the first login or later.
 * Body: { oldPassword, newPassword }
 */
export const updatePassword = async (req: Request, res: Response) => {
  const { oldPassword, newPassword } = req.body ?? {};
  const error = await changePassword(
    req.userId as string,
    oldPassword,
    newPassword,
  );
  if (error) return res.status(400).json({ error });

  await completeOnboarding(req, res);
  return res.status(200).json({ message: "Mot de passe changé avec succès" });
};

/**
 * POST /auth-methods/passkeys/options: starts the registration of a passkey.
 * The client gives the result to startRegistration().
 */
export const getPasskeyOptions = async (req: Request, res: Response) => {
  const userId = req.userId as string;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      username: true,
      webauthnCredentials: { select: { id: true, transports: true } },
    },
  });
  if (!user) return res.status(404).json({ error: "Utilisateur non trouvé" });

  const options = await generateRegistrationOptions({
    rpName: RP_NAME,
    rpID: RP_ID,
    // Always the same, so that a device replaces the passkeys of this account
    // that were removed here, instead of listing them next to the new one.
    userID: new TextEncoder().encode(userId),
    userName: user.username,
    authenticatorSelection: {
      residentKey: "required",
      userVerification: "required",
    },
    // A device can only be registered once.
    excludeCredentials: user.webauthnCredentials.map((credential) => ({
      id: credential.id,
      transports: credential.transports as AuthenticatorTransportFuture[],
    })),
  });

  const challenge = {
    challenge: options.challenge,
    expiresAt: new Date(Date.now() + CHALLENGE_TTL_MS),
  };
  await prisma.webAuthnChallenge.upsert({
    where: { userId },
    create: { userId, ...challenge },
    update: challenge,
  });

  return res.status(200).json(options);
};

/**
 * POST /auth-methods/passkeys: registers a passkey.
 * Body: { name, response: RegistrationResponseJSON }
 */
export const addPasskey = async (req: Request, res: Response) => {
  const userId = req.userId as string;
  const { response } = req.body as { response?: RegistrationResponseJSON };
  const name = parseName(req.body.name);
  if (!name || !response) {
    return res.status(400).json({
      error: `Donnez à la passkey un nom de ${MAX_NAME_LENGTH} caractères au maximum.`,
    });
  }

  const stored = await prisma.webAuthnChallenge.findUnique({
    where: { userId },
  });
  await prisma.webAuthnChallenge.deleteMany({ where: { userId } });
  if (!stored || stored.expiresAt < new Date()) {
    return res
      .status(400)
      .json({ error: "Demande expirée. Recommencez l'enregistrement." });
  }

  const verification = await verifyRegistrationResponse({
    response,
    expectedChallenge: stored.challenge,
    expectedOrigin: ORIGIN,
    expectedRPID: RP_ID,
    // A passkey replaces the password: having the device is not enough, its
    // PIN or a biometric check is needed.
    requireUserVerification: true,
  }).catch((error) => {
    console.error("[Passkey] Registration refused:", error);
    return null;
  });
  if (!verification?.verified) {
    return res
      .status(400)
      .json({ error: "L'enregistrement de la passkey a échoué." });
  }

  const { credential, credentialDeviceType, credentialBackedUp } =
    verification.registrationInfo;
  try {
    await prisma.webAuthnCredential.create({
      data: {
        id: credential.id,
        userId,
        publicKey: Buffer.from(credential.publicKey),
        counter: BigInt(credential.counter),
        deviceType: credentialDeviceType,
        backedUp: credentialBackedUp,
        transports: credential.transports ?? [],
        name,
      },
    });
  } catch (error: any) {
    if (error?.code === "P2002") {
      return res
        .status(409)
        .json({ error: "Cette passkey est déjà enregistrée." });
    }
    throw error;
  }

  await completeOnboarding(req, res);
  return res.status(201).json({ message: "Passkey enregistrée" });
};

/** PATCH /auth-methods/passkeys/:id: renames a passkey. */
export const renamePasskey = async (
  req: Request<{ id: string }>,
  res: Response,
) => {
  const name = parseName(req.body.name);
  if (!name) {
    return res.status(400).json({
      error: `Le nom doit contenir entre 1 et ${MAX_NAME_LENGTH} caractères.`,
    });
  }

  const { count } = await prisma.webAuthnCredential.updateMany({
    where: { id: req.params.id, userId: req.userId },
    data: { name },
  });
  if (count === 0) return res.status(404).json({ error: "Passkey inconnue" });
  return res.status(200).json({ message: "Passkey renommée" });
};

/** DELETE /auth-methods/passkeys/:id */
export const deletePasskey = async (
  req: Request<{ id: string }>,
  res: Response,
) => {
  const userId = req.userId as string;
  try {
    const { count } = await removeAuthMethod(userId, (tx) =>
      tx.webAuthnCredential.deleteMany({
        where: { id: req.params.id, userId },
      }),
    );
    if (count === 0) return res.status(404).json({ error: "Passkey inconnue" });
    return res.status(200).json({ message: "Passkey supprimée" });
  } catch (error) {
    if (error instanceof LastAuthMethodError) {
      return res.status(409).json({ error: LAST_METHOD_ERROR });
    }
    throw error;
  }
};

/**
 * POST /auth-methods/totp/init: creates a TOTP secret and its QR code.
 * It only replaces the current one once a code confirms it.
 */
export const initTotp = async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.userId },
    select: { username: true },
  });
  if (!user) return res.status(404).json({ error: "Utilisateur non trouvé" });

  const secret = speakeasy.generateSecret({
    name: `ATACCothèque (${user.username})`,
  });
  await prisma.user.update({
    where: { id: req.userId },
    data: { totpPendingSecret: secret.base32 },
  });

  return res.status(200).json({
    secret: secret.base32,
    qrCode: await QRCode.toDataURL(secret.otpauth_url ?? ""),
  });
};

/**
 * POST /auth-methods/totp/verify: enables the 2FA with a first code.
 * Body: { code }. The backup codes are only ever returned here.
 */
export const enableTotp = async (req: Request, res: Response) => {
  const user = await prisma.user.findUnique({
    where: { id: req.userId },
    select: { totpPendingSecret: true },
  });
  if (!user) return res.status(404).json({ error: "Utilisateur non trouvé" });
  if (!user.totpPendingSecret) {
    return res.status(400).json({
      error: "La configuration de la 2FA n'a pas été commencée.",
    });
  }
  if (!isValidTotp(user.totpPendingSecret, req.body.code)) {
    return res.status(403).json({ error: "Le code est incorrect" });
  }

  const backupCodes = generateBackupCodes();
  await prisma.user.update({
    where: { id: req.userId },
    data: {
      totpSecret: user.totpPendingSecret,
      totpPendingSecret: null,
      totpEnabledAt: new Date(),
      totpBackupCodes: await Promise.all(
        backupCodes.map((code) => bcrypt.hash(code, 10)),
      ),
    },
  });

  await completeOnboarding(req, res);
  return res.status(200).json({ backupCodes });
};

/** DELETE /auth-methods/totp: the password can no longer be used to log in. */
export const disableTotp = async (req: Request, res: Response) => {
  const userId = req.userId as string;
  try {
    await removeAuthMethod(userId, (tx) =>
      tx.user.update({ where: { id: userId }, data: TOTP_DISABLED }),
    );
    return res.status(200).json({ message: "2FA désactivée" });
  } catch (error) {
    if (error instanceof LastAuthMethodError) {
      return res.status(409).json({ error: LAST_METHOD_ERROR });
    }
    throw error;
  }
};
