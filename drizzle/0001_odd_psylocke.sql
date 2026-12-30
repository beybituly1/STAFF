CREATE TABLE `staff_grant` (
	`digest` text PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`kind` text NOT NULL,
	`expires` integer NOT NULL,
	`proof` text DEFAULT '' NOT NULL,
	`attempts` integer DEFAULT 0 NOT NULL
);
--> statement-breakpoint
CREATE TABLE `staff_login` (
	`actor` text PRIMARY KEY NOT NULL,
	`phone` text NOT NULL,
	`verifier` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `staff_login_phone_unique` ON `staff_login` (`phone`);--> statement-breakpoint
CREATE TABLE `staff_passkey` (
	`id` text PRIMARY KEY NOT NULL,
	`actor` text NOT NULL,
	`pubkey` text NOT NULL,
	`counter` integer NOT NULL
);
