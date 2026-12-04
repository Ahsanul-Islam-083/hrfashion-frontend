# AGENTS.md — HR Fashion

Instructions for AI coding agents working in this repository. Everything documented here was verified against the actual source; nested per-app instruction files exist and take precedence for app-specific details.

## 1. Project Overview

HR Fashion is a garment-manufacturing brand (retail fashion line + B2B manufacturing services) built as a full-stack web app with agentic AI features (AI chat assistant with tool-calling, wishlist-based recommendations, AI mock job interviews).

This workspace contains **two independent applications in sibling directories, each with its own git repo, package.json, and lockfile**. There is no root `package.json` and no root lockfile — never run `npm install` or scripts from the root.

| App | Path | Role |
|---|---|---|
| Frontend | `hrfashion-frontend/` | Next.js 16 (App Router) · React 19 · TypeScript · Tailwind v4 · TanStack Query 5 · better-auth (+ `@better-auth/mongo-adapter`) · radix-ui · lucide-react · sonner · framer-motion/gsap · recharts |
| Backend | `hrfashion-backend/` | Express 5 · TypeScript · MongoDB native driver (no Mongoose, no ORM) · `jose-cjs` JWT verification · Groq API · unpdf (PDF parsing) |

Both apps share the **same MongoDB database** (Atlas): the frontend's better-auth instance owns the `user` collection and issues JWTs; the backend verifies those JWTs and reads/writes the domain collections. Package manager is **npm** for both (npm lockfiles only).

Nested agent instructions (read these before working on an app):
- `hrfashion-frontend/AGENTS.md` (+ `CLAUDE.md` which just includes it) — includes a critical Next.js 16 breaking-changes notice
- `hrfashion-backend/AGENTS.md` — detailed endpoint/table reference (some details slightly stale; this root file and the code are authoritative)

## 2. Architecture and Data Flow

Two separate apps talking over REST — not a monorepo, not shared code.

- **Auth flow:** Frontend runs better-auth (email/password + Google OAuth + JWT plugin) inside a Next.js API route (`src/app/api/auth/`). JWTs are returned in a `set-auth-jwt` response header; client code reads it via `getToken()` in `src/lib/auth-client.ts`. The backend has **no password or session logic** — it verifies Bearer JWTs remotely against the frontend's JWKS endpoint (`BETTER_AUTH_JWKS_URL`) with issuer/audience = `BETTER_AUTH_URL`.
- **Data flow (read):** Client components → TanStack Query (`useQuery` with `QUERY_KEYS` from `src/lib/queryKeys.ts`) → typed fetchers in `src/lib/api.ts` → backend route in `src/index.ts` → MongoDB collections via typed getters in `src/models/collections.ts`. Server components use the same `src/lib/api.ts` fetchers directly (e.g. with `next: { revalidate: 60 }`).
- **Data flow (write):** Forms in client components call `src/lib/api.ts` mutators with a Bearer token → backend route → collection writes. Toasts via `sonner` on success/error.
- **Route protection:** `src/proxy.ts` protects `/dashboard/*` and `/admin/*` via better-auth session; `/admin/*` additionally requires `role === "admin"`. The backend independently enforces auth with `requireAuth` / `requireAdmin` — never assume frontend-only protection.
- **Backend layout is deliberately flat:** one big Express file (`src/index.ts`, ~1,600 lines) holding every route, plus `db.ts` (connection singleton), `middleware/auth.ts`, `models/collections.ts`, `types/index.ts`, `utils/` (`ai.ts`, `pdf.ts`, `indexes.ts`). Keep new routes in `src/index.ts` following the existing `// ---- Section ----` comment style rather than splitting files.
- **Compiled artifacts are committed inside `src/`** (`index.js`, `db.js`, `*.d.ts`, sourcemaps) because the backend tsconfig has `rootDir`/`outDir` commented out and Vercel builds from `src/index.ts` (`vercel.json`). Do not hand-edit `.js`/`.d.ts` files; edit `.ts` sources.

## 3. Development Commands

Run all commands inside the app directory (`hrfashion-frontend/` or `hrfashion-backend/`), not the root.

**Frontend** (`hrfashion-frontend/`):
```bash
npm install
npm run dev      # Next dev server (Turbopack), http://localhost:3000
npm run build
npm run lint     # ESLint flat config (eslint.config.mjs) — the only automated check
```

**Backend** (`hrfashion-backend/`):
```bash
npm install
npm run dev      # tsx watch src/index.ts, default port 8000 (PORT env)
npm run build    # tsc
npx tsc --noEmit # typecheck
npm start        # node dist/index.js
```

**No test runner exists in either app.** `hrfashion-backend`'s `npm test` deliberately exits with an error. Do not claim tests passed if you did not run any.

**Environment variables** (both apps ship a local `.env` that is gitignored; there is no committed `.env.example`, despite what the READMEs suggest — treat the README instructions to `cp .env.example` as inaccurate, and never read or print contents of local `.env` files):

- Backend: `MONGODB_URI`, `DATABASE_NAME` (database name), `PORT`, `BETTER_AUTH_URL`, `BETTER_AUTH_JWKS_URL`, `CLIENT_URL`, `AI_API_KEY` (Groq). Required at import time — the app throws on startup without them.
- Frontend: `MONGODB_URI`, `DATABASE_NAME`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_API_URL`.

## 4. Coding Conventions

- **Frontend path alias:** `@/*` → `src/*` (tsconfig). Relative imports are rare; use the alias.
- **Backend relative imports must end in `.js`** (`"../db.js"` not `"../db.ts"`) — `module: "nodenext"` requires it. Type-only imports must use `import type` (`verbatimModuleSyntax`). This is the most common silent build breakage.
- **Backend tsconfig:** `strict: true`, `isolatedModules`, `skipLibCheck`; `noUncheckedIndexedAccess` and `exactOptionalPropertyTypes` are **off** (they are only commented suggestions in tsconfig). Don't "helpfully" enable them project-wide.
- **Frontend state:** server state via TanStack Query with `QUERY_KEYS` helpers (never inline array keys); UI theming via `next-themes`; class merging via `cn()`-style helpers (`clsx` + `tailwind-merge`); icons via `lucide-react`; toasts via `sonner`.
- **Backend patterns:** `try/catch` per route logging via `console.error` then `res.status(500).json({ error: "..." })`; validate ObjectId params with `ObjectId.isValid` before querying; list endpoints accept `page`/`limit` (default 12) and return `{ <items>, total, page, totalPages }`.
- Shared types live in one place per app: backend `src/types/index.ts`; frontend `src/lib/api.ts` exports interfaces. Export domain types from there rather than declaring duplicates in pages — keep the two apps' shapes in mind, but note they are duplicated by design (no shared package).
- Keep changes small and focused. No new dependencies without justification; both package.json lists are stable and curated.
- The backend entry file is large and hand-edited — when adding a route, insert it in the matching section and preserve the existing comment banners.

## 5. Validation and Typing

There is **no schema validation library** (no zod/joi/express-validator). Validation is manual:

- Backend: inline checks per route — presence checks, `ObjectId.isValid` for IDs, explicit status/role whitelists, `parseFloat/parseInt` for numeric query params. Follow this hand-rolled style; don't introduce a validation framework opportunistically.
- Frontend: TypeScript interfaces in `src/lib/api.ts` are the contract; forms validate basic requiredness client-side, and the backend is the source of truth.
- Type contracts are duplicated manually across the two repos — if you change a response shape in the backend, check and update the matching interface in the frontend's `src/lib/api.ts` (they reference each other by field name only).

## 6. Database and Data Integrity

- **Single MongoDB Atlas database, native driver, no ORM, no migration system.** Schema evolution happens at runtime via `ensureIndexes()` in `src/utils/indexes.ts`, called at server startup.
- Collections (backend `src/models/collections.ts`): `user` (owned by better-auth in the **frontend** repo), `products`, `jobs`, `applications`, `wishlist`, `reviews`, `services`, `team`, `interviews`, `chat_messages`.
- Notable constraints: `wishlist` has a unique `{ userId, productId }` index; `interviews` has a unique `applicationId` index (one interview per application); `team` and `services` documents carry an `order` field used for display sorting.
- Index creation is idempotent (`createIndex`). If you change query patterns or add filterable fields, add matching indexes in `utils/indexes.ts`. `dropIndex.mjs` at the backend root is a manual maintenance script — do not run it casually.
- Verified rights/roles note: the better-auth `user` collection lives in the same database; the backend reads `role` from the JWT payload (default `"user"`), while role changes are made admin-side via `PUT /api/users/:id/role`.
- **Never** run delete/drop operations on the database, reset collections, or apply risky index changes without explicit user approval.

## 7. Authentication and Security

- Better-auth (frontend, server-side in `src/lib/auth.ts` + `mongodb.ts`): MongoDB adapter, email/password + Google OAuth, `jwt()` plugin, extra `role` user field (default `"user"`). Session-protected frontend routes are enforced in `src/proxy.ts`.
- Backend auth is **stateless JWT verification only** (`src/middleware/auth.ts`): remote JWKS via `jose-cjs`, issuer+audience pinned to `BETTER_AUTH_URL`. `req.user = { id, email, role }`. `requireAdmin` compares `role === "admin"`.
- CORS in the backend is pinned to `process.env.CLIENT_URL` with credentials. Preserve it; never widen to `*`.
- Default admin gating convention: admin CRUD on `products`, `careers`, `services`, `team`, `users`, `applications`, `interviews` is `requireAuth, requireAdmin`; user-owned resources (`applications`, `wishlist`, `reviews`, `ai/chat`, `interviews`) are `requireAuth`. Keep any new endpoint in this convention.
- Do not hardcode secrets, log tokens, or weaken checks. `.env` files exist locally but are gitignored in both apps — never print, copy, or commit their values.

## 8. API and Business Logic

- Backend routes are REST-ish under `/api`, defined inline in `src/index.ts` (products, careers, applications, wishlist, reviews, team, services, users, analytics, ai/chat, interviews, recommendations, health). Full endpoint tables are in `hrfashion-backend/AGENTS.md`.
- Response conventions worth preserving: list endpoints return `{ items, total, page, totalPages }`; errors are `{ error: string }` with appropriate status codes (400 invalid ID, 401 unauth, 403 forbidden, 404 missing, 500 unexpected).
- AI features (all in `src/index.ts` + `src/utils/ai.ts`): the chat assistant uses Groq with 3 function tools (`searchProducts`, `searchJobs`, `getServices`) and persists messages to `chat_messages`; recommendations reason over the user's wishlist with a heuristic fallback; interviews generate 8 questions from the parsed resume + job requirements (PDF text via `unpdf`) and score answers on submission. All AI responses must gracefully fall back when the Groq API or `tool_use_failed` errors occur — preserve the fallbacks.
- The current Groq model string is set in `src/utils/ai.ts` (`openai/gpt-oss-20b`, with `llama-3.3-70b-versatile` commented out) — check the file for current state rather than trusting docs.
- Changing any route's request/response shape requires checking both backend callers (routes in `index.ts`) and the frontend's `src/lib/api.ts` wrappers.

## 9. Frontend and UX

- App Router pages under `src/app/`: public (`/`, `about`, `collections`, `careers`, `contact`, `privacy`, `terms`), auth (`login`, `register`), user (`dashboard`), admin (`admin/*`). A single root `layout.tsx` wires `Providers` (React Query + next-themes, dark default), `Navbar`, `ConditionalFooter`, and the `sonner` toaster.
- Component organization: `components/layout`, `components/home`, `components/product`, `components/careers`, `components/interview`, `components/modals`, `components/cards`, `components/ui`, `components/skeletons`. Reuse these before creating new ones.
- Styling is Tailwind v4 (`@import "tailwindcss"` + `@theme inline`, no `tailwind.config.js`) with `font-serif` headings, muted/border utility tokens, and `animate-in` helpers in places — match the established visual language, avoid gratuitous redesigns.
- Data fetching rules: client components use React Query with `QUERY_KEYS`; server components may fetch directly from `src/lib/api.ts`. Authenticated calls require `await getToken()`; handle its null case. Show loading (skeletons exist in `components/skeletons`) and error/empty states.
- Admin CRUD pages use shared table/modal/card patterns — follow the existing page structure (e.g. `src/app/admin/products`, `applications`, etc.) when adding screens.

## 10. Testing and Verification

There is **no automated test suite anywhere in the workspace**. Verification realistically consists of:

- Frontend: `npm run lint` and `npm run build` (build also type-checks; there is no separate typecheck script).
- Backend: `npx tsc --noEmit` and `npm run build`.
- For behavior, run the backend (`npm run dev`) and frontend (`npm run dev`) together locally and exercise the affected route/page — most backend routes require a real JWT from the frontend's auth flow, so end-to-end verification needs both apps running and valid env vars (MongoDB Atlas, JWKS URL).
- When you cannot run a check, say so explicitly. Never report a passing lint/build/test you didn't execute.

## 11. AI Agent Workflow

For every task:

1. Read this file plus the relevant app's AGENTS.md (`hrfashion-frontend/` or `hrfashion-backend/`).
2. Locate the target file/route/page; inspect its callers (frontend ↔ backend via `src/lib/api.ts` and `src/index.ts`) and shared types.
3. Understand existing behavior first; preserve the smallest correct change.
4. Keep backend routes in `src/index.ts`, types centralized, and new collections registered in `models/collections.ts` + `utils/indexes.ts`.
5. After editing, review the diff for unintended changes (especially the backend's committed `src/*.js` artifacts — do not edit them by hand).
6. Run the verification commands from section 10 and report results honestly, including anything unverified.
7. Never discard user changes, force-push, reset, or otherwise perform destructive git/database operations without explicit approval.

Ask before making changes that affect: authentication flow, JWT/JWKS handling, role/permission semantics, response contract changes consumed by the other app, or anything touching the database's existing data.

## 12. Scope and Token Efficiency

- Both entry files are large (`hrfashion-backend/src/index.ts` ~1,600 lines). Search it (`grep`/targeted reads) instead of reading it whole; route handlers are self-contained, so a window around the matching `app.get/post(...)` line is usually sufficient.
- Start from `src/lib/api.ts` (frontend contract) or `src/index.ts` (backend implementation); these two files are the map for almost everything cross-app.
- Don't re-read the app READMEs per task — they contain aspirational inaccuracies (e.g. stale port 5000 vs actual default 8000, `.env.example` files that don't exist). Prefer this file, the nested AGENTS.md files, and the code.
- Don't copy large source files or endpoint tables into new documentation. Keep nested AGENTS.md files out of scope unless separately requested.
- `node_modules/`, `.next/`, and the backend's committed build artifacts should never be explored or edited.
