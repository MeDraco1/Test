# INVORA contact and support setup

## Database migration

The contact inbox requires the migration file:

`supabase/migrations/20261109195612_contact_support_admin.sql`

Apply it to the linked Supabase project from **Supabase Dashboard → SQL Editor**: open the migration, copy its SQL, run it once, and confirm the query succeeds. The migration creates the contact inbox and a keyed-hash rate-limit table. It enables RLS and revokes Data API access from `anon` and `authenticated`; only the server-side `SUPABASE_SECRET_KEY` can access these objects.

Do not add a browser-prefixed copy of `SUPABASE_SECRET_KEY`.

## Authorize the first INVORA administrator

1. In Supabase Dashboard, open **Authentication → Users** and copy the UUID of the account that should administer contact submissions.
2. In Vercel, open the INVORA project’s **Settings → Environment Variables**.
3. Add `INVORA_ADMIN_USER_IDS` as a server-side Config variable. Set its value to one or more trusted Supabase user UUIDs separated by commas. Add it for each environment that should expose the admin inbox.
4. Redeploy after saving the variable.

Until the allowlist contains the signed-in user’s UUID, `/admin/` and `/api/admin/contact/` return 404 and the application does not show the Contact Inbox navigation item. There is no public admin signup or self-assignment flow.

For local development, add the UUID to the untracked `.env` or `.env.local` file. The project’s `.env.example` contains the variable name with no value.

## Support channels

Edit `src/config/support.ts` and replace the three `PLACEHOLDER_...` values with real destinations. X and Instagram values must use HTTPS URLs; support email must be a valid address. Unconfigured or invalid entries render as unavailable, non-clickable states.

## Contact inbox

The public form posts to `/api/contact/`. The server validates and normalizes fields, requires consent, checks the same-origin request, rejects oversized input, discards honeypot submissions, applies a database-backed limit of five submissions per Vercel client IP per hour using a keyed hash (expired rate-limit hashes are removed after seven days), and stores valid messages with a generated UUID, UTC timestamp and `New` status.

Authorized administrators can review, search, filter, paginate, update status, add private notes, delete records and export the current filters as CSV. Contact fields are not returned by a public endpoint. The policy pages are clearly marked as drafts and should be completed before publishing finalized legal terms.
