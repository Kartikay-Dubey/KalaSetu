import { query } from "./_generated/server";
import { v } from "convex/values";

async function enrichProduct(ctx: any, product: any) {
  const category = await ctx.db.get(product.categoryId);
  const artisan = await ctx.db.get(product.artisanId);
  const profile = artisan ? await ctx.db.query("artisanProfiles").withIndex("by_user_id", (q: any) => q.eq("userId", artisan._id)).unique() : null;
  return { ...product, category, artisan, artisanProfile: profile };
}

export const listCategories = query({ args: {}, handler: async (ctx) => ctx.db.query("categories").collect() });
export const listProducts = query({
  args: { categorySlug: v.optional(v.string()), artisanSlug: v.optional(v.string()), search: v.optional(v.string()) },
  handler: async (ctx, args) => {
    let source = await ctx.db.query("products").withIndex("by_approval", q => q.eq("approvalStatus", "APPROVED")).collect();
    if (args.categorySlug) {
      const category = await ctx.db.query("categories").withIndex("by_slug", q => q.eq("slug", args.categorySlug!)).unique();
      source = category ? source.filter(p => p.categoryId === category._id) : [];
    }
    if (args.artisanSlug) {
      const profile = await ctx.db.query("artisanProfiles").withIndex("by_slug", q => q.eq("slug", args.artisanSlug!)).unique();
      source = profile ? source.filter(p => p.artisanId === profile.userId) : [];
    }
    if (args.search?.trim()) {
      const term = args.search.trim().toLowerCase();
      const matching = await Promise.all(source.map(async product => {
        const [category, artisan] = await Promise.all([ctx.db.get(product.categoryId), ctx.db.get(product.artisanId)]);
        return `${product.title} ${product.description} ${product.originNote} ${category?.name ?? ""} ${artisan?.name ?? ""}`.toLowerCase().includes(term) ? product : null;
      }));
      source = matching.filter((product): product is NonNullable<typeof product> => product !== null);
    }
    return Promise.all(source.map(p => enrichProduct(ctx, p)));
  },
});
export const getProduct = query({
  args: { id: v.optional(v.id("products")), slug: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const product = args.id ? await ctx.db.get(args.id) : args.slug ? await ctx.db.query("products").withIndex("by_slug", q => q.eq("slug", args.slug!)).unique() : null;
    return product?.approvalStatus === "APPROVED" ? enrichProduct(ctx, product) : null;
  },
});
export const listMakers = query({
  args: { search: v.optional(v.string()) },
  handler: async (ctx, args) => {
    const profiles = await ctx.db.query("artisanProfiles").withIndex("by_status", q => q.eq("verificationStatus", "APPROVED")).collect();
    const makers = await Promise.all(profiles.map(async profile => {
      const user = await ctx.db.get(profile.userId);
      const items = await ctx.db.query("products").withIndex("by_artisan", q => q.eq("artisanId", profile.userId)).collect();
      return { ...profile, user, products: items.filter(p => p.approvalStatus === "APPROVED") };
    }));
    const term = args.search?.trim().toLowerCase();
    return term ? makers.filter(m => `${m.user?.name} ${m.craftSpecialty} ${m.region} ${m.bio}`.toLowerCase().includes(term)) : makers;
  },
});
export const getMaker = query({
  args: { slug: v.optional(v.string()), name: v.optional(v.string()) },
  handler: async (ctx, args) => {
    let profile = args.slug ? await ctx.db.query("artisanProfiles").withIndex("by_slug", q => q.eq("slug", args.slug!)).unique() : null;
    if (!args.slug && args.name) {
      const profiles = await ctx.db.query("artisanProfiles").withIndex("by_status", q => q.eq("verificationStatus", "APPROVED")).collect();
      for (const candidate of profiles) {
        const candidateUser = await ctx.db.get(candidate.userId);
        if (candidateUser?.name.toLowerCase() === args.name.toLowerCase()) { profile = candidate; break; }
      }
    }
    if (!profile) return null;
    const user = await ctx.db.get(profile.userId);
    const items = await ctx.db.query("products").withIndex("by_artisan", q => q.eq("artisanId", profile.userId)).collect();
    return { ...profile, user, products: await Promise.all(items.filter(p => p.approvalStatus === "APPROVED").map(p => enrichProduct(ctx, p))) };
  },
});
