/** Product name: change it here and nowhere else. */
export const NAME = 'Saytrace';
export const REPO_URL = 'https://github.com/yoanbernabeu/saytrace';

/** Path on this site, which may live in a subfolder (GitHub Pages). */
export const path = (p: `/${string}`) => import.meta.env.BASE_URL.replace(/\/$/, '') + p;

/** GitHub Pages cannot send headers, so the policy is part of the pages. The dev server needs inline scripts. */
export const CSP = import.meta.env.PROD && [
  "default-src 'none'", "script-src 'self' 'wasm-unsafe-eval'", "worker-src 'self'", "style-src 'self'", "font-src 'self'", "img-src 'self'",
  "connect-src 'self' https://huggingface.co https://*.hf.co ws://127.0.0.1:*",
  "base-uri 'none'", "form-action 'none'",
].join('; ');
