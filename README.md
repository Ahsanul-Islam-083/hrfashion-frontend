# HR Fashion

An AI-powered full-stack platform for **HR Fashion**, a garment-manufacturing brand with a retail fashion line and B2B manufacturing services.

---

## Project Overview

HR Fashion is a dual-purpose web application:

1. **Fashion E-Business** — A stylish product catalog where customers can browse collections, save items to a wishlist, leave reviews, and get AI-powered personalized recommendations.
2. **HR & Recruitment Portal** — A complete hiring workflow where job seekers can apply to open positions, upload their resumes, and go through an **AI-conducted mock interview** that generates personalized questions, evaluates their answers, and scores them automatically.

The platform is backed by a RESTful API with a smart **AI Chat Assistant** powered by Groq (Llama 3.3 70B) that uses live function-calling — meaning it searches real data instead of hallucinating answers.

---

The workspace is **not a monorepo**. It contains two independent applications (each with its own `package.json`, lockfile, and git repo) that share one MongoDB Atlas database:

| App | Directory | Role |
|---|---|---|
| Frontend | `hrfashion-frontend/` | Next.js 16 App Router UI, Better Auth (sessions + JWT issuance), image/resume uploads |
| Backend | `hrfashion-backend/` | Express 5 REST API, domain data, Groq-backed AI features, JWT verification |

Auth lives on the frontend. The backend never stores passwords or sessions; it verifies Bearer JWTs against the frontend JWKS endpoint. Domain collections (`products`, `jobs`, `applications`, and so on) are owned by the backend. The `user` collection is owned by Better Auth on the frontend.

Public visitors can browse the catalog, careers, about/services, and contact pages. Signed-in users get wishlist, reviews, applications, AI chat, recommendations, and mock interviews. Admins get CRUD for catalog/jobs/services/team, user role management, application review, and analytics.

---

## Key Features

### Fashion catalog
- Paginated product listing with search, category, price range, featured flag, and sort (`price`, `rating`, newest, plus `sortBy`/`sortOrder` on `createdAt`, `title`, `price`, `stock`, `rating`).
- Product detail with gallery, sizes, colors, stock, and specs.
- Featured collections on the homepage.
- Threaded reviews (top-level ratings plus replies), likes, and average rating.

### Wishlist & recommendations
- Authenticated wishlist (`userId` + `productId`, unique per user).
- `GET /api/recommendations` reasons over the user’s wishlist (category, price, color/style) and returns up to four products with a short justification. Falls back to a category/rating heuristic if the model response cannot be parsed.

### AI assistant
- Conversational assistant (`POST /api/ai/chat`) with persistent history in `chat_messages`.
- Function tools against live data: `searchProducts`, `searchJobs`, `getServices` — answers use catalog/jobs/services rather than invented inventory.
- If Groq returns `tool_use_failed`, the handler retries without tools so the user still gets a reply.

### Careers & AI mock interviews
- Job listings by department and status (`open` / `closed`); types: full-time, part-time, internship, contract.
- Authenticated apply flow (admins cannot apply). Resume files upload to Cloudinary (`raw/upload`); optional one-application-per-job-per-month when `CAREER_APPLY_LIMITATION_FOR_SAME_USER=true`.
- Interview generation: PDF text via `unpdf`, then **8 questions** (3 interpersonal/behavioral + 5 skill). One interview per application.
- Submit answers for a **0–100** score and written feedback. Admins see scores when reviewing applications.

### Admin operations
- CRUD for products, jobs, B2B services, and team members (display order via `order`).
- Application list with accept/reject.
- User list, role change (`user` / `admin`), and delete (cannot delete self).
- Analytics overview: product/job/application/user counts, status breakdown, recent applications (Recharts on the admin home).

### Public site
- Homepage (hero, featured collections, categories, services, AI teaser, statistics, testimonials).
- About (team from API), contact (client-side form; no contact API), privacy, and terms.

---

## Project Structure

```
HR Fashion/
├── README.md
├── AGENTS.md                  # Agent-oriented project notes
├── hrfashion-frontend/        # Next.js UI + Better Auth (own git repo)
└── hrfashion-backend/         # Express API (own git repo)
```

There is no root `package.json`. Install and run scripts **inside each app directory**.

### Frontend (`hrfashion-frontend/`)

```
hrfashion-frontend/
├── src/
│   ├── app/
│   │   ├── page.tsx                 # Homepage
│   │   ├── about/                   # About + team
│   │   ├── collections/             # Catalog + [id] detail
│   │   ├── careers/                 # Jobs + [id] detail / apply
│   │   ├── contact/
│   │   ├── wishlist/                # Public wishlist route
│   │   ├── login/  register/
│   │   ├── privacy/  terms/
│   │   ├── dashboard/               # Applications, interviews, wishlist, AI assistant, settings
│   │   ├── admin/                   # Overview, products, careers, applications, services, team, users
│   │   └── api/auth/                # Better Auth catch-all
│   ├── components/
│   │   ├── home/                    # Hero, featured, services, etc.
│   │   ├── product/                 # Details, reviews, recommendations
│   │   ├── careers/  interview/  cards/  modals/  layout/  ui/  skeletons/
│   │   └── providers.tsx            # React Query + next-themes
│   ├── lib/
│   │   ├── api.ts                   # Typed backend client (contract with the API)
│   │   ├── auth.ts                  # Better Auth server (Mongo adapter + JWT plugin)
│   │   ├── auth-client.ts           # Client SDK + getToken() (set-auth-jwt header)
│   │   ├── mongodb.ts               # Mongo client for Better Auth
│   │   ├── queryKeys.ts             # TanStack Query keys
│   │   └── upload.ts                # Cloudinary, then ImgBB fallback
│   └── proxy.ts                     # Guards /dashboard/* and /admin/*
├── scripts/                         # seed-admin, seed-demo-data, seed-products, clear-jwks
└── public/
```

Client data fetching goes through TanStack Query (`QUERY_KEYS`) and `src/lib/api.ts`. Server components may call the same fetchers directly.

### Backend (`hrfashion-backend/`)

```
hrfashion-backend/
└── src/
    ├── index.ts                     # All REST routes (single Express file)
    ├── db.ts                        # MongoClient singleton
    ├── middleware/auth.ts           # requireAuth (JWKS) + requireAdmin
    ├── models/collections.ts        # Typed collection accessors
    ├── types/index.ts               # Product, Job, Application, Interview, …
    └── utils/
        ├── ai.ts                    # Groq client + chat tools
        ├── pdf.ts                   # Resume text from PDF URL (unpdf)
        └── indexes.ts               # Idempotent createIndex on startup
```

MongoDB collections: `user` (Better Auth), `products`, `jobs`, `applications`, `wishlist`, `reviews`, `services`, `team`, `interviews`, `chat_messages`.

---

## Authentication & Authorization

### Roles

| Role | Meaning |
|---|---|
| *(none)* | Visitor: public catalog, jobs, about, contact |
| `user` | Default on signup: wishlist, reviews, apply, AI chat, interviews, dashboard |
| `admin` | All of the above except applying to jobs, plus admin UI and admin APIs |

Role is an extra Better Auth user field (`defaultValue: "user"`). Admins change it with `PUT /api/users/:id/role`.

### How tokens work

1. Frontend Better Auth (`src/lib/auth.ts`) uses the MongoDB adapter, email/password, Google OAuth, and the `jwt()` plugin.
2. Sessions are cookie-based on the Next.js app. For the API, the client calls `getToken()` in `src/lib/auth-client.ts`, which reads the `set-auth-jwt` response header after `getSession`.
3. API requests send `Authorization: Bearer <JWT>`.
4. Backend `requireAuth` verifies the JWT with `jose-cjs` against `BETTER_AUTH_JWKS_URL` (typically `http://localhost:3000/api/auth/jwks`). Issuer and audience are both `BETTER_AUTH_URL`. Payload becomes `req.user = { id, email, role }` (`role` defaults to `"user"`).
5. `requireAdmin` requires `req.user.role === "admin"` (403 otherwise).

The backend has **no** signup, login, or password routes.

### Frontend route guards

`src/proxy.ts` matcher: `/dashboard/:path*`, `/admin/:path*`.

- No session → redirect to `/login?callbackUrl=…`
- `/admin/*` and `session.user.role !== "admin"` → redirect to `/dashboard?error=unauthorized`

Admin APIs are still protected on the server. Do not treat the proxy as sufficient.

### Auth conventions on the API

| Kind | Middleware |
|---|---|
| Public reads | Products, careers, team, services, product reviews, health |
| Signed-in user | Applications (own), wishlist, review write/like/edit/delete, AI chat, interviews (own), recommendations |
| Admin | Product/job/service/team CRUD, list all applications + status, users, analytics, list all interviews |
| Extra | `POST /api/applications` returns 403 if `role === "admin"` |

CORS origin is `CLIENT_URL` with credentials. It is not `*`.

---

## API Documentation

Base URL: backend `PORT` (default **8000**), prefix `/api`.

List endpoints typically return `{ <items>, total, page, totalPages }`. Errors: `{ error: string }` with 400 (bad id/body), 401, 403, 404, 429 (apply limit), 500.

Protected routes need `Authorization: Bearer <JWT>`.

### Products

| Method | Path | Auth | Notes |
|---|---|---|---|
| `GET` | `/api/products` | Public | Query: `search`, `category`, `minPrice`, `maxPrice`, `featured=true`, `sort` (`price-asc` \| `price-desc` \| `rating`), `sortBy` + `sortOrder`, `page`, `limit` (default 12). Body: `{ products, total, page, totalPages }` |
| `GET` | `/api/products/:id` | Public | |
| `POST` | `/api/products` | Admin | Body: `title`, `shortDescription`, `fullDescription`, `price`, `category`, `images[]`, `stock`, `sizes[]`, `colors[]`; optional `rating`, `featured` |
| `PUT` | `/api/products/:id` | Admin | |
| `DELETE` | `/api/products/:id` | Admin | |

### Careers (jobs collection)

| Method | Path | Auth | Notes |
|---|---|---|---|
| `GET` | `/api/careers` | Public | Query: `status` (default `open`; `all` skips filter), `department`, `page`, `limit` (default 10). `{ jobs, total, page, totalPages }` |
| `GET` | `/api/careers/:id` | Public | |
| `POST` | `/api/careers` | Admin | `title`, `department`, `location`, `type`, `description`, `requirements[]`; `status` starts `open` |
| `PUT` | `/api/careers/:id` | Admin | |
| `DELETE` | `/api/careers/:id` | Admin | |

### Applications

| Method | Path | Auth | Notes |
|---|---|---|---|
| `POST` | `/api/applications` | User (not admin) | `jobId`, `applicantName`, `email`, `phone`, `resumeUrl`; optional `coverLetter`. Status `pending` |
| `GET` | `/api/applications/mine` | User | Array with `jobTitle`, `jobDepartment`, `jobType` |
| `GET` | `/api/applications` | Admin | Query: `status`, `jobId`, `page`, `limit` |
| `PUT` | `/api/applications/:id/status` | Admin | Body `{ status: "accepted" \| "rejected" }` |

### Wishlist

| Method | Path | Auth | Notes |
|---|---|---|---|
| `GET` | `/api/wishlist` | User | `{ items }` with populated `product` |
| `POST` | `/api/wishlist` | User | `{ productId }` — idempotent if already saved |
| `DELETE` | `/api/wishlist/:productId` | User | 204 |

### Reviews

| Method | Path | Auth | Notes |
|---|---|---|---|
| `GET` | `/api/products/:productId/reviews` | Public | `{ reviews` (with `replies`), `averageRating }` |
| `POST` | `/api/products/:productId/reviews` | User | `content`; `rating` required for top-level; `parentId` for replies |
| `PATCH` | `/api/reviews/:id` | Owner | |
| `PUT` | `/api/reviews/:id/like` | User | Toggle like |
| `DELETE` | `/api/reviews/:id` | Owner | |

### Team & services

| Method | Path | Auth | Notes |
|---|---|---|---|
| `GET` | `/api/team` | Public | Sorted by `order` |
| `POST` / `PUT` / `DELETE` | `/api/team`, `/api/team/:id` | Admin | `name`, `designation`, `description`, `image`, `order` |
| `GET` | `/api/services` | Public | Sorted by `order` |
| `POST` / `PUT` / `DELETE` | `/api/services`, `/api/services/:id` | Admin | `title`, `description`, `icon`, `order` |

### Users & analytics

| Method | Path | Auth | Notes |
|---|---|---|---|
| `GET` | `/api/users` | Admin | Query: `search` (name/email), `role`, `page`, `limit` (default 20) |
| `PUT` | `/api/users/:id/role` | Admin | `{ role: "user" \| "admin" }` |
| `DELETE` | `/api/users/:id` | Admin | Cannot delete own account |
| `GET` | `/api/analytics/overview` | Admin | Counts, `applicationsByStatus`, `recentApplications` |

### AI chat, interviews, recommendations

| Method | Path | Auth | Notes |
|---|---|---|---|
| `POST` | `/api/ai/chat` | User | `{ message }` → `{ reply }`. History persisted per user |
| `GET` | `/api/ai/chat/history` | User | `{ messages }` |
| `POST` | `/api/interviews/generate` | User | `{ applicationId }` — returns existing interview if one exists |
| `POST` | `/api/interviews/:id/submit` | User | `{ answers: [{ questionId, answer }] }` — scores and completes |
| `GET` | `/api/interviews/mine` | User | `{ interviews }` + `jobTitle` |
| `GET` | `/api/interviews/application/:applicationId` | User | Own interview or `null` |
| `GET` | `/api/interviews` | Admin | Optional `status`; includes `jobTitle`, `applicantName`, `email` |
| `GET` | `/api/recommendations` | User | `{ recommendations: [{ product, reason }] }` or `reason: "empty_wishlist"` |

### Health

| Method | Path | Auth | Notes |
|---|---|---|---|
| `GET` | `/api/health` | Public | `{ status: "ok" }` |

Auth HTTP endpoints (`/api/auth/*`, including JWKS) are served by the **frontend**, not this Express app.

---

## Technology Stack

### Frontend — `hrfashion-frontend`

| Technology | Use |
|---|---|
| Next.js 16 (App Router, Turbopack) | UI, routing, Better Auth API routes |
| React 19 + TypeScript | App code |
| Tailwind CSS v4 | Styling (`@import "tailwindcss"`, `@theme inline`) |
| TanStack Query 5 | Server state (`QUERY_KEYS` + `lib/api.ts`) |
| Better Auth + `@better-auth/mongo-adapter` | Email/password, Google OAuth, JWT plugin |
| Radix UI, lucide-react, sonner | Primitives, icons, toasts |
| next-themes | Dark default |
| Framer Motion, GSAP | Motion |
| Recharts | Admin analytics |
| Cloudinary / ImgBB | Images (Cloudinary first, ImgBB fallback); resumes via Cloudinary raw upload |

### Backend — `hrfashion-backend`

| Technology | Use |
|---|---|
| Node.js + Express 5 | REST API |
| TypeScript (`module: nodenext`) | Source; relative imports use `.js` extensions |
| MongoDB native driver | Atlas; no Mongoose. Indexes in `utils/indexes.ts` |
| jose-cjs | Remote JWKS JWT verify |
| Groq (`openai/gpt-oss-20b`) | Chat tools, interview Q&A, recommendations |
| unpdf | Resume text from PDF URL |

Both apps talk to the **same MongoDB database**. Package manager is **npm**. Frontend default: `http://localhost:3000`. Backend default: `http://localhost:8000`.

### Environment (do not commit secrets)

There is no committed `.env.example`. Create local env files yourself.

**Backend:** `MONGODB_URI`, `DATABASE_NAME`, `PORT`, `BETTER_AUTH_URL`, `BETTER_AUTH_JWKS_URL`, `CLIENT_URL`, `AI_API_KEY`. Optional: `CAREER_APPLY_LIMITATION_FOR_SAME_USER`. The process exits at import if required vars are missing.

**Frontend:** `MONGODB_URI`, `DATABASE_NAME`, `BETTER_AUTH_SECRET`, `BETTER_AUTH_URL`, `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `NEXT_PUBLIC_APP_URL`, `NEXT_PUBLIC_API_URL`. Uploads: `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`, `NEXT_PUBLIC_CLOUDINARY_UPLOAD_PRESET`, optional `NEXT_PUBLIC_IMAGE_UPLOAD_API` (ImgBB).

```bash
# Backend
cd hrfashion-backend && npm install && npm run dev

# Frontend (separate terminal)
cd hrfashion-frontend && npm install && npm run dev
```
