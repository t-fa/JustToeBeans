# JustToeBeans
An image board strictly for cat toe beans. Made by Claude Code

## Getting started

Requires Node 24+ (`nvm use` picks up `.nvmrc`).

```bash
npm install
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

## Project layout

```
server/              Express + TypeScript API
  src/app.ts         app setup and routes
  src/index.ts       entry point (API_PORT in dev, PORT in production)
  src/images.ts      image queries
  src/db/schema.ts   database tables
  src/db/index.ts    database connection and migrations
  src/db/seed.ts     development seed data
  drizzle/           SQL migrations
  sample-images/     placeholder images until uploads exist
client/              React + Vite frontend
  src/App.tsx        front page (fetches /api/images)
  src/ImageGrid.tsx  responsive image grid
```
