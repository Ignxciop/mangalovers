const DEFAULT_OLYMPUS_IMAGE_HOST = "https://zonaolympus.milkchoco.online";

// Hosts reales de imágenes detectados en código/BD de producción:
// - Olympus: zonaolympus.milkchoco.online sirve /img/... (relativas /img/...) y legacy dashboard/media.
// - Leermangaesp/Mangalect: images.mangalect.org (actual) e images.leermangaesp.net (legacy).
// - Manhwaweb: imagizer.imageshack.com.
// - Casos legacy puntuales detectados en BD: otakuteca.com, cdn.shademanga.com.
const ALLOWED_IMAGE_HOSTS = new Set([
  "zonaolympus.milkchoco.online",
  "dashboard.olympusbiblioteca.com",
  "media.imagesolymp.xyz",
  "images.mangalect.org",
  "images.leermangaesp.net",
  "imagizer.imageshack.com",
  "otakuteca.com",
  "cdn.shademanga.com",
]);

function loadConfiguredAllowedHosts() {
  const raw = process.env.ALLOWED_COVER_HOSTS;
  if (typeof raw !== "string" || !raw.trim()) return [];
  return raw
    .split(",")
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
}

const ALLOWED_PROTOCOLS = new Set(["http:", "https:"]);

function getOlympusImageHost() {
  const configured = process.env.OLYMPUS_IMAGE_HOST;
  const value = typeof configured === "string" && configured.trim() ? configured.trim() : DEFAULT_OLYMPUS_IMAGE_HOST;
  try {
    const parsed = new URL(value);
    if (!ALLOWED_PROTOCOLS.has(parsed.protocol)) return DEFAULT_OLYMPUS_IMAGE_HOST;
    if (!isAllowedImageHost(parsed.hostname)) return DEFAULT_OLYMPUS_IMAGE_HOST;
    if (parsed.username || parsed.password) return DEFAULT_OLYMPUS_IMAGE_HOST;
    if (!isAllowedPort(parsed)) return DEFAULT_OLYMPUS_IMAGE_HOST;
    return parsed.origin;
  } catch {
    return DEFAULT_OLYMPUS_IMAGE_HOST;
  }
}

function isAllowedPort(parsed) {
  if (!parsed.port) return true;
  return (parsed.protocol === "https:" && parsed.port === "443") || (parsed.protocol === "http:" && parsed.port === "80");
}

export function isAllowedImageHost(hostname) {
  if (typeof hostname !== "string" || !hostname) return false;
  const host = hostname.toLowerCase();
  // Comparación exacta por host: no se autorizan subdominios por defecto.
  if (ALLOWED_IMAGE_HOSTS.has(host)) return true;
  // Hosts configurados explícitamente por entorno: también comparación exacta.
  for (const allowed of loadConfiguredAllowedHosts()) {
    if (host === allowed) return true;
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
  if (parsed.username || parsed.password) return null;
  if (!parsed.hostname) return null;
  if (!isAllowedPort(parsed)) return null;
  if (!isAllowedImageHost(parsed.hostname)) return null;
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
    return normalizeAbsoluteUrl(`${getOlympusImageHost()}${trimmed}`);
  }
  if (!/^[a-zA-Z][a-zA-Z\d+.-]*:/.test(trimmed)) {
    return null;
  }
  return normalizeAbsoluteUrl(trimmed);
}

export function isResolvableCoverUrl(value) {
  return normalizeCoverUrl(value) !== null;
}

export function getAllowedImageHosts() {
  return [...ALLOWED_IMAGE_HOSTS];
}
