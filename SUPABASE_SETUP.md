# Web deployment setup

INVORA's hosted version uses Astro SSR on Vercel and Supabase Auth/Postgres. The local Java file-backed API is not safe for public multi-tenant hosting.

## Supabase setup
1. Create a Supabase project and apply `supabase/migrations/0001_workspace_isolation.sql`.
2. Copy the project URL and publishable key into `.env` for local development and Vercel environment settings.
3. Keep the Supabase secret/service key and `GEMINI_KEY_ENCRYPTION_KEY` server-side only. Never add either to a `PUBLIC_*` variable or browser code.
4. Configure the Supabase Auth site URL and allowed redirect URLs to include the production domain and local development URL.
5. Configure email confirmation and password reset email delivery before inviting real users.

## Vercel setup
- Import the Astro project directory: `irregular-inclination/`.
- Set the environment variables from `.env.example`.
- Deploy a preview first; add the production domain after auth redirects and email delivery are configured.
- Keep Stripe unconfigured until paid features and prices are decided.

## Data and AI
- Each registered business owns one workspace in this first version; all app data belongs to that workspace.
- The workspace store has optimistic versioning so concurrent edits can be detected instead of silently overwriting one another.
- Existing desktop files are not accessed or uploaded. The older web UI's browser-localStorage data is checked and imported once after an authenticated workspace is opened.
- Gemini keys are per-workspace. Encrypt keys on the server before storing; retrieve and decrypt them only in a server-side Gemini request. Do not send key values back to browser code.
- When a user invokes Gemini, relevant inventory context and their prompt are sent to Google's Gemini API. Disclose this in the unpublished privacy draft and provide a way to remove the key.

## Current migration status
- The public landing, about, pricing, billing status, login, signup, Supabase workspace isolation, product/supplier CRUD, stock movements, sales/purchase orders, and secure per-workspace Gemini key storage are scaffolded.
- Gemini chat answers read-only questions from a capped snapshot of workspace data. Chat-based writes and confirmation actions are disabled.
- Password recovery is scaffolded; workspace/account deletion, stronger usage accounting, and final production setup still need implementation.
- Do not expose this deployment to real business data until the remaining routes are complete and the app has been reviewed in a configured Supabase project.

## Launch blockers
- Complete all authenticated data routes and migration flows before hosting for real users.
- Replace the placeholder support contact and fill legal entity/jurisdiction details before publishing legal documents.
- Decide retention, export, workspace deletion, and free-plan limits before public launch.
