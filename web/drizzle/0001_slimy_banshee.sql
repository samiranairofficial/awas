CREATE TABLE `flags` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`area_id` text NOT NULL,
	`device_id` text NOT NULL,
	`hazard` text NOT NULL,
	`reason` text NOT NULL,
	`state` text NOT NULL,
	`opened_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`area_id`) REFERENCES `areas`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`device_id`) REFERENCES `devices`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `flags_state` ON `flags` (`state`);