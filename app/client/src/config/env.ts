const required = (name: string, value: string | undefined): string => {
  const trimmed = value?.trim();
  if (!trimmed) {
    throw new Error(`${name} environment variable is not defined.`);
  }
  return trimmed;
};

// In production, the server that serves this page also serves both paths.
const isProd = import.meta.env.PROD;

export const API_ENDPOINT = isProd
  ? "/api"
  : required("VITE_API_ENDPOINT", import.meta.env.VITE_API_ENDPOINT);

// The Meilisearch client only accepts absolute URLs.
export const MEILI_HOST = isProd
  ? `${window.location.origin}/meili`
  : required("VITE_MEILI_HOST", import.meta.env.VITE_MEILI_HOST);
