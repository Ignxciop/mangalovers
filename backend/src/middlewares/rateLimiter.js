import rateLimit, { ipKeyGenerator } from "express-rate-limit";
import { config } from "../config/env.js";
import logger from "../config/logger.js";
import { ActivityLogService } from "../activityLog/activityLogService.js";

const SWEEP_INTERVAL_MS = 60 * 1000;
export const MAX_RATE_LIMIT_PERSISTENCE = 10_000;
const persistedRateLimits = new Map();

function sweepExpired(now) {
    for (const [key, expiresAt] of persistedRateLimits) {
        if (expiresAt <= now) persistedRateLimits.delete(key);
    }
}

const sweepTimer = setInterval(() => sweepExpired(Date.now()), SWEEP_INTERVAL_MS);
sweepTimer.unref();

const isDev = config.ENVIRONMENT === "development";

function limitsDisabled() {
    return isDev && process.env.RATE_LIMIT_FORCE !== "true";
}

export function ipKey(req) {
    return `ip:${ipKeyGenerator(req.ip || "unknown")}`;
}

export function userKey(req) {
    if (req.user?.userId) return `user:${req.user.userId}`;
    return ipKey(req);
}

export function routePattern(req) {
    const path = req.route?.path;
    const suffix = Array.isArray(path) ? path.join("|") : path || "";
    return `${req.baseUrl || ""}${suffix}`;
}

export function shouldPersistRateLimit(userId, route, windowMs) {
    const key = `${userId}:${route}`;
    const now = Date.now();
    const expiresAt = persistedRateLimits.get(key);

    if (expiresAt !== undefined && expiresAt > now) return false;

    if (!persistedRateLimits.has(key) && persistedRateLimits.size >= MAX_RATE_LIMIT_PERSISTENCE) {
        sweepExpired(now);
        if (persistedRateLimits.size >= MAX_RATE_LIMIT_PERSISTENCE) return false;
    }

    persistedRateLimits.set(key, now + windowMs);
    return true;
}

export function clearRateLimitPersistence() {
    persistedRateLimits.clear();
}

export function rateLimitHandler(message, windowMs) {
    return (req, res) => {
        const userId = req.user?.userId ?? null;
        const pattern = routePattern(req);
        const context = {
            route: req.originalUrl,
            method: req.method,
            ip: req.ip ?? null,
            userId,
        };
        const log = req.log || logger;

        log.warn(context, "Rate limit alcanzado");

        if (userId && shouldPersistRateLimit(userId, pattern, windowMs)) {
            ActivityLogService.logEvent(
                userId,
                "RATE_LIMIT",
                context,
                req.ip,
                req.headers["user-agent"],
            ).catch((error) => {
                log.error({ err: error, ...context }, "ActivityLog RATE_LIMIT error");
            });
        }

        res.status(429).json({ success: false, message });
    };
}

export function createLimiter({ windowMs, max, keyGenerator, message }) {
    const disabled = limitsDisabled();
    const effectiveWindowMs = disabled ? 60 * 1000 : windowMs;

    return rateLimit({
        windowMs: effectiveWindowMs,
        max: disabled ? 100_000 : max,
        keyGenerator,
        standardHeaders: true,
        legacyHeaders: false,
        handler: rateLimitHandler(message, effectiveWindowMs),
    });
}

export const generalLimiter = createLimiter({
    windowMs: 15 * 60 * 1000,
    max: 1500,
    keyGenerator: ipKey,
    message: "Demasiadas solicitudes, intenta de nuevo más tarde",
});

export const authLimiter = createLimiter({
    windowMs: 15 * 60 * 1000,
    max: 500,
    keyGenerator: ipKey,
    message: "Demasiadas solicitudes, intenta de nuevo más tarde",
});

export const heavyLimiter = createLimiter({
    windowMs: 60 * 1000,
    max: 120,
    keyGenerator: userKey,
    message: "Demasiadas solicitudes, intenta de nuevo más tarde",
});

export const favoriteLimiter = createLimiter({
    windowMs: 60 * 60 * 1000,
    max: 200,
    keyGenerator: userKey,
    message: "Demasiados cambios en favoritos",
});

export const friendLimiter = createLimiter({
    windowMs: 60 * 60 * 1000,
    max: 100,
    keyGenerator: ipKey,
    message: "Demasiadas solicitudes de amistad",
});

export const commentLimiter = createLimiter({
    windowMs: 60 * 60 * 1000,
    max: 60,
    keyGenerator: ipKey,
    message: "Demasiados comentarios, intenta de nuevo más tarde",
});

export const chatLimiter = createLimiter({
    windowMs: 60 * 60 * 1000,
    max: 60,
    keyGenerator: ipKey,
    message: "Demasiadas solicitudes, intenta de nuevo más tarde",
});

export const commentLikeLimiter = createLimiter({
    windowMs: 60 * 60 * 1000,
    max: 60,
    keyGenerator: ipKey,
    message: "Demasiados likes, intenta de nuevo más tarde",
});
