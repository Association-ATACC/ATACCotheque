import type { Response } from "express";
import jwt from "jsonwebtoken";
import { JWT_SECRET } from "../config/env.js";
import { accountSelect, needsOnboarding } from "../lib/authMethods.js";
import prisma from "../lib/prisma.js";
import { PreAuthJwtPayload, SessionJwtPayload } from "../types/jwt.types.js";
import { cookieOptions } from "./cookieOptions.js";

export const PRE_AUTH_TTL_SECONDS = 5 * 60; // 5 mins

const SESSION_TTL = "7d"; // 7 jours

/** How long after a login the passkeys and the 2FA can be changed. */
const RECENT_LOGIN_SECONDS = 15 * 60;

const nowInSeconds = () => Math.floor(Date.now() / 1000);

export const isRecentLogin = (session?: SessionJwtPayload): boolean =>
  session?.authTime !== undefined &&
  nowInSeconds() - session.authTime < RECENT_LOGIN_SECONDS;

/**
 * Génère un pre-auth token (étape 1 du login). N'accorde aucun accès aux
 * ressources protégées. Valable PRE_AUTH_TTL_SECONDS secondes.
 */
export const generatePreAuthToken = (
  userId: string,
  username: string,
): string => {
  const payload: PreAuthJwtPayload = {
    type: "pre-auth",
    userId,
    username,
  };
  return jwt.sign(payload, JWT_SECRET, { expiresIn: PRE_AUTH_TTL_SECONDS });
};

const setSessionCookie = async (
  res: Response,
  userId: string,
  authTime: number,
) => {
  const user = await prisma.user.findUniqueOrThrow({
    where: { id: userId },
    select: {
      id: true,
      username: true,
      ...accountSelect,
      userRoles: {
        select: {
          role: {
            select: { id: true, name: true, color: true, permissions: true },
          },
        },
      },
    },
  });
  const requiredOnboarding = needsOnboarding(user);

  const payload: SessionJwtPayload = {
    type: "session",
    userId: user.id,
    username: user.username,
    authTime,
    onboardingComplete: !requiredOnboarding,
  };
  res.cookie(
    "jwt",
    jwt.sign(payload, JWT_SECRET, { expiresIn: SESSION_TTL }),
    cookieOptions,
  );

  return {
    id: user.id,
    username: user.username,
    roles: user.userRoles.map((ur) => ur.role),
    requiredOnboarding,
  };
};

/** Opens a session once the login is complete, and returns its user. */
export const openSession = (res: Response, userId: string) =>
  setSessionCookie(res, userId, nowInSeconds());

/** Updates the session after an onboarding step, without counting as a login. */
export const refreshSession = (res: Response, session: SessionJwtPayload) =>
  setSessionCookie(res, session.userId, session.authTime ?? 0);
