import { Request, Response } from "express";
import jwt from "jsonwebtoken";
import prisma from "../lib/prisma.js";
import { JWT_SECRET } from "../config/env.js";
import {
  accountSelect,
  hasAuthMethod,
  removeAllAuthMethods,
} from "../lib/authMethods.js";
import { verifySecondFactor } from "../lib/totp.js";
import { preAuthCookieOptions } from "../utils/cookieOptions.js";
import { closeOtherSessions, openSession } from "../lib/sessions.js";
import type { PreAuthJwtPayload } from "../types/jwt.types.js";

/**
 * Extrait et valide le pre-auth token depuis le cookie.
 * Retourne le payload ou null si absent / invalide / expiré.
 */
function extractPreAuthPayload(req: Request): PreAuthJwtPayload | null {
  const token = req.cookies?.pre_auth_jwt;
  if (!token) return null;

  try {
    const decoded = jwt.verify(token, JWT_SECRET);
    if (
      typeof decoded !== "object" ||
      !decoded ||
      (decoded as PreAuthJwtPayload).type !== "pre-auth" ||
      !(decoded as PreAuthJwtPayload).userId
    ) {
      return null;
    }
    return decoded as PreAuthJwtPayload;
  } catch {
    return null;
  }
}

/**
 * Vérifie le code de la 2FA, seconde étape de la connexion par mot de passe,
 * puis échange le pre-auth cookie contre un vrai cookie de session.
 *
 * POST /user/2fa/verify
 * Body : { code: string } (code TOTP ou code de secours)
 */
export const verifyTwoFactorLogin = async (req: Request, res: Response) => {
  const preAuth = extractPreAuthPayload(req);
  if (!preAuth) {
    res.clearCookie("pre_auth_jwt", preAuthCookieOptions);
    return res
      .status(401)
      .json({ error: "Session 2FA expirée. Reconnectez-vous." });
  }

  if (!(await verifySecondFactor(preAuth.userId, req.body?.code))) {
    return res.status(401).json({ error: "Code 2FA invalide." });
  }

  res.clearCookie("pre_auth_jwt", preAuthCookieOptions);
  return res.status(200).json(await openSession(req, res, preAuth.userId));
};

/**
 * Removes all the passkeys and the 2FA of a user who cannot log in anymore, and
 * closes their sessions.
 * The next login only asks for the password, then for a new method.
 *
 * DELETE /user/:userId/auth-methods
 */
export const resetAuthMethods = async (
  req: Request<{ userId: string }>,
  res: Response,
) => {
  const { userId } = req.params;
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: accountSelect,
  });

  if (!user) {
    return res.status(404).json({ error: "Utilisateur non trouvé." });
  }
  if (!hasAuthMethod(user)) {
    return res
      .status(400)
      .json({ error: "Cet utilisateur n'a ni passkey ni 2FA." });
  }

  await prisma.$transaction(async (tx) => {
    await removeAllAuthMethods(tx, userId);
    await closeOtherSessions(tx, userId, req.session?.id);
  });
  return res
    .status(200)
    .json({ message: "Passkeys et 2FA réinitialisées avec succès." });
};
