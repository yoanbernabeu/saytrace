# Security policy

Only the latest version, the one online, receives fixes.

## Report a vulnerability

Please do not open a public issue. [Report it privately on GitHub](https://github.com/yoanbernabeu/saytrace/security/advisories/new), with the steps to reproduce it and what an attacker could do. You will get an answer as soon as possible, and credit if you want it.

## What Saytrace does with your data

- Audio is processed in your browser and never sent.
- Text only goes to OBS, on the same computer.
- Settings, including the OBS WebSocket password, are stored unencrypted in your browser (`localStorage`).
- Speech models are downloaded from Hugging Face, and checked against a known SHA-256 hash before use.
