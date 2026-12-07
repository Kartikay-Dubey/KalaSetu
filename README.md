# KalaSetu

KalaSetu is a React 19 + Vite marketplace for handmade Indian craft. The React Router pages, warm editorial styling, localStorage bag, and Framer Motion interactions remain available as a local demo. Convex provides the catalog, authenticated demo orders, and order-tracking updates. Clerk supplies real sign-in and sign-up while the storefront keeps its existing design.

## Run locally

```bash
npm install
npx convex dev
npm run dev
```

The Convex CLI creates or updates `.env.local` for the linked development deployment. Do not overwrite that generated file with `.env.example`; add the Clerk publishable key to `.env.local` while keeping its Convex deployment entries.

Without backend environment variables, the UI uses its bundled demo catalog and localStorage cart. The production bundle can be created with `npm run build`.

## Repository and key safety

The root `.gitignore` excludes local `.env*` files (except the placeholder-only `.env.example`), local Clerk/Convex/Vercel state, private key files, dependencies, build output, and local agent skill caches. Keep real Clerk secret keys, Convex deploy keys, and payment credentials in the relevant provider dashboards or deployment environment settings. Only public client values such as `VITE_CLERK_PUBLISHABLE_KEY` and `VITE_CONVEX_URL` belong in Vite's client environment; never use a `VITE_` prefix for secrets. Review `.env.example` to ensure it contains placeholders only before committing.

## Convex and Clerk setup

1. This project is already linked to KalaSetu's Convex development deployment. Run `npx convex dev` from the project root; it syncs functions and keeps the development backend updated.
2. Use the existing KalaSetu Clerk development application already selected in the Clerk Dashboard. Do not create a replacement application. Add its publishable key to `.env.local`:

   ```dotenv
   VITE_CLERK_PUBLISHABLE_KEY=pk_test_...
   VITE_CONVEX_URL=https://your-deployment.convex.cloud
   ```

   `VITE_CONVEX_URL` is the deployment URL shown by Convex (or in the generated Vite environment output). These two values are public client configuration; never put Clerk secret keys or payment secrets in a `VITE_` variable.

3. Set the Clerk JWT issuer URL in the linked Convex development deployment. Copy the exact issuer URL from the Clerk Convex integration/JWT settings, typically ending in `.clerk.accounts.dev`. This value is a URL, not the `pk_test_...` publishable key:

   ```bash
   npx convex env set CLERK_JWT_ISSUER_DOMAIN https://your-instance.clerk.accounts.dev
   ```

4. Seed the sample categories, artisans, and products (safe to rerun; rows are upserted by stable slugs):

   ```bash
   npx convex run seed:seedCatalog
   ```

   The seed uses clearly marked `seed:` demo users and `.invalid` example emails. Replace/remove those records before using real artisan accounts. Catalog pages show only approved products and approved maker profiles.

5. Start Vite in another terminal with `npm run dev`. With both client environment variables present, the app wraps the router in `ClerkProvider` and `ConvexProviderWithClerk`. With only a Convex URL, public catalog queries run unauthenticated. With no URL, the local sample catalog remains active.

Backend functions and schema live in `convex/`. `convex/catalog.ts` contains public catalog queries; `convex/orders.ts` contains signed-in order functions; `convex/seed.ts` contains the internal, idempotent catalog seed; and `convex/admin.ts` contains the role-protected admin overview query. The bag remains local to the browser. Checkout writes demo orders to Convex for signed-in buyers, and order tracking updates are simulated on demand. The payment flow never collects payment credentials or charges money. Artisan and detailed admin management screens remain demo UI.

The `/admin` overview and `/admin/reports` use a protected Convex dashboard query. To view them, sign in with Clerk, then open Convex Dashboard → Data → `users` and change your own Clerk-linked user row's `role` to `ADMIN`. The aggregate figures are based on demo orders and are not real revenue; other admin management screens remain demo UI. New catalog records and the admin dashboard code are currently local until `npx convex dev` successfully syncs them to the existing development deployment and `npx convex run seed:seedCatalog` is rerun.

## Routes

- Storefront, category catalog, product detail, maker directory and maker profile
- Clerk sign in/sign up in the KalaSetu auth shell, password reset entry, and buyer order history/tracking
- Saved items, shopping bag, multi-step demo checkout, animated confirmation, and order tracking
- Admin overview, artisan verification, artisan directory, product approvals, orders, reports and settings
- Artisan demo dashboard and information pages

## Inventory and image notes

The seed inventory mirrors the sample products and makers in `src/main.jsx`. Product descriptions, ratings, stock, seller associations, and maker verification are demo data rather than independently verified claims. Supplied maker photos live in `public/images/makers/` and are preferred by the React catalog adapter over old photo URLs in Convex, so they work immediately in local development and on Vercel without reseeding. Abdul Rahman's replacement file is not available in the project yet; the existing photo for him remains until that file is added. Sources and sample-inventory caveats are recorded in `IMAGE_CREDITS.md`.


## Authentication, demo checkout, and tracking

- /login and /signup use Clerk React SignIn and SignUp components styled with KalaSetu colors. Set VITE_CLERK_PUBLISHABLE_KEY and restart Vite to use the existing Clerk app.
- On sign-in, the current Clerk profile is synced to the Convex users table using the authenticated Clerk subject.
- If a live catalog query fails, the storefront now keeps the route usable with the bundled sample catalog and shows a retry notice instead of replacing the whole page with an error screen. Development builds also show the caught render error details for diagnosis.
- Adding an item while signed out saves the pending item and return route in sessionStorage, sends the buyer to sign in, and adds it after sign-in.
- /checkout requires a signed-in user. Orders are created by authenticated Convex mutations, tied to the Clerk subject, and visible only to their owner.
- Payment methods are demonstration choices only. The order confirmation animation explicitly says no money was charged; no card, UPI, or bank information is collected.
- /account/orders lists the buyer's Convex orders. /account/orders/:orderNumber shows the tracking timeline. The Simulate next tracking update button advances the demo status; no carrier or shipment is contacted.
- convex/orders.ts contains order creation, owner-scoped order reads, and demo tracking updates. convex/schema.ts stores optional tracking references, estimated demo delivery, and event history.
- To sync the new schema/functions to the dev deployment, run npx convex dev from the project root. The existing dev target is wonderful-hamster-587 (development only). Do not run a production deploy for local development.

## Vercel deployment

- The project is a Vite SPA. Vercel build settings: framework `Vite`, build command `npm run build`, output directory `dist`, install command `npm install`. `vercel.json` rewrites client-side routes to `index.html` for direct links and refreshes.
- The GitHub repository is `Kartikay-Dubey/KalaSetu`, production branch `main`. Pushing to `main` triggers a Vercel production build when the repository is connected.
- Initial Vercel production deployment is live at `https://kalasetu-marketplace-nine.vercel.app` (project `kalasetu-marketplace`). This first deployment is frontend-only until production environment variables and the Convex production backend are configured.
- The first frontend deployment can build without environment variables using the bundled demo catalog. Authentication and live Convex data require production setup first.
- For the connected existing Convex project, deploy its functions to the Convex production deployment separately. Set the Clerk production Frontend API URL as `CLERK_JWT_ISSUER_DOMAIN` on that Convex deployment, then add `VITE_CONVEX_URL` (production Convex URL) and `VITE_CLERK_PUBLISHABLE_KEY` (production Clerk publishable key) to Vercel's Production environment and redeploy.
- Do not add a Vercel Marketplace Convex integration for this existing project unless intentionally creating/linking a separate resource. Keep Convex deploy keys and Clerk secret keys out of Vite variables and Git.
