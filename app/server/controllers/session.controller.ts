import { Request, Response } from "express";
import prisma from "../lib/prisma.js";
import { cookieOptions } from "../utils/cookieOptions.js";

/** GET /sessions: the open sessions of the current user, last used first. */
export const getSessions = async (req: Request, res: Response) => {
  const sessions = await prisma.session.findMany({
    where: { userId: req.userId, expiresAt: { gt: new Date() } },
    select: { id: true, userAgent: true, createdAt: true, lastUsedAt: true },
    orderBy: { lastUsedAt: "desc" },
  });
  return res.status(200).json(
    sessions.map((session) => ({
      ...session,
      current: session.id === req.session?.id,
    })),
  );
};

/** DELETE /sessions/:id: closes one session of the current user. */
export const closeSession = async (
  req: Request<{ id: string }>,
  res: Response,
) => {
  const { id } = req.params;
  const { count } = await prisma.session.deleteMany({
    where: { id, userId: req.userId },
  });
  if (count === 0) {
    return res.status(404).json({ error: "Cette session est déjà fermée." });
  }
  if (id === req.session?.id) res.clearCookie("jwt", cookieOptions);
  return res.status(200).json({ message: "Session fermée" });
};

/** DELETE /sessions: closes all of them, including the current one. */
export const closeAllSessions = async (req: Request, res: Response) => {
  await prisma.session.deleteMany({ where: { userId: req.userId } });
  res.clearCookie("jwt", cookieOptions);
  return res.status(200).json({ message: "Sessions fermées" });
};
