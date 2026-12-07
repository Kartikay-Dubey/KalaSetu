import { internalMutation } from "./_generated/server";
import { artisans, categories, photo, products } from "./seedData";

export const seedCatalog = internalMutation({
  args: {},
  handler: async (ctx) => {
    const categoryIds = new Map<string, any>();
    for (const category of categories) {
      const existing = await ctx.db.query("categories").withIndex("by_slug", q => q.eq("slug", category.slug)).unique();
      const id = existing ? existing._id : await ctx.db.insert("categories", category);
      if (existing) await ctx.db.patch(id, category);
      categoryIds.set(category.slug, id);
    }
    const artisanIds = new Map<string, any>();
    for (const artisan of artisans) {
      const clerkId = `seed:${artisan.slug}`;
      const user = await ctx.db.query("users").withIndex("by_clerk_id", q => q.eq("clerkId", clerkId)).unique();
      const userId = user ? user._id : await ctx.db.insert("users", { clerkId, name: artisan.name, email: `seed-${artisan.slug}@example.invalid`, role: "ARTISAN", createdAt: 0 });
      if (user) await ctx.db.patch(userId, { name: artisan.name, email: `seed-${artisan.slug}@example.invalid`, role: "ARTISAN" });
      artisanIds.set(artisan.slug, userId);
      const profile = await ctx.db.query("artisanProfiles").withIndex("by_slug", q => q.eq("slug", artisan.slug)).unique();
      const profileData = { userId, slug: artisan.slug, craftSpecialty: artisan.craft, region: artisan.region, bio: artisan.bio, photoUrl: photo(artisan.photo), verificationStatus: "APPROVED" as const };
      if (profile) await ctx.db.patch(profile._id, profileData); else await ctx.db.insert("artisanProfiles", profileData);
    }
    for (const product of products) {
      const existing = await ctx.db.query("products").withIndex("by_slug", q => q.eq("slug", product.slug)).unique();
      const data = { slug: product.slug, title: product.title, description: product.description, priceInr: product.price, stock: product.stock, rating: product.rating, reviewCount: 12, imageUrl: photo(product.image), originNote: `Made in ${product.place} by an independent artisan.`, approvalStatus: "APPROVED" as const, categoryId: categoryIds.get(product.category)!, artisanId: artisanIds.get(product.artisan)! };
      if (existing) await ctx.db.patch(existing._id, data); else await ctx.db.insert("products", data);
    }
    return { categories: categories.length, artisans: artisans.length, products: products.length };
  },
});
