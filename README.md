# Nocturne — Dream Journal

A mobile-first dream journal: write the night down, see what returns.

- **Journal** — tonight's entry (a notebook page), a week strip of logged nights, and a scrolling timeline with each dream's themes.
- **Insights** — recurring themes, emotional weather, and AI-noticed threads across dreams.
- **Profile** — name, AI on/off, export, sign out, delete account.

No build step: `index.html`, `styles.css`, `app.js`. Serve the folder with any static host.

## Preview mode

With `config.js` left empty the app runs without an account and stores dreams only in the browser.

## Connect the backend (Supabase)

1. Create a Supabase project.
2. Apply the schema: run `supabase/migrations/20261111000000_init.sql` in the SQL editor, or `supabase db push`.
3. Deploy the function: `supabase functions deploy analyze-dream`
4. Add your key (the only AI step): `supabase secrets set ANTHROPIC_API_KEY=sk-ant-...`
5. Put the project URL and anon key in `config.js`.

## Security model

- Every table has row level security enabled and forced; policies allow access only where `auth.uid()` matches the row owner.
- The `anon` role has no table privileges at all.
- The edge function talks to the database with the caller's own JWT, so it is bound by the same rules. It never uses the service role key.
- The Anthropic key lives only in Supabase function secrets, never in the browser.
