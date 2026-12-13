import dotenv from "dotenv";

dotenv.config({ quiet: true });

function requireEnv(key) {
    const value = process.env[key];
    if (!value) {
        throw new Error(`La variable de entorno ${key} es requerida`);
    }
    return value;
}

const ENVIRONMENT = process.env.ENVIRONMENT || process.env.NODE_ENV || "development";

function parseTrustProxyHops() {
    const fallback = ENVIRONMENT === "production" ? 2 : 1;
    const raw = process.env.TRUST_PROXY_HOPS;

    if (raw === undefined || raw.trim() === "") return fallback;

    const hops = Number(raw);
    if (!Number.isInteger(hops) || hops < 0) {
        throw new Error("La variable de entorno TRUST_PROXY_HOPS debe ser un entero mayor o igual a 0");
    }

    return hops;
}

export const config = {
    ENVIRONMENT,
    TRUST_PROXY_HOPS: parseTrustProxyHops(),
    PORT: process.env.PORT || 3000,
    JWT_SECRET: requireEnv("JWT_SECRET"),
    JWT_EXPIRES_IN: process.env.JWT_EXPIRES_IN || "15m",
    JWT_REFRESH_SECRET: requireEnv("JWT_REFRESH_SECRET"),
    JWT_REFRESH_EXPIRES_IN: process.env.JWT_REFRESH_EXPIRES_IN || "7d",
    VAPID_PUBLIC_KEY: requireEnv("VAPID_PUBLIC_KEY").trim(),
    VAPID_PRIVATE_KEY: requireEnv("VAPID_PRIVATE_KEY").trim(),
    VAPID_EMAIL: requireEnv("VAPID_EMAIL"),
    GOOGLE_CLIENT_ID: process.env.GOOGLE_CLIENT_ID || "",
};
