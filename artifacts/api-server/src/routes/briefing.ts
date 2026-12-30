import { Router, type IRouter } from "express";
import {
  NarrativeBriefingResponseSchema,
} from "@workspace/api-zod";
import { getNewsFeedData } from "../services/news-service";
import {
  BriefingConfigurationError,
  BriefingProviderError,
} from "../services/briefing-provider";
import { briefingService } from "../services/briefing-service";
import { readAtlasSnapshot } from "../services/atlas-service";

const router: IRouter = Router();

let latestBriefing = NarrativeBriefingResponseSchema.parse({
  generatedAt: null,
  topStories: [],
  alsoHappening: [],
  narrativeSegments: [],
});
let refreshInFlight: Promise<typeof latestBriefing> | undefined;

router.get("/briefing", (_req, res): void => {
  res.json(NarrativeBriefingResponseSchema.parse(latestBriefing));
});

router.post("/briefing/refresh", async (req, res): Promise<void> => {
  req.log.info("[Briefing] Manual refresh requested");
  if (!refreshInFlight) {
    refreshInFlight = Promise.all([getNewsFeedData(true), readAtlasSnapshot()])
      .then(([{ articles }, atlas]) => briefingService.generate(articles, atlas))
      .then((briefing) => {
        latestBriefing = briefing;
        return briefing;
      });
  }

  try {
    res.json(NarrativeBriefingResponseSchema.parse(await refreshInFlight));
  } catch (error) {
    req.log.error({ err: error }, "[Briefing] Refresh failed");
    const statusCode =
      error instanceof BriefingConfigurationError ||
      error instanceof BriefingProviderError
        ? error.statusCode
        : 502;
    res.status(statusCode).json({
      error:
        error instanceof Error
          ? error.message
          : "Briefing refresh failed. Please try again.",
    });
  } finally {
    refreshInFlight = undefined;
  }
});

export default router;