CREATE TABLE `cameras` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`name` varchar(120) NOT NULL,
	`rtspUrl` text NOT NULL,
	`status` enum('idle','connecting','live','error') NOT NULL DEFAULT 'idle',
	`lastError` varchar(500),
	`createdAt` bigint NOT NULL,
	`updatedAt` bigint NOT NULL,
	CONSTRAINT `cameras_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `platformActivity` (
	`id` int AUTO_INCREMENT NOT NULL,
	`actorUserId` int,
	`eventType` varchar(100) NOT NULL,
	`entityType` varchar(64) NOT NULL,
	`entityId` varchar(64),
	`metadata` json,
	`createdAt` bigint NOT NULL,
	CONSTRAINT `platformActivity_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `streamSessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`cameraId` int NOT NULL,
	`userId` int NOT NULL,
	`mediaStreamId` varchar(64) NOT NULL,
	`playbackToken` varchar(128) NOT NULL,
	`status` enum('idle','connecting','live','error') NOT NULL DEFAULT 'idle',
	`manifestUrl` text,
	`error` varchar(500),
	`startedAt` bigint,
	`updatedAt` bigint NOT NULL,
	CONSTRAINT `streamSessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `streamSessions_mediaStreamId_unique` UNIQUE(`mediaStreamId`),
	CONSTRAINT `stream_sessions_camera_unique` UNIQUE(`cameraId`)
);
--> statement-breakpoint
CREATE TABLE `subscriptions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`planKey` enum('starter','studio','scale') NOT NULL DEFAULT 'starter',
	`stripeSubscriptionId` varchar(255),
	`createdAt` bigint NOT NULL,
	`updatedAt` bigint NOT NULL,
	CONSTRAINT `subscriptions_id` PRIMARY KEY(`id`),
	CONSTRAINT `subscriptions_userId_unique` UNIQUE(`userId`),
	CONSTRAINT `subscriptions_stripeSubscriptionId_unique` UNIQUE(`stripeSubscriptionId`)
);
--> statement-breakpoint
CREATE TABLE `usageDaily` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userId` int NOT NULL,
	`usageDate` varchar(10) NOT NULL,
	`streamStarts` int NOT NULL DEFAULT 0,
	`activeStreamMinutes` int NOT NULL DEFAULT 0,
	`createdAt` bigint NOT NULL,
	`updatedAt` bigint NOT NULL,
	CONSTRAINT `usageDaily_id` PRIMARY KEY(`id`),
	CONSTRAINT `usage_daily_user_date_unique` UNIQUE(`userId`,`usageDate`)
);
--> statement-breakpoint
ALTER TABLE `users` ADD `stripeCustomerId` varchar(255);--> statement-breakpoint
ALTER TABLE `users` ADD CONSTRAINT `users_stripeCustomerId_unique` UNIQUE(`stripeCustomerId`);--> statement-breakpoint
CREATE INDEX `cameras_user_idx` ON `cameras` (`userId`);--> statement-breakpoint
CREATE INDEX `platform_activity_created_idx` ON `platformActivity` (`createdAt`);--> statement-breakpoint
CREATE INDEX `platform_activity_actor_idx` ON `platformActivity` (`actorUserId`);--> statement-breakpoint
CREATE INDEX `stream_sessions_user_idx` ON `streamSessions` (`userId`);--> statement-breakpoint
CREATE INDEX `subscriptions_plan_idx` ON `subscriptions` (`planKey`);--> statement-breakpoint
CREATE INDEX `usage_daily_date_idx` ON `usageDaily` (`usageDate`);