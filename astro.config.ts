import { defineConfig } from 'astro/config';

export default defineConfig({
  site: process.env.SITE_URL,
  base: process.env.BASE_PATH || '/',
  build: { format: 'file', inlineStylesheets: 'never' },
  // Nothing inline: the pages carry a strict Content-Security-Policy.
  vite: { build: { assetsInlineLimit: 0 } },
});
