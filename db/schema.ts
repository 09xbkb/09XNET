import { sqliteTable, text, integer, index, primaryKey, uniqueIndex } from "drizzle-orm/sqlite-core";
export const creators=sqliteTable("creators",{
  owner:text("owner").primaryKey(), handle:text("handle").notNull(),
  workspace:text("workspace").notNull().default("[]"), revision:integer("revision").notNull().default(0),
  credits:integer("credits").notNull().default(100), cosmetics:integer("cosmetics").notNull().default(0),
});
export const names=sqliteTable("webnames",{
  slug:text("slug").primaryKey(), owner:text("owner").notNull().references(()=>creators.owner),
  published:text("published"), edition:text("edition").notNull().default("AG"),
},t=>[index("webnames_owner").on(t.owner)]);
export const assets=sqliteTable("assets",{
  id:text("id").primaryKey(),owner:text("owner").notNull().references(()=>creators.owner),
  name:text("name").notNull(),mime:text("mime").notNull(),bytes:integer("bytes").notNull(),
  created:integer("created").notNull(),
},t=>[index("assets_owner").on(t.owner)]);
export const reports=sqliteTable("reports",{
  reporter:text("reporter").notNull().references(()=>creators.owner), slug:text("slug").notNull(),
  page:text("page").notNull(),reason:text("reason").notNull(),
  details:text("details").notNull(),created:integer("created").notNull(),
},t=>[primaryKey({columns:[t.reporter,t.slug,t.page]})]);
export const accounts=sqliteTable("accounts",{
 owner:text("owner").primaryKey().references(()=>creators.owner),
 username:text("username").notNull(),
 email:text("email"),
 verifier:text("verifier").notNull(),
 recovery:text("recovery").notNull(),
 generation:integer("generation").notNull().default(0),
 display:text("display").notNull(),
 bio:text("bio").notNull().default(""),
 avatar:text("avatar").notNull().default("violet"),
 pins:text("pins").notNull().default("[]"),
},t=>[uniqueIndex("accounts_username").on(t.username),uniqueIndex("accounts_email").on(t.email)]);
export const sessions=sqliteTable("account_sessions",{
 token:text("token").primaryKey(),
 owner:text("owner").notNull().references(()=>accounts.owner),
 generation:integer("generation").notNull(),
 expires:integer("expires").notNull(),
},t=>[index("account_sessions_expires").on(t.expires)]);
export const limitsAuth=sqliteTable("account_limits",{
 key:text("key").primaryKey(),
 until:integer("until").notNull(),
 count:integer("count").notNull(),
},t=>[index("account_limits_until").on(t.until)]);
export const follows=sqliteTable("project_follows",{
 owner:text("owner").notNull().references(()=>accounts.owner),
 slug:text("slug").notNull().references(()=>names.slug),
 created:integer("created").notNull(),
},t=>[primaryKey({columns:[t.owner,t.slug]}),index("project_follows_slug").on(t.slug)]);

export const founder=sqliteTable("network_founder",{
 singleton:integer("singleton").primaryKey(),
 owner:text("owner").notNull().references(()=>accounts.owner),
});
export const foundation=sqliteTable("foundation_members",{
 owner:text("owner").primaryKey().references(()=>accounts.owner),
 granted:integer("granted").notNull(),
});

export * from './bank-schema';
export * from './news-schema';
export * from './archive-schema';

export * from './beta-schema';
export * from './dock-schema';
export * from './signals-schema';
export * from './moderation-schema';
export * from './collab-schema';
export * from './hyper-v1-schema';
