# Unreleased

Changes planned or merged on `main` since [`v0.4.0`](./v0.4.0.md). Move entries into a new `vX.Y.Z.md` file when cutting the next release.

## Added
- Per-version changelog directory (`changelog/`) with milestone markdown files grounded in real git history.

## Changed
- Root `CHANGELOG.md` now links directly to individual version files in `changelog/`.

## Fixed
- Preserve provider-reported model context, output limits, modalities, tool support, and reasoning options through discovery, local cache, model picker, and Composer context compaction.
- Mark catalog context values as estimates, correct Nemotron 3 Nano Omni and Ultra model-family estimates to 256K, and stop `/api/health` from presenting an inferred value as provider configuration.
- Send supported reasoning controls using the request shape documented for the selected model/provider, including OpenRouter reasoning, Anthropic Messages effort, and NVIDIA Nano Omni thinking controls.
- Let discovery use the server-configured provider key only when the requested base URL matches that provider.
