CREATE TABLE `dm_badges` (
	`owner` text NOT NULL,
	`collab` text NOT NULL,
	`slug` text NOT NULL,
	`label` text NOT NULL,
	`issued` integer NOT NULL,
	PRIMARY KEY(`owner`, `collab`, `slug`),
	FOREIGN KEY (`owner`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`collab`) REFERENCES `dm_collabs`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE TABLE `dm_blocks` (
	`owner` text NOT NULL,
	`target` text NOT NULL,
	PRIMARY KEY(`owner`, `target`),
	FOREIGN KEY (`owner`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`target`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "dm_block_distinct" CHECK("dm_blocks"."owner"<>"dm_blocks"."target")
);
--> statement-breakpoint
CREATE TABLE `dm_collabs` (
	`id` text PRIMARY KEY NOT NULL,
	`sender` text NOT NULL,
	`recipient` text NOT NULL,
	`left_slug` text NOT NULL,
	`right_slug` text NOT NULL,
	`title` text NOT NULL,
	`starts` integer NOT NULL,
	`ends` integer NOT NULL,
	`status` text DEFAULT 'pending' NOT NULL,
	`left_ready` integer DEFAULT 0 NOT NULL,
	`right_ready` integer DEFAULT 0 NOT NULL,
	`left_badge` text DEFAULT '' NOT NULL,
	`right_badge` text DEFAULT '' NOT NULL,
	`created` integer NOT NULL,
	FOREIGN KEY (`sender`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`recipient`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`left_slug`) REFERENCES `webnames`(`slug`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`right_slug`) REFERENCES `webnames`(`slug`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "dm_collab_state" CHECK("dm_collabs"."status" in ('pending','accepted','declined','cancelled')),
	CONSTRAINT "dm_collab_distinct" CHECK("dm_collabs"."sender"<>"dm_collabs"."recipient" AND "dm_collabs"."left_slug"<>"dm_collabs"."right_slug" AND "dm_collabs"."starts"<"dm_collabs"."ends")
);
--> statement-breakpoint
CREATE INDEX `dm_collab_sender` ON `dm_collabs` (`sender`,`created`);--> statement-breakpoint
CREATE INDEX `dm_collab_recipient` ON `dm_collabs` (`recipient`,`created`);--> statement-breakpoint
CREATE INDEX `dm_collab_left` ON `dm_collabs` (`left_slug`,`status`,`ends`);--> statement-breakpoint
CREATE INDEX `dm_collab_right` ON `dm_collabs` (`right_slug`,`status`,`ends`);--> statement-breakpoint
CREATE TABLE `dm_messages` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`sender` text NOT NULL,
	`recipient` text NOT NULL,
	`body` text DEFAULT '' NOT NULL,
	`photo` text,
	`mime` text,
	`collab` text,
	`created` integer NOT NULL,
	FOREIGN KEY (`sender`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`recipient`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`collab`) REFERENCES `dm_collabs`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "dm_message_distinct" CHECK("dm_messages"."sender"<>"dm_messages"."recipient"),
	CONSTRAINT "dm_message_content" CHECK(("dm_messages"."body"<>'' AND "dm_messages"."photo" IS NULL AND "dm_messages"."collab" IS NULL) OR ("dm_messages"."body"='' AND "dm_messages"."photo" IS NOT NULL AND "dm_messages"."mime" IS NOT NULL AND "dm_messages"."collab" IS NULL) OR ("dm_messages"."body"='' AND "dm_messages"."photo" IS NULL AND "dm_messages"."collab" IS NOT NULL))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `dm_messages_photo_unique` ON `dm_messages` (`photo`);--> statement-breakpoint
CREATE INDEX `dm_outbox` ON `dm_messages` (`sender`,`recipient`,`id`);--> statement-breakpoint
CREATE INDEX `dm_inbox` ON `dm_messages` (`recipient`,`sender`,`id`);--> statement-breakpoint
CREATE TABLE `hyper_agents` (
	`owner` text PRIMARY KEY NOT NULL,
	`provider` text NOT NULL,
	`secret` text NOT NULL,
	`name` text DEFAULT '' NOT NULL,
	`human` text DEFAULT '' NOT NULL,
	`brief` text DEFAULT '' NOT NULL,
	`memory` text DEFAULT '' NOT NULL,
	`drafts` integer DEFAULT 0 NOT NULL,
	`messages` text DEFAULT '[]' NOT NULL,
	`touched` integer DEFAULT 0 NOT NULL,
	`day` integer DEFAULT 0 NOT NULL,
	`calls` integer DEFAULT 0 NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "hyper_provider" CHECK("hyper_agents"."provider" IN ('gpt','gemini','claude')),
	CONSTRAINT "hyper_drafts" CHECK("hyper_agents"."drafts" IN (0,1))
);
