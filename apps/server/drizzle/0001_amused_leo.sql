ALTER TABLE `events` ADD `cache_creation_tokens` integer;--> statement-breakpoint
ALTER TABLE `events` ADD `cache_read_tokens` integer;--> statement-breakpoint
ALTER TABLE `sessions` ADD `context_used_pct` real;--> statement-breakpoint
ALTER TABLE `sessions` ADD `context_window_size` integer;--> statement-breakpoint
ALTER TABLE `sessions` ADD `rate_limit_5h_pct` real;--> statement-breakpoint
ALTER TABLE `sessions` ADD `rate_limit_7d_pct` real;--> statement-breakpoint
ALTER TABLE `sessions` ADD `rate_limit_resets_at` integer;