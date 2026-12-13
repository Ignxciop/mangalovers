import express from "express";
import request from "supertest";
import { describe, it, expect, beforeAll, afterAll, afterEach, beforeEach, vi } from "vitest";
import {
    createLimiter,
    ipKey,
    userKey,
    favoriteLimiter,
    heavyLimiter,
    clearRateLimitPersistence,
} from "../../src/middlewares/rateLimiter.js";
import favoriteRoutes from "../../src/favorite/favoriteRoutes.js";
import readRoutes from "../../src/read/readRoutes.js";
import mangaRoutes from "../../src/manga/mangaRoutes.js";
import { authenticate, optionalAuthenticate } from "../../src/middlewares/auth.js";
import { ActivityLogService } from "../../src/activityLog/activityLogService.js";
import { config } from "../../src/config/env.js";

const CLIENT_A = "203.0.113.10";
const CLIENT_B = "198.51.100.20";
const PROXY_A = "10.0.0.1";
const PROXY_B = "10.0.0.2";

let previousForceValue;

beforeAll(() => {
    previousForceValue = process.env.RATE_LIMIT_FORCE;
    process.env.RATE_LIMIT_FORCE = "true";
});

afterAll(() => {
    if (previousForceValue === undefined) delete process.env.RATE_LIMIT_FORCE;
    else process.env.RATE_LIMIT_FORCE = previousForceValue;
});

beforeEach(() => {
    clearRateLimitPersistence();
    vi.spyOn(ActivityLogService, "logEvent").mockResolvedValue({ id: "activity-test" });
});

function buildIpLimitedApp({ hops, max = 2 }) {
    const app = express();
    app.set("trust proxy", hops);
    app.use("/api", createLimiter({
        windowMs: 60 * 1000,
        max,
        keyGenerator: ipKey,
        message: "Demasiadas solicitudes",
    }));
    app.get("/api/ping", (req, res) => res.json({ ip: req.ip }));
    return app;
}

function buildFavoritesLikeApp({ hops = 2, max = 2 } = {}) {
    const app = express();
    app.set("trust proxy", hops);

    const stubAuth = (req, _res, next) => {
        req.user = req.headers["x-test-user"] ? { userId: req.headers["x-test-user"] } : null;
        next();
    };

    const limiter = createLimiter({
        windowMs: 60 * 1000,
        max,
        keyGenerator: userKey,
        message: "Demasiados cambios en favoritos",
    });

    const router = express.Router();
    router.get("/", stubAuth, (_req, res) => res.json({ ok: true }));
    router.post("/", stubAuth, limiter, (_req, res) => res.status(201).json({ ok: true }));
    router.delete("/:id", stubAuth, limiter, (_req, res) => res.json({ ok: true }));

    app.use("/api/favorites", router);
    return app;
}

function handlersOf(router, method, path) {
    const layer = router.stack.find(
        (candidate) => candidate.route && candidate.route.path === path && candidate.route.methods[method],
    );
    if (!layer) throw new Error(`No existe la ruta ${method.toUpperCase()} ${path}`);
    return layer.route.stack.map((step) => step.handle);
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe("trust proxy y buckets por IP", () => {
    it("con TRUST_PROXY_HOPS=3 resuelve al cliente y separa buckets por IP", async () => {
        const app = buildIpLimitedApp({ hops: 3, max: 2 });
        const forwardedA = `${CLIENT_A}, ${PROXY_A}, ${PROXY_B}`;
        const forwardedB = `${CLIENT_B}, ${PROXY_A}, ${PROXY_B}`;

        const first = await request(app).get("/api/ping").set("X-Forwarded-For", forwardedA).expect(200);
        expect(first.body.ip).toBe(CLIENT_A);

        await request(app).get("/api/ping").set("X-Forwarded-For", forwardedA).expect(200);
        await request(app).get("/api/ping").set("X-Forwarded-For", forwardedA).expect(429);

        await request(app).get("/api/ping").set("X-Forwarded-For", forwardedB).expect(200);
    });

    it("con TRUST_PROXY_HOPS=1 todos los clientes comparten el bucket del proxy", async () => {
        const app = buildIpLimitedApp({ hops: 1, max: 2 });
        const forwardedA = `${CLIENT_A}, ${PROXY_B}`;
        const forwardedB = `${CLIENT_B}, ${PROXY_B}`;

        const first = await request(app).get("/api/ping").set("X-Forwarded-For", forwardedA).expect(200);
        expect(first.body.ip).toBe(PROXY_B);

        await request(app).get("/api/ping").set("X-Forwarded-For", forwardedA).expect(200);
        await request(app).get("/api/ping").set("X-Forwarded-For", forwardedA).expect(429);

        await request(app).get("/api/ping").set("X-Forwarded-For", forwardedB).expect(429);
    });
});

describe("topología de producción (cloudflared y nginx como dos saltos)", () => {
    it("con TRUST_PROXY_HOPS=2 y socket nginx, XFF visitante, cloudflared resuelve al visitante", async () => {
        const app = buildIpLimitedApp({ hops: 2, max: 2 });
        const forwardedA = `${CLIENT_A}, ${PROXY_B}`;
        const forwardedB = `${CLIENT_B}, ${PROXY_B}`;

        const first = await request(app).get("/api/ping").set("X-Forwarded-For", forwardedA).expect(200);
        expect(first.body.ip).toBe(CLIENT_A);

        await request(app).get("/api/ping").set("X-Forwarded-For", forwardedA).expect(200);
        await request(app).get("/api/ping").set("X-Forwarded-For", forwardedA).expect(429);

        await request(app).get("/api/ping").set("X-Forwarded-For", forwardedB).expect(200);
    });

    it("un prefijo falsificado no cambia req.ip ni evade el bucket del visitante", async () => {
        const app = buildIpLimitedApp({ hops: 2, max: 2 });
        const forged = `203.0.113.250, ${CLIENT_A}, ${PROXY_B}`;

        const first = await request(app).get("/api/ping").set("X-Forwarded-For", forged).expect(200);
        expect(first.body.ip).toBe(CLIENT_A);

        await request(app).get("/api/ping").set("X-Forwarded-For", forged).expect(200);

        await request(app)
            .get("/api/ping")
            .set("X-Forwarded-For", `${CLIENT_A}, ${PROXY_B}`)
            .expect(429);
    });
});

describe("presupuesto separado entre lecturas y escrituras de favoritos", () => {
    it("los GET no consumen el límite de POST ni DELETE", async () => {
        const app = buildFavoritesLikeApp({ max: 2 });

        for (let i = 0; i < 5; i++) {
            await request(app).get("/api/favorites").set("x-test-user", "user-1").expect(200);
        }

        await request(app).post("/api/favorites").set("x-test-user", "user-1").expect(201);
        await request(app).post("/api/favorites").set("x-test-user", "user-1").expect(201);
        await request(app).post("/api/favorites").set("x-test-user", "user-1").expect(429);

        await request(app).get("/api/favorites").set("x-test-user", "user-1").expect(200);
        await request(app).delete("/api/favorites/1").set("x-test-user", "user-1").expect(429);
    });

    it("al bloquear a un usuario, el otro sigue operando", async () => {
        const app = buildFavoritesLikeApp({ max: 1 });

        await request(app).post("/api/favorites").set("x-test-user", "user-1").expect(201);
        await request(app).post("/api/favorites").set("x-test-user", "user-1").expect(429);

        await request(app).post("/api/favorites").set("x-test-user", "user-2").expect(201);
        await request(app).get("/api/favorites").set("x-test-user", "user-2").expect(200);
    });

    it("al bloquear al segundo usuario, el primero sigue operando", async () => {
        const app = buildFavoritesLikeApp({ max: 1 });

        await request(app).post("/api/favorites").set("x-test-user", "user-2").expect(201);
        await request(app).post("/api/favorites").set("x-test-user", "user-2").expect(429);

        await request(app).post("/api/favorites").set("x-test-user", "user-1").expect(201);
        await request(app).get("/api/favorites").set("x-test-user", "user-1").expect(200);
    });
});

describe("registro de rate limits", () => {
    it("registra el 429 con userId, IP real y ruta", async () => {
        const app = buildFavoritesLikeApp({ hops: 2, max: 1 });
        const forwarded = `${CLIENT_A}, ${PROXY_B}`;

        await request(app)
            .post("/api/favorites")
            .set("x-test-user", "user-1")
            .set("X-Forwarded-For", forwarded)
            .set("User-Agent", "vitest-agent")
            .expect(201);

        await request(app)
            .post("/api/favorites")
            .set("x-test-user", "user-1")
            .set("X-Forwarded-For", forwarded)
            .set("User-Agent", "vitest-agent")
            .expect(429);

        await vi.waitFor(() => {
            expect(ActivityLogService.logEvent).toHaveBeenCalledOnce();
        });

        expect(ActivityLogService.logEvent).toHaveBeenCalledWith(
            "user-1",
            "RATE_LIMIT",
            expect.objectContaining({
                route: "/api/favorites",
                method: "POST",
                ip: CLIENT_A,
                userId: "user-1",
            }),
            CLIENT_A,
            "vitest-agent",
        );
    });

    it("no intenta persistir el 429 de un visitante sin sesión", async () => {
        const app = buildFavoritesLikeApp({ hops: 2, max: 1 });
        const forwarded = `${CLIENT_A}, ${PROXY_B}`;

        await request(app).post("/api/favorites").set("X-Forwarded-For", forwarded).expect(201);
        await request(app).post("/api/favorites").set("X-Forwarded-For", forwarded).expect(429);

        expect(ActivityLogService.logEvent).not.toHaveBeenCalled();
    });

    it("50 rechazos seguidos del mismo usuario generan una sola persistencia", async () => {
        const app = buildFavoritesLikeApp({ hops: 2, max: 1 });
        const forwarded = `${CLIENT_A}, ${PROXY_B}`;

        await request(app)
            .post("/api/favorites")
            .set("x-test-user", "user-1")
            .set("X-Forwarded-For", forwarded)
            .expect(201);

        for (let i = 0; i < 50; i++) {
            await request(app)
                .post("/api/favorites")
                .set("x-test-user", "user-1")
                .set("X-Forwarded-For", forwarded)
                .expect(429);
        }

        expect(ActivityLogService.logEvent).toHaveBeenCalledOnce();
    });

    it("DELETE con ids distintos del mismo usuario generan una sola persistencia", async () => {
        const app = buildFavoritesLikeApp({ hops: 2, max: 1 });
        const forwarded = `${CLIENT_A}, ${PROXY_B}`;

        const send = (id) => request(app)
            .delete(`/api/favorites/${id}`)
            .set("x-test-user", "user-1")
            .set("X-Forwarded-For", forwarded)
            .set("User-Agent", "vitest-agent");

        await request(app)
            .post("/api/favorites")
            .set("x-test-user", "user-1")
            .set("X-Forwarded-For", forwarded)
            .expect(201);

        await send(1).expect(429);
        await send(2).expect(429);
        await send(3).expect(429);

        expect(ActivityLogService.logEvent).toHaveBeenCalledOnce();
        expect(ActivityLogService.logEvent).toHaveBeenCalledWith(
            "user-1",
            "RATE_LIMIT",
            expect.objectContaining({
                route: "/api/favorites/1",
                method: "DELETE",
                ip: CLIENT_A,
                userId: "user-1",
            }),
            CLIENT_A,
            "vitest-agent",
        );
    });
});

describe("RATE_LIMIT_FORCE", () => {
    it.skipIf(config.ENVIRONMENT !== "development")(
        "fuerza los límites reales en development",
        async () => {
            const original = process.env.RATE_LIMIT_FORCE;

            try {
                delete process.env.RATE_LIMIT_FORCE;

                const bypassed = buildIpLimitedApp({ hops: 1, max: 1 });
                await request(bypassed).get("/api/ping").expect(200);
                await request(bypassed).get("/api/ping").expect(200);

                process.env.RATE_LIMIT_FORCE = "true";

                const forced = buildIpLimitedApp({ hops: 1, max: 1 });
                await request(forced).get("/api/ping").expect(200);
                await request(forced).get("/api/ping").expect(429);
            } finally {
                if (original === undefined) delete process.env.RATE_LIMIT_FORCE;
                else process.env.RATE_LIMIT_FORCE = original;
            }
        },
    );
});

describe("cableado de limiters en los routers", () => {
    it("favoriteLimiter corre después de authenticate solo en POST y DELETE", () => {
        const getHandlers = handlersOf(favoriteRoutes, "get", "/");
        expect(getHandlers).not.toContain(favoriteLimiter);

        const postHandlers = handlersOf(favoriteRoutes, "post", "/");
        expect(postHandlers).toContain(authenticate);
        expect(postHandlers).toContain(favoriteLimiter);
        expect(postHandlers.indexOf(authenticate)).toBeLessThan(postHandlers.indexOf(favoriteLimiter));

        const deleteHandlers = handlersOf(favoriteRoutes, "delete", "/:seriesId");
        expect(deleteHandlers).toContain(authenticate);
        expect(deleteHandlers).toContain(favoriteLimiter);
        expect(deleteHandlers.indexOf(authenticate)).toBeLessThan(deleteHandlers.indexOf(favoriteLimiter));
    });

    it("heavyLimiter corre después de authenticate en las rutas pesadas de lecturas", () => {
        for (const path of ["/stats", "/full-stats"]) {
            const handlers = handlersOf(readRoutes, "get", path);
            expect(handlers).toContain(authenticate);
            expect(handlers).toContain(heavyLimiter);
            expect(handlers.indexOf(authenticate)).toBeLessThan(handlers.indexOf(heavyLimiter));
        }
    });

    it("heavyLimiter corre después de optionalAuthenticate en recommended", () => {
        const handlers = handlersOf(mangaRoutes, "get", "/recommended");
        expect(handlers).toContain(optionalAuthenticate);
        expect(handlers).toContain(heavyLimiter);
        expect(handlers.indexOf(optionalAuthenticate)).toBeLessThan(handlers.indexOf(heavyLimiter));
    });
});
