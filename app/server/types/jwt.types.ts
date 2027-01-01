import type { Session } from "@prisma/client";
import { JwtPayload } from "jsonwebtoken";

/**
 * Token émis immédiatement après validation du couple username/password.
 * N'accorde AUCUN accès aux ressources protégées.
 * Valable 5 minutes, consommé lors de la vérification 2FA.
 */
export interface PreAuthJwtPayload extends JwtPayload {
  type: "pre-auth";
  userId: string;
  username: string;
}

/**
 * Token émis après validation complète : passkey, ou mot de passe + 2FA (ou
 * mot de passe seul tant que l'onboarding n'est pas terminé).
 * Seul token accepté par verifyToken sur les routes protégées, tant que la
 * session qu'il désigne est ouverte en base.
 */
export interface SessionJwtPayload extends JwtPayload {
  type: "session";
  /** Missing from the tokens issued before the sessions were stored. */
  sessionId?: string;
}

/**
 * Union discriminante sur le champ `type`.
 * Permet au compilateur de rejeter statiquement toute confusion entre les deux tokens.
 */
export type AppJwtPayload = PreAuthJwtPayload | SessionJwtPayload;

declare module "express-serve-static-core" {
  interface Request {
    userId?: string;
    session?: Session;
  }
}
