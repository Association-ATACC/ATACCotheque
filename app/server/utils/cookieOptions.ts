// Options de cookie partagées pour toute l'app
import { CookieOptions } from "express";
import { API_PREFIX, IS_PRODUCTION } from "../config/env.js";

/** A session ends after this time without any request. */
export const SESSION_IDLE_MS = 2 * 60 * 60 * 1000; // 2h

/** Cookie de session complet, renouvelé à chaque requête. */
export const cookieOptions: CookieOptions = {
  httpOnly: true,
  secure: IS_PRODUCTION,
  sameSite: "strict",
  maxAge: SESSION_IDLE_MS,
  path: `${API_PREFIX}/`,
};

/**
 * Cookie pre-auth — émis après validation des credentials, avant 2FA.
 * TTL court (5 min), accès restreint au path 2FA.
 */
export const preAuthCookieOptions: CookieOptions = {
  httpOnly: true,
  secure: IS_PRODUCTION,
  sameSite: "strict",
  maxAge: 5 * 60 * 1000, // 5 min
  path: `${API_PREFIX}/user/2fa`,
};
