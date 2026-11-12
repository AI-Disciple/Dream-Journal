# Nocturne — Dream Journal

A mobile-first dream journal: write the night down, see what returns.

- **Journal** — a hero scene that follows the clock (night skies after dusk, a lake through a window in the morning, riverside cities by day; tap it to see another), tonight's entry, a swipeable strip of past weeks that opens a full calendar, and a timeline of dreams.
- **New entry** — three steps: how the dream felt (a nightmare-to-beautiful slider with a living orb, plus a lucid toggle), the writing itself, then how you woke, with feelings pre-picked from your words and your own words remembered for next time.
- **Insights** — recurring themes, emotional weather, and AI-noticed threads across dreams.
- **Profile** — name, AI on/off, export, sign out, delete account.

No build step: `index.html`, `styles.css`, `app.js`. Serve the folder with any static host.

## Preview mode

With `config.js` left empty the app runs without an account and stores dreams only in the browser.

## Connect the backend (Supabase)

1. Create a Supabase project.
2. Apply the schema: run the files in `supabase/migrations/` in order in the SQL editor, or `supabase db push`.
3. Deploy the function: `supabase functions deploy analyze-dream`
4. Add your key (the only AI step): `supabase secrets set ANTHROPIC_API_KEY=sk-ant-...` (create one at https://console.anthropic.com). Feelings and dream tagging use Claude Haiku 5.5 at low effort; Insights use Claude Sonnet 5.5 at low effort. Override with the `ANTHROPIC_QUICK_MODEL` / `ANTHROPIC_DEEP_MODEL` secrets.
5. Put the project URL and anon key in `config.js`.

## Security model

- Every table has row level security enabled and forced; policies allow access only where `auth.uid()` matches the row owner.
- The `anon` role has no table privileges at all.
- The edge function talks to the database with the caller's own JWT, so it is bound by the same rules. It never uses the service role key.
- The Anthropic key lives only in Supabase function secrets, never in the browser.
