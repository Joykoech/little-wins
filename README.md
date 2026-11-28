# Little Wins 🌱

**Dream it. Plan it. Achieve it.**

Little Wins is a gentle goal tracker: set personal goals, tick off milestones, save a little every day, keep photo memories, and cheer each other on in small accountability Circles.

The project has two parts:

- **Frontend:** a TanStack Start (React) app in `src/`
- **Backend:** an Express + Prisma API in `server/`, backed by PostgreSQL (Supabase)

## Features

| Area          | What you can do                                                                                   | Where the data lives                         |
| ------------- | ------------------------------------------------------------------------------------------------- | -------------------------------------------- |
| **Accounts**  | Sign up, log in, stay logged in after a refresh, log out or switch account from the initials menu | Backend database ✅                          |
| **Dashboard** | See goals, milestones, savings, Circles and recent memories at a glance                           | Sample data                                  |
| **Goals**     | Create and edit goals, tick off milestones, unlock rewards                                        | Sample data                                  |
| **Circles**   | Chat with your Circle, react to messages, share goals                                             | Sample data                                  |
| **Savings**   | 365-day challenge in **KES**; record "Today I saved ___ KES", then edit or undo it                | Sample data                                  |
| **Memories**  | Add a memory with an uploaded photo, change a memory's photo                                      | Sample data (photos stay in the browser tab) |

> **Sample data** lives in a shared React context. Changes carry between screens but reset when the page is refreshed. Only accounts are stored in the database so far.

## Getting started

### 1. Requirements

- [Node.js](https://nodejs.org/) 20 or newer, and npm
- A PostgreSQL database. A [Supabase](https://supabase.com/) project works well.

### 2. Install

```sh
npm install
```

### 3. Configure environment variables

Copy the template and fill in your own values:

```sh
cp .env.example .env
```

| Variable         | Used by                      | What it is                                                                                                   |
| ---------------- | ---------------------------- | ------------------------------------------------------------------------------------------------------------ |
| `DATABASE_URL`   | Backend                      | Connection string the app uses. On Supabase, the **transaction pooler** (port `6543`) with `?pgbouncer=true` |
| `DIRECT_URL`     | Prisma migrations            | Direct/session connection. On Supabase, the **session pooler** (port `5432`) without `pgbouncer=true`        |
| `JWT_SECRET`     | Backend                      | Long random string used to sign login tokens. **Required in production**                                     |
| `JWT_EXPIRES_IN` | Backend                      | How long a login lasts (default `7d`)                                                                        |
| `PORT`           | Backend                      | API port (default `5000`)                                                                                    |
| `CORS_ORIGIN`    | Backend                      | Frontend URL allowed to call the API                                                                         |
| `VITE_API_URL`   | Frontend (production builds) | Where the deployed API lives. Not needed in development                                                      |

`.env` is git-ignored. Never commit real secrets.

### 4. Create the database tables

```sh
npx prisma migrate dev
```

This applies the migrations in `prisma/migrations/` and generates the Prisma client.

### 5. Run the app

Run the backend and the frontend in **two separate terminals**, and keep both open:

```sh
# Terminal 1: backend API on http://localhost:5000
npm run server:dev
```

```sh
# Terminal 2: frontend (the terminal prints its URL, e.g. http://localhost:8080)
npm run dev
```

Open the frontend URL and go to `/signup` to create an account.

In development the frontend forwards every `/api/...` request to the backend on port 5000 (see `vite.config.ts`), so no CORS setup is needed locally.

> **"We couldn't reach the Little Wins server"** on login or signup means the backend isn't running. Start it with `npm run server:dev`.

## Scripts

| Command              | What it does                                       |
| -------------------- | -------------------------------------------------- |
| `npm run dev`        | Start the frontend dev server                      |
| `npm run server:dev` | Start the backend and restart it when files change |
| `npm run server`     | Start the backend once (no watching)               |
| `npm run build`      | Production build of the frontend                   |
| `npm test`           | Run the test suite (Vitest)                        |
| `npm run lint`       | Lint with ESLint                                   |
| `npm run format`     | Format with Prettier                               |

## API

All responses are JSON with a `success` flag. Protected routes need an `Authorization: Bearer <token>` header.

| Method | Path                 | Auth | Description                                                                                   |
| ------ | -------------------- | ---- | --------------------------------------------------------------------------------------------- |
| `GET`  | `/api/health`        | No   | Service and database status                                                                   |
| `POST` | `/api/auth/register` | No   | Create an account. Body: `{ email, password, displayName }`. Password must be 8–72 characters |
| `POST` | `/api/auth/login`    | No   | Log in. Body: `{ email, password }`                                                           |
| `GET`  | `/api/auth/me`       | Yes  | The logged-in user's profile                                                                  |

`register` and `login` return `{ token, user }`. Emails are stored lowercase, and the password hash is never returned.

## Project structure

```
prisma/
  schema.prisma          Database schema (users, goals, milestones, Circles, messages, notifications)
  migrations/            SQL migrations applied by Prisma
server/
  index.ts               Express app: middleware, routes, error handling
  db.ts                  Shared Prisma client
  routes/                health.ts, auth.ts (register, login, me)
  middleware/            auth.ts (requireAuth), errorHandler.ts
  utils/jwt.ts           Sign and verify login tokens
src/
  routes/                One file per page (TanStack file-based routing)
  features/little-wins/
    data.ts              Types, sample data, progress and KES savings helpers
    store.tsx            Shared React context for sample data
    auth.tsx             API client and session (login state) provider
    components.tsx       Shared UI: app shell, account menu, cards, photos
    dashboard.tsx        Overview page
    goal-pages.tsx       Goals list and goal detail
    circle-pages.tsx     Circles list and Circle chat
    linked-pages.tsx     Savings and welcome pages
    memory-pages.tsx     Memories page and photo upload
    auth-pages.tsx       Login and signup pages
    *.test.ts(x)         Tests live next to the code they cover
```

`src/routeTree.gen.ts` is generated automatically by the router. Don't edit it by hand.

## Good to know

- **Sample photos only show on Lovable.** The two sample memory photos and the welcome page photo are hosted by Lovable, so they don't load when running locally. Memories show a "No photo yet" placeholder instead; use **Change photo** to add your own.
- **Uploaded photos aren't stored.** They stay in the open browser tab and are cleared on refresh.
- **Production:** run `npx prisma migrate deploy` (not `migrate dev`) against the production database, set a strong `JWT_SECRET`, and point `VITE_API_URL` at the deployed API.

## Lovable

This project is connected to [Lovable](https://lovable.dev). Commits pushed to the connected branch sync back into the Lovable editor, so keep the branch working and avoid rewriting history that's already pushed (no force-pushing or amending pushed commits).

## Built with

TanStack Start · React · TypeScript · Tailwind CSS · Express · Prisma · PostgreSQL (Supabase) · Vitest
