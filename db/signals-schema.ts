import { index, integer, primaryKey, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { accounts } from './schema';

export const signalEvents=sqliteTable('signal_events',{
 id:integer('id').primaryKey({autoIncrement:true}),
 slug:text('slug').notNull(),
 kind:text('kind').notNull(),
 item:text('item'),
 created:integer('created').notNull(),
},t=>[index('signal_events_channel').on(t.slug,t.id)]);
export const signalFollowStart=sqliteTable('signal_follow_start',{
 owner:text('owner').notNull().references(()=>accounts.owner,{onDelete:'cascade'}),
 slug:text('slug').notNull(),
 afterId:integer('after_id').notNull().default(0),
},t=>[primaryKey({columns:[t.owner,t.slug]})]);
export const signalState=sqliteTable('signal_state',{
 owner:text('owner').primaryKey().references(()=>accounts.owner,{onDelete:'cascade'}),
 readThrough:integer('read_through').notNull().default(0),
});
export const signalReads=sqliteTable('signal_reads',{
 owner:text('owner').notNull().references(()=>accounts.owner,{onDelete:'cascade'}),
 event:integer('event').notNull().references(()=>signalEvents.id,{onDelete:'cascade'}),
},t=>[primaryKey({columns:[t.owner,t.event]}),index('signal_reads_event').on(t.event)]);
