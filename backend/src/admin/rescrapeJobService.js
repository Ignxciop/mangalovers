import { prisma } from "../config/prisma.js";
import logger from "../config/logger.js";
import { rescrapeChapter } from "../manga/scrapers/rescrapeChapter.js";

const PAUSE_MS = 500;
const MAX_ERRORS = 50;
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// En memoria: un reinicio del backend detiene el trabajo (las páginas ya reemplazadas quedan)
const jobs = new Map();

function toPublic(job) {
  if (!job) return null;
  const { cancelRequested, ...data } = job;
  return { ...data, cancelling: cancelRequested && job.status === "running" };
}

async function run(job, chapters) {
  for (const chapter of chapters) {
    if (job.cancelRequested) break;
    job.current = chapter.number ?? chapter.name;
    try {
      const result = await rescrapeChapter(chapter.id);
      if (result.success) job.ok++;
      else throw new Error(result.message);
    } catch (error) {
      job.failed++;
      if (job.errors.length < MAX_ERRORS) {
        job.errors.push({ chapter: chapter.number ?? chapter.name, error: error.message });
      }
    }
    job.processed++;
    await sleep(PAUSE_MS);
  }

  job.status = job.cancelRequested ? "cancelled" : "done";
  job.current = null;
  logger.info(
    { seriesId: job.seriesId, ok: job.ok, failed: job.failed, status: job.status },
    "Re-scraping de capítulos terminado",
  );
}

export class RescrapeJobService {
  static async start(seriesId, { from, to } = {}) {
    if (jobs.get(seriesId)?.status === "running") {
      throw Object.assign(new Error("Ya hay un re-scraping en curso para esta serie"), { statusCode: 409 });
    }

    // Se reserva antes de consultar para que dos clics no lancen dos trabajos
    const job = {
      seriesId, from: from ?? null, to: to ?? null, status: "running", total: 0,
      processed: 0, ok: 0, failed: 0, current: null, errors: [], cancelRequested: false,
    };
    jobs.set(seriesId, job);

    try {
      const hasRange = from !== undefined || to !== undefined;
      const chapters = await prisma.chapter.findMany({
        where: {
          seriesId,
          ...(hasRange && {
            number: { ...(from !== undefined && { gte: from }), ...(to !== undefined && { lte: to }) },
          }),
        },
        orderBy: { number: "asc" },
        select: { id: true, number: true, name: true },
      });

      if (chapters.length === 0) {
        throw Object.assign(new Error("No hay capítulos en ese rango"), { statusCode: 404 });
      }

      job.total = chapters.length;
      run(job, chapters).catch((error) => {
        job.status = "cancelled";
        logger.error({ seriesId, err: error.message }, "Error en re-scraping de capítulos");
      });
    } catch (error) {
      jobs.delete(seriesId);
      throw error;
    }

    return toPublic(job);
  }

  static get(seriesId) {
    return toPublic(jobs.get(seriesId));
  }

  static cancel(seriesId) {
    const job = jobs.get(seriesId);
    if (job?.status === "running") job.cancelRequested = true;
    return toPublic(job);
  }
}
