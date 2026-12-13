import { config } from "./src/config/env.js";
import express from "express";
import http from "node:http";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import { errorHandler } from "./src/middlewares/errorHandler.js";
import {
    generalLimiter,
    authLimiter,
    friendLimiter,
    commentLimiter,
    commentLikeLimiter,
    chatLimiter,
} from "./src/middlewares/rateLimiter.js";
import { attachLogger } from "./src/middlewares/attachLogger.js";
import pinoHttp from "pino-http";
import logger from "./src/config/logger.js";
import authRoutes from "./src/auth/authRoutes.js";
import mangaRoutes from "./src/manga/mangaRoutes.js";
import favoriteRoutes from "./src/favorite/favoriteRoutes.js";
import readRoutes from "./src/read/readRoutes.js";
import { initSocket } from "./src/socket/index.js";
import { initScraperCron } from "./src/jobs/scraperCron.js";
import { initCleanupCron } from "./src/jobs/cleanupCron.js";
import { seedProviders } from "./src/scripts/seed.js";
import notificationRoutes from "./src/notifications/notificationRoutes.js";
import sitemapRoutes from "./src/sitemap/sitemapRoutes.js";
import suggestionRoutes from "./src/suggestions/suggestionRoutes.js";
import friendRoutes from "./src/friends/friendRoutes.js";
import adminRoutes from "./src/admin/adminUserRoutes.js";
import adminAnnouncementRoutes from "./src/admin/adminAnnouncementRoutes.js";
import adminSeriesRoutes from "./src/admin/adminSeriesRoutes.js";
import adminToolsRoutes from "./src/admin/adminToolsRoutes.js";
import activityLogRoutes from "./src/activityLog/activityLogRoutes.js";
import scraperAdminRoutes from "./src/admin/scraperAdminRoutes.js";
import announcementRoutes from "./src/routes/announcementRoutes.js";
import commentRoutes from "./src/comments/commentRoutes.js";
import commentReportRoutes, { adminReportRoutes } from "./src/comments/commentReportRoutes.js";
import chatRoutes from "./src/chat/chatRoutes.js";
import { adminChatReportRoutes } from "./src/chat/chatReportRoutes.js";
import { adminChatModerationRoutes } from "./src/chat/chatModerationRoutes.js";
import userRoutes from "./src/users/userRoutes.js";
import proxyRoutes from "./src/proxy/proxyRoutes.js";
import { ActivityLogService } from "./src/activityLog/activityLogService.js";
import { prisma } from "./src/config/prisma.js";

const app = express();
const server = http.createServer(app);
const PORT = config.PORT;

app.set("trust proxy", config.TRUST_PROXY_HOPS);

const isTest = process.env.VITEST === "true";

const ALLOWED_ORIGINS = (process.env.FRONTEND_URL || "").split(",").map((s) => s.trim()).filter(Boolean);

app.use(helmet({ crossOriginResourcePolicy: { policy: "cross-origin" } }));
app.use(
    cors({
        origin: (origin, callback) => {
            if (!origin || ALLOWED_ORIGINS.includes(origin)) {
                callback(null, true);
            } else {
                callback(new Error("Origen no permitido por CORS"));
            }
        },
        credentials: true,
        methods: ["GET", "POST", "PATCH", "PUT", "DELETE"],
        allowedHeaders: ["Content-Type", "Authorization"],
    }),
);
app.use(express.json({ limit: "100kb" }));
app.use(cookieParser());

app.use(pinoHttp({
    logger,
    autoLogging: isTest ? false : undefined,
    serializers: {
        req: (req) => ({
            method: req.method,
            url: req.url,
        }),
        res: (res) => ({
            statusCode: res.statusCode,
        }),
    },
}));
app.use(attachLogger);

app.use("/api", generalLimiter);
app.use("/api/auth", authLimiter);
app.use("/api/friends/request", friendLimiter);
app.use("/api/friends/block", friendLimiter);
app.use("/api/friends/search", friendLimiter);
app.use("/api/comments/chapter", commentLimiter);
app.use("/api/comments/series", commentLimiter);
app.use("/api/comments/:id/like", commentLikeLimiter);
app.use("/api/chat", chatLimiter);

app.use("/uploads", express.static("uploads"));

app.get("/api/health", async (req, res) => {
    try {
        await prisma.$queryRaw`SELECT 1`;
        res.status(200).json({ status: "OK", db: "connected" });
    } catch {
        res.status(503).json({ status: "error", db: "disconnected" });
    }
});
app.get("/api/debug/log-test", async (req, res) => {
    try {
        const { userId, event = "LOGIN" } = req.query;
        if (!userId) return res.status(400).json({ error: "Falta userId" });
        const result = await ActivityLogService.logEvent(userId, event, { test: true }, req.ip, req.headers["user-agent"]);
        res.json({ success: true, data: result });
    } catch (e) {
        res.status(500).json({ success: false, error: e.message });
    }
});
app.use("/api/auth", authRoutes);
app.use("/api/manga", mangaRoutes);
app.use("/api/favorites", favoriteRoutes);
app.use("/api/reads", readRoutes);
app.use("/api/notifications", notificationRoutes);
app.use("/api/suggestions", suggestionRoutes);
app.use("/api/friends", friendRoutes);
app.use("/api/admin", adminRoutes);
app.use("/api/admin", adminAnnouncementRoutes);
app.use("/api/admin", adminSeriesRoutes);
app.use("/api/admin", adminToolsRoutes);
app.use("/api/admin", activityLogRoutes);
app.use("/api/admin", scraperAdminRoutes);
app.use("/api", sitemapRoutes);
app.use("/api", announcementRoutes);
app.use("/api/comments", commentRoutes);
app.use("/api/comments", commentReportRoutes);
app.use("/api/chat", chatRoutes);
app.use("/api/admin", adminReportRoutes);
  app.use("/api/admin/chat", adminChatReportRoutes);
  app.use("/api/admin/chat", adminChatModerationRoutes);
app.use("/api/users", userRoutes);
app.use("/api", proxyRoutes);

app.use(errorHandler);

async function startServer() {
    await seedProviders();

    try {
        await prisma.userActivity.count({ take: 1 });
        logger.info("Tabla user_activities accesible");
    } catch (e) {
        logger.warn({ err: e.message }, "Tabla user_activities NO accesible - revisar migraciones");
    }

    initSocket(server);

    server.listen(PORT, () => {
        logger.info({ port: PORT }, "Servidor corriendo");
    });

    initScraperCron();
    initCleanupCron();
}

startServer();
