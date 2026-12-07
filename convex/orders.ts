import { mutation, query } from "./_generated/server";
import type { Doc } from "./_generated/dataModel";
import { v } from "convex/values";

const addressValidator = v.object({
  fullName: v.string(), address: v.string(), city: v.string(), state: v.string(), postalCode: v.string(), phone: v.string(),
});
const eventValidator = v.object({ status: v.string(), description: v.string(), location: v.string(), timestamp: v.number() });
const itemValidator = v.object({
  _id: v.id("orderItems"), _creationTime: v.number(), orderId: v.id("orders"), productId: v.id("products"),
  titleSnapshot: v.string(), priceInrSnapshot: v.number(), quantity: v.number(),
});
const orderValidator = v.object({
  _id: v.id("orders"), _creationTime: v.number(), orderNumber: v.string(), userId: v.id("users"),
  subtotalInr: v.number(), shippingInr: v.number(), totalInr: v.number(), shippingAddress: addressValidator,
  paymentMethod: v.string(), paymentStatus: v.string(), orderStatus: v.string(), trackingNumber: v.optional(v.string()),
  estimatedDeliveryAt: v.optional(v.number()), trackingEvents: v.optional(v.array(eventValidator)),
  razorpayOrderId: v.optional(v.string()), razorpayPaymentId: v.optional(v.string()), createdAt: v.number(),
  items: v.array(itemValidator),
});

export const createOrder = mutation({
  args: {
    userName: v.string(), userEmail: v.string(),
    items: v.array(v.object({ slug: v.string(), quantity: v.number() })),
    shippingAddress: addressValidator,
    paymentMethod: v.union(v.literal("upi"), v.literal("card"), v.literal("netbanking"), v.literal("cod")),
  },
  returns: v.object({ orderNumber: v.string(), trackingNumber: v.string(), totalInr: v.number(), createdAt: v.number() }),
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Please sign in before placing an order.");
    if (!args.items.length) throw new Error("Your bag is empty.");
    const items: Array<{ product: Doc<"products">; quantity: number }> = [];
    for (const line of args.items) {
      if (!Number.isInteger(line.quantity) || line.quantity < 1 || line.quantity > 99) throw new Error("Invalid item quantity.");
      const product = await ctx.db.query("products").withIndex("by_slug", q => q.eq("slug", line.slug)).unique();
      if (!product || product.approvalStatus !== "APPROVED") throw new Error("One of these products is no longer available.");
      if (product.stock < line.quantity) throw new Error(`${product.title} does not have enough stock.`);
      items.push({ product, quantity: line.quantity });
    }
    const now = Date.now();
    const user = await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", identity.subject)).unique();
    const userId = user?._id ?? await ctx.db.insert("users", { clerkId: identity.subject, name: args.userName || "KalaSetu customer", email: args.userEmail, role: "BUYER", createdAt: now });
    const subtotalInr = items.reduce((sum, item) => sum + item.product.priceInr * item.quantity, 0);
    const shippingInr = subtotalInr >= 2000 ? 0 : 99;
    const orderNumber = `KS-${now.toString(36).toUpperCase()}`;
    const trackingNumber = `KST-${now.toString(36).toUpperCase()}`;
    const orderId = await ctx.db.insert("orders", {
      orderNumber, trackingNumber, userId, subtotalInr, shippingInr, totalInr: subtotalInr + shippingInr,
      shippingAddress: args.shippingAddress, paymentMethod: args.paymentMethod, paymentStatus: args.paymentMethod === "cod" ? "PAY_ON_DELIVERY" : "SIMULATED_SUCCESS",
      orderStatus: "CONFIRMED", createdAt: now, estimatedDeliveryAt: now + 5 * 24 * 60 * 60 * 1000,
      trackingEvents: [
        { status: "PLACED", description: "Order placed", location: "KalaSetu", timestamp: now },
        { status: "CONFIRMED", description: "Demo payment confirmed; no money was charged", location: "KalaSetu", timestamp: now + 1 },
      ],
    });
    for (const item of items) {
      await ctx.db.insert("orderItems", { orderId, productId: item.product._id, titleSnapshot: item.product.title, priceInrSnapshot: item.product.priceInr, quantity: item.quantity });
      await ctx.db.patch(item.product._id, { stock: item.product.stock - item.quantity });
    }
    return { orderNumber, trackingNumber, totalInr: subtotalInr + shippingInr, createdAt: now };
  },
});

export const listMyOrders = query({
  args: {}, returns: v.array(orderValidator),
  handler: async (ctx) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Please sign in to view your orders.");
    const user = await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", identity.subject)).unique();
    if (!user) return [];
    const orders = await ctx.db.query("orders").withIndex("by_user", q => q.eq("userId", user._id)).order("desc").take(50);
    return await Promise.all(orders.map(async order => ({ ...order, items: await ctx.db.query("orderItems").withIndex("by_order", q => q.eq("orderId", order._id)).take(100) })));
  },
});

export const getMyOrder = query({
  args: { orderNumber: v.string() }, returns: v.union(orderValidator, v.null()),
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Please sign in to view your orders.");
    const user = await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", identity.subject)).unique();
    if (!user) return null;
    const order = await ctx.db.query("orders").withIndex("by_order_number", q => q.eq("orderNumber", args.orderNumber)).unique();
    if (!order || order.userId !== user._id) return null;
    const items = await ctx.db.query("orderItems").withIndex("by_order", q => q.eq("orderId", order._id)).take(100);
    return { ...order, items };
  },
});

export const advanceDemoTracking = mutation({
  args: { orderNumber: v.string() }, returns: v.object({ status: v.string() }),
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Please sign in before tracking your order.");
    const user = await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", identity.subject)).unique();
    if (!user) throw new Error("Your KalaSetu profile is not ready yet.");
    const order = await ctx.db.query("orders").withIndex("by_order_number", q => q.eq("orderNumber", args.orderNumber)).unique();
    if (!order || order.userId !== user._id) throw new Error("Order not found.");
    const stages = [
      ["PACKED", "Your parcel has been packed with care", "Maker workshop"],
      ["SHIPPED", "Your parcel is on its way", "Jaipur dispatch centre"],
      ["OUT_FOR_DELIVERY", "Your parcel is out for delivery", order.shippingAddress.city],
      ["DELIVERED", "Your handmade piece has arrived", order.shippingAddress.city],
    ];
    const index = stages.findIndex(([status]) => status === order.orderStatus);
    const next = stages[index + 1];
    if (!next) return { status: order.orderStatus };
    const now = Date.now();
    await ctx.db.patch(order._id, {
      orderStatus: next[0],
      trackingEvents: [...(order.trackingEvents ?? []), { status: next[0], description: next[1], location: next[2], timestamp: now }],
    });
    return { status: next[0] };
  },
});
