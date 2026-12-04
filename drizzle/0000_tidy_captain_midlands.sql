CREATE TABLE `assets` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`name` text NOT NULL,
	`mime` text NOT NULL,
	`bytes` integer NOT NULL,
	`created` integer NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `creators`(`owner`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `assets_owner` ON `assets` (`owner`);--> statement-breakpoint
CREATE TABLE `creators` (
	`owner` text PRIMARY KEY NOT NULL,
	`handle` text NOT NULL,
	`workspace` text DEFAULT '[]' NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`credits` integer DEFAULT 100 NOT NULL,
	`cosmetics` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `webnames` (
	`slug` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`published` text,
	FOREIGN KEY (`owner`) REFERENCES `creators`(`owner`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `webnames_owner` ON `webnames` (`owner`);--> statement-breakpoint
CREATE TABLE `reports` (
	`reporter` text NOT NULL,
	`slug` text NOT NULL,
	`page` text NOT NULL,
	`reason` text NOT NULL,
	`details` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`reporter`, `slug`, `page`),
	FOREIGN KEY (`reporter`) REFERENCES `creators`(`owner`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TRIGGER creators_project_names AFTER UPDATE OF workspace ON creators
BEGIN
  SELECT CASE WHEN EXISTS (
    SELECT 1 FROM json_each(NEW.workspace) s
    JOIN webnames n ON n.slug = json_extract(s.value,'$.draft.id')
    WHERE n.owner <> NEW.owner
  ) THEN RAISE(ABORT, 'UNIQUE constraint failed: webnames.slug') END;
  INSERT INTO webnames(slug,owner,published)
    SELECT json_extract(value,'$.draft.id'),NEW.owner,json_extract(value,'$.published')
    FROM json_each(NEW.workspace) WHERE 1
    ON CONFLICT(slug) DO UPDATE SET published=excluded.published;
END;
