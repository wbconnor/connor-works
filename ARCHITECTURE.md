# connor.works — Workspace & Deployment Guide

This folder is the workspace for everything served at **https://connor.works**. The site is split across several repos. Each repo is its own Next.js app and its own Railway service, and together they appear to visitors as a single website on a single domain.

The **main site launches first** and owns the domain from day one. Child apps such as Meridian Underground are added behind it later. All apps share **one Postgres instance**, and each app gets its own database inside it.

This document covers:

1. [How the pieces fit together](#1-how-the-pieces-fit-together)
2. [Zone registry (who owns which URLs)](#2-zone-registry)
3. [Railway project layout](#3-railway-project-layout)
4. [The shared Postgres instance](#4-the-shared-postgres-instance)
5. [Deploying the main site](#5-deploying-the-main-site)
6. [Domain & DNS](#6-domain--dns)
7. [Deploying a child app (e.g. Meridian Underground)](#7-deploying-a-child-app)
8. [Rollout plan](#8-rollout-plan)
9. [Rules every repo must follow](#9-rules-every-repo-must-follow)
10. [Adding a new child app](#10-adding-a-new-child-app)
11. [Local development](#11-local-development)
12. [Admin notifications (email)](#12-admin-notifications-email)
13. [Troubleshooting](#13-troubleshooting)

---

## 1. How the pieces fit together

We use **Next.js Multi-Zones**. A "zone" is a separate Next.js app that owns a fixed set of URL path prefixes. The **main site** holds the `connor.works` domain and serves everything that isn't claimed by a child app (`/`, `/about`, and so on). For the prefixes a child app claims, the main site **proxies** the request to that app using `rewrites()`.

```
Browser ── https://connor.works/movie-night/2026-10-03/david-myers
   │
   ▼
Cloudflare DNS (connor.works → Railway)
   │
   ▼
Railway project "connor-works"
 ├─ main-site  ← has the connor.works custom domain
 │    owns: /, /about, /robots.txt, /sitemap.xml, ...
 │    rewrites() over the private network ─┐
 │                                          ▼
 ├─ meridian-underground  (meridian-underground.railway.internal:3000)
 │    owns: /meridian-underground, /movie-night, /movie-collection, /mu-static
 │
 ├─ westerville-startup-guild  (westerville-startup-guild.railway.internal:3000)
 │    owns: /startup-guild, /wsg-static
 │
 ├─ (future child apps…)
 │
 └─ Postgres  (one instance, shared)
      ├─ database: main_site              ← only if the main site needs one
      ├─ database: meridian_underground
      ├─ database: westerville_startup_guild
      └─ database: <future app>

Images: img.connor.works → Cloudflare R2 (separate from Railway)
```

Key points:

- **Only the main site has a public custom domain.** Child apps are reached over Railway's **private network** (`*.railway.internal`), so they don't need a public domain.
- The browser only ever talks to `connor.works`. It can't tell that several apps are involved.
- Each child app's JS/CSS is served under its own **asset prefix** (e.g. `/mu-static/_next/...`), so it doesn't collide with the main site's `/_next/...` files.
- Moving between apps is a **full page load**. Within an app, navigation stays client-side as usual.
- Because the main site owns the domain from the start, **you never have to move the domain**. Adding a child app just means deploying it and adding rewrites to the main site.

---

## 2. Zone registry

The **source of truth** for URL ownership is the registry in the shared config package (`src/zones.mjs` in [`@connor-works/config`](#21-shared-config-package-connor-worksconfig)). The main site's rewrites, every app's lint rules and every app's route check read from it, and `validateZones()` rejects two apps claiming the same prefix. The table below is a readable summary; keep it in sync with `zones.mjs`.

| Repo | Railway service | Owns path prefixes | Asset prefix | Cookie prefix | Database | Status |
|---|---|---|---|---|---|---|
| [`wbconnor/connor-works`](https://github.com/wbconnor/connor-works) (workspace root) | `main-site` | `/` and anything not listed below; `/robots.txt`, `/sitemap.xml`, `/favicon.ico` | *(none; uses `/_next`)* | `cw_` | `main_site` *(only if needed)* | Launching first |
| [`wbconnor/meridian-underground`](https://github.com/wbconnor/meridian-underground) | `meridian-underground` | `/meridian-underground`, `/movie-night`, `/movie-collection` | `/mu-static` | `mu_` | `meridian_underground` | In development |
| [`wbconnor/westerville-startup-guild`](https://github.com/wbconnor/westerville-startup-guild) | `westerville-startup-guild` | `/startup-guild` | `/wsg-static` | `wsg_` | `westerville_startup_guild` | In development |

Local layout:

```
connor-works/                                  ← git repo: wbconnor/connor-works (the main site)
├── .gitignore                                 ← lists every child app folder
├── ARCHITECTURE.md                            ← this file (cross-repo architecture)
├── DEPLOY.md                                  ← step-by-step deploy and maintenance instructions
├── DESIGN.md                                  ← main site design doc (home page, cards, /api/notify)
├── AGENTS.md, CLAUDE.md                       ← instructions for AI agents
├── app/, package.json, next.config.ts, ...    ← main site Next.js app
├── docker-compose.yml                         ← local Postgres for all apps (§11)
├── docker/postgres-init/01-databases.sql      ← local roles + databases (§11)
├── .claude/skills/new-child-app/              ← Claude Code skill: adds a child app end to end (§10)
├── connor-works-config/                       ← separate git repo: wbconnor/connor-works-config, ignored here (§2.1)
├── meridian-underground/                      ← separate git repo: wbconnor/meridian-underground, ignored here
│   ├── DESIGN.md                              ← Meridian Underground design doc
│   └── AGENTS.md, CLAUDE.md
└── westerville-startup-guild/                 ← separate git repo: wbconnor/westerville-startup-guild, ignored here
    ├── DESIGN-v1.md, DESIGN.md                ← Westerville Startup Guild v1 spec and full vision
    └── AGENTS.md, CLAUDE.md
```

The root repo is the **main site**. It also holds the documents and tooling that span every app: this file and the shared local Postgres setup. Each child app is its own repo, cloned inside this folder and listed in the root `.gitignore` so its files aren't committed twice. App-specific design docs live in each app's repo (e.g. `meridian-underground/DESIGN.md`). Because child apps sit inside the main site's folder, the main site's tooling must be told to ignore them (§5.5).

### 2.1 Shared config package (`@connor-works/config`)

A small public repo, [`wbconnor/connor-works-config`](https://github.com/wbconnor/connor-works-config), that **every app installs**, including the main site. It contains:

| Import | What it provides |
|---|---|
| `@connor-works/config` | The zone registry (`zones`), `getZone()`, `ownerOf(path)`, `validateZones()`, `workspaceFolders` |
| `@connor-works/config/next` | `zoneRewrites()` for the main site's `next.config.ts`; `childNextConfig(app, __dirname)` for child apps |
| `@connor-works/config/eslint` | `connorWorks({ app })`: `eslint-config-next` plus the custom rules `no-request-host`, `cookie-prefix` and `no-cross-zone-link` |
| `@connor-works/config/routes` | `findRouteViolations({ app, appDir })`, used in each app's route-prefix test |

- **Installing:** apps install it from GitHub by tag, as a regular dependency, since `next.config.ts` imports it at runtime:
  ```bash
  pnpm add "github:wbconnor/connor-works-config#v0.1.0"
  ```
- **Pinned tags:** each app pins a tag, so a change reaches an app only when you bump its tag.
- **New child app:** add it to `zones.mjs`, release a new tag, and bump the tag in the main site (for the rewrites) plus any app that links to the new one.
- **Everything is public**, so Railway and CI need no tokens. Never put secrets in it.
- **Locally**, it's cloned at `connor-works/connor-works-config/` and ignored by the root repo, like the child apps.

See the package's `README.md` for usage and the release steps.

---

## 3. Railway project layout

Use **one Railway project** named `connor-works` and put every service in it. Services in the same project and environment share a private network. That network is what lets the main site proxy to the child apps and lets every app reach Postgres.

| Service | Source | Public domain? | Notes |
|---|---|---|---|
| `main-site` | GitHub `wbconnor/connor-works` | **Yes**: `connor.works` only (Cloudflare redirects `www`, §6) | The router. Deploy first. |
| `Postgres` | Railway Postgres template | No | One instance, with a separate database per app (§4) |
| `meridian-underground` | GitHub `wbconnor/meridian-underground` | Optional `*.up.railway.app` domain for testing only | Child app |

Notes:

- **Name services exactly as in the registry.** The private hostname comes from the service name (`meridian-underground.railway.internal`), and `${{...}}` variable references use it too.
- Every service auto-deploys when its GitHub repo's `main` branch changes. Separate repos deploy independently: a push to one repo never redeploys another app. The only exception is that changing the main site's rewrites requires redeploying the main site.
- **Environments:** start with just `production`. You can enable PR environments later.

---

## 4. The shared Postgres instance

One Railway Postgres service hosts a **separate database for each app**. You pay for and manage one instance. Each app still keeps its own tables and its own Prisma migrations, so the apps never step on each other.

### 4.1 Create a database (and login) for each app

Railway's Postgres template starts with a single database named `railway`. You'll add one database per app, each with its own login role. The role limits an app to its own database.

Connect with the Railway CLI:

```bash
railway link            # select the connor-works project
railway connect Postgres
```

Then, in `psql`:

```sql
-- one block per app
CREATE ROLE meridian_underground LOGIN PASSWORD '<generate a long random password>';
CREATE DATABASE meridian_underground OWNER meridian_underground;
REVOKE CONNECT ON DATABASE meridian_underground FROM PUBLIC;

-- later, only if the main site needs a database:
-- CREATE ROLE main_site LOGIN PASSWORD '...';
-- CREATE DATABASE main_site OWNER main_site;
-- REVOKE CONNECT ON DATABASE main_site FROM PUBLIC;
```

Because each role owns its database, Prisma migrations run as that role and can create tables without extra grants.

### 4.2 Point each app at its database

On the `meridian-underground` service, add these variables:

| Variable | Value |
|---|---|
| `MU_DB_PASSWORD` | the password you set for the role above |
| `DATABASE_URL` | `postgresql://meridian_underground:${{MU_DB_PASSWORD}}@${{Postgres.RAILWAY_PRIVATE_DOMAIN}}:5432/meridian_underground?connection_limit=5` |

`${{Postgres.RAILWAY_PRIVATE_DOMAIN}}` keeps the connection on the private network. `${{MU_DB_PASSWORD}}` references a variable on the same service.

### 4.3 Trade-offs of sharing one instance

- **Shared resources:** a heavy query or runaway connection pool in one app slows down the others. At this site's scale, that's unlikely to matter.
- **Shared backups:** a restore brings back the whole instance, not just one app's data. To roll back a single app, use `pg_dump --dbname=meridian_underground` backups taken before risky migrations.
- **Connection limits:** the instance has one connection cap for all apps. Keep each app's Prisma pool small, e.g. `?connection_limit=5` on the `DATABASE_URL`.
- **No cross-database joins.** If one app needs another app's data, call that app's API (e.g. `/movie-collection/api/movies`). Don't connect to another app's database.
- **Splitting later is easy:** to move an app to its own instance, `pg_dump` its database, restore it elsewhere, and change its `DATABASE_URL`.

---

## 5. Deploying the main site

### 5.1 Service settings in the Railway dashboard

Railway's Config as Code (`railway.json`/`railway.toml`) is deprecated: services created after 2026-08-28 can't use it, and it stops being read on 2026-12-01. Its replacement, Infrastructure as Code (`.railway/railway.ts`), isn't used here yet. Service settings live in the Railway dashboard instead (DEPLOY.md Part 1.2).

**`main-site` → Settings:**

| Setting | Value |
|---|---|
| Builder | Railpack |
| Build command | `pnpm build` |
| Start command | `pnpm start` |
| Healthcheck path | `/api/health` |
| Healthcheck timeout | `120` |
| Restart policy | On failure |
| Private networking | `main-site.railway.internal` |

If the main site uses a database, set the **Pre-deploy command** to `pnpm prisma migrate deploy`.

`package.json`:

```json
"scripts": {
  "build": "next build",
  "start": "next start -H ::"
}
```

`-H ::` makes Next listen on all interfaces, including IPv6, which Railway's private network uses. `next start` reads `$PORT` automatically.

### 5.2 Rewrites, written so the site deploys before any child app exists

The rewrites are generated from the registry (§2.1). A child app's rewrites are added only when its `urlEnv` variable (e.g. `MERIDIAN_UNDERGROUND_URL`) is set, so the main site can launch on its own, and you turn on a child app just by adding one variable.

```ts
// connor-works/next.config.ts (main site, repo root)
import type { NextConfig } from 'next';
import { zoneRewrites } from '@connor-works/config/next';

const nextConfig: NextConfig = {
  // For each child app whose *_URL is set: `${prefix}/:path*` → `${url}${prefix}/:path*`
  // for every prefix plus its asset prefix. (`:path*` also matches the bare prefix.)
  async rewrites() {
    return zoneRewrites();
  },
};

export default nextConfig;
```

- **Don't create pages in the main site under a child app's prefixes.** Next.js checks its own pages before rewrites, so a main-site page there would hide the child app's page at that URL.
- `rewrites()` is evaluated **at build time**, so a changed `*_URL` variable only takes effect after the main site redeploys. Railway redeploys automatically when a variable changes.
- The private network isn't available **during the build step**. Don't fetch from child apps at build time.

### 5.3 Things the main site owns for everyone

Only one app can answer `/robots.txt`, `/sitemap.xml`, `/favicon.ico`, and unknown-path 404s, so the main site owns them for all apps:

- **`robots.txt`** includes every child app's rules. For Meridian Underground:
  ```
  User-agent: *
  Disallow: /movie-night/
  Disallow: /meridian-underground/admin/
  ```
- **`sitemap.xml`** lists public pages from every app, or links to per-app sitemaps (e.g. `/meridian-underground/sitemap.xml`, served by the child app through the rewrite).
- **Middleware:** if the main site uses `middleware.ts`, scope its `matcher` so it doesn't run on child app prefixes.
- **Navigation:** links from the main site into a child app use plain `<a href>`, not `next/link`.

### 5.4 First-time setup

1. **New Project** `connor-works` **→ Deploy from GitHub repo →** `wbconnor/connor-works`. Rename the service to `main-site`.
2. **+ New → Database → PostgreSQL**. Leave the name as `Postgres`. You can add it now, or wait until the first app needs a database.
3. Set `SITE_URL=https://connor.works` and `PORT=3000` on `main-site`. The port is pinned so child apps can call `/api/notify` (§12.3).
4. **Settings → Networking → Generate Domain** to get a `*.up.railway.app` URL. Check that the site and `/api/health` work there.
5. Attach `connor.works` (§6).

### 5.5 Keeping nested child apps out of the main site's tooling

Child app folders sit inside the main site's folder locally, but they're git-ignored, so Railway never sees them. Local tools that scan the folder tree will still find them unless told not to:

- **`.gitignore`:** list every nested repo folder (`connor-works-config/`, `meridian-underground/`), along with the usual `node_modules/`, `.next/` and `.env*`.
- **`tsconfig.json`:** add each nested repo folder to `exclude` (e.g. `"exclude": ["node_modules", "connor-works-config", "meridian-underground"]`). Otherwise the main site type-checks their code.
- **ESLint:** `connorWorks({ app: 'main-site' })` ignores every folder in the registry's `workspaceFolders` automatically.
- **Prettier / Vitest / Playwright:** add the nested repo folders to their ignore patterns or test roots.
- **Tailwind v4** skips git-ignored files automatically. With an explicit `@source` or `content` config, keep it pointed at the main site's own folders.
- **The root `pnpm-workspace.yaml` holds settings only.** The apps are separate projects, not a pnpm workspace: never add a `packages` list. Each has its own `package.json`, lockfile and `node_modules`. The file exists because pnpm 11+ reads settings such as `allowBuilds` only from `pnpm-workspace.yaml`, and installs fail without them. A child app's own `pnpm-workspace.yaml` (which `create-next-app` generates) stops pnpm from looking further up, so the root file doesn't affect it.
- **Pin the Next.js root in each child app:** `childNextConfig(app, __dirname)` sets `outputFileTracingRoot` and `turbopack.root` (§7.2). When Next.js finds the main site's lockfile in a parent folder, it may otherwise treat `connor-works/` as the project root. On Railway the child app is cloned alone, so this only matters locally, but it's harmless there.

---

## 6. Domain & DNS

The domain goes on the **`main-site` service only**, once, and stays there. It's registered at **Namecheap**, with its nameservers pointed at **Cloudflare**, which runs DNS (needed for apex CNAME flattening and the R2 custom domain). `DEPLOY.md` §1.6–1.7 has the step-by-step version.

1. In Railway, go to **`main-site` → Settings → Networking → Custom Domain** and add `connor.works` only.
2. Railway shows a **CNAME target** and a **TXT verification record**. Add them in Cloudflare DNS:
   | Type | Name | Target |
   |---|---|---|
   | CNAME | `@` | `<target from Railway>` (Cloudflare flattens a CNAME at the apex automatically) |
   | TXT | *(as shown by Railway)* | *(as shown by Railway)* |
3. The canonical host is `https://connor.works`. **`www` never reaches Railway:** a proxied placeholder record (`AAAA www → 100::`) plus a Cloudflare Redirect Rule sends it to the apex with a 301. This keeps `main-site` within Railway's custom domain limits (Trial: 1 in total, Hobby: 2 per service) and needs no redirect code in the main site.
4. The apex can be proxied (orange cloud) or DNS only. If anything is proxied, set **SSL/TLS mode to "Full (strict)"**. "Flexible" causes redirect loops.
5. `img.connor.works` is set up separately as an **R2 custom domain** in Cloudflare. It doesn't involve Railway. A custom domain maps to one bucket and R2 tokens are scoped per bucket, so once a second app needs images, give it its own bucket and subdomain (`DEPLOY.md` §1.8).

---

## 7. Deploying a child app

Using Meridian Underground as the example.

### 7.1 Service settings in the Railway dashboard

As for the main site (§5.1), these are set in the dashboard, not in a config file. **`meridian-underground` → Settings:**

| Setting | Value |
|---|---|
| Builder | Railpack |
| Build command | `pnpm build` |
| Start command | `pnpm start` |
| Pre-deploy command | `pnpm prisma migrate deploy` (only once the app has migrations) |
| Healthcheck path | `/meridian-underground/api/health` (the registry's `healthPath`) |
| Healthcheck timeout | `120` |
| Restart policy | On failure |

`package.json`:

```json
"scripts": {
  "build": "prisma generate && next build",
  "start": "next start -H ::"
}
```

### 7.2 `next.config.ts` for a child app

```ts
import type { NextConfig } from 'next';
import { childNextConfig } from '@connor-works/config/next';

const base = childNextConfig('meridian-underground', __dirname);

const nextConfig: NextConfig = {
  ...base,
  // App-specific settings. Merge nested objects (e.g. `experimental`) with `base` instead of replacing them.
};

export default nextConfig;
```

`childNextConfig` reads the app's registry entry and sets the following:

- `assetPrefix` (production only)
- `images.unoptimized`
- `serverActions.allowedOrigins` (from `ALLOWED_ORIGINS`)
- the pinned project root (`outputFileTracingRoot`, `turbopack.root`; see §5.5)

- **No `/` redirect.** The main site owns `/`.
- `assetPrefix` moves build assets to `/mu-static/_next/...` so the main site can forward that one prefix. Check this once in the browser's Network tab: the `.js` files should load from `/mu-static/_next/`.
- `serverActions.allowedOrigins` is required because, behind the proxy, the browser's `Origin` (`connor.works`) doesn't match the host the child app sees. Without it, every Server Action (RSVP, votes, seats) fails.
- `images.unoptimized` avoids `/_next/image` requests, which would be sent to the main site's image optimizer instead of the child app's.

### 7.3 Railway setup

1. **+ New → GitHub repo →** `wbconnor/meridian-underground`. Rename the service to `meridian-underground`.
2. Create its database and role on the shared instance (§4.1).
3. Set its variables:
   | Variable | Value |
   |---|---|
   | `PORT` | `3000`. Pin it so the main site knows which port to call. |
   | `MU_DB_PASSWORD`, `DATABASE_URL` | see §4.2 |
   | `SITE_URL` | `https://connor.works` |
   | `ALLOWED_ORIGINS` | `connor.works` (add the main site's `*.up.railway.app` host while testing, if needed) |
   | `SESSION_SECRET`, `TMDB_API_READ_TOKEN`, `R2_*`, `THEATER_TIMEZONE` | see `meridian-underground/DESIGN.md` §12.2 |
4. Optionally generate a `*.up.railway.app` domain for testing the app directly. It's harmless to keep, because all links and OG URLs are built from `SITE_URL`.
5. Deploy, and check that the health check passes.

### 7.4 Connect it to the main site

On the **`main-site`** service, add:

| Variable | Value |
|---|---|
| `MERIDIAN_UNDERGROUND_URL` | `http://${{meridian-underground.RAILWAY_PRIVATE_DOMAIN}}:${{meridian-underground.PORT}}` |

Use **`http://`**: private-network traffic stays inside Railway and has no TLS. The main site redeploys, and the rewrites from §5.2 turn on.

---

## 8. Rollout plan

**Stage 1: launch the main site**
- Deploy `main-site` (§5), attach `connor.works` (§6), and add the `Postgres` service.
- The home page shows its empty state ("Projects are on the way") until a child app's card becomes visible (`DESIGN.md` §5.2, §6.3). Don't create routes under `/meridian-underground` in the main site, because they would hide the child app's pages later (§5.2).

**Stage 2: build Meridian Underground**
- Develop locally (§11), and optionally deploy it to Railway without connecting it to the main site (skip §7.4). You can test it at its `*.up.railway.app` URL.

**Stage 3: go live behind the main site**
- Set `MERIDIAN_UNDERGROUND_URL` on `main-site` (§7.4).
- Add Meridian Underground's rules to `robots.txt`. Its home page card (added by the `new-child-app` skill) and its sitemap entry appear automatically with this build, because both depend on `MERIDIAN_UNDERGROUND_URL` being set (`DESIGN.md` §5.2, §9.2).
- Smoke-test on `https://connor.works`: `/meridian-underground`, an invitation link, an RSVP submit (a Server Action), admin login, and gallery images.

**Rollback:** delete `MERIDIAN_UNDERGROUND_URL` from `main-site`. The rewrites disappear on the next deploy and the main site keeps running.

---

## 9. Rules every repo must follow

1. **Stay inside your prefixes.** Child apps only create routes under their prefixes in the [registry](#2-zone-registry). The main site never creates routes under a child app's prefixes.
2. **Child apps set a unique `assetPrefix`** in production (e.g. `/mu-static`), and the main site forwards it.
3. **Build absolute URLs from `SITE_URL`**, never from the request's `Host` header, which may be an internal Railway hostname behind the proxy.
4. **Links to another app use `<a href>`**, not `next/link`.
5. **Prefix cookie names** (`mu_session`, `cw_...`). All apps share one domain, so a cookie with `Path=/` from one app is sent to every app. Unprefixed names like `session` would collide.
6. **Set `serverActions.allowedOrigins`** to include `connor.works` in child apps that use Server Actions.
7. **Don't rely on `/_next/image`** in child apps. Use `images.unoptimized: true` or a custom loader.
8. **One database per app on the shared instance**, each with its own role (§4). Never connect to another app's database.
9. **Health check under your own prefix** (e.g. `/meridian-underground/api/health`), set in the service's Railway settings (§7.1).
10. **Bind to `::`** (`next start -H ::`) so the private network can reach the app.

Rules 1–7 are set up or enforced by `@connor-works/config` (§2.1):
- The `connorWorks()` ESLint config catches request-host reads, unprefixed cookie names, and `next/link` into another app.
- `findRouteViolations()` catches routes outside the app's prefixes.
- `childNextConfig()` sets the asset prefix, allowed origins, and image settings.
- The database role limits each app to its own database.

---

## 10. Adding a new child app

Use the **`new-child-app` Claude Code skill** in this repo (`.claude/skills/new-child-app/`). Start Claude in `connor-works/` and ask it to add a child app, or run `/new-child-app`. The skill is the source of truth for the procedure. It checks the new app's names and prefixes for collisions, and prepares everything locally. It asks before pushing anything, and ends with a checklist of the steps only you can do.

In summary, it:

1. **Collects** the app's prefixes, asset prefix, cookie prefix and database name, and checks them against `zones.mjs`.
2. **Updates the config package:** adds the app to `zones.mjs` and bumps the version.
3. **Scaffolds the child app** in `connor-works/<folder>/` from templates:
   - installs `@connor-works/config`, and sets up `next.config.ts` and `eslint.config.mjs`
   - adds the route-prefix test, a health route and CI
   - adds `AGENTS.md`/`CLAUDE.md` and `.claude/settings.json`
4. **Updates the main site:** `.gitignore`, `tsconfig.json` `exclude`, the config package tag, `robots.txt`, and the home page card in `app/projects.ts` (`DESIGN.md` §5).
5. **Updates the docs:** this file's registry table (§2) and the root `AGENTS.md`.
6. **Sets up the local database:** adds the app's role and database to `docker/postgres-init/01-databases.sql`, and creates them in the running container.
7. **Hands off the manual steps:**
   - create the GitHub repo and push, then push the package tag
   - create the Railway service and enter its settings (§7.1) and variables
   - run the production SQL (§4.1)
   - set `<APP>_URL` on `main-site`
   - smoke-test through `connor.works`
   - add the home page card later, if the main site had no home page yet

---

## 11. Local development

**One app at a time (most of the time):** run it on its own and browse it directly. Child apps don't turn on `assetPrefix` in development, so they work without the main site.

```bash
cd meridian-underground
pnpm dev            # http://localhost:3000/meridian-underground
```

**Local database (Docker):** run one Postgres container for all apps, set up like production: one server, one database and one login per app. The apps themselves run directly on your Mac with `pnpm dev`. Only Postgres runs in Docker.

Put these two files in the workspace root, next to `ARCHITECTURE.md`. The database is shared by every app, so they're committed to the connor-works repo rather than to any app repo:

```yaml
# connor-works/docker-compose.yml
services:
  postgres:
    image: postgres:18        # match the major version of Railway's Postgres service
    restart: unless-stopped
    ports:
      - "5432:5432"           # change to "5433:5432" if something else already uses 5432
    environment:
      POSTGRES_USER: postgres
      POSTGRES_PASSWORD: postgres
    volumes:
      - pgdata:/var/lib/postgresql    # postgres:18+ path; 17 and older used /var/lib/postgresql/data
      - ./docker/postgres-init:/docker-entrypoint-initdb.d:ro
    healthcheck:
      test: ["CMD-SHELL", "pg_isready -U postgres"]
      interval: 5s
      retries: 10

volumes:
  pgdata:
```

```sql
-- connor-works/docker/postgres-init/01-databases.sql
-- Runs only when the container starts with an empty data volume.
-- One role + database per app, matching production (§4.1).
-- CREATEDB is for local dev only: `prisma migrate dev` needs it to create its shadow database.
CREATE ROLE meridian_underground LOGIN PASSWORD 'dev' CREATEDB;
CREATE DATABASE meridian_underground OWNER meridian_underground;

-- only if the main site gets a database (its registry entry has `database: null` for now):
-- CREATE ROLE main_site LOGIN PASSWORD 'dev' CREATEDB;
-- CREATE DATABASE main_site OWNER main_site;
```

Each app's `.env` (not committed):

```bash
# meridian-underground/.env
DATABASE_URL=postgresql://meridian_underground:dev@localhost:5432/meridian_underground
```

Everyday commands (run from the workspace root):

```bash
docker compose up -d                         # start Postgres in the background
docker compose ps                            # check it's healthy
docker compose exec postgres psql -U postgres   # open psql as the superuser
docker compose stop                          # stop it; data is kept
docker compose down -v                       # delete everything, including data (init script reruns on next start)
```

Then, in each app: `pnpm prisma migrate dev` to apply migrations, and `pnpm prisma db seed` (or `pnpm tsx scripts/seed.ts`) for sample data.

Notes:

- **Adding an app:** add its `CREATE ROLE`/`CREATE DATABASE` lines to `01-databases.sql`. The init script only runs on an empty volume, so for an existing setup either run the same SQL by hand in `psql` or reset with `docker compose down -v`.
- **Upgrading Postgres major versions** (e.g. 18 → 19) needs a fresh volume: `pg_dump` anything you want to keep, then `docker compose down -v`. Check the new image's release notes for data path changes (18 moved it to `/var/lib/postgresql`) and update the volume mount to match.
- **Stop Postgres.app or Homebrew Postgres** if either is running, or change the host port. Otherwise the apps may connect to the wrong server.

**Trying unreleased config package changes:** point an app at the local copy temporarily, then switch back to a tag before committing:

```bash
cd meridian-underground
pnpm add ../connor-works-config                               # use the local package
pnpm add "github:wbconnor/connor-works-config#v0.2.0"         # back to a released tag
```

**Testing the full setup locally:**

```bash
# terminal 1: child app, built in production mode so assetPrefix is active
cd meridian-underground && pnpm build && PORT=3001 ALLOWED_ORIGINS=localhost:3000 pnpm start

# terminal 2: main site pointing at the child app
MERIDIAN_UNDERGROUND_URL=http://localhost:3001 pnpm dev   # from the workspace root
# browse http://localhost:3000/meridian-underground
```

---

## 12. Admin notifications (email)

Child apps sometimes need to alert the site admin (e.g. "new RSVP", "seed job failed"). Rather than each app integrating its own email provider, the **main site owns one notification endpoint**, `/api/notify`, and every app calls it over the private network. This is the same "go through the owning app's API" pattern as rule 6 in §9. Browser push isn't used for this: it would need a per-admin, per-browser permission grant and doesn't gain much over email at this site's scale.

### 12.1 Email provider

The main site integrates a single transactional email provider (default: [Resend](https://resend.com), which has a simple API and a free tier that comfortably covers admin-only volume). Variables on `main-site`:

| Variable | Value |
|---|---|
| `RESEND_API_KEY` | API key from the provider |
| `NOTIFY_EMAIL_FROM` | e.g. `notify@connor.works` (needs a verified sending domain with the provider) |
| `NOTIFY_EMAIL_TO` | admin inbox(es) to receive notifications, comma-separated |
| `NOTIFY_API_KEY` | shared secret child apps present when calling `/api/notify` (generate a long random value) |

Keep the provider call behind a small `sendNotification()` function in the main site so swapping providers later only touches one file.

### 12.2 `/api/notify` endpoint (main site)

- `POST /api/notify` only. Body: `{ "app": "meridian-underground", "subject": "...", "text": "..." }` — plain text, no templating.
- **The endpoint is publicly reachable.** Child apps call it over the private network, but the main site holds the public `connor.works` domain, so `https://connor.works/api/notify` can also be reached from the internet. The bearer key and a rate limit are what protect it (`DESIGN.md` §8).
- Auth: `Authorization: Bearer <NOTIFY_API_KEY>` header, checked against the main site's `NOTIFY_API_KEY` before the body is read, using a timing-safe comparison. One shared secret is enough at this scale; move to a key per app later if needed.
- The handler prefixes the subject with `[app]`, sends via `sendNotification()` to `NOTIFY_EMAIL_TO`, and returns `202` once accepted. Cap `text` length (e.g. 4 KB) so a buggy child app can't flood the admin inbox.
- Errors: `400` on a missing or oversized field, `401` on a bad or missing key, `405` for methods other than `POST`, `429` when rate-limited, and `503` when the email variables aren't configured.
- Log failures server-side; don't retry. This is a low-volume, non-critical path, not a delivery-guaranteed queue.

### 12.3 Calling it from a child app

Pin the main site's port, the same way child apps already pin theirs (§7.3), so other services can reach it predictably over the private network:

| Variable (on `main-site`) | Value |
|---|---|
| `PORT` | `3000` |

Then, on each child app's service:

| Variable | Value |
|---|---|
| `MAIN_SITE_URL` | `http://${{main-site.RAILWAY_PRIVATE_DOMAIN}}:${{main-site.PORT}}` |
| `NOTIFY_API_KEY` | same value as `main-site`'s `NOTIFY_API_KEY` |

```ts
// shared helper in the child app, e.g. lib/notify.ts
export async function notifyAdmin(subject: string, text: string) {
  try {
    await fetch(`${process.env.MAIN_SITE_URL}/api/notify`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${process.env.NOTIFY_API_KEY}`,
      },
      body: JSON.stringify({ app: 'meridian-underground', subject, text }),
      signal: AbortSignal.timeout(3000),
    });
  } catch (err) {
    console.error('notifyAdmin failed', err); // never throw: a notification failure must not break the caller's request
  }
}
```

- **Never await this on the critical path in a way that fails the user's request.** An RSVP or vote must still succeed even if the notification call times out or the main site is down.
- Always call it server-side over the private network (`MAIN_SITE_URL`), never from the browser. The key must never reach client code.

---

## 13. Troubleshooting

| Symptom | Likely cause / fix |
|---|---|
| Child app page loads through connor.works but has no styling and JS 404s | The asset prefix isn't forwarded. Check that the child app's `assetPrefix` in `zones.mjs` matches what it serves, that the main site uses `zoneRewrites()` with the current package tag, and that the child app uses `childNextConfig()`. |
| A child app URL shows the main site's 404 page | The main site has no rewrite for it. Check that the `*_URL` variable is set on `main-site` and that the main site redeployed after it was set. |
| A child app URL shows a main-site page | The main site has a page under that prefix. Remove it (§5.2). |
| RSVP/vote buttons fail with "Invalid Server Actions request" | `ALLOWED_ORIGINS` on the child app doesn't include the host you're browsing (`connor.works`, a Railway test domain, or `localhost:3000`). |
| Main site returns 502/500 for child app paths | The private URL is wrong: use `http://` (not https), make sure the port matches the child app's `PORT`, and make sure the app binds to `::`. Also check that the child app's deploy is healthy. |
| Invitation links or OG images point at `*.railway.internal` or `*.up.railway.app` | The code is using the request host. Build URLs from `SITE_URL`. |
| Logged out of one app when logging into another | Cookie name collision. Use per-app cookie prefixes. |
| Redirect loop after adding the domain | Cloudflare SSL mode is "Flexible". Switch it to "Full (strict)". |
| `SSL_ERROR_NO_CYPHER_OVERLAP` (Firefox) or `sslv3 alert handshake failure` (curl) on a proxied host | Cloudflare hasn't issued its edge certificate yet. It follows the zone going Active, usually within 15 minutes. Check **SSL/TLS → Edge Certificates**. |
| Cloudflare warns a Redirect Rule "may not apply" although the `www` record is orange | The zone is still pending, so nothing is proxied yet. Deploy the rule anyway; it works once the zone is Active. |
| Pre-deploy (`prisma migrate deploy`) fails with "permission denied" or "database does not exist" | The role or database wasn't created, or the role doesn't own the database (§4.1). Check the database name and password in `DATABASE_URL`. |
| "Too many connections" | The apps share one instance's connection limit. Add `?connection_limit=5` to each app's `DATABASE_URL`. |
| Admin isn't receiving emails | Check the child app's `NOTIFY_API_KEY` matches `main-site`'s; check `main-site` logs for a `401`/`400`/`429` from `/api/notify`, or a `503` (email variables missing on `main-site`); check `RESEND_API_KEY` and `NOTIFY_EMAIL_FROM`'s sending domain are valid with the provider; check spam. |
