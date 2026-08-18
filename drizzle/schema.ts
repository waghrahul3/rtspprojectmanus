import { bigint, index, int, json, mysqlEnum, mysqlTable, text, timestamp, uniqueIndex, varchar } from "drizzle-orm/mysql-core";

/** Manus OAuth identities; billing linkage is limited to Stripe identifiers. */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  stripeCustomerId: varchar("stripeCustomerId", { length: 255 }).unique(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export const cameras = mysqlTable("cameras", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  organizationId: int("organizationId"),
  name: varchar("name", { length: 120 }).notNull(),
  rtspUrl: text("rtspUrl").notNull(),
  status: mysqlEnum("status", ["idle", "connecting", "live", "error"]).default("idle").notNull(),
  lastError: varchar("lastError", { length: 500 }),
  createdAt: bigint("createdAt", { mode: "number" }).notNull(),
  updatedAt: bigint("updatedAt", { mode: "number" }).notNull(),
}, table => [index("cameras_user_idx").on(table.userId), index("cameras_organization_idx").on(table.organizationId)]);

export const organizations = mysqlTable("organizations", {
  id: int("id").autoincrement().primaryKey(),
  name: varchar("name", { length: 120 }).notNull(),
  ownerUserId: int("ownerUserId").notNull(),
  logoUrl: varchar("logoUrl", { length: 2048 }),
  brandPrimary: varchar("brandPrimary", { length: 7 }),
  brandAccent: varchar("brandAccent", { length: 7 }),
  createdAt: bigint("createdAt", { mode: "number" }).notNull(),
  updatedAt: bigint("updatedAt", { mode: "number" }).notNull(),
}, table => [index("organizations_owner_idx").on(table.ownerUserId)]);

export const organizationMemberships = mysqlTable("organizationMemberships", {
  id: int("id").autoincrement().primaryKey(),
  organizationId: int("organizationId").notNull(),
  userId: int("userId").notNull(),
  role: mysqlEnum("role", ["owner", "manager", "operator", "viewer"]).notNull(),
  createdAt: bigint("createdAt", { mode: "number" }).notNull(),
  updatedAt: bigint("updatedAt", { mode: "number" }).notNull(),
}, table => [
  uniqueIndex("organization_memberships_org_user_unique").on(table.organizationId, table.userId),
  index("organization_memberships_user_idx").on(table.userId),
]);

export const streamSessions = mysqlTable("streamSessions", {
  id: int("id").autoincrement().primaryKey(),
  cameraId: int("cameraId").notNull(),
  userId: int("userId").notNull(),
  mediaStreamId: varchar("mediaStreamId", { length: 64 }).notNull().unique(),
  playbackToken: varchar("playbackToken", { length: 128 }).notNull(),
  status: mysqlEnum("status", ["idle", "connecting", "live", "error"]).default("idle").notNull(),
  manifestUrl: text("manifestUrl"),
  error: varchar("error", { length: 500 }),
  startedAt: bigint("startedAt", { mode: "number" }),
  updatedAt: bigint("updatedAt", { mode: "number" }).notNull(),
}, table => [
  uniqueIndex("stream_sessions_camera_unique").on(table.cameraId),
  index("stream_sessions_user_idx").on(table.userId),
]);

export const embedViews = mysqlTable("embedViews", {
  id: int("id").autoincrement().primaryKey(),
  cameraId: int("cameraId").notNull(),
  organizationId: int("organizationId"),
  viewerUserId: int("viewerUserId").notNull(),
  embedVariant: varchar("embedVariant", { length: 128 }).notNull(),
  viewedAt: bigint("viewedAt", { mode: "number" }).notNull(),
}, table => [
  index("embed_views_camera_variant_idx").on(table.cameraId, table.embedVariant),
  index("embed_views_organization_idx").on(table.organizationId),
  index("embed_views_viewed_at_idx").on(table.viewedAt),
]);

/** Admin-managed portal catalog. Stripe remains authoritative for billing and price lifecycle. */
export const subscriptionPlans = mysqlTable("subscriptionPlans", {
  id: int("id").autoincrement().primaryKey(),
  planKey: varchar("planKey", { length: 64 }).notNull().unique(),
  name: varchar("name", { length: 120 }).notNull(),
  description: text("description").notNull(),
  cameraAllowance: int("cameraAllowance").notNull(),
  stripePriceId: varchar("stripePriceId", { length: 255 }),
  monthlyPriceCents: int("monthlyPriceCents").notNull(),
  currency: varchar("currency", { length: 3 }).default("usd").notNull(),
  featureBullets: json("featureBullets").notNull(),
  displayOrder: int("displayOrder").default(0).notNull(),
  isVisible: int("isVisible").default(1).notNull(),
  isRecommended: int("isRecommended").default(0).notNull(),
  createdAt: bigint("createdAt", { mode: "number" }).notNull(),
  updatedAt: bigint("updatedAt", { mode: "number" }).notNull(),
}, table => [
  uniqueIndex("subscription_plans_price_unique").on(table.stripePriceId),
  index("subscription_plans_visible_order_idx").on(table.isVisible, table.displayOrder),
]);

export const subscriptions = mysqlTable("subscriptions", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().unique(),
  planKey: varchar("planKey", { length: 64 }).default("starter").notNull(),
  stripeSubscriptionId: varchar("stripeSubscriptionId", { length: 255 }).unique(),
  createdAt: bigint("createdAt", { mode: "number" }).notNull(),
  updatedAt: bigint("updatedAt", { mode: "number" }).notNull(),
}, table => [index("subscriptions_plan_idx").on(table.planKey)]);

export const usageDaily = mysqlTable("usageDaily", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull(),
  usageDate: varchar("usageDate", { length: 10 }).notNull(),
  streamStarts: int("streamStarts").default(0).notNull(),
  activeStreamMinutes: int("activeStreamMinutes").default(0).notNull(),
  createdAt: bigint("createdAt", { mode: "number" }).notNull(),
  updatedAt: bigint("updatedAt", { mode: "number" }).notNull(),
}, table => [
  uniqueIndex("usage_daily_user_date_unique").on(table.userId, table.usageDate),
  index("usage_daily_date_idx").on(table.usageDate),
]);

export const platformActivity = mysqlTable("platformActivity", {
  id: int("id").autoincrement().primaryKey(),
  actorUserId: int("actorUserId"),
  eventType: varchar("eventType", { length: 100 }).notNull(),
  entityType: varchar("entityType", { length: 64 }).notNull(),
  entityId: varchar("entityId", { length: 255 }),
  metadata: json("metadata"),
  createdAt: bigint("createdAt", { mode: "number" }).notNull(),
}, table => [
  index("platform_activity_created_idx").on(table.createdAt),
  index("platform_activity_actor_idx").on(table.actorUserId),
]);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Camera = typeof cameras.$inferSelect;
export type Organization = typeof organizations.$inferSelect;
export type OrganizationMembership = typeof organizationMemberships.$inferSelect;
export type StreamSession = typeof streamSessions.$inferSelect;
export type EmbedView = typeof embedViews.$inferSelect;
export type SubscriptionPlan = typeof subscriptionPlans.$inferSelect;
export type Subscription = typeof subscriptions.$inferSelect;
