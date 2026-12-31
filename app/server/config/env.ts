import "dotenv/config";
import path from "node:path";

/**
 * The only place where the server reads its environment.
 *
 * Every variable except CLIENT_DIR is required and none has a fallback: a
 * missing or invalid one stops the server at startup, with the list of
 * everything to fix.
 */
const errors: string[] = [];

/** Reads a variable that must be defined, but can be empty to disable a feature. */
const readAllowingEmpty = (name: string): string => {
  const value = process.env[name];
  if (value === undefined) errors.push(`${name} is not defined`);
  return value?.trim() ?? "";
};

const read = (name: string): string => {
  const value = readAllowingEmpty(name);
  if (!value && process.env[name] !== undefined) {
    errors.push(`${name} is empty`);
  }
  return value;
};

const readOneOf = (name: string, allowed: string[]): string => {
  const value = read(name);
  if (value && !allowed.includes(value)) {
    errors.push(`${name} must be one of: ${allowed.join(", ")}`);
  }
  return value;
};

const readPort = (name: string): number => {
  const value = read(name);
  const port = Number(value);
  if (value && !(Number.isInteger(port) && port > 0 && port < 65536)) {
    errors.push(`${name} must be a port number`);
  }
  return port;
};

/** "/api/" -> "/api", "" -> "" */
const normalizePrefix = (value: string): string => {
  const trimmed = value.replace(/^\/+|\/+$/g, "");
  return trimmed ? `/${trimmed}` : "";
};

/**
 * Express accepts a hop count, a boolean or a list of trusted addresses.
 * See https://expressjs.com/en/guide/behind-proxies.html
 */
const parseTrustProxy = (value: string): string | number | boolean => {
  if (value === "true") return true;
  if (value === "false") return false;
  return /^\d+$/.test(value) ? Number(value) : value;
};

export const IS_PRODUCTION =
  readOneOf("NODE_ENV", ["production", "development"]) === "production";

export const HOST = read("HOST");
export const PORT = readPort("PORT");
export const TRUST_PROXY = parseTrustProxy(read("TRUST_PROXY"));
export const CORS_ORIGIN = read("CORS_ORIGIN");

/** Path under which the API is mounted, e.g. "/api". Empty: the root. */
export const API_PREFIX = normalizePrefix(readAllowingEmpty("API_PREFIX"));

export const DATABASE_URL = read("DATABASE_URL");

export const MEILI_HOST = read("MEILI_HOST").replace(/\/+$/, "");
export const MEILI_MASTER_KEY = read("MEILI_MASTER_KEY");

export const JWT_SECRET = read("JWT_SECRET");
export const WEBAUTHN_RP_ID = read("WEBAUTHN_RP_ID");
export const WEBAUTHN_ORIGIN = read("WEBAUTHN_ORIGIN");

/** Directory holding the past exams and their annexes. */
export const FILES_DIR = path.resolve(read("FILES_DIR"));

/** Directory holding the export/backup archives. */
export const EXPORT_DIR = path.resolve(read("EXPORT_DIR"));

/** Built frontend to serve. Unset or empty: only the API is exposed. */
const clientDir = process.env.CLIENT_DIR?.trim();
export const CLIENT_DIR = clientDir ? path.resolve(clientDir) : null;

if (errors.length > 0) {
  console.error(
    ["Invalid environment, stopping:", ...errors].join("\n  - "),
  );
  process.exit(1);
}
