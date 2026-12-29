import { Router } from "express";
import { Transform } from "node:stream";
import { pipeline } from "node:stream/promises";
import {
  fetchProxiedImage,
  needsProxy,
  MAX_IMAGE_BYTES,
} from "./imageProxy.js";
import logger from "../config/logger.js";

const router = Router();

const ALLOWED_IMAGE_TYPES = new Set([
  "image/jpeg",
  "image/jpg",
  "image/png",
  "image/webp",
  "image/gif",
  "image/avif",
]);

const ERROR_MESSAGES = {
  400: "URL de imagen inválida",
  403: "Dominio de imagen no permitido",
  413: "Imagen demasiado grande",
};

router.get("/proxy/image", async (req, res) => {
  const { url } = req.query;
  if (!url || typeof url !== "string") {
    return res.status(400).json({ success: false, message: "url requerida" });
  }
  if (!needsProxy(url)) {
    return res.status(403).json({ success: false, message: ERROR_MESSAGES[403] });
  }

  const controller = new AbortController();
  const abortIfClientLeft = () => {
    if (!res.writableEnded) controller.abort();
  };
  res.on("close", abortIfClientLeft);

  try {
    const upstream = await fetchProxiedImage(url, { signal: controller.signal });
    const contentType = String(upstream.headers["content-type"] || "")
      .split(";")[0]
      .trim()
      .toLowerCase();

    if (!ALLOWED_IMAGE_TYPES.has(contentType)) {
      upstream.data?.destroy?.();
      return res.status(502).json({ success: false, message: "El origen no devolvió una imagen válida" });
    }

    const contentLength = Number(upstream.headers["content-length"]);
    if (Number.isFinite(contentLength) && contentLength > MAX_IMAGE_BYTES) {
      upstream.data?.destroy?.();
      return res.status(413).json({ success: false, message: ERROR_MESSAGES[413] });
    }

    res.status(200);
    res.set("Content-Type", contentType);
    res.set("Cache-Control", "public, max-age=86400");
    res.set("X-Proxy", "mangalovers");

    let bytes = 0;
    const limiter = new Transform({
      transform(chunk, _encoding, callback) {
        bytes += chunk.length;
        if (bytes > MAX_IMAGE_BYTES) {
          callback(Object.assign(new Error(ERROR_MESSAGES[413]), { statusCode: 413 }));
          return;
        }
        callback(null, chunk);
      },
    });

    await pipeline(upstream.data, limiter, res);
  } catch (err) {
    if (res.writableEnded || res.destroyed || controller.signal.aborted) return;

    const statusCode = [400, 403, 413].includes(err.statusCode) ? err.statusCode : 502;
    if (!res.headersSent) {
      res.status(statusCode).json({
        success: false,
        message: ERROR_MESSAGES[statusCode] || "Error al obtener imagen",
      });
    } else {
      res.destroy();
    }

    if (statusCode === 502) {
      logger.warn({ url, err: err.message }, "Error proxying image");
    }
  } finally {
    res.removeListener("close", abortIfClientLeft);
  }
});

export default router;
