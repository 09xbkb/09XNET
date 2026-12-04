CREATE TABLE `hyper_proposals` (
	`owner` text PRIMARY KEY NOT NULL,
	`id` text NOT NULL,
	`slug` text NOT NULL,
	`page` text NOT NULL,
	`mode` text NOT NULL,
	`site_name` text DEFAULT '' NOT NULL,
	`pages` text DEFAULT '[]' NOT NULL,
	`html` text NOT NULL,
	`css` text NOT NULL,
	`expires` integer NOT NULL,
	`revision` integer NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `hyper_threads` (
	`owner` text NOT NULL,
	`id` text NOT NULL,
	`title` text NOT NULL,
	`messages` text DEFAULT '[]' NOT NULL,
	`updated` integer NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	PRIMARY KEY(`owner`, `id`),
	FOREIGN KEY (`owner`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `hyper_threads_recent` ON `hyper_threads` (`owner`,`updated`);