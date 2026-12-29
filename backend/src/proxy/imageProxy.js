import axios from "axios";

const BLOCKED_DOMAINS = ["img1mw.xyz"];
export const MAX_IMAGE_BYTES = 15 * 1024 * 1024;
export const MAX_REDIRECTS = 3;

const BROWSER_HEADERS = {
  "User-Agent":
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36",
  Accept:
    "image/avif,image/webp,image/apng,image/svg+xml,image/*,*/*;q=0.8",
  "Accept-Language": "en-US,en;q=0.9,es;q=0.8",
  "Sec-Fetch-Site": "cross-site",
  "Sec-Fetch-Mode": "no-cors",
  "Sec-Fetch-Dest": "image",
  "Sec-Ch-Ua": '"Chromium";v="125", "Not.A/Brand";v="24"',
  "Sec-Ch-Ua-Mobile": "?0",
  "Sec-Ch-Ua-Platform": '"Windows"',
};

function proxyError(statusCode, message) {
  return Object.assign(new Error(message), { statusCode });
}

function parseUpstreamUrl(value, base) {
  try {
    const parsed = base ? new URL(value, base) : new URL(value);
    if (parsed.protocol !== "http:" && parsed.protocol !== "https:") return null;
    if (parsed.username || parsed.password) return null;
    return parsed;
  } catch {
    return null;
  }
}

function isBlockedImageHost(parsed) {
  const hostname = parsed.hostname.toLowerCase().replace(/\.$/, "");
  return BLOCKED_DOMAINS.some(
    (domain) => hostname === domain || hostname.endsWith(`.${domain}`),
  );
}

export function needsProxy(url) {
  const parsed = parseUpstreamUrl(url);
  return Boolean(parsed && isBlockedImageHost(parsed));
}

/**
 * Solo se proxean imágenes del CDN bloqueado. Se valida también cada salto
 * de redirección para evitar SSRF hacia la red interna o metadata cloud.
 */
export function validateUpstreamUrl(url, base) {
  const parsed = parseUpstreamUrl(url, base);
  if (!parsed) {
    throw proxyError(400, "URL de imagen inválida");
  }
  if (!isBlockedImageHost(parsed)) {
    throw proxyError(403, "Dominio de imagen no permitido");
  }
  return parsed;
}

export function proxyUrl(url) {
  if (!needsProxy(url)) return url;
  return `/api/proxy/image?url=${encodeURIComponent(url)}`;
}

export async function fetchProxiedImage(imageUrl, { signal } = {}) {
  let current = validateUpstreamUrl(imageUrl);

  for (let redirects = 0; ; redirects++) {
    const response = await axios.get(current.toString(), {
      responseType: "stream",
      headers: {
        ...BROWSER_HEADERS,
        Referer: `https://${current.hostname}/`,
      },
      timeout: 15000,
      maxRedirects: 0,
      maxContentLength: MAX_IMAGE_BYTES,
      maxBodyLength: MAX_IMAGE_BYTES,
      signal,
      validateStatus: (status) => status >= 200 && status < 400,
    });

    if (response.status >= 300 && response.status < 400) {
      response.data?.destroy?.();
      const location = response.headers.location;
      if (!location) {
        throw proxyError(502, "Redirección de imagen inválida");
      }
      if (redirects >= MAX_REDIRECTS) {
        throw proxyError(502, "Demasiadas redirecciones de imagen");
      }
      current = validateUpstreamUrl(location, current);
      continue;
    }

    return response;
  }
}
