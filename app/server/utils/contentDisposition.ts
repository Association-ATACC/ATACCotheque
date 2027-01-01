/**
 * Content-Disposition header that displays a file, and names it if it is saved.
 *
 * Headers only accept a few characters, so the real name is encoded, next to a
 * simplified one for old browsers.
 */
export const inlineFile = (name: string): string => {
  const simplified = name
    .normalize("NFD")
    .replace(/\p{Mark}/gu, "")
    .replace(/[^ -~]|["\\%]/g, "_");
  const encoded = encodeURIComponent(name).replace(
    /['()*]/g,
    (char) => `%${char.charCodeAt(0).toString(16).toUpperCase()}`,
  );
  return `inline; filename="${simplified}"; filename*=UTF-8''${encoded}`;
};
