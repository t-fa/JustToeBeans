# JustToeBeans
An image board strictly for cat toe beans. Made by Claude Code

## Getting started

Requires Node 24+ (`nvm use` picks up `.nvmrc`).

```bash
npm install
cp server/.env.example server/.env   # then set ADMIN_TOKEN in it
npm run db:seed  # optional: fill the local database with placeholder images
npm run dev      # starts API (port 3000) and client (http://localhost:5173) with hot reload
```

Other scripts (run from the repo root):

- `npm run build` – compile the server and build the client
- `npm start` – run the compiled server
- `npm run typecheck` – type-check both workspaces
- `npm run db:generate` – turn schema changes into a new SQL migration

## Database

Postgres, accessed through [Drizzle](https://orm.drizzle.team).

- **Development:** with no `DATABASE_URL` set, the server runs an embedded
  Postgres ([PGlite](https://pglite.dev)) stored in `server/.data/`. Nothing to
  install. Delete that folder to start fresh. Stop `npm run dev` before running
  `npm run db:seed`, since only one process can open the embedded database.
- **Production:** set `DATABASE_URL` to a Postgres connection string.

Migrations live in `server/drizzle/` and are applied automatically when the
server starts. After editing `server/src/db/schema.ts`, run
`npm run db:generate` and commit the new migration.

Tables: `images` (uploads, with a `pending` / `approved` / `rejected` review
status; only approved images are public), `likes` (one per account or per
anonymous browser), `comments`, `users`, and `visitors` (anonymous browsers).

## Deploying

Production runs on Fly.io with Neon Postgres and Cloudflare R2; merges to
`main` deploy automatically. First-time setup: [docs/DEPLOY.md](docs/DEPLOY.md).

## Configuration

| Variable | Where | Purpose |
| --- | --- | --- |
| `DATABASE_URL` | production | Postgres connection string. Unset in dev: embedded Postgres is used. |
| `COOKIE_SECRET` | production (required) | Signs the anonymous visitor cookie that limits likes to one per browser. Any long random string. Unset in dev: a random key per run (visitors reset on restart). |
| `ADMIN_TOKEN` | both | Password for `/admin` (at least 24 characters). Unset: admin is disabled. In dev, put it in `server/.env`. |
| `UPLOADS_DIR` | development | Where uploaded files are stored when R2 isn't configured. Default `server/.data/uploads`. |
| `R2_BUCKET`, `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` | production (required) | Cloudflare R2 bucket for uploads. |
| `IMAGES_BASE_URL` | production | Public address of the R2 bucket, e.g. `https://images.justtoebeans.com`. |
| `CANONICAL_HOST` | production | Redirect every other host name (e.g. `www.`) here. |
| `TRUST_PROXY` | optional | Proxy hops to trust for visitor IPs. Default 1 in production (Fly). |
| `PORT` | production | Port to listen on; set by most hosts. |
| `API_PORT` | development | API port, default 3000. |

## How it works

- **Likes:** double-tap/double-click a tile to like it; single tap opens the
  image at `/i/<id>`, where the heart button likes and unlikes. Anonymous
  browsers get a signed visitor cookie the first time they like or comment.
- **Comments:** shown immediately, up to 1,000 characters, at most 5 per
  minute per visitor. Admins can hide them (`comments.hidden`).

- **Uploads:** anyone can upload (header button). Files are checked by their
  contents (JPEG/PNG/WebP, at least 300 px, not animated, max 10 MB, 10 per hour
  per browser), then re-encoded with sharp to WebP: metadata including GPS is
  removed, rotation applied, max 2048 px plus a 600 px square thumbnail. Uploads
  start as `pending` and are invisible until approved.
- **Review queue:** `/admin` (password = `ADMIN_TOKEN`, kept for the browser
  tab only). Approve publishes immediately; reject deletes the files and keeps
  a record with the reason. Ten wrong passwords lock an IP out for 15 minutes.
- **Privacy:** `/privacy` explains what is stored. Set the contact address in
  `client/src/site.ts` before launch, and update the page whenever the site
  starts storing something new (uploads, accounts, analytics). Adding cookie-based
  analytics or ads would also need a consent banner.
- **Accessibility:** text and controls meet WCAG AA contrast (use
  `--accent-strong` for text, `--accent` only for decoration). In the image
  view, `L` likes/unlikes; like changes are announced to screen readers; focus
  returns to the tile when the view closes.

## Project layout

```
server/              Express + TypeScript API
  src/app.ts         app setup and routes
  src/index.ts       entry point (API_PORT in dev, PORT in production)
  src/actor.ts       anonymous visitor cookie
  src/admin.ts       admin password check
  src/uploads.ts     uploads and the review queue
  src/imageProcessing.ts  validation and re-encoding (sharp)
  src/storage.ts     file storage (local disk; R2 later)
  src/images.ts      image, like and comment queries
  src/db/schema.ts   database tables
  src/db/index.ts    database connection and migrations
  src/db/seed.ts     development seed data
  drizzle/           SQL migrations
  sample-images/     placeholder images until uploads exist
client/              React + Vite frontend
  src/App.tsx        front page; shared like/comment state
  src/ImageGrid.tsx  responsive image grid (ImageTile: tap / double-tap)
  src/ImageView.tsx  image overlay with likes and comments
  src/UploadDialog.tsx  upload form
  src/AdminPage.tsx  review queue
  src/api.ts         API calls
```
