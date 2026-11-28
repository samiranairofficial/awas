CREATE TABLE `areas` (
	`id` text PRIMARY KEY NOT NULL,
	`district_id` text NOT NULL,
	`name` text NOT NULL,
	`lat` real NOT NULL,
	`lng` real NOT NULL,
	`sort` integer DEFAULT 0 NOT NULL,
	`manual_level` text,
	FOREIGN KEY (`district_id`) REFERENCES `districts`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `centres` (
	`id` text PRIMARY KEY NOT NULL,
	`area_id` text NOT NULL,
	`name` text NOT NULL,
	`lat` real NOT NULL,
	`lng` real NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	FOREIGN KEY (`area_id`) REFERENCES `areas`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `devices` (
	`id` text PRIMARY KEY NOT NULL,
	`site_id` text NOT NULL,
	`name` text NOT NULL,
	`hazard` text DEFAULT 'flood' NOT NULL,
	`level` text DEFAULT 'SAFE' NOT NULL,
	`water_cm` real,
	`distance_mm` real,
	`lang` text DEFAULT 'ms' NOT NULL,
	`power_out` integer DEFAULT false NOT NULL,
	`config` text NOT NULL,
	`last_seen_at` integer,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `districts` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `events` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`t` integer NOT NULL,
	`device_id` text,
	`site_id` text,
	`kind` text NOT NULL,
	`text` text NOT NULL,
	FOREIGN KEY (`device_id`) REFERENCES `devices`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `events_t` ON `events` (`t`);--> statement-breakpoint
CREATE INDEX `events_device_t` ON `events` (`device_id`,`t`);--> statement-breakpoint
CREATE TABLE `notes` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`device_id` text NOT NULL,
	`t` integer NOT NULL,
	`text` text NOT NULL,
	`urgent` integer DEFAULT false NOT NULL,
	FOREIGN KEY (`device_id`) REFERENCES `devices`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `notes_device_t` ON `notes` (`device_id`,`t`);--> statement-breakpoint
CREATE TABLE `readings` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`device_id` text NOT NULL,
	`t` integer NOT NULL,
	`distance_mm` real,
	`water_cm` real,
	`light` real,
	`level` text NOT NULL,
	FOREIGN KEY (`device_id`) REFERENCES `devices`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `readings_device_t` ON `readings` (`device_id`,`t`);--> statement-breakpoint
CREATE TABLE `site_centres` (
	`site_id` text NOT NULL,
	`centre_id` text NOT NULL,
	`rank` integer NOT NULL,
	`distance_km` real NOT NULL,
	`route` text NOT NULL,
	`via` text NOT NULL,
	PRIMARY KEY(`site_id`, `centre_id`),
	FOREIGN KEY (`site_id`) REFERENCES `sites`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`centre_id`) REFERENCES `centres`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `sites` (
	`id` text PRIMARY KEY NOT NULL,
	`area_id` text NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`access` text NOT NULL,
	`lat` real NOT NULL,
	`lng` real NOT NULL,
	`contact_name` text NOT NULL,
	`contact_phone` text NOT NULL,
	`plan` text NOT NULL,
	FOREIGN KEY (`area_id`) REFERENCES `areas`(`id`) ON UPDATE no action ON DELETE no action
);
