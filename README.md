# Model Identity Estimation for OpenChamber

This extension for OpenChamber adds a new section in the sidebar where you can test any given AI model, provided by a specific selected provider, against the Dubias fingerprint test. The test itself is just an estimation, publicized as reference. With this extension, you can more easily execute a full Dubias test by a single click.

## How to

1. Add this folder in **Settings → Extensions** on OpenChamber 2.11 or newer and approve the local service and its session-control/transcript access.
2. Open the session to estimate. The extension takes the model and directory from that session. If the session was already used with another model, use **Change** next to the pair to choose the target model in OpenChamber's model picker. There is no separate endpoint or API key.
3. Choose **Full** (three probe sessions) or **ECO** (one probe session). Read and confirm the on-screen notice before the requests begin. Probes may use provider quota or incur charges.

The test runs in separate OpenChamber sessions on the selected provider/model pair, using the provider configuration already selected by OpenCode. It leaves the active conversation's history unchanged; probe sessions remain in OpenChamber's session list.

## Dubias by Ikaleio

The extension sends only standalone Dubias numeric challenges to the probe sessions. To collect each response, its local service needs permission to read probe-session replies; it does not read the active conversation. ECO uses one sample, is less reliable, and has no calibrated probability. Full mode requests three samples, but probability is available only when all three are valid. Results rank only models in the [Dubias reference bank](https://lm.ikale.io/docs/en/) and do not verify identity. The reference data is downloaded from `lm.ikale.io`. The confirmation explains the cost and uncertainty before each test.

## Development

Run `bun install`, `bun run build`, and `bun run check`. The built JavaScript is committed because the OpenChamber installer does not build extensions.

## License

Copyright (C) 2026 Daltro Augusto.

The extension is licensed under LGPL-3.0-only; see [COPYING.LESSER](COPYING.LESSER) and [COPYING](COPYING). Bundled dependencies keep their original licenses in [THIRD-PARTY-NOTICES](THIRD-PARTY-NOTICES).
