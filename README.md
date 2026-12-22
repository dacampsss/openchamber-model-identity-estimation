# Model identity estimation for OpenChamber

Adds an estimation section to Work Status and a fingerprint icon to the sidebar. It tests the provider/model pair reported by the active session and remembers the most recent successful estimate for each pair.

1. Add this folder in **Settings → Extensions** on OpenChamber 2.11 or newer and approve its local service.
2. In **Settings → Integrations → Model identity estimation**, enter the same API endpoint, API format, provider ID, and API key used by the session. Use the **Provider API key** settings field and save the settings. For a pair such as `9router/xk/openai/gpt-6-luna`, with `9router` configured as the provider ID, the model sent to the endpoint is `xk/openai/gpt-6-luna`.
3. Open a session with an associated model and choose **full** (three requests) or **1 pass ECO** (one request). Probes use your provider's quota. Dubias only reports a calibrated probability when all three samples are valid.

The extension reads the model associated with the active session. If you change the composer selection, the extension will use it once OpenChamber reports it as the session model. OpenChamber does not share existing provider credentials with this extension. Use the same endpoint and routing as the session; the estimate applies to the configured endpoint. HTTPS and loopback HTTP endpoints are supported.

The probe sends standalone numeric challenges, not your messages or project files. Results rank only the models in the [Dubias reference bank](https://lm.ikale.io/docs/en/) and do not verify identity. The reference data is downloaded from `lm.ikale.io`.

## Development

Run `bun install`, `bun run build`, and `bun run check`. The built JavaScript is committed because the OpenChamber installer does not build extensions.

The extension is licensed under LGPL-3.0-only; see `COPYING.LESSER` and `COPYING`. Bundled dependencies keep their original licenses in `THIRD-PARTY-NOTICES`.
