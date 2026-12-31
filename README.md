# Saytrace

Live captions for streamers, in 75 languages. Speech is recognized in the browser, and the text appears in OBS as you speak. No account, nothing to install, and audio never leaves the computer.

## Run it

```sh
npm install
npm run dev        # http://localhost:4321
```

For production:

```sh
npm run build && npm start        # http://localhost:4173
docker build -t saytrace . && docker run -p 8080:8080 saytrace
```

Browsers only give access to the microphone on `localhost` or over **HTTPS**, so put the server behind a proxy that handles TLS and WebSocket (`/ws`).

## How it works

```
microphone → AudioWorklet → Worker (TinyASR, WebAssembly) → page → relay (/ws) → OBS browser source
```

- `src/pages`: home page, app, and overlay (Astro, static).
- `src/lib`: microphone, speech engine, captions, relay client.
- `server/server.ts`: serves the site and relays captions. It only sees text, keeps nothing on disk, and holds rooms in memory, so run a single instance.

Each browser creates a secret key. The overlay link contains a hash of it: anyone with the link can read the captions, but not write them.

## Settings

| Variable | When | Use |
| --- | --- | --- |
| `PORT`, `HOST` | run | Address to listen on. Default: `127.0.0.1:4173` (`0.0.0.0:8080` in Docker). |
| `MAX_CLIENTS` | run | Maximum number of connections. Default: 5000. |
| `PUBLIC_MODELS_URL` | build | Where browsers download the models. Default: Hugging Face. |
| `MODELS_ORIGIN` | run | Allowed origin when `PUBLIC_MODELS_URL` points to another site. |

To host the models yourself, run `npm run models -- all` and build with `PUBLIC_MODELS_URL=/models/`. In Docker, also mount `models/` on `/app/models`.

## Test

```sh
npm run models -- fr-de
npm test           # the full journey needs Chrome
```

## Licenses

MIT. Speech recognition by [TinyASR](https://github.com/dkaraush/tinyasr) (Apache 2.0, see `public/vendor/tinyasr`). Typeface: Geist (SIL Open Font License).
