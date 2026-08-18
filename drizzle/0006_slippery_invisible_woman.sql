CREATE TABLE `subscriptionPlans` (
	`id` int AUTO_INCREMENT NOT NULL,
	`planKey` varchar(64) NOT NULL,
	`name` varchar(120) NOT NULL,
	`description` text NOT NULL,
	`cameraAllowance` int NOT NULL,
	`stripePriceId` varchar(255),
	`monthlyPriceCents` int NOT NULL,
	`currency` varchar(3) NOT NULL DEFAULT 'usd',
	`featureBullets` json NOT NULL,
	`displayOrder` int NOT NULL DEFAULT 0,
	`isVisible` int NOT NULL DEFAULT 1,
	`isRecommended` int NOT NULL DEFAULT 0,
	`createdAt` bigint NOT NULL,
	`updatedAt` bigint NOT NULL,
	CONSTRAINT `subscriptionPlans_id` PRIMARY KEY(`id`),
	CONSTRAINT `subscriptionPlans_planKey_unique` UNIQUE(`planKey`),
	CONSTRAINT `subscription_plans_price_unique` UNIQUE(`stripePriceId`)
);
--> statement-breakpoint
ALTER TABLE `subscriptions` MODIFY COLUMN `planKey` varchar(64) NOT NULL DEFAULT 'starter';--> statement-breakpoint
CREATE INDEX `subscription_plans_visible_order_idx` ON `subscriptionPlans` (`isVisible`,`displayOrder`);