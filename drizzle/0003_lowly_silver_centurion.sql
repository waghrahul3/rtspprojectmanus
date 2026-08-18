CREATE TABLE `organizationMemberships` (
	`id` int AUTO_INCREMENT NOT NULL,
	`organizationId` int NOT NULL,
	`userId` int NOT NULL,
	`role` enum('owner','manager','operator','viewer') NOT NULL,
	`createdAt` bigint NOT NULL,
	`updatedAt` bigint NOT NULL,
	CONSTRAINT `organizationMemberships_id` PRIMARY KEY(`id`),
	CONSTRAINT `organization_memberships_org_user_unique` UNIQUE(`organizationId`,`userId`)
);
--> statement-breakpoint
CREATE TABLE `organizations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(120) NOT NULL,
	`ownerUserId` int NOT NULL,
	`createdAt` bigint NOT NULL,
	`updatedAt` bigint NOT NULL,
	CONSTRAINT `organizations_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
ALTER TABLE `cameras` ADD `organizationId` int;--> statement-breakpoint
CREATE INDEX `organization_memberships_user_idx` ON `organizationMemberships` (`userId`);--> statement-breakpoint
CREATE INDEX `organizations_owner_idx` ON `organizations` (`ownerUserId`);--> statement-breakpoint
CREATE INDEX `cameras_organization_idx` ON `cameras` (`organizationId`);