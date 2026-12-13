# JustToeBeans
An image board strictly for cat toe beans. Made by Claude Code

## Getting started

Requires Node 20+ (`nvm use` picks up `.nvmrc`).

```bash
npm install
npm run dev      # starts API (port 3000) and client (http://localhost:5173) with hot reload
```

Other scripts (run from the repo root):

- `npm run build` – compile the server and build the client
- `npm start` – run the compiled server
- `npm run typecheck` – type-check both workspaces

## Project layout

```
server/          Express + TypeScript API
  src/app.ts     app setup and routes
  src/index.ts   entry point (API_PORT in dev, PORT in production)
  sample-images/ placeholder images until uploads exist
client/          React + Vite frontend
  src/App.tsx    front page (fetches /api/images)
  src/ImageGrid.tsx responsive image grid
```
