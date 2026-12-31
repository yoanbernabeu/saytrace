<div align="center">

<img src="public/icon.svg" width="72" alt="">

# Saytrace

**Say it. They read it.**

Live captions for streamers, in 75 languages.<br>
They run in your browser and appear in OBS as you speak.

### [Start captions](https://yoanbernabeu.github.io/saytrace/)

[![CI](https://github.com/yoanbernabeu/saytrace/actions/workflows/ci.yml/badge.svg)](https://github.com/yoanbernabeu/saytrace/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/license-MIT-f0b35b)](LICENSE)

<img src="docs/screenshot.png" alt="Saytrace while live: a preview of the captions on a stream, the settings, and a timeline with each word placed where it was spoken">

</div>

## Why Saytrace

- **Private.** Speech is recognized on your computer, and the text goes straight to OBS. There is no server, no account and no tracking.
- **Fast.** Words show up while you are still talking, and correct themselves as the sentence takes shape.
- **Multilingual.** 75 languages, with punctuation and capitals.
- **Nothing to install.** Open the page and allow the microphone. Saytrace adds the captions to your scene.
- **Free and open source.**

## Get started

You need OBS 28 or later, on the same computer as your browser.

1. Open [Saytrace](https://yoanbernabeu.github.io/saytrace/), pick your language and allow the microphone. The first time, your browser downloads about 35 MB.
2. In OBS, open **Tools > WebSocket Server Settings**, check **Enable WebSocket server** and select **Apply**. Then select **Show Connect Info** and copy the **Server Password**. It lets Saytrace send captions to OBS, and never leaves your computer.
3. Paste it into Saytrace and select **Connect OBS**. If your browser asks for access to apps on this device, choose **Allow**. Captions are added to the scene you are on.

You only do this once. On a Mac, OBS may also need to be restarted the first time: Saytrace tells you.

Keep the tab open while you stream. It can stay in the background.

### Good to know

- Captions follow one language at a time.
- Nicknames and game titles can be misheard. Add them under **Your words** to help.
- Your settings, including the OBS password, are saved in your browser and only sent to OBS.
- Saytrace is tested with Chrome. Safari does not let a website talk to OBS.

## How it works

```mermaid
flowchart LR
  mic(Microphone) --> worklet(AudioWorklet)
  subgraph Your browser
    worklet -->|16 kHz audio| worker(TinyASR in a Web Worker)
    worker -->|words| app(Saytrace)
  end
  app -->|obs-websocket, on your computer| obs(OBS)
  obs -->|DOM event| overlay(Overlay in a browser source)
```

Speech recognition is [TinyASR](https://github.com/dkaraush/tinyasr), compiled to WebAssembly. Your browser downloads the model from Hugging Face, checks it and keeps it. The site itself is static, built with [Astro](https://astro.build).

## Develop

You need Node.js 22.18 or later.

```sh
npm install
npm run dev               # http://localhost:4321
npm run check             # types
npm run models -- fr-de   # speech model used by the tests
npm test                  # needs Chrome
```

| Folder | Content |
| --- | --- |
| `src/lib` | Microphone, speech engine, captions, OBS connection |
| `src/scripts` | Pages logic and drawing |
| `src/pages` | Home page, app and OBS overlay |
| `test` | Unit tests, and full journeys in Chrome with a fake microphone and a fake OBS |

### Host your own

`npm run build` creates a static site in `dist/`, which any HTTPS host can serve.

| Build variable | Use |
| --- | --- |
| `BASE_PATH` | Subfolder the site lives in, such as `/saytrace` |
| `SITE_URL` | Origin of the site, for link previews |
| `PUBLIC_MODELS_URL` | Where browsers download the models. To serve them yourself, copy the output of `npm run models -- all` to `dist/models` and set `/models/`, or `/saytrace/models/` in a subfolder. |

## Contributing

**Start with an issue.** Bug reports, ideas and feedback on a language are all welcome. Pull requests are reserved for maintainers: [here is how it works](CONTRIBUTING.md). Please also read the [code of conduct](CODE_OF_CONDUCT.md), and report vulnerabilities [privately](SECURITY.md).

## License

[MIT](LICENSE) © Yoan Bernabeu and contributors.

Saytrace includes [TinyASR](https://github.com/dkaraush/tinyasr) (Apache 2.0, [license](public/vendor/tinyasr/LICENSE)) and the [Geist](https://github.com/vercel/geist-font) typeface (SIL Open Font License). OBS is a project of its own: Saytrace is not affiliated with it.
