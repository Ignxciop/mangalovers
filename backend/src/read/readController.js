import {
  getReadChapterIds, toggleChapterRead,
  markChaptersUntil, getUserReadingStats, getFullStats,
  upsertChapterProgress, getChapterProgress, getSeriesProgress,
} from "./readService.js";
import { ActivityLogService } from "../activityLog/activityLogService.js";
import logger from "../config/logger.js";

export async function handleGetReadChapters(req, res, next) {
  try {
    const { seriesId } = req.params;
    const ids = await getReadChapterIds(req.user.userId, seriesId);
    res.json(ids);
  } catch (error) {
    next(error);
  }
}

function logMarkRead(req, result) {
  const newChapters = result.newChapters ?? [];
  if (newChapters.length === 0) return;

  // Un solo registro por acción: antes "marcar hasta" insertaba un activity log
  // por cada capítulo nuevo, lo que multiplicaba escrituras y CPU.
  const first = newChapters[0];
  void ActivityLogService.logEvent(
    req.user.userId,
    "MARK_READ",
    {
      chapterId: first.id,
      chapterName: first.name,
      seriesId: result.seriesId,
      seriesName: result.seriesName,
      chaptersMarked: newChapters.length,
    },
    req.ip,
    req.headers["user-agent"],
  ).catch((err) => {
    logger.warn({ err, userId: req.user.userId, event: "MARK_READ" }, "ActivityLog error");
  });
}

export async function handleToggleChapterRead(req, res, next) {
  try {
    const userId = req.user.userId;
    const chapterId = Number(req.params.chapterId);
    const result = await toggleChapterRead(userId, chapterId);
    res.json(result);
    logMarkRead(req, result);
  } catch (error) {
    next(error);
  }
}

export async function handleMarkChaptersUntil(req, res, next) {
  try {
    const { chapterId } = req.params;
    const result = await markChaptersUntil(req.user.userId, chapterId);
    res.json(result);
    logMarkRead(req, result);
  } catch (error) {
    next(error);
  }
}

export async function handleGetReadingStats(req, res, next) {
  try {
    const stats = await getUserReadingStats(req.user.userId);
    res.json(stats);
  } catch (error) {
    next(error);
  }
}

export async function handleGetFullStats(req, res, next) {
  try {
    const stats = await getFullStats(req.user.userId);
    res.json(stats);
  } catch (error) {
    next(error);
  }
}

export async function handleUpsertProgress(req, res, next) {
  try {
    const { chapterId } = req.params;
    const { pageNumber, percentage } = req.body;
    const result = await upsertChapterProgress(req.user.userId, chapterId, { pageNumber, percentage });
    res.json(result);
  } catch (error) {
    next(error);
  }
}

export async function handleGetChapterProgress(req, res, next) {
  try {
    const { chapterId } = req.params;
    const progress = await getChapterProgress(req.user.userId, chapterId);
    res.json(progress);
  } catch (error) {
    next(error);
  }
}

export async function handleGetSeriesProgress(req, res, next) {
  try {
    const { seriesId } = req.params;
    const progress = await getSeriesProgress(req.user.userId, seriesId);
    res.json(progress);
  } catch (error) {
    next(error);
  }
}
