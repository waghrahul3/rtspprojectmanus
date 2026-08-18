import { and, count, desc, eq, gte, isNull, lt, sql } from "drizzle-orm";
import { drizzle } from "drizzle-orm/mysql2";
import { cameras, embedViews, InsertUser, organizationMemberships, organizations, platformActivity, streamSessions, subscriptionPlans, subscriptions, usageDaily, users } from "../drizzle/schema";
import { ENV } from './_core/env';

let _db: ReturnType<typeof drizzle> | null = null;

const DEFAULT_PLAN_CATALOG = [
  { planKey: "starter", name: "Starter", description: "For a focused camera workspace", cameraAllowance: 2, stripePriceId: process.env.STRIPE_PRICE_STARTER ?? null, monthlyPriceCents: 1200, currency: "usd", featureBullets: ["Private source ownership", "Live HLS playback", "Usage visibility"], displayOrder: 10, isVisible: 1, isRecommended: 0 },
  { planKey: "studio", name: "Studio", description: "For teams with growing coverage", cameraAllowance: 6, stripePriceId: process.env.STRIPE_PRICE_STUDIO ?? null, monthlyPriceCents: 2900, currency: "usd", featureBullets: ["Everything in Starter", "Organization camera fleets", "Secure embed analytics"], displayOrder: 20, isVisible: 1, isRecommended: 1 },
  { planKey: "scale", name: "Scale", description: "For managed multi-site operations", cameraAllowance: 20, stripePriceId: process.env.STRIPE_PRICE_SCALE ?? null, monthlyPriceCents: 7900, currency: "usd", featureBullets: ["Everything in Studio", "Expanded active capacity", "Fleet-level engagement reporting"], displayOrder: 30, isVisible: 1, isRecommended: 0 },
] as const;

export type CatalogPlanInput = {
  planKey: string;
  name: string;
  description: string;
  cameraAllowance: number;
  stripePriceId: string | null;
  monthlyPriceCents: number;
  currency: string;
  featureBullets: string[];
  displayOrder: number;
  isVisible: boolean;
  isRecommended: boolean;
};

export function assertPlanArchivable(planKey: string, subscriberCount: number) {
  if (planKey === "starter") throw new Error("The default starter plan cannot be archived");
  if (subscriberCount > 0) throw new Error("Move active subscribers to another plan before archiving this catalog entry");
}

function normalizeCatalogPlan(plan: typeof subscriptionPlans.$inferSelect) {
  return {
    ...plan,
    stripePriceId: plan.stripePriceId || null,
    currency: plan.currency.toUpperCase(),
    featureBullets: Array.isArray(plan.featureBullets) ? plan.featureBullets.filter((item): item is string => typeof item === "string") : [],
    isVisible: Boolean(plan.isVisible),
    isRecommended: Boolean(plan.isRecommended),
  };
}

async function ensureDefaultPlanCatalog() {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const existing = await db.select({ planKey: subscriptionPlans.planKey }).from(subscriptionPlans);
  const keys = new Set(existing.map(plan => plan.planKey));
  const missing = DEFAULT_PLAN_CATALOG.filter(plan => !keys.has(plan.planKey));
  if (missing.length) {
    const time = Date.now();
    await db.insert(subscriptionPlans).values(missing.map(plan => ({ ...plan, createdAt: time, updatedAt: time })));
  }
}

export async function listCatalogPlans(visibleOnly = false) {
  await ensureDefaultPlanCatalog();
  const db = await getDb();
  if (!db) return [];
  const query = db.select().from(subscriptionPlans);
  const rows = visibleOnly ? await query.where(eq(subscriptionPlans.isVisible, 1)).orderBy(subscriptionPlans.displayOrder, subscriptionPlans.name) : await query.orderBy(subscriptionPlans.displayOrder, subscriptionPlans.name);
  return rows.map(normalizeCatalogPlan);
}

export async function getCatalogPlanByKey(planKey: string) {
  await ensureDefaultPlanCatalog();
  const db = await getDb();
  if (!db) return undefined;
  const row = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.planKey, planKey)).limit(1);
  return row[0] ? normalizeCatalogPlan(row[0]) : undefined;
}

export async function getCatalogPlanByPriceId(stripePriceId: string) {
  await ensureDefaultPlanCatalog();
  const db = await getDb();
  if (!db) return undefined;
  const row = await db.select().from(subscriptionPlans).where(eq(subscriptionPlans.stripePriceId, stripePriceId)).limit(1);
  return row[0] ? normalizeCatalogPlan(row[0]) : undefined;
}

export async function createCatalogPlan(input: CatalogPlanInput) {
  await ensureDefaultPlanCatalog();
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const time = Date.now();
  await db.insert(subscriptionPlans).values({ ...input, currency: input.currency.toLowerCase(), featureBullets: input.featureBullets, isVisible: input.isVisible ? 1 : 0, isRecommended: input.isRecommended ? 1 : 0, createdAt: time, updatedAt: time });
  const created = await getCatalogPlanByKey(input.planKey);
  if (!created) throw new Error("Plan could not be created");
  return created;
}

export async function updateCatalogPlan(planKey: string, input: Omit<CatalogPlanInput, "planKey">) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.update(subscriptionPlans).set({ ...input, currency: input.currency.toLowerCase(), featureBullets: input.featureBullets, isVisible: input.isVisible ? 1 : 0, isRecommended: input.isRecommended ? 1 : 0, updatedAt: Date.now() }).where(eq(subscriptionPlans.planKey, planKey));
  const updated = await getCatalogPlanByKey(planKey);
  if (!updated) throw new Error("Plan was not found");
  return updated;
}

export async function archiveCatalogPlan(planKey: string) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const active = await db.select({ total: count() }).from(subscriptions).where(eq(subscriptions.planKey, planKey));
  assertPlanArchivable(planKey, active[0]?.total ?? 0);
  const result = await db.update(subscriptionPlans).set({ isVisible: 0, isRecommended: 0, updatedAt: Date.now() }).where(eq(subscriptionPlans.planKey, planKey));
  if (!result[0].affectedRows) throw new Error("Plan was not found");
  return getCatalogPlanByKey(planKey);
}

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
export type OrganizationRole = "owner" | "manager" | "operator" | "viewer";

export function canManageCameras(role: OrganizationRole) {
  return role === "owner" || role === "manager" || role === "operator";
}

export async function listOrganizationsForUser(userId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select({
    id: organizations.id,
    name: organizations.name,
    ownerUserId: organizations.ownerUserId,
    logoUrl: organizations.logoUrl,
    brandPrimary: organizations.brandPrimary,
    brandAccent: organizations.brandAccent,
    role: organizationMemberships.role,
    createdAt: organizations.createdAt,
  }).from(organizationMemberships).innerJoin(organizations, eq(organizationMemberships.organizationId, organizations.id)).where(eq(organizationMemberships.userId, userId)).orderBy(desc(organizations.updatedAt));
}

export async function getOrganizationAccess(organizationId: number, userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select({
    id: organizations.id,
    name: organizations.name,
    ownerUserId: organizations.ownerUserId,
    logoUrl: organizations.logoUrl,
    brandPrimary: organizations.brandPrimary,
    brandAccent: organizations.brandAccent,
    role: organizationMemberships.role,
  }).from(organizationMemberships).innerJoin(organizations, eq(organizationMemberships.organizationId, organizations.id)).where(and(eq(organizationMemberships.organizationId, organizationId), eq(organizationMemberships.userId, userId))).limit(1);
  return result[0];
}

export async function createOrganizationForUser(userId: number, name: string) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const time = Date.now();
  const result = await db.insert(organizations).values({ name, ownerUserId: userId, createdAt: time, updatedAt: time });
  const organizationId = Number(result[0].insertId);
  await db.insert(organizationMemberships).values({ organizationId, userId, role: "owner", createdAt: time, updatedAt: time });
  return { id: organizationId, name, ownerUserId: userId, role: "owner" as const, createdAt: time };
}

export async function updateOrganizationBranding(organizationId: number, values: { logoUrl?: string | null; brandPrimary?: string | null; brandAccent?: string | null }) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.update(organizations).set({ ...values, updatedAt: Date.now() }).where(eq(organizations.id, organizationId));
}

export async function listOrganizationMembers(organizationId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select({
    membershipId: organizationMemberships.id,
    userId: users.id,
    name: users.name,
    email: users.email,
    role: organizationMemberships.role,
    joinedAt: organizationMemberships.createdAt,
  }).from(organizationMemberships).innerJoin(users, eq(organizationMemberships.userId, users.id)).where(eq(organizationMemberships.organizationId, organizationId)).orderBy(desc(organizationMemberships.createdAt));
}

export async function getUserByEmail(email: string) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select({ id: users.id, name: users.name, email: users.email }).from(users).where(eq(users.email, email)).limit(1);
  return result[0];
}

export async function upsertOrganizationMember(organizationId: number, userId: number, role: Exclude<OrganizationRole, "owner">) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const time = Date.now();
  await db.insert(organizationMemberships).values({ organizationId, userId, role, createdAt: time, updatedAt: time }).onDuplicateKeyUpdate({ set: { role, updatedAt: time } });
}

export async function updateOrganizationMemberRole(organizationId: number, userId: number, role: Exclude<OrganizationRole, "owner">) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.update(organizationMemberships).set({ role, updatedAt: Date.now() }).where(and(eq(organizationMemberships.organizationId, organizationId), eq(organizationMemberships.userId, userId)));
}

export async function removeOrganizationMember(organizationId: number, userId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.delete(organizationMemberships).where(and(eq(organizationMemberships.organizationId, organizationId), eq(organizationMemberships.userId, userId)));
}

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
    .where(and(eq(cameras.userId, userId), isNull(cameras.organizationId)))
    .orderBy(desc(cameras.updatedAt));
}

export async function listCamerasForOrganization(organizationId: number) {
  const db = await getDb();
  if (!db) return [];
  return db.select({
    id: cameras.id,
    name: cameras.name,
    status: cameras.status,
    lastError: cameras.lastError,
    createdAt: cameras.createdAt,
    updatedAt: cameras.updatedAt,
    manifestUrl: streamSessions.manifestUrl,
    streamUpdatedAt: streamSessions.updatedAt,
    streamError: streamSessions.error,
  }).from(cameras).leftJoin(streamSessions, eq(streamSessions.cameraId, cameras.id)).where(eq(cameras.organizationId, organizationId)).orderBy(desc(cameras.updatedAt));
}

export async function getCameraForUser(cameraId: number, userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(cameras).where(and(eq(cameras.id, cameraId), eq(cameras.userId, userId), isNull(cameras.organizationId))).limit(1);
  return result[0];
}

export async function getCameraAccess(cameraId: number, userId: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(cameras).where(eq(cameras.id, cameraId)).limit(1);
  const camera = result[0];
  if (!camera) return undefined;
  if (camera.organizationId === null) {
    return camera.userId === userId ? { camera, role: "owner" as const, organization: null } : undefined;
  }
  const organization = await getOrganizationAccess(camera.organizationId, userId);
  return organization ? { camera, role: organization.role, organization } : undefined;
}

export async function createCameraForUser(userId: number, name: string, rtspUrl: string) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const time = Date.now();
  const result = await db.insert(cameras).values({ userId, name, rtspUrl, status: "idle", createdAt: time, updatedAt: time });
  return { id: Number(result[0].insertId), name, status: "idle" as const, createdAt: time, updatedAt: time };
}

export async function createCameraForOrganization(organizationId: number, billingUserId: number, name: string, rtspUrl: string) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const time = Date.now();
  const result = await db.insert(cameras).values({ userId: billingUserId, organizationId, name, rtspUrl, status: "idle", createdAt: time, updatedAt: time });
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

export async function updateCameraById(cameraId: number, values: { name?: string; rtspUrl?: string }) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.update(cameras).set({ ...values, updatedAt: Date.now() }).where(eq(cameras.id, cameraId));
}

export async function deleteCameraById(cameraId: number) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.delete(streamSessions).where(eq(streamSessions.cameraId, cameraId));
  await db.delete(cameras).where(eq(cameras.id, cameraId));
}

export async function getStreamSessionForCamera(cameraId: number, _userId?: number) {
  const db = await getDb();
  if (!db) return undefined;
  const result = await db.select().from(streamSessions).where(eq(streamSessions.cameraId, cameraId)).limit(1);
  return result[0];
}

export async function recordEmbedView(input: { cameraId: number; organizationId: number | null; viewerUserId: number; embedVariant: string }) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.insert(embedViews).values({ ...input, viewedAt: Date.now() });
}

export type AnalyticsDateRange = { from: number; to: number };

export function buildDailyViewTrend(range: AnalyticsDateRange, viewedAtValues: number[]) {
  const countsByDay = new Map<string, number>();
  for (const viewedAt of viewedAtValues) {
    if (viewedAt < range.from || viewedAt >= range.to) continue;
    const day = new Date(viewedAt).toISOString().slice(0, 10);
    countsByDay.set(day, (countsByDay.get(day) ?? 0) + 1);
  }
  const dailyViews: { date: string; views: number }[] = [];
  for (let cursor = range.from; cursor < range.to; cursor += 86_400_000) {
    const date = new Date(cursor).toISOString().slice(0, 10);
    dailyViews.push({ date, views: countsByDay.get(date) ?? 0 });
  }
  return dailyViews;
}

export function buildCameraDailyViewTrends(range: AnalyticsDateRange, events: { cameraId: number; cameraName: string; viewedAt: number }[]) {
  const eventsByCamera = new Map<number, { cameraName: string; viewedAtValues: number[] }>();
  for (const event of events) {
    const entry = eventsByCamera.get(event.cameraId) ?? { cameraName: event.cameraName, viewedAtValues: [] };
    entry.viewedAtValues.push(event.viewedAt);
    eventsByCamera.set(event.cameraId, entry);
  }
  return Array.from(eventsByCamera.entries())
    .map(([cameraId, entry]) => ({ cameraId, cameraName: entry.cameraName, dailyViews: buildDailyViewTrend(range, entry.viewedAtValues), totalViews: entry.viewedAtValues.filter((value: number) => value >= range.from && value < range.to).length }))
    .sort((left, right) => right.totalViews - left.totalViews || left.cameraName.localeCompare(right.cameraName))
    .slice(0, 8)
    .map(({ totalViews: _totalViews, ...series }) => series);
}

export async function getEmbedViewAnalytics() {
  const db = await getDb();
  if (!db) return { totalViews: 0, uniqueViewers: 0, links: [] };
  const [totals] = await db.select({ totalViews: count(), uniqueViewers: sql<number>`count(distinct ${embedViews.viewerUserId})` }).from(embedViews);
  const links = await db.select({
    cameraId: embedViews.cameraId,
    cameraName: cameras.name,
    organizationName: organizations.name,
    embedVariant: embedViews.embedVariant,
    totalViews: count(),
    uniqueViewers: sql<number>`count(distinct ${embedViews.viewerUserId})`,
    lastViewedAt: sql<number>`max(${embedViews.viewedAt})`,
  }).from(embedViews).innerJoin(cameras, eq(embedViews.cameraId, cameras.id)).leftJoin(organizations, eq(embedViews.organizationId, organizations.id)).groupBy(embedViews.cameraId, cameras.name, organizations.name, embedViews.embedVariant).orderBy(desc(sql`max(${embedViews.viewedAt})`)).limit(100);
  return { totalViews: Number(totals?.totalViews ?? 0), uniqueViewers: Number(totals?.uniqueViewers ?? 0), links: links.map(item => ({ ...item, totalViews: Number(item.totalViews), uniqueViewers: Number(item.uniqueViewers), lastViewedAt: Number(item.lastViewedAt) })) };
}

export async function getEmbedViewAnalyticsForOrganization(organizationId: number, range?: AnalyticsDateRange) {
  const db = await getDb();
  if (!db) return { totalViews: 0, uniqueViewers: 0, links: [], dailyViews: [], cameraDailyViews: [] };
  const rangeClause = range ? and(gte(embedViews.viewedAt, range.from), lt(embedViews.viewedAt, range.to)) : undefined;
  const whereClause = rangeClause ? and(eq(embedViews.organizationId, organizationId), rangeClause) : eq(embedViews.organizationId, organizationId);
  const [totals] = await db.select({ totalViews: count(), uniqueViewers: sql<number>`count(distinct ${embedViews.viewerUserId})` }).from(embedViews).where(whereClause);
  const links = await db.select({
    cameraId: embedViews.cameraId,
    cameraName: cameras.name,
    embedVariant: embedViews.embedVariant,
    totalViews: count(),
    uniqueViewers: sql<number>`count(distinct ${embedViews.viewerUserId})`,
    lastViewedAt: sql<number>`max(${embedViews.viewedAt})`,
  }).from(embedViews).innerJoin(cameras, eq(embedViews.cameraId, cameras.id)).where(whereClause).groupBy(embedViews.cameraId, cameras.name, embedViews.embedVariant).orderBy(desc(sql`max(${embedViews.viewedAt})`)).limit(100);
  const dailyEvents = range ? await db.select({ viewedAt: embedViews.viewedAt, cameraId: embedViews.cameraId, cameraName: cameras.name }).from(embedViews).innerJoin(cameras, eq(embedViews.cameraId, cameras.id)).where(whereClause).orderBy(embedViews.viewedAt) : [];
  const dailyViews = range ? buildDailyViewTrend(range, dailyEvents.map(event => event.viewedAt)) : [];
  const cameraDailyViews = range ? buildCameraDailyViewTrends(range, dailyEvents) : [];
  return { totalViews: Number(totals?.totalViews ?? 0), uniqueViewers: Number(totals?.uniqueViewers ?? 0), links: links.map(item => ({ ...item, totalViews: Number(item.totalViews), uniqueViewers: Number(item.uniqueViewers), lastViewedAt: Number(item.lastViewedAt) })), dailyViews, cameraDailyViews };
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
  const defaultPlan = await getCatalogPlanByKey("starter");
  if (!defaultPlan) throw new Error("The default starter plan is not configured");
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const existing = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1);
  if (existing[0]) return existing[0];
  const time = Date.now();
  await db.insert(subscriptions).values({ userId, planKey: defaultPlan.planKey, createdAt: time, updatedAt: time });
  const created = await db.select().from(subscriptions).where(eq(subscriptions.userId, userId)).limit(1);
  return created[0]!;
}

export async function setStripeCustomerForUser(userId: number, stripeCustomerId: string) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  await db.update(users).set({ stripeCustomerId }).where(eq(users.id, userId));
}

export async function syncStripeSubscription(input: { userId: number; planKey: string; stripeSubscriptionId: string | null }) {
  const db = await getDb();
  if (!db) throw new Error("Database unavailable");
  const now = Date.now();
  await db.insert(subscriptions).values({ userId: input.userId, planKey: input.planKey, stripeSubscriptionId: input.stripeSubscriptionId, createdAt: now, updatedAt: now }).onDuplicateKeyUpdate({
    set: { planKey: input.planKey, stripeSubscriptionId: input.stripeSubscriptionId, updatedAt: now },
  });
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
  const values: {
    actorUserId: number | null;
    eventType: string;
    entityType: string;
    entityId: string | null;
    metadata?: Record<string, unknown>;
    createdAt: number;
  } = {
    actorUserId: input.actorUserId ?? null,
    eventType: input.eventType,
    entityType: input.entityType,
    entityId: input.entityId ?? null,
    createdAt: Date.now(),
  };
  if (input.metadata !== undefined) values.metadata = input.metadata;
  await db.insert(platformActivity).values(values);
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
