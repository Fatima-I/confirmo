# Order confirmation foundation

A mobile-first tool for small shops to turn chat orders into clear, customer-confirmed order links.

## Setup

1. Install dependencies with `npm install`.
2. Copy `.env.example` to `.env.local` and add the Supabase project URL and anon key.
3. Apply `supabase/001_tables.sql` and then `supabase/002_rpcs.sql` in the Supabase SQL editor.
4. Start the app with `npm run dev`.
5. To verify the live project and clean up its test records, run `npm run smoke`.

## Scripts

- `npm run dev` — start the Vite development server.
- `npm run build` — type-check and create a production build.
- `npm run lint` — run ESLint.
- `npm run preview` — preview the production build locally.
- `npm run smoke` — run the live Supabase RPC and privacy checks using `.env.local`.
