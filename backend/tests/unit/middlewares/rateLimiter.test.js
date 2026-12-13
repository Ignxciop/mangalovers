import { describe, it, expect, vi, beforeEach, afterEach } from "vitest";
import {
    ipKey,
    userKey,
    routePattern,
    shouldPersistRateLimit,
    rateLimitHandler,
    clearRateLimitPersistence,
    MAX_RATE_LIMIT_PERSISTENCE,
} from "../../../src/middlewares/rateLimiter.js";
import { ActivityLogService } from "../../../src/activityLog/activityLogService.js";

const WINDOW_MS = 60 * 60 * 1000;

function mockReq(overrides = {}) {
    return {
        originalUrl: "/api/favorites",
        baseUrl: "/api/favorites",
        route: { path: "/" },
        method: "POST",
        ip: "203.0.113.9",
        headers: { "user-agent": "vitest" },
        log: { warn: vi.fn(), error: vi.fn() },
        ...overrides,
    };
}

function mockRes() {
    return {
        status: vi.fn().mockReturnThis(),
        json: vi.fn().mockReturnThis(),
    };
}

describe("ipKey", () => {
    it("usa la IP del request", () => {
        expect(ipKey({ ip: "203.0.113.9" })).toBe("ip:203.0.113.9");
    });

    it("agrupa IPv6 por subred", () => {
        expect(ipKey({ ip: "2001:db8::1" })).toBe("ip:2001:db8::/56");
    });

    it("cae en unknown cuando no hay IP", () => {
        expect(ipKey({ ip: undefined })).toBe("ip:unknown");
    });
});

describe("userKey", () => {
    it("prioriza el userId autenticado", () => {
        expect(userKey({ ip: "203.0.113.9", user: { userId: "user-1" } })).toBe("user:user-1");
    });

    it("cae a la IP cuando no hay usuario", () => {
        expect(userKey({ ip: "203.0.113.9" })).toBe("ip:203.0.113.9");
    });

    it("cae a la IP cuando el usuario no tiene userId", () => {
        expect(userKey({ ip: "203.0.113.9", user: {} })).toBe("ip:203.0.113.9");
    });
});

describe("routePattern", () => {
    it("usa el patrón de ruta en lugar de la URL concreta", () => {
        expect(routePattern({ baseUrl: "/api/favorites", route: { path: "/:seriesId" } }))
            .toBe("/api/favorites/:seriesId");
    });

    it("cae a baseUrl cuando la ruta no está montada", () => {
        expect(routePattern({ baseUrl: "/api/friends/request" })).toBe("/api/friends/request");
    });

    it("normaliza rutas declaradas como arreglo", () => {
        expect(routePattern({ baseUrl: "/api/x", route: { path: ["/a", "/b"] } })).toBe("/api/x/a|/b");
    });
});

describe("tope del Map de persistencia", () => {
    beforeEach(() => {
        clearRateLimitPersistence();
    });

    afterEach(() => {
        vi.useRealTimers();
    });

    it("no persiste claves nuevas cuando el Map está lleno y sin vencidas", () => {
        for (let i = 0; i < MAX_RATE_LIMIT_PERSISTENCE; i++) {
            expect(shouldPersistRateLimit(`user-${i}`, "/api/favorites", WINDOW_MS)).toBe(true);
        }

        expect(shouldPersistRateLimit("user-nuevo", "/api/favorites", WINDOW_MS)).toBe(false);
    });

    it("libera las entradas vencidas antes de rechazar por tope", () => {
        vi.useFakeTimers();

        for (let i = 0; i < MAX_RATE_LIMIT_PERSISTENCE; i++) {
            shouldPersistRateLimit(`user-${i}`, "/api/favorites", 1000);
        }

        expect(shouldPersistRateLimit("user-antes", "/api/favorites", WINDOW_MS)).toBe(false);

        vi.setSystemTime(Date.now() + 1001);

        expect(shouldPersistRateLimit("user-despues", "/api/favorites", WINDOW_MS)).toBe(true);
    });
});

describe("rateLimitHandler", () => {
    beforeEach(() => {
        clearRateLimitPersistence();
        vi.spyOn(ActivityLogService, "logEvent").mockResolvedValue({ id: "activity-1" });
    });

    afterEach(() => {
        vi.restoreAllMocks();
        vi.useRealTimers();
    });

    it("responde 429 con el mensaje", () => {
        const req = mockReq();
        const res = mockRes();

        rateLimitHandler("Demasiados cambios en favoritos", WINDOW_MS)(req, res);

        expect(res.status).toHaveBeenCalledWith(429);
        expect(res.json).toHaveBeenCalledWith({
            success: false,
            message: "Demasiados cambios en favoritos",
        });
    });

    it("registra en el log aunque no haya usuario", () => {
        const req = mockReq();
        const res = mockRes();

        rateLimitHandler("Demasiados cambios en favoritos", WINDOW_MS)(req, res);

        expect(req.log.warn).toHaveBeenCalledOnce();
        const [context, message] = req.log.warn.mock.calls[0];
        expect(message).toBe("Rate limit alcanzado");
        expect(context).toMatchObject({
            route: "/api/favorites",
            method: "POST",
            ip: "203.0.113.9",
            userId: null,
        });
        expect(ActivityLogService.logEvent).not.toHaveBeenCalled();
    });

    it("persiste el evento con userId, IP y ruta cuando hay usuario", async () => {
        const req = mockReq({ user: { userId: "user-1" } });
        const res = mockRes();

        rateLimitHandler("Demasiados cambios en favoritos", WINDOW_MS)(req, res);

        await vi.waitFor(() => {
            expect(ActivityLogService.logEvent).toHaveBeenCalledOnce();
        });

        expect(ActivityLogService.logEvent).toHaveBeenCalledWith(
            "user-1",
            "RATE_LIMIT",
            expect.objectContaining({
                route: "/api/favorites",
                method: "POST",
                ip: "203.0.113.9",
                userId: "user-1",
            }),
            "203.0.113.9",
            "vitest",
        );
    });

    it("persiste una sola vez tras 50 rechazos del mismo usuario y ruta", () => {
        const req = mockReq({ user: { userId: "user-1" } });
        const handler = rateLimitHandler("Demasiados cambios en favoritos", WINDOW_MS);

        for (let i = 0; i < 50; i++) {
            handler(req, mockRes());
        }

        expect(req.log.warn).toHaveBeenCalledTimes(50);
        expect(ActivityLogService.logEvent).toHaveBeenCalledOnce();
    });

    it("colapsa los parámetros dinámicos de la ruta en una sola persistencia", () => {
        const handler = rateLimitHandler("Demasiados cambios en favoritos", WINDOW_MS);

        for (const id of [1, 2, 3]) {
            handler(mockReq({
                user: { userId: "user-1" },
                originalUrl: `/api/favorites/${id}`,
                route: { path: "/:seriesId" },
            }), mockRes());
        }

        expect(ActivityLogService.logEvent).toHaveBeenCalledOnce();
        expect(ActivityLogService.logEvent).toHaveBeenCalledWith(
            "user-1",
            "RATE_LIMIT",
            expect.objectContaining({ route: "/api/favorites/1" }),
            "203.0.113.9",
            "vitest",
        );
    });

    it("deduplica por usuario y por ruta", () => {
        const handler = rateLimitHandler("Demasiados cambios en favoritos", WINDOW_MS);
        const sameUserOtherRoute = mockReq({
            user: { userId: "user-1" },
            originalUrl: "/api/favorites/42",
            route: { path: "/:seriesId" },
        });
        const otherUser = mockReq({ user: { userId: "user-2" } });

        handler(mockReq({ user: { userId: "user-1" } }), mockRes());
        handler(mockReq({ user: { userId: "user-1" } }), mockRes());
        expect(ActivityLogService.logEvent).toHaveBeenCalledOnce();

        handler(sameUserOtherRoute, mockRes());
        expect(ActivityLogService.logEvent).toHaveBeenCalledTimes(2);

        handler(otherUser, mockRes());
        expect(ActivityLogService.logEvent).toHaveBeenCalledTimes(3);
    });

    it("vuelve a persistir cuando expira la ventana del limiter", () => {
        vi.useFakeTimers();
        const handler = rateLimitHandler("Demasiados cambios en favoritos", WINDOW_MS);
        const req = mockReq({ user: { userId: "user-1" } });

        handler(req, mockRes());
        handler(req, mockRes());
        expect(ActivityLogService.logEvent).toHaveBeenCalledOnce();

        vi.setSystemTime(Date.now() + WINDOW_MS + 1);

        handler(req, mockRes());
        expect(ActivityLogService.logEvent).toHaveBeenCalledTimes(2);
    });

    it("no rompe la respuesta si falla el registro", async () => {
        ActivityLogService.logEvent.mockRejectedValue(new Error("db caída"));
        const req = mockReq({ user: { userId: "user-1" } });
        const res = mockRes();

        rateLimitHandler("Demasiados cambios en favoritos", WINDOW_MS)(req, res);

        await vi.waitFor(() => {
            expect(req.log.error).toHaveBeenCalledOnce();
        });
        expect(res.status).toHaveBeenCalledWith(429);
    });
});
