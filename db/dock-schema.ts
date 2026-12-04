import { integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';
import { accounts } from './schema';

export const accountDock=sqliteTable('account_dock',{
 owner:text('owner').primaryKey().notNull().references(()=>accounts.owner,{onDelete:'cascade'}),
 pins:text('pins').notNull().default('[]'),
 revision:integer('revision').notNull().default(0),
});
