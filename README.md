# Votune (formerly Soundwave) — v1.3

## Database setup — run these in the Supabase SQL editor, in order
1. `supabase/schema.sql`
2. `supabase/migrations/002_auth_profiles.sql`
3. `supabase/migrations/003_features.sql` — TunePoints, rewards, challenges, ratings, VIP, Live, hide artists, genre feeds
4. `supabase/migrations/004_demo_seed.sql` — demo artists + tracks so the app isn't empty (DEMO label, placeholder audio)

Remove demo content later: Admin page → "Delete all demo content", or
`delete from auth.users where email like '%@demo.votune.space';`

## v1.3 features (ported from the soundwaves.space demo, now real)
- Listener / Creator onboarding with genre picker (works with Google sign-in too)
- Reels: For You / Subscribed tabs, genre filter, 1–5★ ratings, VIP subscribers-only drops, hide artist, audio visualizer
- Discover home, weekly charts, `/@handle` artist links
- TunePoints (server-enforced, no cash value), levels, daily challenges, rewards store
- Live: real eligibility (500 subscribers + 100 listener hours / 90 days, or Creator Pro/Plus) + verification requests
- Upload & Visual Studio: format (Single/EP/Album), VIP toggle, visualizer style + color
- Admin: reports, reward deliveries, Live approvals, creator plans, verify artists, delete demo content


Phone-first music social network: TikTok-style reels, artist profiles with subscribers, likes, comments, weekly community charts, reports and moderation.

**Stack:** Next.js 16 (App Router, PWA) · Supabase (Postgres, Auth, Storage, RLS) · Mux (video/audio upload + HLS streaming) · Vercel

## Setup (≈15 min)

1. **Supabase** — create a project. Open SQL Editor and run `supabase/schema.sql`.
   - Auth → URL Configuration: Site URL = your domain; add `https://YOUR-DOMAIN/auth/callback` (and `http://localhost:3000/auth/callback`) to Redirect URLs.
2. **Mux** — create an access token (Mux Video: read + write).
   - Settings → Webhooks → add `https://YOUR-DOMAIN/api/mux/webhook`, and copy the signing secret.
3. **Env** — copy `.env.example` to `.env.local` and fill it in. Add the same vars in Vercel.
4. `npm install && npm run dev`
5. Sign in once, then make yourself admin in the SQL editor:
   ```sql
   update profiles set is_admin = true, role = 'artist' where handle = 'yourhandle';
   ```

Local uploads: Mux can't reach `localhost` for webhooks. Use `ngrok http 3000` and point the Mux webhook at that URL while developing.

## How it works

| Area | Where |
|---|---|
| Reel feed (scroll-snap, max 3 `<video>`s alive, HLS, muted-first autoplay, view logging) | `components/Reels.tsx`, `components/ReelVideo.tsx` |
| Feed ranking (following boost + freshness + completion rate + weekly votes) | `get_feed()` in `schema.sql` |
| Weekly charts (reset every Monday, by genre) | `weekly_chart()` + `app/charts` |
| Upload: cover → Supabase Storage, media → Mux direct upload → webhook sets `live` | `components/UploadForm.tsx`, `app/api/upload`, `app/api/mux/webhook` |
| Shareable track links with OG previews | `app/t/[id]` |
| Artist profile + subscribe | `app/a/[handle]` |
| Activity, saved, edit profile | `app/me` |
| Reports queue, remove/dismiss, verify artists | `app/admin` |

## Built-in protections
- Row-level security on every table; users can only write their own rows.
- Users can't self-verify, make themselves admin, or flip a track's status (DB triggers).
- One vote per user per track per week; accounts younger than 3 days vote at 0.25 weight.
- Upload limit of 10 per 24h per account; rights checkbox required.
- Mux webhook signature verified (HMAC, 5-minute replay window).
- Paid placements live in their own table and never touch chart scores.

## Next (step 2)
Push notifications · install-to-home-screen prompt · invite links for artists · rate-limit views/comments via an edge function · audio fingerprinting (ACRCloud) before opening uploads publicly · Cloudflare R2 for images at scale.
