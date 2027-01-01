import { z } from "zod";
import { GetBriefingResponse } from "./generated/api";

export const BriefingNarrativeSegmentSchema = z.object({
  id: z.string().min(1),
  text: z.string().trim().min(1).max(700),
  topic: z.string().trim().min(1).max(80),
  sourceArticleIds: z.array(z.string()).min(1),
});

export const NarrativeBriefingResponseSchema = GetBriefingResponse.extend({
  narrativeSegments: z.array(BriefingNarrativeSegmentSchema).max(12),
});

export type BriefingNarrativeSegment = z.infer<typeof BriefingNarrativeSegmentSchema>;
export type NarrativeBriefingResponse = z.infer<typeof NarrativeBriefingResponseSchema>;

export type BriefingStory = z.infer<typeof GetBriefingResponse>["topStories"][number];
