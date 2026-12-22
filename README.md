# Nocturne

A dream journal for your phone. Write the dream down when you wake up, and over time see which places, people and feelings keep coming back.

Live at https://nocturne-diary.netlify.app. You can create an account with an email, or use it without one. Either way the journal is private to you. If you started without an account, you can add an email and password later under Profile to read it on another device.

## What's in it

- **Journal.** A scene at the top that changes with the time of day (tap it for another), tonight's entry, a strip of past weeks that opens into a calendar, and your dreams, newest first.
- **New entry.** Three short steps: how the dream felt, on a slider from nightmare to beautiful, with a switch for lucid dreams. Then the dream itself. Then how you woke up, with a few feelings already picked from what you wrote.
- **Insights.** Recurring themes, the overall mood of your nights, and threads the AI noticed across several dreams.
- **Profile.** Your name, saving your account, AI on or off, export, and deleting everything.

## How it's built

No build step: `index.html`, `styles.css`, `app.js` and `scenes.js` (the drawn scenes), plus `config.js` with the Supabase URL and publishable key. If `config.js` is left empty, the app runs in preview mode and keeps dreams only in the browser.

The backend is Supabase:

- **Database.** `supabase/migrations/`, applied in order.
- **AI.** One edge function, `supabase/functions/analyze-dream/`. Claude Haiku picks feelings and tags each dream. Claude Sonnet writes the insights.

## Privacy

Your dreams are visible only to you. You can turn the AI off, export your journal, or delete your account and every dream from Profile.
