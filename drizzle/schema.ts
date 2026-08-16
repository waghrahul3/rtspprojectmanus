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
  name: varchar("name", { length: 120 }).notNull(),
  rtspUrl: text("rtspUrl").notNull(),
  status: mysqlEnum("status", ["idle", "connecting", "live", "error"]).default("idle").notNull(),
  lastError: varchar("lastError", { length: 500 }),
  createdAt: bigint("createdAt", { mode: "number" }).notNull(),
  updatedAt: bigint("updatedAt", { mode: "number" }).notNull(),
}, table => [index("cameras_user_idx").on(table.userId)]);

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

export const subscriptions = mysqlTable("subscriptions", {
  id: int("id").autoincrement().primaryKey(),
  userId: int("userId").notNull().unique(),
  planKey: mysqlEnum("planKey", ["starter", "studio", "scale"]).default("starter").notNull(),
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
  entityId: varchar("entityId", { length: 64 }),
  metadata: json("metadata"),
  createdAt: bigint("createdAt", { mode: "number" }).notNull(),
}, table => [
  index("platform_activity_created_idx").on(table.createdAt),
  index("platform_activity_actor_idx").on(table.actorUserId),
]);

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;
export type Camera = typeof cameras.$inferSelect;
export type StreamSession = typeof streamSessions.$inferSelect;
export type Subscription = typeof subscriptions.$inferSelect;
