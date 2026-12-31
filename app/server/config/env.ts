import "dotenv/config";
import path from "node:path";

const read = (name: string): string | undefined => {
  const value = process.env[name]?.trim();
  return value ? value : undefined;
};

/** "/api/" -> "/api", "" -> "" */
const normalizePrefix = (value: string | undefined): string => {
  const trimmed = (value ?? "").replace(/^\/+|\/+$/g, "");
  return trimmed ? `/${trimmed}` : "";
};

/**
 * Express accepts a hop count, a boolean or a list of trusted addresses.
 * See https://expressjs.com/en/guide/behind-proxies.html
 */
const parseTrustProxy = (
  value: string | undefined,
): string | number | boolean => {
  if (value === undefined) return 1;
  if (value === "true") return true;
  if (value === "false") return false;
  return /^\d+$/.test(value) ? Number(value) : value;
};

/** Directory holding the past exams and their annexes. */
export const FILES_DIR = path.resolve(
  read("FILES_DIR") ?? read("UPLOAD_DIR") ?? "files",
);

/** Directory holding the export/backup archives. */
export const EXPORT_DIR = path.resolve(read("EXPORT_DIR") ?? "export");

/** Built frontend to serve. When unset, only the API is exposed. */
export const CLIENT_DIR = read("CLIENT_DIR")
  ? path.resolve(read("CLIENT_DIR")!)
  : undefined;

/** Path under which the API is mounted, e.g. "/api". Defaults to the root. */
export const API_PREFIX = normalizePrefix(read("API_PREFIX"));

export const HOST = read("HOST");
export const PORT = Number(read("PORT") ?? 3000);
export const TRUST_PROXY = parseTrustProxy(read("TRUST_PROXY"));
export const CORS_ORIGIN = read("CORS_ORIGIN") ?? "http://localhost:5173";
