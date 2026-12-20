# Confirmo

**DM se order, pakka order.** An order-confirmation tool for small shops in Pakistan that take orders in Instagram, Facebook and WhatsApp messages.

The seller types the order in one line and sends a link. The customer opens the link, fills in their own address and phone number, and confirms. The seller then accepts the order and ships it. Everything works in English and Urdu, on a phone, with no account.

Built in 72 hours for a buildathon. It is a working product, not a mock-up. It also has rough edges and some deliberate gaps, listed at the end.

## Core flow

1. The seller opens a shop at `/new` and gets a private seller link. That link is the only key to the shop.
2. The seller types an order (for example `2 kurti M 1750, dupatta 900`) and sends the customer link on WhatsApp.
3. The customer opens `/o/<id>`, checks the receipt, adds their address (and a map pin if they like), picks cash on delivery or an advance payment, and confirms.
4. The seller's board updates live. The seller checks the order, accepts it, and the customer's page is stamped "pakka".
5. The seller marks the order dispatched (courier and tracking number), prints an A6 parcel slip, or sends a rider link.
6. The rider opens `/r/<token>` and sees the address, the phone number and the exact amount to collect. They mark it delivered, not answering or refused, and the seller sees the result on the board.

You can try it at `/demo`: the seller board and the customer's phone side by side, on a throwaway demo shop.

## Stack

- React 19, TypeScript (strict), Vite, react-router.
- Plain CSS with design tokens. There is no UI kit.
- Supabase (Postgres) through RPC functions only, plus Supabase Realtime for live updates.
- `qrcode.react` for the slip's QR code and `lucide-react` for icons.
- English and Urdu text lives in `src/i18n`, and the layout switches fully to right-to-left for Urdu.

## Run it

1. Run `npm install`.
2. Copy `.env.example` to `.env.local` and fill in:
   - `VITE_SUPABASE_URL`: the Supabase project URL.
   - `VITE_SUPABASE_ANON_KEY`: the project's anon (public) key. Nothing else is needed; the app never uses a service key.
3. In the Supabase SQL editor, run the files in `supabase/` in this order: `001_tables.sql`, `003_signals.sql`, `004_payments.sql`, `005_accept.sql`, then `002_rpcs.sql`. `002` holds the functions and depends on the columns the others add. Every file can be re-run safely.
4. Run `npm run dev` and open the printed address.

| Script | What it does |
| --- | --- |
| `npm run dev` | Development server |
| `npm run build` | Type-check and production build |
| `npm run lint` | ESLint |
| `npm run preview` | Serve the production build |
| `npm run smoke` | End-to-end checks against the live Supabase project from `.env.local`, then deletes the test data it created |

`npm run smoke` covers creating a shop and an order, customer confirmation, seller acceptance, dispatch, the rider link (including the amount to collect and an invalid token), advance-payment orders, demo sessions and the privacy checks below.

## Privacy model

- **No public read of customer data.** Row level security is on for every table, and the browser's anon key cannot select from shops, orders, items, events, rider tokens or notes. All reads and writes go through Postgres functions.
- **Security-definer functions.** Each function checks the caller's key itself (seller secret, order id or rider token) and returns only the fields that role needs. The rider sees the address, the phone number and the amount to collect. The customer never sees the seller's private notes.
- **Secret links hashed in the database.** Seller links are stored only as SHA-256 hashes. A seller PIN is stored as a bcrypt hash. Rider tokens are random, expire after 7 days, and sit in a table no client can read.
- **Live updates without data.** Realtime runs on a `signals` table that holds only random keys and a timestamp. A change wakes the page, and the page then asks its own function for the data.
- **Checked automatically.** `scripts/smoke.mjs` tries to read every private table with the anon key and fails if any row comes back. It also checks that `signals` exposes nothing but keys.
- Seller, customer and rider pages are marked `noindex`.

## Not included on purpose

- **Payments handled by the app.** Customers pay by cash on delivery or by bank or wallet transfer. The seller checks the transfer screenshot. The app never touches money.
- **Courier APIs.** The seller types the courier name and tracking number. Courier booking and tracking integrations are left out.
- **Accounts.** There are no sign-ups, emails or passwords. The seller link (plus an optional PIN) is the login, and customers and riders only need their link.

## Next steps

- An optional AI draft of an order from a pasted customer chat, which the seller checks before anything is created.
- Background push notifications, so a seller hears about a confirmation even when the browser is closed.
- Seller accounts, to keep the order history across devices instead of relying on the seller link alone.
