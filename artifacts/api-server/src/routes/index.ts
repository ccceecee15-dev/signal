import { Router, type IRouter } from "express";
import healthRouter from "./health";
import briefingRouter from "./briefing";
import newsRouter from "./news";
import atlasRouter from "./atlas";
import deepDiveRouter from "./deep-dive";
import youtubeRouter from "./youtube";

const router: IRouter = Router();

router.use(healthRouter);
router.use(newsRouter);
router.use(briefingRouter);
router.use(atlasRouter);
router.use(deepDiveRouter);
router.use(youtubeRouter);

export default router;
