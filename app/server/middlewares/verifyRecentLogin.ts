import { Request, Response, NextFunction } from "express";
import { accountSelect, hasAuthMethod } from "../lib/authMethods.js";
import prisma from "../lib/prisma.js";
import { isRecentLogin } from "../utils/jwtHelper.js";

/**
 * Requires a login in the last minutes. Otherwise, a few seconds on a computer
 * left unlocked would be enough to add a passkey and keep the account.
 *
 * Accounts without any method are still in their onboarding: they pass.
 */
export const verifyRecentLogin = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (isRecentLogin(req.jwtPayload)) return next();

  const account = await prisma.user.findUnique({
    where: { id: req.userId },
    select: accountSelect,
  });
  if (account && !hasAuthMethod(account)) return next();

  return res.status(403).json({
    error:
      "Reconnectez-vous pour modifier vos passkeys ou votre double authentification.",
  });
};
