# Nocturne

A dream journal for your phone. Write the dream down when you wake up, and over time see which places, people and feelings keep coming back.

Live at https://nocturne-diary.netlify.app. There's no sign-up: the journal opens straight away and is private to you. Under Profile you can add an email and password to read it on another device.

## What's in it

- **Journal.** A scene at the top that changes with the time of day (tap it for another), tonight's entry, a strip of past weeks that opens into a calendar, and your dreams, newest first.
- **New entry.** Three short steps: how the dream felt, on a slider from nightmare to beautiful, with a switch for lucid dreams. Then the dream itself. Then how you woke up, with a few feelings already picked from what you wrote.
- **Insights.** Recurring themes, the overall mood of your nights, and threads the AI noticed across several dreams.
- **Profile.** Your name, saving your account, AI on or off, export, and deleting everything.

## How it's built

No build step: `index.html`, `styles.css`, `app.js` and `scenes.js` (the drawn scenes), plus `config.js` with the Supabase URL and publishable key. If `config.js` is left empty, the app runs in preview mode and keeps dreams only in the browser.

The backend is Supabase:

- **Database.** `supabase/migrations/`, applied in order.
- **AI.** One edge function, `supabase/functions/analyze-dream/`. Claude Haiku picks feelings and tags each dream. Claude Sonnet writes the insights. Change either with the `ANTHROPIC_QUICK_MODEL` and `ANTHROPIC_DEEP_MODEL` secrets.

## Privacy and security

- Every table has row-level security, and the only rule is that a row belongs to whoever wrote it. Nobody else can read your dreams, including other users of the same Supabase project.
- The edge function calls the database with your own session, so it follows the same rules. It never uses the service role key.
- The Anthropic key lives in Supabase secrets, never in the browser.
- AI calls are limited per person (40 feeling suggestions and 30 dream analyses an hour, 10 insight runs a day) and for the whole app per day.
- You can turn the AI off, export your journal, or delete your account and every dream from Profile.

## Running it yourself

Serve the folder with any static server, for example `python -m http.server 8000`.

For your own backend: create a Supabase project, run the migrations, turn on anonymous sign-ins (Authentication → Sign In / Providers), then:

```powershell
supabase functions deploy analyze-dream
supabase secrets set ANTHROPIC_API_KEY=your-key
```

Put your project URL and publishable key in `config.js`.
