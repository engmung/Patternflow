CREATE TABLE `deck_likes` (
	`user_id` text NOT NULL,
	`deck_id` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`user_id`, `deck_id`),
	FOREIGN KEY (`user_id`) REFERENCES `user`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `deck_likes_deck_id_idx` ON `deck_likes` (`deck_id`);
