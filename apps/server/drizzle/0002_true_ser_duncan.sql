ALTER TABLE `context_blocks` ADD `injection_mode` text DEFAULT 'always' NOT NULL;--> statement-breakpoint
ALTER TABLE `sessions` ADD `harness_version` text;