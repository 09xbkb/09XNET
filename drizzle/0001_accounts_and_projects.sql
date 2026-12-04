CREATE TABLE `accounts` (
	`owner` text PRIMARY KEY NOT NULL,
	`username` text NOT NULL,
	`email` text,
	`verifier` text NOT NULL,
	`recovery` text NOT NULL,
	`generation` integer DEFAULT 0 NOT NULL,
	`display` text NOT NULL,
	`bio` text DEFAULT '' NOT NULL,
	`avatar` text DEFAULT 'violet' NOT NULL,
	`pins` text DEFAULT '[]' NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `creators`(`owner`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `accounts_username` ON `accounts` (`username`);--> statement-breakpoint
CREATE UNIQUE INDEX `accounts_email` ON `accounts` (`email`);--> statement-breakpoint
CREATE TABLE `project_follows` (
	`owner` text NOT NULL,
	`slug` text NOT NULL,
	`created` integer NOT NULL,
	PRIMARY KEY(`owner`, `slug`),
	FOREIGN KEY (`owner`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`slug`) REFERENCES `webnames`(`slug`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `project_follows_slug` ON `project_follows` (`slug`);--> statement-breakpoint
CREATE TABLE `account_limits` (
	`key` text PRIMARY KEY NOT NULL,
	`until` integer NOT NULL,
	`count` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `account_limits_until` ON `account_limits` (`until`);--> statement-breakpoint
CREATE TABLE `account_sessions` (
	`token` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`generation` integer NOT NULL,
	`expires` integer NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `account_sessions_expires` ON `account_sessions` (`expires`);