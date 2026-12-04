import { sql } from 'drizzle-orm';
import { check, index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { accounts, names } from './schema';
export const dmCollabs=sqliteTable('dm_collabs',{
 id:text('id').notNull().primaryKey(),sender:text('sender').notNull().references(()=>accounts.owner,{onDelete:'cascade'}),recipient:text('recipient').notNull().references(()=>accounts.owner,{onDelete:'cascade'}),
 leftSlug:text('left_slug').notNull().references(()=>names.slug,{onDelete:'cascade'}),rightSlug:text('right_slug').notNull().references(()=>names.slug,{onDelete:'cascade'}),
 title:text('title').notNull(),starts:integer('starts').notNull(),ends:integer('ends').notNull(),status:text('status').notNull().default('pending'),
 leftReady:integer('left_ready').notNull().default(0),rightReady:integer('right_ready').notNull().default(0),
 leftBadge:text('left_badge').notNull().default(''),rightBadge:text('right_badge').notNull().default(''),created:integer('created').notNull(),
},t=>[check('dm_collab_state',sql`${t.status} in ('pending','accepted','declined','cancelled')`), check('dm_collab_distinct',sql`${t.sender}<>${t.recipient} AND ${t.leftSlug}<>${t.rightSlug} AND ${t.starts}<${t.ends}`),index('dm_collab_sender').on(t.sender,t.created),index('dm_collab_recipient').on(t.recipient,t.created),index('dm_collab_left').on(t.leftSlug,t.status,t.ends),index('dm_collab_right').on(t.rightSlug,t.status,t.ends)]);
export const dmMessages=sqliteTable('dm_messages',{
 id:integer('id').primaryKey({autoIncrement:true}),sender:text('sender').notNull().references(()=>accounts.owner,{onDelete:'cascade'}),recipient:text('recipient').notNull().references(()=>accounts.owner,{onDelete:'cascade'}),
 body:text('body').notNull().default(''),photo:text('photo').unique(),mime:text('mime'),collab:text('collab').references(()=>dmCollabs.id,{onDelete:'cascade'}),created:integer('created').notNull(),
},t=>[index('dm_outbox').on(t.sender,t.recipient,t.id),index('dm_inbox').on(t.recipient,t.sender,t.id),check('dm_message_distinct',sql`${t.sender}<>${t.recipient}`),
check('dm_message_content',sql`(${t.body}<>'' AND ${t.photo} IS NULL AND ${t.collab} IS NULL) OR (${t.body}='' AND ${t.photo} IS NOT NULL AND ${t.mime} IS NOT NULL AND ${t.collab} IS NULL) OR (${t.body}='' AND ${t.photo} IS NULL AND ${t.collab} IS NOT NULL)`)]);
export const dmBlocks=sqliteTable('dm_blocks',{
 owner:text('owner').notNull().references(()=>accounts.owner,{onDelete:'cascade'}),target:text('target').notNull().references(()=>accounts.owner,{onDelete:'cascade'}),
},t=>[primaryKey({columns:[t.owner,t.target]}),check('dm_block_distinct',sql`${t.owner}<>${t.target}`)]);
export const dmBadges=sqliteTable('dm_badges',{
 owner:text('owner').notNull().references(()=>accounts.owner,{onDelete:'cascade'}),collab:text('collab').notNull().references(()=>dmCollabs.id,{onDelete:'cascade'}),
 slug:text('slug').notNull(),label:text('label').notNull(),issued:integer('issued').notNull(),
},t=>[primaryKey({columns:[t.owner,t.collab,t.slug]})]);
export const hyperAgents=sqliteTable('hyper_agents',{
 owner:text('owner').notNull().primaryKey().references(()=>accounts.owner,{onDelete:'cascade'}),provider:text('provider').notNull(),secret:text('secret').notNull(),
 name:text('name').notNull().default(''),human:text('human').notNull().default(''),brief:text('brief').notNull().default(''),memory:text('memory').notNull().default(''),
 drafts:integer('drafts').notNull().default(0),messages:text('messages').notNull().default('[]'),
 touched:integer('touched').notNull().default(0),day:integer('day').notNull().default(0),calls:integer('calls').notNull().default(0),revision:integer('revision').notNull().default(0),
},t=>[check('hyper_provider',sql`${t.provider} IN ('gpt','gemini','claude')`),check('hyper_drafts',sql`${t.drafts} IN (0,1)`)]);
