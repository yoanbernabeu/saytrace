import { defineConfig } from 'astro/config';

const relay = 'http://127.0.0.1:4173';

export default defineConfig({
  site: process.env.SITE_URL,
  build: { format: 'file', inlineStylesheets: 'never' },
  vite: {
    // Nothing inline: the server sends a strict Content-Security-Policy.
    build: { assetsInlineLimit: 0 },
    // `npm run dev` also starts the server, for the relay and the local models.
    server: { proxy: { '/ws': { target: relay, ws: true }, '/models': relay } },
  },
});
