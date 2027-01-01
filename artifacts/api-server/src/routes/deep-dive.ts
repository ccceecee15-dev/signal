import { Router, type IRouter } from "express";
import { getDeepDive } from "../services/deep-dive-service";

const router: IRouter = Router();

router.post("/deep-dive", async (req, res): Promise<void> => {
  const articleId = typeof req.body?.articleId === "string" ? req.body.articleId : undefined;
  const atlasStoryId = typeof req.body?.atlasStoryId === "string" ? req.body.atlasStoryId : undefined;
  if ((!articleId && !atlasStoryId) || (articleId && atlasStoryId)) {
    res.status(400).json({ error: "Provide exactly one articleId or atlasStoryId." });
    return;
  }
  try {
    res.json(await getDeepDive({ articleId, atlasStoryId }));
  } catch (error) {
    req.log.error({ err: error }, "[Deep Dive] Generation failed");
    const message = error instanceof Error ? error.message : "Deep Dive generation failed.";
    res.status(message.includes("not enough") ? 422 : message.includes("not configured") ? 503 : 502).json({ error: message });
  }
});

export default router;
