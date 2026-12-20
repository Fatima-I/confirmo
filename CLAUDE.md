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
