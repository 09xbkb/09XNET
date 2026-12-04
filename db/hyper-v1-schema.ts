import {index,integer,primaryKey,sqliteTable,text} from 'drizzle-orm/sqlite-core';
import {accounts} from './schema';
export const hyperThreads=sqliteTable('hyper_threads',{
 owner:text('owner').notNull().references(()=>accounts.owner,{onDelete:'cascade'}),id:text('id').notNull(),title:text('title').notNull(),messages:text('messages').notNull().default('[]'),updated:integer('updated').notNull(),revision:integer('revision').notNull().default(0),
},t=>[primaryKey({columns:[t.owner,t.id]}),index('hyper_threads_recent').on(t.owner,t.updated)]);
export const hyperProposals=sqliteTable('hyper_proposals',{
 owner:text('owner').notNull().primaryKey().references(()=>accounts.owner,{onDelete:'cascade'}),id:text('id').notNull(),slug:text('slug').notNull(),page:text('page').notNull(),mode:text('mode').notNull(),siteName:text('site_name').notNull().default(''),pages:text('pages').notNull().default('[]'),html:text('html').notNull(),css:text('css').notNull(),expires:integer('expires').notNull(),revision:integer('revision').notNull(),
});
