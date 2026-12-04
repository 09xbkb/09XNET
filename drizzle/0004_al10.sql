CREATE TABLE `beta_feedback` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`page` text NOT NULL,
	`build` text NOT NULL,
	`feedback` text NOT NULL,
	`created` integer NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `beta_feedback_owner_created` ON `beta_feedback` (`owner`,`created`);--> statement-breakpoint
CREATE INDEX `beta_feedback_created` ON `beta_feedback` (`created`);--> statement-breakpoint
CREATE TABLE `account_dock` (
	`owner` text PRIMARY KEY NOT NULL,
	`pins` text DEFAULT '[]' NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `signal_events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`slug` text NOT NULL,
	`kind` text NOT NULL,
	`item` text,
	`created` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `signal_events_channel` ON `signal_events` (`slug`,`id`);--> statement-breakpoint
CREATE TABLE `signal_follow_start` (
	`owner` text NOT NULL,
	`slug` text NOT NULL,
	`after_id` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`owner`, `slug`),
	FOREIGN KEY (`owner`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `signal_reads` (
	`owner` text NOT NULL,
	`event` integer NOT NULL,
	PRIMARY KEY(`owner`, `event`),
	FOREIGN KEY (`owner`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`event`) REFERENCES `signal_events`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `signal_reads_event` ON `signal_reads` (`event`);--> statement-breakpoint
CREATE TABLE `signal_state` (
	`owner` text PRIMARY KEY NOT NULL,
	`read_through` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `moderation_hidden` (
	`slug` text PRIMARY KEY NOT NULL,
	`hidden_at` integer NOT NULL,
	FOREIGN KEY (`slug`) REFERENCES `webnames`(`slug`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `moderation_history` (
	`id` text PRIMARY KEY NOT NULL,
	`slug` text NOT NULL,
	`page` text,
	`reporter` text,
	`actor` text NOT NULL,
	`created` integer NOT NULL,
	`action` text NOT NULL,
	FOREIGN KEY (`slug`) REFERENCES `webnames`(`slug`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `moderation_history_timeline` ON `moderation_history` (`created`);--> statement-breakpoint
CREATE TABLE `moderation_reviews` (
	`reporter` text NOT NULL,
	`slug` text NOT NULL,
	`page` text NOT NULL,
	`decision` text NOT NULL,
	`reviewed_at` integer NOT NULL,
	PRIMARY KEY(`reporter`, `slug`, `page`),
	FOREIGN KEY (`reporter`,`slug`,`page`) REFERENCES `reports`(`reporter`,`slug`,`page`) ON UPDATE no action ON DELETE no action
);

--> statement-breakpoint
CREATE TRIGGER moderation_apply AFTER INSERT ON moderation_history
BEGIN
  INSERT INTO moderation_hidden(slug,hidden_at) SELECT NEW.slug,NEW.created WHERE NEW.action='hide';
  DELETE FROM moderation_hidden WHERE slug=NEW.slug AND NEW.action='restore';
  INSERT INTO moderation_reviews(reporter,slug,page,decision,reviewed_at)
    SELECT NEW.reporter,NEW.slug,NEW.page,NEW.action,NEW.created WHERE NEW.action IN ('hide','dismiss');
END;

--> statement-breakpoint
CREATE TRIGGER signal_follow_project AFTER INSERT ON project_follows
BEGIN
 INSERT INTO signal_follow_start(owner,slug,after_id)
 VALUES(NEW.owner,NEW.slug,COALESCE((SELECT MAX(id) FROM signal_events WHERE slug=NEW.slug),0))
 ON CONFLICT(owner,slug) DO UPDATE SET after_id=excluded.after_id;
END;
--> statement-breakpoint
CREATE TRIGGER signal_unfollow_project AFTER DELETE ON project_follows
BEGIN
 DELETE FROM signal_follow_start WHERE owner=OLD.owner AND slug=OLD.slug;
END;
--> statement-breakpoint
CREATE TRIGGER signal_new_project AFTER INSERT ON webnames WHEN NEW.published IS NOT NULL
BEGIN
 INSERT INTO signal_events(slug,kind,item,created)
 VALUES(NEW.slug,'site-published',NULL,CAST(unixepoch() AS INTEGER)*1000);
END;
--> statement-breakpoint
CREATE TRIGGER signal_update_project AFTER UPDATE OF published ON webnames
WHEN NEW.published IS NOT NULL AND NEW.published IS NOT OLD.published
BEGIN
 INSERT INTO signal_events(slug,kind,item,created)
 SELECT NEW.slug,
  CASE WHEN OLD.published IS NULL THEN 'site-published'
       WHEN additions.page IS NOT NULL THEN 'page-published'
       ELSE 'site-updated' END,
  additions.page,CAST(unixepoch() AS INTEGER)*1000
 FROM (SELECT (SELECT json_extract(p.value,'$.id')
    FROM json_each(NEW.published,'$.pages') p
    WHERE NOT EXISTS(SELECT 1 FROM json_each(OLD.published,'$.pages') previous
                     WHERE json_extract(previous.value,'$.id')=json_extract(p.value,'$.id'))
    AND OLD.published IS NOT NULL LIMIT 1) AS page) additions;
END;
--> statement-breakpoint
CREATE TRIGGER signal_unpublish_project AFTER UPDATE OF published ON webnames
WHEN NEW.published IS NULL AND OLD.published IS NOT NULL
BEGIN
 DELETE FROM signal_events WHERE slug=NEW.slug;
END;
--> statement-breakpoint
CREATE TRIGGER signal_publish_news AFTER UPDATE OF published_at ON news_articles
WHEN OLD.published_at IS NULL AND NEW.published_at IS NOT NULL
BEGIN
 INSERT INTO signal_events(slug,kind,item,created)
 VALUES('cybernews','news-published',NEW.id,NEW.published_at);
END;
--> statement-breakpoint
CREATE TRIGGER signal_news_edition AFTER UPDATE OF title,summary,body,category ON news_articles
WHEN OLD.published_at IS NOT NULL AND NEW.published_at IS NOT NULL
AND (NEW.title IS NOT OLD.title OR NEW.summary IS NOT OLD.summary OR NEW.body IS NOT OLD.body OR NEW.category IS NOT OLD.category)
BEGIN
 INSERT INTO signal_events(slug,kind,item,created)
 VALUES('cybernews','news-updated',NEW.id,CAST(unixepoch() AS INTEGER)*1000);
END;
--> statement-breakpoint
CREATE TRIGGER signal_archive_ready AFTER UPDATE OF ready ON archive_entries
WHEN OLD.ready<>1 AND NEW.ready=1
BEGIN
 INSERT INTO signal_events(slug,kind,item,created)
 VALUES('archive','archive-published',NEW.id,CAST(unixepoch() AS INTEGER)*1000);
END;
--> statement-breakpoint
CREATE TRIGGER signal_event_retention AFTER INSERT ON signal_events
BEGIN
 DELETE FROM signal_events
 WHERE slug=NEW.slug AND id<(SELECT id FROM signal_events WHERE slug=NEW.slug ORDER BY id DESC LIMIT 1 OFFSET 239);
END;
