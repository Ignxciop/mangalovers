import pkg from "@prisma/client";
import logger from "./logger.js";

const { PrismaClient } = pkg;

const isDev = process.env.ENVIRONMENT === "development" || process.env.NODE_ENV === "development";
const logLevel = process.env.LOG_LEVEL;
// En produccion no se emiten eventos de query: Prisma serializa cada consulta
// aunque el logger luego descarte el mensaje por nivel.
const logQueries = logLevel === "debug" || (isDev && !logLevel);

const prismaLog = [
    { level: "error", emit: "event" },
    { level: "warn", emit: "event" },
];
if (logQueries) {
    prismaLog.push(
        { level: "query", emit: "event" },
        { level: "info", emit: "event" },
    );
}

const prisma = new PrismaClient({ log: prismaLog });

if (logQueries) {
    prisma.$on("query", (e) => logger.debug({ query: e.query, duration: e.duration }, "Prisma query"));
    prisma.$on("info", (e) => logger.info(e, "Prisma info"));
}
prisma.$on("error", (e) => logger.error(e, "Prisma error"));
prisma.$on("warn", (e) => logger.warn(e, "Prisma warning"));

export { prisma };
