import path from "node:path";
import { FILES_DIR } from "../config/env.js";

const STORED_PREFIX = "files/";

/**
 * Converts an absolute path inside FILES_DIR to the form saved in the database
 * ("files/3/file-123.pdf"). It does not depend on where FILES_DIR lives, so a
 * database or a backup can move from one installation to another.
 */
export const toStoredPath = (absolutePath: string): string =>
  STORED_PREFIX +
  path.relative(FILES_DIR, absolutePath).split(path.sep).join("/");

/**
 * Resolves a path read from the database to an absolute path.
 * Supports every format ever stored: absolute, "../files/x", "files/x" and "x".
 *
 * Returns null when the result is outside of FILES_DIR.
 */
export const resolveStoredPath = (
  storedPath: string | null | undefined,
): string | null => {
  const raw = storedPath?.trim();
  if (!raw) return null;

  const absolute = path.isAbsolute(raw)
    ? path.normalize(raw)
    : path.resolve(FILES_DIR, raw.replace(/^(\.\.\/)?files\//, ""));

  const relative = path.relative(FILES_DIR, absolute);
  const isInside =
    relative !== "" &&
    relative !== ".." &&
    !relative.startsWith(`..${path.sep}`) &&
    !path.isAbsolute(relative);

  return isInside ? absolute : null;
};
