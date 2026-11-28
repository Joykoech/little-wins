# Little Wins 🌱

**Dream it. Plan it. Achieve it.**

Little Wins is a gentle goal tracker: set personal goals, tick off milestones, save a little every day, keep photo memories, and cheer each other on in small accountability Circles.

The project has two parts:

- **Frontend:** a TanStack Start (React) app in `src/`
- **Backend:** an Express + Prisma API in `server/`, backed by PostgreSQL (Supabase)

## Features

| Area          | What you can do                                                                                     | Where the data lives                                      |
| ------------- | --------------------------------------------------------------------------------------------------- | --------------------------------------------------------- |
| **Accounts**  | Sign up, log in, stay logged in after a refresh, log out or switch account from the initials menu   | Backend database ✅                                       |
| **Dashboard** | See goals, milestones, savings, Circles and recent memories at a glance                             | Your goals ✅; the rest is sample data                    |
| **Goals**     | Create, edit and delete goals, tick off milestones, unlock rewards                                  | Backend database ✅ (when logged in)                      |
| **Circles**   | Create a Circle, invite friends with a code, chat live (typing, reactions), share your goals        | Backend database ✅ (when logged in), live over Socket.IO |
| **Savings**   | 365-day challenge in **KES**; record "Today I saved ___ KES", then edit or undo it; see your streak | Backend database ✅ (when logged in)                      |
| **Memories**  | Add a memory with an uploaded photo, change a memory's photo                                        | Sample data (photos stay in the browser tab)              |

> **Logged out**, everything shows a sample workspace you can play with. **Logged in**, your goals, savings and Circles are saved to the database; memories are still sample data, which lives in a shared React context and resets when the page is refreshed.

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

### Goals

Every goals route needs a login and only ever sees the logged-in user's own goals. Another user's goal returns `404`, exactly like one that doesn't exist.

| Method   | Path                                     | Description                                                                   |
| -------- | ---------------------------------------- | ----------------------------------------------------------------------------- |
| `GET`    | `/api/goals`                             | Your goals, oldest first                                                      |
| `GET`    | `/api/goals/:id`                         | One goal                                                                      |
| `POST`   | `/api/goals`                             | Create a goal (optionally with your own UUID `id`) with milestones and reward |
| `PUT`    | `/api/goals/:id`                         | Replace a goal's details, milestones and reward                               |
| `PATCH`  | `/api/goals/:id/milestones/:milestoneId` | Tick or untick a milestone. Body: `{ done: true }`                            |
| `DELETE` | `/api/goals/:id`                         | Delete a goal with its milestones and reward (`204`)                          |

A goal looks like this, in both requests and responses:

```json
{
  "id": "…",
  "title": "Save for a laptop",
  "description": "For my design course",
  "category": "Finance",
  "tone": "lavender",
  "deadline": "2027-05-01",
  "reward": "A new sketchbook",
  "milestones": [{ "id": "…", "title": "Save KES 20,000", "done": false, "date": "2027-05-01" }]
}
```

`category` is one of `Personal growth`, `Wellness`, `Finance`, `Adventure`, `Creativity`; `tone` is one of `sage`, `blush`, `lavender`, `honey`. On `PUT`, milestones with an existing `id` are updated, others are created, and any left out are deleted. A goal's reward unlocks automatically when all its milestones are done.

### Savings

One entry per day, in whole Kenyan shillings, for the logged-in user only. Days are the user's own calendar date (`YYYY-MM-DD`), sent by the browser because only it knows the user's timezone.

| Method   | Path                 | Description                                                                                 |
| -------- | -------------------- | ------------------------------------------------------------------------------------------- |
| `GET`    | `/api/savings`       | Every saved day, oldest first, plus `totals: { savedDays, amountSaved }`                    |
| `PUT`    | `/api/savings/:date` | Record or change that day's amount. Body: `{ amount }` (KES 1 – 1,000,000). Not future days |
| `DELETE` | `/api/savings/:date` | Undo a day. Safe to repeat                                                                  |

`PUT` and `DELETE` return the new `totals`, which are also kept on the user (`savedDays` and `amountSaved` in `/api/auth/me`).

### Circles and chat

You only ever see Circles you belong to; any other Circle returns `404`. Other members see only your name, initials and colour, never your email.

| Method | Path                                       | Description                                                               |
| ------ | ------------------------------------------ | ------------------------------------------------------------------------- |
| `GET`  | `/api/circles`                             | My Circles, with member count, shared goal ids and the latest message     |
| `POST` | `/api/circles`                             | Create a Circle. Body: `{ name, description? }`. Returns its `inviteCode` |
| `POST` | `/api/circles/join`                        | Join with `{ inviteCode }` (any case). Joining twice is fine              |
| `GET`  | `/api/circles/:id`                         | A Circle with `memberList` and `sharedGoals`                              |
| `GET`  | `/api/circles/:id/messages?before=<date>`  | The 50 newest messages (oldest first) and `hasMore`, paging backwards     |
| `POST` | `/api/circles/:id/messages`                | Send `{ content }`                                                        |
| `POST` | `/api/circles/:id/messages/:mid/reactions` | React, or take your reaction back                                         |
| `POST` | `/api/circles/:id/goals`                   | Share one of your own goals: `{ goalId }`. Posts it in the chat           |

**Live updates (Socket.IO, same port as the API).** Connect with `auth: { token }`, then emit `circle:join` with a Circle id (members only). The server sends `message:new`, `message:reactions`, `member:joined` and `typing`; emit `typing` with `{ circleId }` while writing. In development the frontend reaches it through the `/socket.io` proxy in `vite.config.ts`.

## Project structure

```
prisma/
  schema.prisma          Database schema (users, goals, milestones, savings, Circles, messages, notifications)
  migrations/            SQL migrations applied by Prisma
server/
  index.ts               Express app: middleware, routes, error handling
  db.ts                  Shared Prisma client
  routes/                health.ts, auth.ts (register, login, me), goals.ts, savings.ts, circles.ts
  realtime.ts            Live chat over Socket.IO (rooms per Circle, typing, broadcasts)
  lib/                   Validation and response shapes: goals.ts, savings.ts, circles.ts, dates.ts
  middleware/            auth.ts (requireAuth), errorHandler.ts
  utils/jwt.ts           Sign and verify login tokens
src/
  routes/                One file per page (TanStack file-based routing)
  features/little-wins/
    data.ts              Types, sample data, progress and KES savings helpers
    store.tsx            Shared React context for the app's data
    goal-sync.ts         Loads and saves a logged-in user's goals (sample goals when logged out)
    savings-sync.ts      Loads and saves a logged-in user's daily savings (sample challenge when logged out)
    circle-sync.ts       Circles and live chat for a logged-in user (sample Circles when logged out)
    api.ts               HTTP client for the backend (errors, goals, savings and Circles APIs)
    auth.tsx             Session (login state) provider
    components.tsx       Shared UI: app shell, account menu, cards, photos
    dashboard.tsx        Overview page
    goal-pages.tsx       Goals list and goal detail
    circle-pages.tsx     Circles list and Circle chat
    linked-pages.tsx     Savings and welcome pages
    memory-pages.tsx     Memories page and photo upload
    auth-pages.tsx       Login and signup pages
    *.test.ts(x)         Tests live next to the code they cover (backend tests too, in server/)
```

`src/routeTree.gen.ts` is generated automatically by the router. Don't edit it by hand.

## Good to know

- **Sample photos only show on Lovable.** The two sample memory photos and the welcome page photo are hosted by Lovable, so they don't load when running locally. Memories show a "No photo yet" placeholder instead; use **Change photo** to add your own.
- **Uploaded photos aren't stored.** They stay in the open browser tab and are cleared on refresh.
- **Production:** see [Deploying](#deploying) below.

## Deploying

The frontend goes on **Vercel** and the backend on **Render**. Vercel can't keep the open connections the live chat needs, so the backend lives on Render, which can. Both deploy straight from the GitHub repository whenever `master` changes. Set up Render first, because Vercel needs its address.

### 1. Backend on Render

1. Sign in at [render.com](https://render.com) with GitHub, then choose **New → Blueprint** and pick this repository. Render reads `render.yaml`: a free web service in Frankfurt (closest to the Supabase database in Ireland) that installs, runs `prisma migrate deploy`, and starts the API.
2. Fill in the settings it asks for:
   - `DATABASE_URL` and `DIRECT_URL`: the same values as your local `.env`.
   - `CORS_ORIGIN`: put `https://example.com` for now; you'll set the real Vercel address in step 3.
   - `JWT_SECRET` is generated for you.
3. Deploy. When it's live, open `https://<your-service>.onrender.com/api/health`. It should say `"database":"connected"`.

### 2. Frontend on Vercel

1. Sign in at [vercel.com](https://vercel.com) with GitHub, then choose **Add New → Project** and import this repository. Leave the framework setting as detected; `vercel.json` sets the install and build commands.
2. Under **Environment Variables**, add `VITE_API_URL` = your Render address, e.g. `https://little-wins-api.onrender.com`.
3. Deploy, and note the address Vercel gives you, e.g. `https://little-wins.vercel.app`.

The build targets Vercel automatically; Lovable's own builds still target Cloudflare.

### 3. Connect them

Back in Render, set `CORS_ORIGIN` to your Vercel address (several addresses can be comma-separated, e.g. a custom domain too) and save. Render redeploys. Then open the Vercel site and sign up.

### Good to know when deployed

- **Render's free plan sleeps** after about 15 minutes without visitors. The next visit takes up to a minute to wake it, and the app shows "We couldn't reach the Little Wins server" until then. A paid plan stays awake.
- **Vercel preview deployments** (for other branches) get their own addresses, which aren't in `CORS_ORIGIN`, so they can't reach the API unless you add them.
- **Local and production share one database** if you use the same `DATABASE_URL`, so accounts made locally also exist on the live site. Use a separate Supabase project for production to keep them apart.
- `VITE_API_URL` is built into the site, so after changing it, redeploy on Vercel.

## Lovable

This project is connected to [Lovable](https://lovable.dev). Commits pushed to the connected branch sync back into the Lovable editor, so keep the branch working and avoid rewriting history that's already pushed (no force-pushing or amending pushed commits).

## Built with

TanStack Start · React · TypeScript · Tailwind CSS · Express · Prisma · PostgreSQL (Supabase) · Vitest
