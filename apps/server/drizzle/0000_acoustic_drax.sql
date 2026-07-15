CREATE TABLE `app_config` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `budget_configs` (
	`id` text PRIMARY KEY NOT NULL,
	`scope` text NOT NULL,
	`scope_ref` text,
	`limit_usd` real NOT NULL,
	`alert_at_pct` real DEFAULT 80 NOT NULL,
	`block_at_pct` real,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `context_blocks` (
	`id` text PRIMARY KEY NOT NULL,
	`title` text NOT NULL,
	`body` text NOT NULL,
	`scope` text NOT NULL,
	`scope_ref` text,
	`version` integer DEFAULT 1 NOT NULL,
	`stale` integer DEFAULT 0 NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`injected_count` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `decisions` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`task_id` text NOT NULL,
	`story_id` text NOT NULL,
	`title` text NOT NULL,
	`rationale` text NOT NULL,
	`alternatives` text DEFAULT '[]' NOT NULL,
	`confidence` real DEFAULT 0.8 NOT NULL,
	`source` text DEFAULT 'bridge' NOT NULL,
	`extracted_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `detection_rules` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`description` text NOT NULL,
	`enabled` integer DEFAULT 1 NOT NULL,
	`built_in` integer DEFAULT 0 NOT NULL,
	`conditions` text NOT NULL,
	`condition_logic` text DEFAULT 'AND' NOT NULL,
	`severity` text NOT NULL,
	`auto_escalate` integer DEFAULT 0 NOT NULL,
	`escalate_after` integer DEFAULT 10 NOT NULL,
	`escalate_to` text DEFAULT 'CRITICAL' NOT NULL,
	`auto_resolve_on` text,
	`detail_template` text NOT NULL,
	`suggested` text NOT NULL,
	`dedup_window_ms` integer DEFAULT 300000 NOT NULL,
	`tags` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `events` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`type` text NOT NULL,
	`tool_name` text,
	`payload` text DEFAULT '{}' NOT NULL,
	`input_tokens` integer,
	`output_tokens` integer,
	`ts` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `hook_registrations` (
	`id` text PRIMARY KEY NOT NULL,
	`provider_id` text NOT NULL,
	`status` text DEFAULT 'inactive' NOT NULL,
	`registered_at` integer,
	`created_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `issues` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`task_id` text,
	`category` text NOT NULL,
	`severity` text NOT NULL,
	`detail` text NOT NULL,
	`suggested` text NOT NULL,
	`auto_resolved` integer DEFAULT 0 NOT NULL,
	`resolved_at` integer,
	`resolved_by` text,
	`detected_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `lifecycle_events` (
	`id` text PRIMARY KEY NOT NULL,
	`entity_type` text NOT NULL,
	`entity_id` text NOT NULL,
	`from_state` text NOT NULL,
	`to_state` text NOT NULL,
	`trigger` text NOT NULL,
	`triggered_by` text,
	`ts` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `notification_channels` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`type` text NOT NULL,
	`enabled` integer DEFAULT 1 NOT NULL,
	`config` text NOT NULL,
	`min_severity` text DEFAULT 'WARNING' NOT NULL,
	`event_types` text DEFAULT '["issue:new","budget:alert"]' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `provider_adapters` (
	`id` text PRIMARY KEY NOT NULL,
	`provider_id` text NOT NULL,
	`enabled` integer DEFAULT 1 NOT NULL,
	`event_map` text DEFAULT '{}' NOT NULL,
	`field_map` text DEFAULT '{}' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `provider_adapters_provider_id_unique` ON `provider_adapters` (`provider_id`);--> statement-breakpoint
CREATE TABLE `sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`task_id` text,
	`provider` text NOT NULL,
	`model` text,
	`state` text DEFAULT 'INITIALIZING' NOT NULL,
	`cwd` text,
	`branch` text,
	`repo` text,
	`pid` integer,
	`tokens_used` integer DEFAULT 0 NOT NULL,
	`cost_usd` real DEFAULT 0 NOT NULL,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	`handoff_brief` text,
	`continuation` text,
	`transcript_path` text
);
--> statement-breakpoint
CREATE TABLE `stories` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`branch` text NOT NULL,
	`state` text DEFAULT 'DETECTED' NOT NULL,
	`tokens_used` integer DEFAULT 0 NOT NULL,
	`cost_usd` real DEFAULT 0 NOT NULL,
	`budget_usd` real,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `stories_branch_unique` ON `stories` (`branch`);--> statement-breakpoint
CREATE TABLE `tasks` (
	`id` text PRIMARY KEY NOT NULL,
	`story_id` text NOT NULL,
	`name` text NOT NULL,
	`repo` text NOT NULL,
	`branch` text NOT NULL,
	`provider` text NOT NULL,
	`model` text,
	`state` text DEFAULT 'PENDING' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL
);
