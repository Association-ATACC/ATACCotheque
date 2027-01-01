import { Request, Response, NextFunction } from "express";
import { findOpenSession } from "../lib/sessions.js";
import { cookieOptions } from "../utils/cookieOptions.js";

/** Requires an open session. */
export const verifyToken = async (
  req: Request,
  res: Response,
  next: NextFunction,
) => {
  const session = await findOpenSession(req);
  if (!session) {
    res.clearCookie("jwt", cookieOptions);
    return res.status(401).json({ error: "Accès non autorisé" });
  }

  req.userId = session.userId;
  req.session = session;

  // Renouveler le cookie pour prolonger la session
  res.cookie("jwt", req.cookies.jwt, cookieOptions);
  next();
};
