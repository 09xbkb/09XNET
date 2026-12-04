CREATE TABLE `foundation_members` (
	`owner` text PRIMARY KEY NOT NULL,
	`granted` integer NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `network_founder` (
	`singleton` integer PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
ALTER TABLE `webnames` ADD `edition` text DEFAULT 'AG' NOT NULL;