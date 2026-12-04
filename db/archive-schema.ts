import { integer, sqliteTable, text, index } from "drizzle-orm/sqlite-core";
import { accounts } from "./schema";

export const archiveContributors=sqliteTable("archive_contributors",{
  owner:text("owner").primaryKey().references(()=>accounts.owner),
  granted:integer("granted").notNull(),
});
export const archiveEntries=sqliteTable("archive_entries",{
  id:text("id").primaryKey(),
  owner:text("owner").notNull().references(()=>accounts.owner),
  title:text("title").notNull(),
  description:text("description").notNull().default(""),
  category:text("category").notNull(),
  name:text("name").notNull(),
  mime:text("mime").notNull(),
  size:integer("size").notNull(),
  created:integer("created").notNull(),
  ready:integer("ready").notNull().default(0),
},t=>[index("archive_entries_public").on(t.ready,t.created),index("archive_entries_owner").on(t.owner,t.created)]);
