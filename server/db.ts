import { and, count, desc, eq, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { cameras, InsertUser, platformActivity, streamSessions, subscriptions, usageDaily, users } from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

// Lazily create the drizzle instance so local tooling can run without a DB.
export async function getDb() {
  if (!_db && process.env.DATABASE_URL) {
    try {
      _db = drizzle(process.env.DATABASE_URL);
    } catch (error) {
      console.warn("[Database] Failed to connect:", error);
      _db = null;
    }
  }
  return _db;
}

export async function upsertUser(user: InsertUser): Promise<void> {
  if (!user.openId) {
    throw new Error("User openId is required for upsert");
  }

  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot upsert user: database not available");
    return;
  }

  try {
    const values: InsertUser = {
      openId: user.openId,
    };
    const updateSet: Record<string, unknown> = {};

    const textFields = ["name", "email", "loginMethod"] as const;
    type TextField = (typeof textFields)[number];

    const assignNullable = (field: TextField) => {
      const value = user[field];
      if (value === undefined) return;
      const normalized = value ?? null;
      values[field] = normalized;
      updateSet[field] = normalized;
    };

    textFields.forEach(assignNullable);

    if (user.lastSignedIn !== undefined) {
      values.lastSignedIn = user.lastSignedIn;
      updateSet.lastSignedIn = user.lastSignedIn;
    }
    if (user.role !== undefined) {
      values.role = user.role;
      updateSet.role = user.role;
    } else if (user.openId === ENV.ownerOpenId) {
      values.role = 'admin';
      updateSet.role = 'admin';
    }

    if (!values.lastSignedIn) {
      values.lastSignedIn = new Date();
    }

    if (Object.keys(updateSet).length === 0) {
      updateSet.lastSignedIn = new Date();
    }

    await db.insert(users).values(values).onDuplicateKeyUpdate({
      set: updateSet,
    });
  } catch (error) {
    console.error("[Database] Failed to upsert user:", error);
    throw error;
  }
}

export async function getUserByOpenId(openId: string) {
  const db = await getDb();
  if (!db) {
    console.warn("[Database] Cannot get user: database not available");
    return undefined;
  }

  const result = await db.select().from(users).where(eq(users.openId, openId)).limit(1);

  return result.length > 0 ? result[0] : undefined;
}

export type StreamStatus = "idle" | "connecting" | "live" | "error";

export async function listCamerasForUser(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db
    .select({
      id: cameras.id,
      name: cameras.name,
      status: cameras.status,
      lastError: cameras.lastError,
      createdAt: cameras.createdAt,
      updatedAt: cameras.updatedAt,
      manifestUrl: streamSessions.manifestUrl,
      streamUpdatedAt: streamSessions.updatedAt,
      streamError: streamSessions.error,
    })
    .from(cameras)
    .leftJoin(streamSessions, eq(streamSessions.cameraId, cameras.id))
    .where(eq(cameras.userId, userId))
    .orderBy(desc(cameras.updatedAt));
}

export async function getCameraForUser(cameraId: number, userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(cameras).where(and(eq(cameras.id, cameraId), eq(cameras.userId, userId))).limit(1);
  return result[0];
}

export async function createCameraForUser(userId: number, name: string, rtspUrl: string) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const time = Date.now();
  const result = await db.insert(cameras).values({ userId, name, rtspUrl, status: "idle", createdAt: time, updatedAt: time });
  return { id: Number(result[0].insertId), name, status: "idle" as const, createdAt: time, updatedAt: time };
}

export async function updateCameraForUser(cameraId: number, userId: number, values: { name?: string; rtspUrl?: string }) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const camera = await getCameraForUser(cameraId, userId);
  if (!camera) return undefined;
  const updatedAt = Date.now();
  await db.update(cameras).set({ ...values, updatedAt }).where(and(eq(cameras.id, cameraId), eq(cameras.userId, userId)));
  return { id: camera.id, name: values.name ?? camera.name, status: camera.status, updatedAt };
}

export async function deleteCameraForUser(cameraId: number, userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const camera = await getCameraForUser(cameraId, userId);
  if (!camera) return false;
  await db.delete(streamSessions).where(and(eq(streamSessions.cameraId, cameraId), eq(streamSessions.userId, userId)));
  await db.delete(cameras).where(and(eq(cameras.id, cameraId), eq(cameras.userId, userId)));
  return true;
}

export async function getStreamSessionForCamera(cameraId: number, userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(streamSessions).where(and(eq(streamSessions.cameraId, cameraId), eq(streamSessions.userId, userId))).limit(1);
  return result[0];
}

export async function saveStreamSession(values: {
  cameraId: number;
  userId: number;
  mediaStreamId: string;
  playbackToken: string;
  status: StreamStatus;
  manifestUrl?: string | null;
  error?: string | null;
  startedAt?: number | null;
}) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const updatedAt = Date.now();
  await db.insert(streamSessions).values({ ...values, updatedAt }).onDuplicateKeyUpdate({
    set: {
      status: values.status,
      manifestUrl: values.manifestUrl ?? null,
      error: values.error ?? null,
      startedAt: values.startedAt ?? null,
      updatedAt,
    },
  });
}

export async function setCameraStreamState(cameraId: number, userId: number, status: StreamStatus, lastError: string | null = null) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.update(cameras).set({ status, lastError, updatedAt: Date.now() }).where(and(eq(cameras.id, cameraId), eq(cameras.userId, userId)));
}

export async function getOrCreateSubscription(userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const existing = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1);
  if (existing[0]) return existing[0];
  const time = Date.now();
  await db.insert(subscriptions).values({ userId, planKey: "starter", createdAt: time, updatedAt: time });
  const created = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1);
  return created[0]!;
}

export async function recordUsageStart(userId: number) {
  const db = await getDb();
  if (!db) return;
  const time = Date.now();
  const usageDate = new Date(time).toISOString().slice(0, 10);
  await db.insert(usageDaily).values({ userId, usageDate, streamStarts: 1, activeStreamMinutes: 0, createdAt: time, updatedAt: time }).onDuplicateKeyUpdate({
    set: { streamStarts: sql`${usageDaily.streamStarts} + 1`, updatedAt: time },
  });
}

export async function getUsageSummary(userId: number) {
  const db = await getDb();
  if (!db) return { startsThisMonth: 0, activeMinutesThisMonth: 0 };
  const monthStart = new Date();
  monthStart.setUTCDate(1);
  const since = monthStart.toISOString().slice(0, 10);
  const results = await db.select({ starts: sql<number>`coalesce(sum(${usageDaily.streamStarts}), 0)`, minutes: sql<number>`coalesce(sum(${usageDaily.activeStreamMinutes}), 0)` }).from(usageDaily).where(and(eq(usageDaily.userId, userId), sql`${usageDaily.usageDate} >= ${since}`));
  return { startsThisMonth: Number(results[0]?.starts ?? 0), activeMinutesThisMonth: Number(results[0]?.minutes ?? 0) };
}

export async function logActivity(input: { actorUserId?: number | null; eventType: string; entityType: string; entityId?: string | null; metadata?: Record<string, unknown> }) {
  const db = await getDb();
  if (!db) return;
  await db.insert(platformActivity).values({ ...input, createdAt: Date.now() });
}

export async function getAdminOverview() {
  const db = await getDb();
  if (!db) return { users: 0, cameras: 0, liveStreams: 0, subscriptions: 0, recentActivity: [] };
  const [userCount] = await db.select({ value: count() }).from(users);
  const [cameraCount] = await db.select({ value: count() }).from(cameras);
  const [liveCount] = await db.select({ value: count() }).from(cameras).where(eq(cameras.status, "live"));
  const [subscriptionCount] = await db.select({ value: count() }).from(subscriptions);
  const recentActivity = await db.select().from(platformActivity).orderBy(desc(platformActivity.createdAt)).limit(12);
  return { users: userCount?.value ?? 0, cameras: cameraCount?.value ?? 0, liveStreams: liveCount?.value ?? 0, subscriptions: subscriptionCount?.value ?? 0, recentActivity };
}

export async function listAdminCameras() {
  const db = await getDb();
  if (!db) return [];
  return db.select({ id: cameras.id, name: cameras.name, status: cameras.status, userId: cameras.userId, ownerName: users.name, ownerEmail: users.email, updatedAt: cameras.updatedAt }).from(cameras).innerJoin(users, eq(cameras.userId, users.id)).orderBy(desc(cameras.updatedAt)).limit(100);
}

export async function listAdminAccounts() {
  const db = await getDb();
  if (!db) return [];
  return db.select({
    id: users.id,
    name: users.name,
    email: users.email,
    role: users.role,
    createdAt: users.createdAt,
    planKey: subscriptions.planKey,
    stripeSubscriptionId: subscriptions.stripeSubscriptionId,
  }).from(users).leftJoin(subscriptions, eq(subscriptions.userId, users.id)).orderBy(desc(users.createdAt)).limit(100);
}
