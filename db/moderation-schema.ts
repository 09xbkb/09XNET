import { foreignKey, index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";
import { names, reports } from "./schema";

export const moderationHidden = sqliteTable("moderation_hidden", {
  slug: text("slug").primaryKey().notNull().references(() => names.slug),
  hiddenAt: integer("hidden_at").notNull(),
});
export const moderationReviews = sqliteTable("moderation_reviews", {
  reporter: text("reporter").notNull(),
  slug: text("slug").notNull(),
  page: text("page").notNull(),
  decision: text("decision").notNull(),
  reviewedAt: integer("reviewed_at").notNull(),
}, (t) => [
  primaryKey({ columns: [t.reporter, t.slug, t.page] }),
  foreignKey({ columns: [t.reporter, t.slug, t.page], foreignColumns: [reports.reporter, reports.slug, reports.page] }),
]);
export const moderationHistory = sqliteTable("moderation_history", {
  id: text("id").primaryKey().notNull(),
  slug: text("slug").notNull().references(() => names.slug),
  page: text("page"),
  reporter: text("reporter"),
  actor: text("actor").notNull(),
  created: integer("created").notNull(),
  action: text("action").notNull(),
}, (t) => [index("moderation_history_timeline").on(t.created)]);
