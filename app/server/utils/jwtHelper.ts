import jwt from "jsonwebtoken";
import { JWT_SECRET } from "../config/env.js";
import { PreAuthJwtPayload } from "../types/jwt.types.js";

export const PRE_AUTH_TTL_SECONDS = 5 * 60; // 5 mins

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
