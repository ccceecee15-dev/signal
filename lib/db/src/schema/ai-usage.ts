import { index, integer, pgTable, serial, text, timestamp } from "drizzle-orm/pg-core";

export const aiUsageTable = pgTable(
  "ai_usage",
  {
    id: serial("id").primaryKey(),
    provider: text("provider").notNull(),
    model: text("model").notNull(),
    operation: text("operation").notNull(),
    inputTokens: integer("input_tokens").notNull().default(0),
    outputTokens: integer("output_tokens").notNull().default(0),
    costPaise: integer("cost_paise").notNull().default(0),
    createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  },
  (table) => ({
    createdAtIdx: index("ai_usage_created_at_idx").on(table.createdAt),
    modelIdx: index("ai_usage_model_idx").on(table.model),
  }),
);

export type AiUsageRecord = typeof aiUsageTable.$inferSelect;
