const OLYMPUS_IMAGE_HOST = process.env.OLYMPUS_IMAGE_HOST || "https://zonaolympus.milkchoco.online";
const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);
const ALLOWED_HOSTS = new Set([
  "zonaolympus.milkchoco.online",
  "dashboard.olympusbiblioteca.com",
  "olympusbiblioteca.com",
  "visortmo.com",
  "leermangaesp.net",
  "images.leermangaesp.net",
  "mangalect.org",
  "images.mangalect.org",
  "img.leermangaesp.net",
]);

function isAllowedHost(hostname) {
  if (ALLOWED_HOSTS.has(hostname)) return true;
  for (const host of ALLOWED_HOSTS) {
    if (hostname === host || hostname.endsWith(`.${host}`)) return true;
  }
  return false;
}

function normalizeAbsoluteUrl(value) {
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    return null;
  }
  if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) return null;
  if (!parsed.hostname) return null;
  if (!isAllowedHost(parsed.hostname)) return value;
  return parsed.toString();
}

export function normalizeCoverUrl(value) {
  if (typeof value !== "string") return null;
  const trimmed = value.trim();
  if (!trimmed) return null;
  if (trimmed.startsWith("//")) {
    return normalizeAbsoluteUrl(`https:${trimmed}`);
  }
  if (trimmed.startsWith("/")) {
    if (!trimmed.startsWith("/img/")) return null;
    return `${OLYMPUS_IMAGE_HOST}${trimmed}`;
  }
  return normalizeAbsoluteUrl(trimmed);
}

export function isResolvableCoverUrl(value) {
  return normalizeCoverUrl(value) !== null;
}
