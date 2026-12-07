// Maker portraits supplied by the project owner live in Vite's public folder.
// Prefer these stable, same-origin assets over photo URLs stored in older
// Convex documents so a refresh (or Vercel deployment) cannot restore stale
// placeholder portraits from the database.
const makerPortraits = {
  "sushila-sahu": "/images/makers/sushila-sahu.jpg",
  "mohan-prajapat": "/images/makers/mohan-prajapat.jpg",
  "meera-devi": "/images/makers/meera-devi.jpg",
};

const makerPortrait = (slug, fallback) => makerPortraits[slug] ?? fallback;

export const toProduct = (doc) => ({
  id: doc.slug,
  slug: doc.slug,
  name: doc.title,
  category: doc.category?.name ?? "Handmade",
  categorySlug: doc.category?.slug,
  price: doc.priceInr,
  maker: doc.artisan?.name ?? "Independent maker",
  makerSlug: doc.artisanProfile?.slug,
  place: doc.artisanProfile?.region ?? doc.originNote?.replace(/^Made in /, "").replace(/ by an independent artisan\.$/, "") ?? "India",
  desc: doc.description,
  img: doc.imageUrl,
  photoUrl: makerPortrait(doc.artisanProfile?.slug, doc.artisanProfile?.photoUrl),
  color: "Natural",
  material: doc.category?.name ?? "Handmade materials",
  rating: doc.rating,
  reviewCount: doc.reviewCount,
  stock: doc.stock,
  _id: doc._id,
});

export const toMaker = (doc) => ({
  name: doc.user?.name ?? "KalaSetu artisan",
  slug: doc.slug,
  craft: doc.craftSpecialty,
  place: doc.region,
  photoUrl: makerPortrait(doc.slug, doc.photoUrl),
  photo: makerPortrait(doc.slug, doc.photoUrl),
  bio: doc.bio,
});
