import { mutation } from "./_generated/server";
import { v } from "convex/values";

export const syncCurrentUser = mutation({
  args: { name: v.string(), email: v.string(), phone: v.optional(v.string()) },
  returns: v.id("users"),
  handler: async (ctx, args) => {
    const identity = await ctx.auth.getUserIdentity();
    if (!identity) throw new Error("Sign in before syncing your KalaSetu profile.");
    const existing = await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", identity.subject)).unique();
    if (existing) {
      await ctx.db.patch(existing._id, { name: args.name, email: args.email, ...(args.phone ? { phone: args.phone } : {}) });
      return existing._id;
    }
    return await ctx.db.insert("users", {
      clerkId: identity.subject, name: args.name, email: args.email,
      ...(args.phone ? { phone: args.phone } : {}), role: "BUYER", createdAt: Date.now(),
    });
  },
});
