# INVORA Motion animation audit

## Shared system

- [x] Motion JavaScript package installed; Astro remains the project framework.
- [x] Motion AI Kit skill and Codex MCP configuration installed.
- [x] Shared motion tokens cover page, reveal, hero, hover, press, overlay, and stagger timings.
- [x] Public and authenticated layouts initialize the same Motion system.
- [x] Page and section entrances trigger once on entry; content remains visible without JavaScript.
- [x] Reduced motion disables Motion entrances, gestures, and parallax; CSS transitions are shortened.
- [x] Theme changes respect the saved light, dark, or system preference and use a short view transition where supported.
- [x] Focus rings, native controls, and semantic disclosure behavior remain available.
- [x] Motion uses opacity and transforms for the animated content paths; no inventory or money values are changed.
- [x] No paid Motion+ package or dependency was added.

## Existing public routes

- [x] / — staged hero, modest background parallax, viewport reveals, and final call to action.
- [x] /about/, /pricing/, /contact/, /contact/direct/, /support/, /privacy/, /terms/ — shared page entrance and section reveals; button and form feedback.
- [x] /login/, /signup/, /forgot-password/, /reset-password/ — shared entrance; native input focus, validation, and submit states.
- [x] Shared header, mobile menu disclosure, theme control, and footer retain keyboard-operable controls and transitions.

## Existing authenticated routes

- [x] /dashboard/ — page entrance, staggered metric cards, Motion chart bars and category data; numeric values are not animated.
- [x] /inventory/, /operations/, /orders/, /suppliers/, /calculator/, /reports/, /settings/, /billing/, /admin/ — shared app-shell entrance, section reveals, form focus/validation, table hover/selection, and control feedback.
- [x] /assistant/ — assistant messages and review cards enter with Motion; button feedback remains consistent.
- [x] Sidebar, search, alerts, theme switch, form busy state, toasts, and expandable disclosures have state feedback.

## Product areas not present in this project

- Invoice and receipt routes or creation flows are not implemented in the current web release; no animations were added to imply they exist.
- There are no separate product-detail, product-demo, FAQ, industry-use-case, or help-centre routes. Their existing landing-page content is covered by the public section system.

## Verification status

- Build verification: passed with Astro/Vite and the Vercel adapter; exit code 0.
- Local HTTP smoke check: homepage, approved hero image, and 12 existing public/auth routes returned HTTP 200.
- Runtime visual review at desktop, tablet, and mobile sizes: not completed in this environment.
- Light, dark, system-default, and reduced-motion behavior: implementation checked in source; interactive browser verification pending.
- Keyboard focus and animation fallback: source-level checks only; assistive-technology testing pending.
