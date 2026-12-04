import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
import { accounts } from './schema';

export const newsArticles=sqliteTable('news_articles',{
 id:text('id').primaryKey(),
 owner:text('owner').notNull().references(()=>accounts.owner),
 source:text('source').notNull(),
 byline:text('byline').notNull(),
 title:text('title').notNull(),
 summary:text('summary').notNull(),
 body:text('body').notNull(),
 category:text('category').notNull(),
 revision:integer('revision').notNull().default(0),
 createdAt:integer('created_at').notNull(),
 updatedAt:integer('updated_at').notNull(),
 publishedAt:integer('published_at'),
},t=>[index('news_articles_published').on(t.publishedAt),index('news_articles_owner').on(t.owner)]);
