# JustToeBeans
An image board strictly for cat toe beans. Made by Claude Code

## Getting started

Requires Node 20+ (`nvm use` picks up `.nvmrc`).

```bash
npm install
npm run dev      # starts the server with hot reload at http://localhost:3000
```

Other scripts (run from the repo root):

- `npm run build` – compile the server to `server/dist`
- `npm start` – run the compiled server
- `npm run typecheck` – type-check without emitting

## Project layout

```
server/        Express + TypeScript API
  src/app.ts   app setup and routes
  src/index.ts entry point (starts the HTTP server)
```
