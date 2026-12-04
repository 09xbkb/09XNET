import {sqliteTable,text,integer,index} from 'drizzle-orm/sqlite-core';
import {accounts} from './schema';
export const betaFeedback=sqliteTable('beta_feedback',{
 id:text('id').primaryKey(), owner:text('owner').notNull().references(()=>accounts.owner,{onDelete:'cascade'}),
 page:text('page').notNull(),build:text('build').notNull(),feedback:text('feedback').notNull(),created:integer('created').notNull(),
},t=>[index('beta_feedback_owner_created').on(t.owner,t.created),index('beta_feedback_created').on(t.created)]);
