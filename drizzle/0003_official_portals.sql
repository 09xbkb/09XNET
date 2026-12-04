CREATE TABLE `bank_intents` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`token` text NOT NULL,
	`recipient` text NOT NULL,
	`units` integer NOT NULL,
	`expires` integer NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`recipient`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `bank_intent_expiry` ON `bank_intents` (`expires`);--> statement-breakpoint
CREATE TABLE `bank_ledger` (
	`ref` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`sender` text,
	`recipient` text,
	`units` integer NOT NULL,
	`note` text,
	`created` integer NOT NULL,
	FOREIGN KEY (`sender`) REFERENCES `creators`(`owner`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recipient`) REFERENCES `creators`(`owner`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `bank_ledger_sender` ON `bank_ledger` (`sender`,`created`);--> statement-breakpoint
CREATE INDEX `bank_ledger_recipient` ON `bank_ledger` (`recipient`,`created`);--> statement-breakpoint
CREATE TABLE `bank_unlocks` (
	`token` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`expires` integer NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `bank_unlock_expiry` ON `bank_unlocks` (`expires`);--> statement-breakpoint
CREATE TABLE `bank_wallets` (
	`owner` text PRIMARY KEY NOT NULL,
	`public_id` text NOT NULL,
	`routing` text NOT NULL,
	`verifier` text NOT NULL,
	`created` integer NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `bank_wallet_public_id` ON `bank_wallets` (`public_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `bank_wallet_routing` ON `bank_wallets` (`routing`);--> statement-breakpoint
CREATE TABLE `news_articles` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`source` text NOT NULL,
	`byline` text NOT NULL,
	`title` text NOT NULL,
	`summary` text NOT NULL,
	`body` text NOT NULL,
	`category` text NOT NULL,
	`revision` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`published_at` integer,
	FOREIGN KEY (`owner`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `news_articles_published` ON `news_articles` (`published_at`);--> statement-breakpoint
CREATE INDEX `news_articles_owner` ON `news_articles` (`owner`);--> statement-breakpoint
CREATE TABLE `archive_contributors` (
	`owner` text PRIMARY KEY NOT NULL,
	`granted` integer NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `archive_entries` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`title` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`category` text NOT NULL,
	`name` text NOT NULL,
	`mime` text NOT NULL,
	`size` integer NOT NULL,
	`created` integer NOT NULL,
	`ready` integer DEFAULT 0 NOT NULL,
	FOREIGN KEY (`owner`) REFERENCES `accounts`(`owner`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `archive_entries_public` ON `archive_entries` (`ready`,`created`);--> statement-breakpoint
CREATE INDEX `archive_entries_owner` ON `archive_entries` (`owner`,`created`);
--> statement-breakpoint
CREATE TRIGGER bank_ledger_apply AFTER INSERT ON bank_ledger
BEGIN
  SELECT CASE WHEN typeof(new.units)<>'integer' OR new.units NOT BETWEEN 1 AND 1000000
    OR COALESCE((
      (new.kind='transfer' AND new.sender IS NOT NULL AND new.recipient IS NOT NULL AND new.sender<>new.recipient AND new.note IS NULL)
      OR (new.kind='reward' AND new.sender IS NULL AND new.recipient IS NOT NULL AND new.note IS NULL)
      OR (new.kind='cosmetic' AND new.sender IS NOT NULL AND new.recipient IS NULL
        AND ((new.note='amber' AND new.units=25) OR (new.note='badge' AND new.units=50)))
    ),0)=0 THEN RAISE(ABORT,'Invalid Cyber Units ledger entry') END;
  SELECT CASE WHEN new.sender IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM creators WHERE owner=new.sender AND credits>=new.units
  ) THEN RAISE(ABORT,'Insufficient Cyber Units') END;
  SELECT CASE WHEN new.recipient IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM creators WHERE owner=new.recipient AND credits<=1000000000-new.units
  ) THEN RAISE(ABORT,'Recipient Cyber Units limit') END;
  UPDATE creators SET
    credits=credits-new.units,
    cosmetics=cosmetics | CASE WHEN new.kind='cosmetic' AND new.note='amber' THEN 1 WHEN new.kind='cosmetic' AND new.note='badge' THEN 2 ELSE 0 END
    WHERE owner=new.sender;
  UPDATE creators SET credits=credits+new.units WHERE owner=new.recipient;
END;
