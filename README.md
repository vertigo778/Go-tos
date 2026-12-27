# Go-Tos

The best of every city, by the people who know it. Public city lists, voted on
twice: the list as a whole, and every pick inside it.

v1 covers accounts (email magic link, optional Google), profiles with a
"survival rate", follows, list create/edit with a map place picker, public
SEO-friendly list pages (`/los-angeles/<list-slug>`, JSON-LD, sitemap), up/down
votes on lists and entries (entries the community votes off collapse), comments,
save, copy ("Make it yours"), a map view, the home feed, city pages, search, and
Google Maps import (browser add-on, shared link or Takeout CSV).

Stack: Next.js 16 (App Router, server actions) on Vercel, Supabase (Postgres +
PostGIS, Auth, row-level security), Google Places API (New) and Maps JavaScript API.

## Run it locally

Needs Node 22 and Docker.

```bash
npm install
npx supabase@3 start          # local Postgres, Auth, Mailpit; applies migrations + seed
cp .env.example .env.local    # fill the two Supabase keys from `npx supabase@3 status`
npm run dev                   # http://localhost:3000
```

Sign in with any email; the magic link lands in Mailpit at http://127.0.0.1:54324.
The seed adds demo makers and LA lists. Without Google keys the place picker
searches places already in the database and maps fall back to a simple sketch.

## Tests

```bash
npm run typecheck && npm run lint && npm test      # types, lint, unit tests
psql "$(npx supabase@3 status -o env | grep DB_URL | cut -d= -f2- | tr -d '"')" -f supabase/tests/rls_test.sql
node e2e/smoke.mjs                                  # full browser run (app on :3000, fresh `db reset`)
```

`npm run test:db` runs the schema and RLS tests on any plain Postgres with
PostGIS (no Docker), using `supabase/tests/supabase_stub.sql`.

## Deploying

1. Supabase project `go-tos` (ref `sluirdcgnuxyqkxekpmn`, us-west-1) exists and has
   both migrations applied. For new migrations: `npx supabase@3 link --project-ref
   sluirdcgnuxyqkxekpmn` then `npx supabase@3 db push`. Never run `seed.sql` there.
2. In Supabase Auth, set the Site URL and add `https://<domain>/auth/callback` to redirect URLs.
3. Google Cloud: enable Places API (New) and Maps JavaScript API. One server key
   restricted to Places, one browser key restricted to Maps JS and your domain,
   and a Map ID.
4. Import the repo in Vercel and set the variables from `.env.example`. The daily
   cron in `vercel.json` refreshes Google place data (see below).

## Google Places caching

We keep each place's `google_place_id` permanently. Every other Google field
(name, address, coordinates, type, price) is treated as a cache:
`/api/cron/refresh-places` re-fetches anything older than 25 days, and clears the
coordinates of places Google no longer returns. Places content is shown on a
Google map. Overture data (`source = 'overture'`) is the fallback with no limit.

## Layout

- `supabase/migrations/` schema, counters, rate limits, RLS, launch cities
- `src/app/actions.ts` every mutation (server actions)
- `src/lib/data.ts` reads; `src/lib/places.ts` Google Places; `src/lib/takeout.ts` CSV import
- `src/app/[city]/[list]` list page; `src/app/[city]` city page; `src/app/u/[username]` profile

## Google Maps import

Google has no API for saved lists outside the EU, UK and Switzerland, so `/import/google-maps`
reads the same undocumented responses the Maps website uses. **It can break whenever Google
changes them.** There are two ways in, and Takeout CSVs remain as the fallback:

- **Browser add-on** (`extension/`): opens Maps in the member's own signed-in browser and passes
  the raw responses to the import page. Google passwords and cookies never reach Go-Tos.
- **Shared link**: the server reads a list whose owner turned on link sharing.

If it stops working, start with `src/lib/google-maps-list.ts`, which holds every assumption about
Google's format. Fixing it there needs only a site deploy, not a new add-on release.

To try the add-on, open `chrome://extensions`, turn on Developer mode, choose "Load unpacked" and
pick `extension/`. It only runs on go-tos.vercel.app. `node e2e/maps-addon.mjs` tests it locally
against a stand-in for Google Maps.
