import type { Request, Response } from "express";
import jwt from "jsonwebtoken";
import { JWT_SECRET } from "../config/env.js";
import type { AppJwtPayload, SessionJwtPayload } from "../types/jwt.types.js";
import { SESSION_IDLE_MS, cookieOptions } from "../utils/cookieOptions.js";
import { accountSelect, needsOnboarding } from "./authMethods.js";
import prisma from "./prisma.js";

/** A session ends after this time, even if it is still used. */
const SESSION_MAX_MS = 7 * 24 * 60 * 60 * 1000;

/** The last use is only saved this often, not on every request. */
const LAST_USE_PRECISION_MS = 60 * 1000;

/** How long after a login the passkeys and the 2FA can be changed. */
const RECENT_LOGIN_MS = 15 * 60 * 1000;

const MAX_USER_AGENT_LENGTH = 500;

/** The part of a transaction used here. */
type Transaction = Pick<typeof prisma, "session">;

const getExpiry = (createdAt: Date, lastUsedAt: Date): Date =>
  new Date(
    Math.min(
      createdAt.getTime() + SESSION_MAX_MS,
      lastUsedAt.getTime() + SESSION_IDLE_MS,
    ),
  );

export const isRecentLogin = (session?: { createdAt: Date }): boolean =>
  session !== undefined &&
  Date.now() - session.createdAt.getTime() < RECENT_LOGIN_MS;

/** What the client needs to know about the logged-in user. */
export const getSessionUser = async (userId: string) => {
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
  return {
    id: user.id,
    username: user.username,
    roles: user.userRoles.map((ur) => ur.role),
    requiredOnboarding: needsOnboarding(user),
  };
};

/** Opens a session once the login is complete, and returns its user. */
export const openSession = async (
  req: Request,
  res: Response,
  userId: string,
) => {
  const now = new Date();
  await prisma.session.deleteMany({ where: { expiresAt: { lt: now } } });
  const session = await prisma.session.create({
    data: {
      userId,
      userAgent: (req.get("user-agent") ?? "").slice(0, MAX_USER_AGENT_LENGTH),
      createdAt: now,
      lastUsedAt: now,
      expiresAt: getExpiry(now, now),
    },
  });

  const payload: SessionJwtPayload = { type: "session", sessionId: session.id };
  res.cookie(
    "jwt",
    jwt.sign(payload, JWT_SECRET, { expiresIn: SESSION_MAX_MS / 1000 }),
    cookieOptions,
  );
  return getSessionUser(userId);
};

/** Id of the session of a token, or null if the server did not sign it. */
const readSessionId = (token: string): string | null => {
  try {
    const payload = jwt.verify(token, JWT_SECRET) as AppJwtPayload;
    return payload.type === "session" ? (payload.sessionId ?? null) : null;
  } catch {
    return null;
  }
};

/** The open session of a request, which counts as used, or null. */
export const findOpenSession = async (req: Request) => {
  const token = req.cookies?.jwt;
  const id = token && readSessionId(token);
  if (!id) return null;

  const now = new Date();
  const session = await prisma.session.findUnique({ where: { id } });
  if (!session || session.expiresAt <= now) return null;

  if (now.getTime() - session.lastUsedAt.getTime() > LAST_USE_PRECISION_MS) {
    // It can have been closed in the meantime: nothing is updated then.
    await prisma.session.updateMany({
      where: { id },
      data: {
        lastUsedAt: now,
        expiresAt: getExpiry(session.createdAt, now),
      },
    });
  }
  return session;
};

/** Closes the sessions of a user, except the one that asks for it, if any. */
export const closeOtherSessions = (
  tx: Transaction,
  userId: string,
  currentSessionId?: string,
) =>
  tx.session.deleteMany({
    where: { userId, id: { not: currentSessionId } },
  });
