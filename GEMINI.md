# Working rules

- Deliver complete, production-ready code. No placeholder or “implement later” function bodies. Stub pages are allowed only when requested, and must still look finished.
- Keep the implementation simple and use only the dependencies already approved for this project unless there is a strong reason.
- Fix related errors comprehensively, use strict TypeScript, and avoid `any` unless unavoidable and explained.
- Put every user-facing string in `src/i18n` in both English and Urdu. Use `{app}` interpolation for any translated copy that needs the app name.
- The app name is defined only in `src/config/brand.ts`; do not hard-code it elsewhere.
- Use CSS logical properties so layouts work in RTL. Render phone numbers, order codes, and prices in LTR wrappers.
- Treat the database security requirements in the project prompt as non-negotiable.
- Design mobile-first at 375px before scaling up.
- At the end of each task, run `npm run build` and `npm run lint`, fix failures, and summarize the result.

## Design rules

- Build a khata ledger and shop receipt visual language: warm paper, ink, ruled areas, dashed receipt dividers, subtle paper grain, and perforated receipt edges.
- Use Fraunces for display text, IBM Plex Sans for body text, and IBM Plex Mono with tabular numerals for codes, prices, totals, and phone numbers. Use Noto Nastaliq Urdu for Urdu headings and Noto Naskh Arabic for Urdu body copy and inputs, with generous line height and no Urdu letter spacing.
- Keep surfaces flat and tactile: no gradients, glass effects, blurry shadows, purple/blue/indigo, emoji icons, pill-shaped corners, or pure white/black.
- Limit corners to 2–4px. Use crisp offset shadows; buttons press into their shadow.
- Use Lucide icons sparingly. Keep touch targets at least 48px and provide a visible saffron focus ring.
- Keep body copy at least 16px to prevent mobile browser zoom on form inputs.
- Motion is limited to stamps, status transitions, and live updates; honor reduced-motion preferences.
- Write short, warm, plain copy. Avoid generic marketing language.
