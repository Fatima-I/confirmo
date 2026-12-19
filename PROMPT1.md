You are building "Confirmo", a mobile-first web app for a 72-hour buildathon (Banao Express, judged on Execution 30, Problem/market 20, Originality 20, Design 20, Potential 10). Judges open the deployed link and use it themselves, so it must be flawless, fast, and visually distinctive.

This is PROMPT 1 of several. Scope: foundation only (config, design system, i18n, database schema + RPCs, API layer, routing, stub pages). Do NOT build real feature screens yet.

FIRST: read the repo (ls, package.json, index.html, vite.config.ts, tsconfig*.json, eslint config, src/). Then do everything below. Do not stop to ask questions unless truly blocked; list any assumptions in your final summary.

## What the product is
Confirmo turns a social-media DM order into a confirmed order. A small seller (Instagram/WhatsApp, Pakistan) types an order in one line ("2 kurti M 1750, dupatta 900, delivery 250"), gets a link in ~10 seconds, sends it to the customer on WhatsApp. The customer opens the link, checks the order, fills a proper Pakistani address and confirms (opens WhatsApp with a prefilled "Order #A482 confirmed" message to the seller). Both follow the order on one status page. Seller has a live board, a rider gets a one-tap link, there is a printable parcel slip. No signup, no store, no payments handled (COD or manual advance payment with seller's JazzCash/Easypaisa/bank details shown). Guest-first: seller gets a private secret link /s/<secret> stored in localStorage. Customers and riders never log in.

## Working rules (write these into GEMINI.md at repo root so every future session follows them)
- Complete, production-ready code. No placeholder or "implement later" function bodies (stub PAGES are allowed in this prompt only, and must still look finished).
- Keep it simple. No libraries beyond the list below without a strong reason.
- Fix errors comprehensively in one pass.
- TypeScript strict. No `any` unless unavoidable and commented.
- Every user-facing string lives in src/i18n (en and ur). Never hard-code UI text in components.
- App name lives ONLY in src/config/brand.ts. Never hard-code "Confirmo" elsewhere (strings use an {app} placeholder).
- Use CSS logical properties (ms-/me-/ps-/pe-/start/end) so RTL works. Phone numbers, order codes and prices render inside an LTR wrapper.
- Security rules (see Database section) are non-negotiable.
- Mobile first: design at 375px, then scale up.
- At the end of every task: run `npm run build` and `npm run lint`, fix everything in one pass, then give a final summary.

## Dependencies and config
Install: react-router-dom, @supabase/supabase-js, qrcode.react, lucide-react, tailwindcss, @tailwindcss/vite, and fonts: @fontsource-variable/fraunces, @fontsource/ibm-plex-sans, @fontsource/ibm-plex-mono, @fontsource/noto-naskh-arabic, @fontsource/noto-nastaliq-urdu. (If a package name does not exist on npm, use the closest equivalent and tell me.)
- Tailwind v4 via the @tailwindcss/vite plugin; src/index.css starts with @import "tailwindcss" and defines the theme in @theme.
- Path alias "@/" -> src (vite.config.ts and tsconfig.app.json).
- vercel.json: rewrite all routes to /index.html.
- .env.example with VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY. src/lib/supabase.ts creates the client and throws a clear, friendly error screen (not a blank page) if env vars are missing.
- Remove Vite demo files (App.css, react.svg, counter code).
- index.html: lang="en", viewport with viewport-fit=cover, theme-color #0E3B2A, title and description, simple SVG favicon in public/favicon.svg (a bold "C" inside a stamp-style circle, green on cream), basic og tags.

## Folder structure
src/config/brand.ts, src/i18n/{en.ts,ur.ts,index.tsx}, src/lib/{supabase.ts,api.ts,types.ts,format.ts,phone.ts,whatsapp.ts,sellerSession.ts,realtime.ts}, src/hooks/useLiveRefresh.ts, src/components/ui/*, src/components/layout/AppShell.tsx, src/pages/{Landing,NewOrder,SellerBoard,CustomerOrder,Rider,Demo,NotFound}.tsx, supabase/schema.sql, scripts/smoke.mjs, GEMINI.md, README.md (short: what it is, setup, scripts).

## i18n
- Lang = 'en' | 'ur'. en.ts exports the strings object; ur.ts is typed against the same shape so TypeScript fails if a key is missing.
- LanguageProvider + useT() hook (with simple {placeholder} interpolation) + useLang(). Persist in localStorage "confirmo.lang". Set document.documentElement.lang and dir (rtl for ur) on change.
- Starter keys: common (buttons, loading, retry, copy/copied, back), nav, landing, new-order stubs, status labels in two voices (status.seller.* and status.customer.* for waiting, confirmed, dispatched, delivered, cancelled, expired, refused, unreachable), errors.* (one per API error code listed below, plus generic network error), 404, language names.
- Urdu must be natural, short, everyday Urdu (not stiff textbook). Latin digits (0-9) everywhere, including in Urdu. In your final summary, list any Urdu strings you are unsure about.

## Design system (this is a big part of the score; it must NOT look like a generic AI/SaaS template)
Concept: a khata (ledger) book and a shop receipt printer. Warm paper, ink, a real rubber stamp.
Tokens (in @theme): paper #F4EDDC, paper-deep #EAE0C8, ink #1F1D18, ink-soft #6B6454, rule #CFC4A6, green-900 #0E3B2A, green-700 #17624A, green-100 #DCE9DF, saffron #E8A317, stamp red #B3261E. No pure white, no pure black.
Typography: Fraunces (display/headings, use its optical-size and a slightly soft feel), IBM Plex Sans (body), IBM Plex Mono (codes, prices, totals, phone numbers, always tabular-nums). Urdu: Noto Nastaliq Urdu for headings, Noto Naskh Arabic for body and inputs (Nastaliq is hard to read small), generous line-height in Urdu (about 1.9 headings, 1.7 body), no letter-spacing in Urdu.
Hard rules:
- NO gradients, NO glassmorphism, NO soft blurry shadows, NO purple/blue/indigo, NO emoji as icons, NO rounded-2xl pill soup. Corners 2-4px max. Shadows are hard offset (e.g. 3px 3px 0 ink), buttons "press" by translating into their shadow on :active.
- Surfaces look like printed paper: subtle paper noise (inline SVG feTurbulence at very low opacity), dashed receipt dividers, ruled-line backgrounds for ledger areas, perforated bottom edge on receipts (CSS mask of semicircle notches, no image files).
- Icons: lucide-react sparingly, stroke 1.75, only where they add meaning.
- Touch targets at least 48px. Visible focus ring (2px saffron, 2px offset). Body text at least 16px so iOS does not zoom inputs.
- Motion only for: stamp, status transitions, live updates. All motion disabled under prefers-reduced-motion.
- Copy voice: short, warm, plain. No "Welcome to...", no "Seamlessly", no "Unlock", no marketing fluff.
Build these components in src/components/ui (finished, typed, accessible): Button (primary green, secondary outline, ghost, danger; loading state), Paper (card surface, optional receipt perforation), Field (label + input/textarea/select, hint, error, correct RTL and LTR handling), Stamp (SVG rubber stamp, props: text, tone red|green, animate; rough ink edge using SVG feTurbulence + feDisplacementMap, multiply blend, rotated about -8deg, double border; a "slam" keyframe animation: scale 2.4 and transparent to 1.0 with a tiny overshoot; static final state under reduced motion), Divider (dashed receipt line), Money (renders "Rs 1,750" in mono tabular-nums, LTR), Ltr (dir=ltr wrapper), LanguageToggle, LoadingState, EmptyState, ErrorState (with retry), Toast (simple, no library). Layout: AppShell with a slim header (wordmark in Fraunces from brand.ts + language toggle), max-width container, safe-area padding.
Also write a short "Design rules" section in GEMINI.md summarising the above.

## Database (supabase/schema.sql)
One idempotent file (create ... if not exists, create or replace function, drop policy if exists) that I will paste into the Supabase SQL editor. Later changes go into numbered files (002_*.sql etc.), never edit applied SQL silently.
Use schema public, pgcrypto from the extensions schema (functions: set search_path = public, extensions).
Money: integer rupees. Phone normalised server-side to 03XXXXXXXXX (strip non-digits; convert +92/92 prefixes; must match ^03[0-9]{9}$). Shop WhatsApp stored as 923XXXXXXXXX.

Tables:
- shops: id uuid pk, name (<=60), color (hex, default #17624A), logo text null (small data URL, max ~150KB), whatsapp (required, 923XXXXXXXXX), payment jsonb (jazzcash, easypaisa, bank_name, bank_account, account_title; all optional text), language ('en'|'ur', default 'en'), default_expiry_hours int default 48 (1..720), pin_hash text null, owner_id uuid null references auth.users (for a later account feature), is_demo boolean default false, created_at.
- shop_secrets: shop_id pk references shops on delete cascade, secret_hash text unique (sha256 hex of the secret). The raw secret is never stored.
- orders: id uuid pk default gen_random_uuid() (this is the unguessable link id), code text unique (one letter excluding I and O + 3 digits like A482; retry on collision up to 30 times, then use two letters), shop_id, status check in (waiting, confirmed, dispatched, delivered, cancelled, expired, refused, unreachable), lang ('en'|'ur', language of the customer page), customer_name, customer_phone, city, area, address, landmark, lat, lng (range checked), payment_method ('cod'|'advance' null until customer chooses), payment_screenshot text null (data URL, must start with data:image/, max 700000 chars), consented boolean default false, subtotal, delivery_fee, discount, total (all int >= 0, total computed server-side), expires_at, confirmed_at, created_at, updated_at.
- order_items: id, order_id (cascade), position, name (<=80), option text null (<=40), quantity int 1..999, unit_price int 0..10000000.
- order_events: id bigserial, order_id (cascade), status, actor ('seller'|'customer'|'rider'|'system'), note (<=300), courier, tracking_number, created_at. Drives the customer timeline.
- rider_tokens: token text pk (24 url-safe random chars), order_id (cascade), expires_at (7 days), created_at.
- seller_customer_notes: shop_id, phone, note (<=500), updated_at, primary key (shop_id, phone). Private per shop. No cross-shop sharing, ever.
- order_signals: order_id uuid pk, shop_id uuid, bumped_at timestamptz. Contains NO personal data. This is the ONLY table readable by anon, used for Realtime "something changed" pings. Add it to the supabase_realtime publication (guarded with a DO block so re-running does not fail). Clients refetch their own protected data through RPCs when pinged.

Security (non-negotiable):
- Enable RLS on every table. No policies at all except one select policy on order_signals for anon and authenticated.
- revoke all on all tables in schema public from anon, authenticated; then grant select on order_signals only.
- revoke execute on all functions in schema public from public, anon, authenticated; then grant execute ONLY on the public RPCs listed below. Internal helpers (prefixed _) are not executable by clients.
- All RPCs are security definer, with set search_path. Validate every input (types, lengths, ranges) and raise exceptions with these exact message codes so the client can map them: invalid_secret, order_not_found, order_expired, invalid_transition, validation_failed, rider_link_invalid, pin_wrong, not_allowed.
- Internal helpers: _shop_from_secret(text) -> uuid (raises invalid_secret), _bump(order_id, shop_id) (upsert into order_signals), _expire_stale(shop_id or order_id) (flip waiting orders past expires_at to expired and write a system event; called at the start of read RPCs).

Status transition rules (enforce in one internal function):
waiting -> confirmed (customer only), cancelled (customer or seller), expired (system)
confirmed -> dispatched (seller), cancelled (customer or seller)
dispatched -> delivered (seller or rider), unreachable (rider), refused (rider), cancelled (seller)
unreachable -> dispatched (seller), delivered, refused, cancelled (seller)
delivered, cancelled, expired, refused are terminal.
Every transition writes an order_events row and bumps order_signals.

Public RPCs (all return jsonb unless noted; items always embedded):
Shop (seller): create_shop(name, color, logo, whatsapp, payment, language, expiry_hours) returns {secret, shop} and shows the raw secret exactly once (generate 36 hex chars via gen_random_bytes, store sha256); seller_get_shop(secret); seller_update_shop(secret, patch jsonb); seller_reset_secret(secret) returns the new secret and invalidates the old one; seller_set_pin(secret, pin or null) and seller_verify_pin(secret, pin) -> boolean (document in a comment that the PIN is a convenience lock for a shared phone, not the security boundary); seller_delete_shop(secret) deletes everything for that shop.
Orders (seller): seller_create_order(secret, items jsonb, delivery_fee, discount, expiry_hours null, customer_phone null, lang) returns {order_id, code}; seller_list_orders(secret, search null) returns all orders newest first with items, has_screenshot, and repeat_count (how many OTHER non-cancelled orders this shop has for the same phone); seller_get_order(secret, order_id) returns full detail with events, items, payment screenshot, private note for that phone, and existing rider token if any; seller_update_status(secret, order_id, status, note, courier, tracking_number); seller_delete_order(secret, order_id); seller_today_stats(secret) returns orders_today, confirmed_value_today, pending_cod (sum of totals of COD orders in confirmed/dispatched/unreachable) using the Asia/Karachi calendar day; seller_set_customer_note(secret, phone, note); seller_create_rider_link(secret, order_id) returns the token (reuse an unexpired one).
Customer (the order id is the bearer secret): get_order_public(order_id) returns code, status, items, totals, lang, expires_at, customer fields entered so far, has_screenshot, events (status, note, courier, tracking_number, created_at), and shop {name, logo, color, whatsapp, payment, language}. It must never return shop id, secret data, or other orders. customer_confirm_order(order_id, name, phone, city, area, address, landmark, lat, lng, payment_method, screenshot, consented, lang) only while status is waiting and not expired; requires consented = true; sets confirmed, writes event, bumps signal, returns the same shape as get_order_public. customer_cancel_order(order_id, note) allowed while waiting or confirmed.
Rider: rider_get_order(token) returns code, status, customer name, phone, city, area, address, landmark, lat, lng, payment_method, cod_amount (total if COD else 0), shop name; raises rider_link_invalid if the token is unknown or expired. rider_set_outcome(token, outcome in delivered|unreachable|refused, note).
Demo: demo_create_session() creates a fresh private demo shop (is_demo = true, named like "Zara's Closet", Lahore WhatsApp number 923001234567) with 5 realistic sample orders across statuses (Pakistani names, cities, areas, items in PKR, one waiting order ready for the customer to confirm, one confirmed COD, one dispatched with TCS tracking, one delivered, one cancelled) and returns {secret, waiting_order_id}. It also deletes demo shops older than 24 hours and, for housekeeping, orders older than 90 days. Each visitor gets their own demo so judges never clobber each other.

## Frontend plumbing
- src/lib/types.ts: TS types for every RPC input/output above.
- src/lib/api.ts: one typed function per RPC calling supabase.rpc. Errors become ApiError { code, message } where code is one of the codes above or 'network'|'unknown'.
- src/lib/phone.ts: normalizePkPhone, isValidPkPhone, formatPkPhone (0300-1234567), toWhatsAppNumber (03xx -> 923xx).
- src/lib/whatsapp.ts: buildWaLink(number | null, text) using https://wa.me/<number>?text=<encoded>.
- src/lib/format.ts: formatMoney, formatDateTime (Asia/Karachi), relativeTime.
- src/lib/sellerSession.ts: get/set/clear the seller secret in localStorage ("confirmo.seller"), safe against storage errors.
- src/lib/realtime.ts: subscribeOrder(orderId, cb) and subscribeShop(shopId, cb) using postgres_changes on order_signals filtered by order_id / shop_id; each returns an unsubscribe function.
- src/hooks/useLiveRefresh.ts: takes a load function plus an optional subscription spec; loads on mount, reloads on every signal, and also polls every 10s while the tab is visible and the realtime channel is not confirmed subscribed; returns {data, loading, error, reload, lastUpdated}. Avoid races (ignore stale responses).

## Routing and stub pages
react-router-dom routes: / (Landing), /new, /s/:secret, /o/:orderId, /r/:token, /demo, * (NotFound). Wrap in LanguageProvider and a Toast provider. Each stub renders AppShell with a real heading from the strings, a one-line status ("being built"), and shows the route param it received, using the design components so the look is already established. Landing: wordmark, tagline ("DM se order, pakka order." in en; write a natural Urdu equivalent), a small Stamp, and two buttons: "Try live demo" -> /demo and "Create an order link" -> /new. Make Landing/NotFound look genuinely good already; that sets the tone for the whole app.

## scripts/smoke.mjs (npm run smoke -> node --env-file=.env.local scripts/smoke.mjs)
Using supabase-js with the anon key, run this against the live project and print a clear PASS/FAIL per step, exit code 1 on any failure, and always clean up via seller_delete_shop:
create_shop -> seller_create_order (2 items) -> get_order_public (waiting) -> customer_confirm_order -> seller_update_status confirmed->dispatched with courier and tracking -> seller_create_rider_link -> rider_get_order -> rider_set_outcome delivered -> get_order_public shows full event timeline -> seller_today_stats runs -> demo_create_session works -> invalid transition is rejected with invalid_transition -> wrong secret is rejected with invalid_secret.
Privacy checks (must all PASS): direct selects on shops, shop_secrets, orders, order_items, order_events, rider_tokens, seller_customer_notes with the anon key return an error or zero rows; order_signals select works and the returned rows contain only order_id, shop_id, bumped_at.

## Finish
1. Write GEMINI.md and README.md.
2. Run `npm run build` and `npm run lint`; fix everything in one pass.
3. Final summary: files created, assumptions, uncertain Urdu strings, and the exact manual steps I must do (I will paste supabase/schema.sql into the Supabase SQL editor and run it, then run `npm run smoke`).