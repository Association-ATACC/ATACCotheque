const isProd = import.meta.env.PROD;

const normalize = (value: string | undefined) => value?.trim();

const resolveMeiliHost = (value: string) => {
  if (!value.startsWith("/")) {
    return value;
  }

  if (typeof window !== "undefined" && window.location?.origin) {
    return `${window.location.origin}${value}`;
  }

  return value;
};

const apiEndpoint =
  normalize(import.meta.env.VITE_API_ENDPOINT) || (isProd ? "/api" : undefined);
// The backend proxies the search and adds the Meilisearch key itself.
const meiliHostRaw =
  normalize(import.meta.env.VITE_MEILI_HOST) ||
  (isProd ? "/meili" : "http://localhost:3000/meili");
const meiliHost = resolveMeiliHost(meiliHostRaw);

const isBrowserLocalhostLike = (value: string) => {
  if (value.startsWith("/")) {
    return false;
  }

  try {
    const parsed = new URL(value);
    return ["localhost", "127.0.0.1", "0.0.0.0"].includes(parsed.hostname);
  } catch {
    return /(^|\/\/)(localhost|127\.0\.0\.1|0\.0\.0\.0)(:\d+)?(\/|$)/i.test(
      value,
    );
  }
};

if (!apiEndpoint) {
  throw new Error("VITE_API_ENDPOINT environment variable is not defined.");
}

if (!meiliHost) {
  throw new Error("VITE_MEILI_HOST environment variable is not defined.");
}

if (isProd && isBrowserLocalhostLike(apiEndpoint)) {
  throw new Error(
    "VITE_API_ENDPOINT must not target localhost in production. Use '/api' or your public API URL.",
  );
}

export const API_ENDPOINT = apiEndpoint;
export const MEILI_HOST = meiliHost;
