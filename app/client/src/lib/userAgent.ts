/** The first match wins: many browsers also claim to be Chrome or Safari. */
const BROWSERS: [RegExp, string][] = [
  [/Edg/, "Edge"],
  [/OPR/, "Opera"],
  [/SamsungBrowser/, "Samsung Internet"],
  [/Firefox|FxiOS/, "Firefox"],
  [/Chrome|CriOS/, "Chrome"],
  [/Safari/, "Safari"],
];

const SYSTEMS: [RegExp, string][] = [
  [/Android/, "Android"],
  [/iPhone/, "iPhone"],
  [/iPad/, "iPad"],
  [/CrOS/, "ChromeOS"],
  [/Windows/, "Windows"],
  [/Mac OS X/, "macOS"],
  [/Linux/, "Linux"],
];

const find = (list: [RegExp, string][], userAgent: string) =>
  list.find(([pattern]) => pattern.test(userAgent))?.[1];

/** Readable name of a device, such as "Firefox sur Linux". */
export const describeUserAgent = (userAgent: string): string => {
  const browser = find(BROWSERS, userAgent) ?? "Navigateur inconnu";
  const system = find(SYSTEMS, userAgent);
  return system ? `${browser} sur ${system}` : browser;
};

export const isMobileUserAgent = (userAgent: string): boolean =>
  /Android|iPhone|iPad/.test(userAgent);
