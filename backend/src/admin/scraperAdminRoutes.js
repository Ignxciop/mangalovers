import { Router } from "express";
import { authenticate } from "../middlewares/auth.js";
import { authorize } from "../middlewares/authorize.js";
import { validate } from "../utils/validate.js";
import { updateConfigValidator, providerParamValidator, refillChapterValidator, rescrapeSeriesValidator } from "./scraperAdminValidator.js";
import {
  handleGetConfig,
  handleUpdateConfig,
  handleTriggerProviderRun,
  handleStopScraper,
  handleGetStatus,
  handleGetMissingPages,
  handleRefillMissingPages,
  handleRefillSingleChapter,
  handleScrapeSingleSeries,
  handleFullScrapeSeries,
  handleStartRescrape,
  handleGetRescrape,
  handleCancelRescrape,
} from "./scraperAdminController.js";

const router = Router();

router.get("/scraper/config", authenticate, authorize("ADMIN"), handleGetConfig);
router.patch("/scraper/config", authenticate, authorize("ADMIN"), updateConfigValidator, validate, handleUpdateConfig);
router.post("/scraper/run/:provider", authenticate, authorize("ADMIN"), providerParamValidator, validate, handleTriggerProviderRun);
router.post("/scraper/stop/:provider", authenticate, authorize("ADMIN"), providerParamValidator, validate, handleStopScraper);
router.get("/scraper/status", authenticate, authorize("ADMIN"), handleGetStatus);
router.get("/scraper/missing-pages", authenticate, authorize("ADMIN"), handleGetMissingPages);
router.post("/scraper/refill-pages/:provider", authenticate, authorize("ADMIN"), providerParamValidator, validate, handleRefillMissingPages);
router.post("/scraper/refill-chapter", authenticate, authorize("ADMIN"), refillChapterValidator, validate, handleRefillSingleChapter);
router.post("/scraper/series/:seriesId", authenticate, authorize("ADMIN"), handleScrapeSingleSeries);
router.post("/scraper/series/:seriesId/full-scrape", authenticate, authorize("ADMIN"), handleFullScrapeSeries);
router.post("/scraper/series/:seriesId/rescrape", authenticate, authorize("ADMIN"), rescrapeSeriesValidator, validate, handleStartRescrape);
router.get("/scraper/series/:seriesId/rescrape", authenticate, authorize("ADMIN"), handleGetRescrape);
router.delete("/scraper/series/:seriesId/rescrape", authenticate, authorize("ADMIN"), handleCancelRescrape);

export default router;
