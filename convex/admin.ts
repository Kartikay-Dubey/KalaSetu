import { query } from "./_generated/server";
import { v } from "convex/values";

const overviewValidator = v.object({
  access: v.union(v.literal("ready"), v.literal("signed_out"), v.literal("not_admin")),
  pendingArtisans: v.number(),
  liveArtisans: v.number(),
  pendingProducts: v.number(),
  liveProducts: v.number(),
  openOrders: v.number(),
  currentMonthInr: v.number(),
  previousMonthInr: v.number(),
  currentMonthOrders: v.number(),
  salesByMonth: v.array(v.object({ label: v.string(), totalInr: v.number(), orders: v.number() })),
  recentOrders: v.array(v.object({ orderNumber: v.string(), totalInr: v.number(), status: v.string(), createdAt: v.number(), itemCount: v.number() })),
});

function emptyOverview(access: "signed_out" | "not_admin") {
  return {
    access,
    pendingArtisans: 0,
    liveArtisans: 0,
    pendingProducts: 0,
    liveProducts: 0,
    openOrders: 0,
    currentMonthInr: 0,
    previousMonthInr: 0,
    currentMonthOrders: 0,
    salesByMonth: [] as Array<{ label: string; totalInr: number; orders: number }>,
    recentOrders: [] as Array<{ orderNumber: string; totalInr: number; status: string; createdAt: number; itemCount: number }>,
  };
}

export const getDashboard = query({
  args: {},
  returns: overviewValidator,
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) return emptyOverview("signed_out");
    const user = await ctx.db.query("users").withIndex("by_clerk_id", (q) => q.eq("clerkId", identity.subject)).unique();
    if (user?.role !== "ADMIN") return emptyOverview("not_admin");

    const now = Date.now();
    const currentDate = new Date(now);
    const currentMonthStart = Date.UTC(currentDate.getUTCFullYear(), currentDate.getUTCMonth(), 1);
    const previousMonthStart = Date.UTC(currentDate.getUTCFullYear(), currentDate.getUTCMonth() - 1, 1);
    const chartStart = Date.UTC(currentDate.getUTCFullYear(), currentDate.getUTCMonth() - 11, 1);
    const [pendingArtisans, approvedArtisans, pendingProducts, approvedProducts, orders] = await Promise.all([
      ctx.db.query("artisanProfiles").withIndex("by_status", (q) => q.eq("verificationStatus", "PENDING")).take(500),
      ctx.db.query("artisanProfiles").withIndex("by_status", (q) => q.eq("verificationStatus", "APPROVED")).take(500),
      ctx.db.query("products").withIndex("by_approval", (q) => q.eq("approvalStatus", "PENDING")).take(500),
      ctx.db.query("products").withIndex("by_approval", (q) => q.eq("approvalStatus", "APPROVED")).take(500),
      ctx.db.query("orders").withIndex("by_created_at", (q) => q.gte("createdAt", chartStart).lte("createdAt", now)).order("desc").take(1000),
    ]);

    const months = Array.from({ length: 12 }, (_, index) => {
      const date = new Date(Date.UTC(currentDate.getUTCFullYear(), currentDate.getUTCMonth() - 11 + index, 1));
      const key = `${date.getUTCFullYear()}-${String(date.getUTCMonth() + 1).padStart(2, "0")}`;
      return { key, label: new Intl.DateTimeFormat("en-IN", { month: "short", timeZone: "UTC" }).format(date), totalInr: 0, orders: 0 };
    });
    const monthByKey = new Map(months.map((month) => [month.key, month]));
    let currentMonthInr = 0;
    let previousMonthInr = 0;
    let currentMonthOrders = 0;
    let openOrders = 0;
    for (const order of orders) {
      const created = new Date(order.createdAt);
      const key = `${created.getUTCFullYear()}-${String(created.getUTCMonth() + 1).padStart(2, "0")}`;
      const month = monthByKey.get(key);
      if (month) {
        month.totalInr += order.totalInr;
        month.orders += 1;
      }
      if (order.createdAt >= currentMonthStart) {
        currentMonthInr += order.totalInr;
        currentMonthOrders += 1;
      } else if (order.createdAt >= previousMonthStart) {
        previousMonthInr += order.totalInr;
      }
      if (!["DELIVERED", "CANCELLED", "REJECTED"].includes(order.orderStatus)) openOrders += 1;
    }

    const recentOrders = await Promise.all(orders.slice(0, 6).map(async (order) => {
      const items = await ctx.db.query("orderItems").withIndex("by_order", (q) => q.eq("orderId", order._id)).take(100);
      return {
        orderNumber: order.orderNumber,
        totalInr: order.totalInr,
        status: order.orderStatus,
        createdAt: order.createdAt,
        itemCount: items.reduce((total, item) => total + item.quantity, 0),
      };
    }));

    return {
      access: "ready" as const,
      pendingArtisans: pendingArtisans.length,
      liveArtisans: approvedArtisans.length,
      pendingProducts: pendingProducts.length,
      liveProducts: approvedProducts.length,
      openOrders,
      currentMonthInr,
      previousMonthInr,
      currentMonthOrders,
      salesByMonth: months.map(({ label, totalInr, orders: count }) => ({ label, totalInr, orders: count })),
      recentOrders,
    };
  },
});
