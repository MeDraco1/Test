# INVORA Web SaaS Migration

## Decisions
- Product: hosted web app only; the desktop installer is not part of the target release.
- Existing Astro interface is the UI starting point.
- Hosting/database/auth: Vercel + Supabase.
- Payments: Stripe when paid plans are defined.
- First release: registered users start on the free plan; no checkout or charge flow yet.

## Current project facts
- The Astro web project lives in `irregular-inclination/`.
- The original desktop backend remains in the parent `src/` folder and stores data locally; it is being preserved as source code.
- The hosted Astro app now uses Supabase workspace APIs for the migrated operations.
- The product UI includes overview, inventory, stock operations, orders, reports, suppliers, settings, calculator, and an AI assistant.
- The Astro root route now serves the public landing page; the signed-in dashboard lives at `/dashboard/`.

## Migration phases
1. **Online foundation:** Astro SSR, Supabase authentication, signup, signin, email confirmation, password recovery, and signout are scaffolded.
2. **Business accounts and data isolation:** Workspace memberships and database RLS are in place. Each account gets a business workspace.
3. **Move the API and data:** Product/supplier CRUD, stock movements, sales/purchase orders, and workspace storage use authenticated Supabase APIs with optimistic version checks. Existing desktop files are not imported. An old browser-localStorage migration remains for users of the earlier web UI. Reports/export and complete account data management remain outstanding.
4. **Public website:** Landing page, About, pricing, login, signup, and authenticated billing status page are present. Pricing states free access now and paid plans later.
5. **Legal and account pages:** Privacy and Terms drafts remain unpublished. Billing shows current free access status; workspace/account deletion still needs work.
6. **Paid billing later:** Add Stripe Checkout, subscription webhooks, customer billing management, and server-enforced plan entitlements after features and prices are decided.
7. **Launch readiness:** Configure environment secrets, email delivery, backups, domain/HTTPS, and production deployment; review every hosted flow before real businesses use it.
8. **After the web version is complete:** Stop INVORA processes and uninstall only the installed desktop application copy from the device. Preserve the original source-code folder.

## Decisions still needed before public launch
- Legal pages remain unpublished drafts until the company name, country/jurisdiction, and real support contact are supplied. A support placeholder is acceptable in the draft only.
- Gemini is included. Each business brings its own key; keep it server-side, encrypted at rest, and scoped to that business. Prompts and relevant inventory context go to Google's Gemini API when users invoke it.
- Decide data retention and how users can export/delete an account and its workspace.
- Final free-plan limits and the paid feature split, before any paid billing is enabled.
