CREATE TABLE `embedViews` (
	`id` int AUTO_INCREMENT NOT NULL,
	`cameraId` int NOT NULL,
	`organizationId` int,
	`viewerUserId` int NOT NULL,
	`embedVariant` varchar(128) NOT NULL,
	`viewedAt` bigint NOT NULL,
	CONSTRAINT `embedViews_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `embed_views_camera_variant_idx` ON `embedViews` (`cameraId`,`embedVariant`);--> statement-breakpoint
CREATE INDEX `embed_views_organization_idx` ON `embedViews` (`organizationId`);--> statement-breakpoint
CREATE INDEX `embed_views_viewed_at_idx` ON `embedViews` (`viewedAt`);