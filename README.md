# Smart Expense Tracker

Responsive React + Supabase expense tracker. Dashboard charts, summaries, transactions, and budgets use records belonging to the signed-in user. Accounts start empty; no sample financial transactions are seeded.

## Run locally

1. Install Node.js 20.19+ or 22.12+.
2. Run `npm install`.
3. Create a Supabase project. Copy `.env.example` to `.env.local` and set `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` to your project's URL and public anon/publishable key. Never expose a service-role key in the browser.
4. Apply `supabase/migrations/202612290001_initial_schema.sql` in the Supabase SQL editor or using the Supabase CLI.
5. Run `npm run dev`.

The migration creates profiles, transactions, budgets, and AI insights, enables RLS, and scopes authenticated database operations to the owning user. Configure Supabase Auth email confirmation and redirect URLs in the project's Auth settings.

## AI assistant (optional)

The category suggestion, analysis, monthly report, and unusual-spending alert use the `financial-assistant` Edge Function. AI keys are server-side only.

```sh
supabase secrets set OPENAI_API_KEY=your-key
supabase secrets set OPENAI_MODEL=gpt-4o-mini
supabase functions deploy financial-assistant
```

The function validates the user's Supabase session and accesses their records through RLS. For analysis it sends monthly totals and category aggregates—not transaction descriptions—to the AI provider. AI outputs are informational suggestions, not financial advice. If the function or its secret is not configured, its actions return an explicit error while regular transaction tracking remains available.

## Verify

```sh
npm run lint
npm run build
```
