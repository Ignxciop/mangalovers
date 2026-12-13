import express from "express";
import request from "supertest";
import { describe, it, expect, vi, beforeEach, afterAll } from "vitest";
import { errorHandler } from "../../src/middlewares/errorHandler.js";

const forceState = vi.hoisted(() => {
    const previous = process.env.RATE_LIMIT_FORCE;
    process.env.RATE_LIMIT_FORCE = "true";
    return { previous };
});

vi.mock("../../src/middlewares/auth.js", () => ({
    authenticate: (req, _res, next) => {
        req.user = { userId: req.headers["x-test-user"], role: "user" };
        next();
    },
    optionalAuthenticate: (_req, _res, next) => next(),
}));

vi.mock("../../src/activityLog/activityLogService.js", () => ({
    ActivityLogService: { logEvent: vi.fn().mockResolvedValue({ id: "activity-test" }) },
}));

vi.mock("../../src/favorite/favoriteService.js", () => ({
    getUserFavorites: vi.fn().mockResolvedValue([]),
    getUserFavoritesPaginated: vi.fn().mockResolvedValue({ data: [], total: 0 }),
    getFavorite: vi.fn().mockResolvedValue(null),
    upsertFavorite: vi.fn().mockResolvedValue({ seriesId: 1, status: "Siguiendo" }),
    deleteFavorite: vi.fn().mockResolvedValue({ count: 1 }),
    getSeriesBasicInfo: vi.fn().mockResolvedValue({ name: "Serie" }),
}));

import favoriteRoutes from "../../src/favorite/favoriteRoutes.js";
import { ActivityLogService } from "../../src/activityLog/activityLogService.js";

const FAVORITE_WRITES_PER_WINDOW = 200;
const USER_A = "user-a";
const USER_B = "user-b";
const USER_C = "user-c";
const USER_D = "user-d";
const USER_E = "user-e";

function buildApp() {
    const app = express();
    app.use(express.json());
    app.use("/api/favorites", favoriteRoutes);
    app.use(errorHandler);
    return app;
}

function deleteFavorite(app, userId, seriesId) {
    return request(app)
        .delete(`/api/favorites/${seriesId}`)
        .set("x-test-user", userId);
}

function rateLimitPersistences() {
    return ActivityLogService.logEvent.mock.calls.filter(([, event]) => event === "RATE_LIMIT");
}

afterAll(() => {
    if (forceState.previous === undefined) delete process.env.RATE_LIMIT_FORCE;
    else process.env.RATE_LIMIT_FORCE = forceState.previous;
});

beforeEach(() => {
    ActivityLogService.logEvent.mockClear();
});

describe("aislamiento de usuarios en el router real de favoritos", () => {
    it("agotar el presupuesto de A no afecta a B", async () => {
        const app = buildApp();

        for (let i = 1; i <= FAVORITE_WRITES_PER_WINDOW; i++) {
            await deleteFavorite(app, USER_A, i).expect(200);
        }

        await deleteFavorite(app, USER_A, FAVORITE_WRITES_PER_WINDOW + 1).expect(429);

        await deleteFavorite(app, USER_B, 1).expect(200);
        await deleteFavorite(app, USER_B, 2).expect(200);

        await deleteFavorite(app, USER_A, FAVORITE_WRITES_PER_WINDOW + 2).expect(429);
        await deleteFavorite(app, USER_C, 1).expect(200);

        expect(rateLimitPersistences().map(([userId]) => userId)).toEqual([USER_A]);
    }, 60_000);

    it("agotar el presupuesto de B no afecta a A", async () => {
        const app = buildApp();

        for (let i = 1; i <= FAVORITE_WRITES_PER_WINDOW; i++) {
            await deleteFavorite(app, USER_D, i).expect(200);
        }

        await deleteFavorite(app, USER_D, FAVORITE_WRITES_PER_WINDOW + 1).expect(429);

        await deleteFavorite(app, USER_E, 1).expect(200);
        await deleteFavorite(app, USER_E, 2).expect(200);

        expect(rateLimitPersistences().map(([userId]) => userId)).toEqual([USER_D]);
    }, 60_000);
});
