# Cloudflare deployment path

The current application is a Node service. Express handles the API and Sharp performs native image decoding and composition. Those workloads should be deployed in a Cloudflare Container (or another Node container host), not moved unchanged into a standard Worker.

The repository separates the pieces needed for a later Cloudflare architecture:

1. Cloudflare Pages or a Worker serves the static `public/` interface.
2. A Worker API handles passkey registration/authentication and optional encrypted profile synchronization.
3. D1 uses `migrations/0001_connection_profiles.sql`. It receives only encrypted credentials plus the profile metadata needed by the picker.
4. A Cloudflare Container runs the existing Express and Sharp renderer.

`wrangler.jsonc` includes the future `PROFILES_DB` binding. Replace its placeholder database ID only when the sync API exists. Applying the migration today does not enable sync and the browser never uploads profiles in this release.

## Security boundaries

- Set `ALLOW_USER_CONNECTIONS=true` for a public multi-server deployment.
- Keep `ALLOW_PRIVATE_IMMICH_URLS=false` on public infrastructure to reject localhost, private, link-local, and non-HTTPS targets.
- Put the application behind HTTPS; WebAuthn and durable Web Crypto behavior require a secure context outside localhost.
- Keep credential ciphertext opaque to Workers and D1. Cross-device sync must encrypt and decrypt in the browser.
- Add rate limits and request-size limits at the edge before enabling a public renderer.
- Do not log `x-immich-api-key` or request bodies containing credentials.

The D1 schema is intentionally database-portable SQL and uses text identifiers/timestamps, ciphertext, IVs, a version marker, foreign keys, and an account index. This makes it appropriate for D1's SQLite model without tying the local-only release to a server database.
