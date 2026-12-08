# FOREX AI + HFM MT4 HTTPS bridge security design

**Scope:** read-only account telemetry and terminal health only. No order command endpoint is included in this phase. HFM has confirmed MT4 custom EAs and HTTPS WebRequest for the described workflow, subject to its Client Agreement, account limits, request-rate restrictions and user responsibility.

## Current repository constraints

The current app has Next.js server routes but no authenticated user identity, no durable application database, and no device-pairing or audit subsystem. Provider API keys are stored in browser sessionStorage and passed to selected routes in request headers. That mechanism is not suitable for authenticating an MT4 terminal. The app must not treat browser session storage, a browser-generated identifier, or a public account number as a terminal credential.

Before implementation, provision a durable server-side database and an application authentication mechanism. Do not put service-role keys or terminal credentials in client bundles. Do not reuse NVIDIA or Twelve Data API keys as EA credentials.

## Phase 2A: read-only bridge contract

All routes must run over HTTPS and return JSON with Cache-Control: no-store. Reject requests with invalid content type, oversized bodies, malformed fields, unknown schema versions, expired credentials or account/server mismatches.

Suggested routes (not yet implemented):

- POST /api/mt4/pair/start: authenticated FOREX AI user creates a short-lived pairing challenge for a named terminal.
- POST /api/mt4/pair/complete: MT4 EA exchanges the one-time challenge and a fresh terminal identity snapshot for a scoped terminal credential.
- POST /api/mt4/heartbeat: paired EA reports terminal status and a minimal account snapshot.
- POST /api/mt4/snapshot: paired EA submits a validated, bounded list of open and pending orders and symbol metadata.
- POST /api/mt4/pair/revoke: authenticated user revokes a terminal credential.

Do not implement any order-command or execution endpoint in the read-only phase.

## Google sign-in and account ownership

FOREX AI uses Neon Managed Better Auth with Google as the sign-in provider. The dashboard is protected by a server-validated session. Pairing endpoints must call `auth.getSession()` on the server and take the owner ID only from `session.user.id`; never accept a browser-supplied user ID, email address, or account owner field. The database stores that UUID and enforces foreign keys to `neon_auth.user(id)` for pairing challenges, terminals and audit actors. Each MT4 terminal has one globally unique broker/platform/account identity and one authenticated owner. Dashboard list, snapshot and revoke queries must always include the authenticated user ID.

Google's shared OAuth credentials are for development and pre-production only. Production sign-in requires a Google OAuth client owned by the application owner, configured in Neon Auth. Only the exact FOREX AI HTTPS origin is trusted for redirects.

## Pairing and identity

1. User signs in to FOREX AI using a real authenticated account. Anonymous browser sessions are insufficient.
2. User creates a pairing challenge in the dashboard. Generate at least 128 bits of cryptographically secure randomness server-side; store only a hash, the user ID, creation/expiry timestamps, and intended platform.
3. The user enters the short-lived pairing code in the EA inputs. Do not ask for the broker password, investor password, OTP or account security answers.
4. EA sends the challenge plus platform, account number, broker company, exact server name, account currency and a random EA installation identifier over HTTPS.
5. Server validates challenge expiry, single-use state, authenticated owner and platform. Bind the resulting terminal credential to the owner, MT4 platform, broker company, exact server and account number.
6. Issue a high-entropy, revocable, read-only bearer credential. Store only a strong hash server-side. Show it once to the user for entry into EA inputs. Never log it or include it in telemetry.
7. Provide a revoke action. Revocation takes effect on the next request. Re-pairing is required after credential rotation.

The account number is an identifier, not a secret. Pairing must require the authenticated user and one-time challenge, not merely knowledge of an account number.

## Request authentication and replay resistance

- Use Authorization: Bearer terminal-credential over TLS. Never place credentials in query strings.
- Enforce exact platform/account/server binding on every request, not just during pairing.
- Use a per-request timestamp and cryptographically random request ID. Reject timestamps outside a narrow clock-skew window and reject duplicate request IDs using a unique database constraint.
- The bearer credential is scoped to read-only heartbeat and snapshot endpoints. It cannot approve, create, modify, or close trades.
- Rate limit by terminal credential and user. Start with one heartbeat/snapshot cycle every 30 seconds; enforce a server-side minimum interval and bounded payload size.
- Return only the minimum necessary data. Never echo credentials or sensitive request headers.
- Use constant-time comparison for credential hash verification where applicable, generic authentication errors, and structured security logs without secrets.

MT4 WebRequest is synchronous and blocks the EA thread until the HTTP response or timeout. Keep requests infrequent, use a short bounded timeout, and do not run rapid polling loops. It is not available in the MT4 Strategy Tester, so bridge testing must use a demo terminal, not Strategy Tester.

## Durable data model (proposed)

- mt4_pairing_challenges: challenge_hash, user_id, platform, expires_at, consumed_at, created_at.
- mt4_terminals: id, user_id, platform, broker_company, server_name, account_number, account_currency, credential_hash, credential_created_at, last_seen_at, revoked_at, created_at.
- mt4_snapshots: terminal_id, received_at, terminal_time, connection_state, balance, equity, margin, free_margin, margin_level, positions_json, symbol_metadata_json.
- mt4_request_nonces: terminal_id, request_id, request_timestamp, expires_at, unique(terminal_id, request_id).
- mt4_audit_events: actor_user_id, terminal_id, event_type, outcome, metadata_json, created_at.

Apply row-level security so each user can read only their own terminals, snapshots and audit events. Server-only writes must use a server-side privileged client. Never expose the database service-role key to the browser or EA.

## Snapshot validation

- Validate finite numeric values, nonnegative balance/equity/margin, bounded arrays, known MT4 order types and maximum string lengths.
- Treat terminal-reported data as untrusted telemetry. It is not independently verified broker data.
- Store both the broker server timestamp and server receipt timestamp.
- Mark snapshots stale when the terminal has not checked in within the configured freshness window.
- Reject unexpected account, broker company, server, platform or currency changes and require re-pairing.
- Preserve exact broker symbol names and reported contract metadata.
- Do not use telemetry to bypass the economic-calendar NO TRADE gate.

## Availability and failure behavior

- If the database, authentication provider, credential validation, nonce store or audit write is unavailable, reject the request. Do not accept unauthenticated telemetry.
- The EA must display a clear disconnected/stale state and must not cache commands (there are no commands in this phase).
- Couple snapshot writes and audit events transactionally where possible.
- Apply retention limits to high-frequency snapshots and retain security/audit events according to a documented policy.

## Future execution phase: separate authorization boundary

A later execution phase must be a separate protocol and separate credential scope. It must not be added to the read-only token. Every new trade must require explicit user approval bound to an immutable proposal version, exact account/server, symbol, side, order type, entry tolerance, volume, SL, TP, expiry and planned cash risk. The server and EA must independently enforce the 0.5% planned-risk ceiling, quote freshness, broker lot/stop/freeze rules, margin, spread, daily loss, exposure and duplicate-order controls. One-time command IDs, expiry, replay protection, execution acknowledgements and append-only audit events are mandatory.

No order submission, modification or closing is allowed in this read-only milestone. The 0.5% is a planned-risk ceiling, not a guaranteed maximum loss. Gaps, slippage, outages and execution failures can produce larger losses.

## Implementation prerequisites and acceptance tests

Prerequisites:
- Select and provision a durable database and authentication provider.
- Configure server-only environment variables in Vercel.
- Confirm deployment origin and add only that exact HTTPS origin to MT4's WebRequest allowlist.
- Add automated tests for pairing, expiry, one-time use, wrong user, wrong platform, wrong account/server, credential revocation, nonce replay, timestamp skew, rate limiting, malformed payloads and database outage.

Acceptance:
- A paired HFM MT4 demo terminal can send heartbeat and snapshots at the configured interval.
- An unpaired, expired, revoked, replayed or mismatched terminal is rejected.
- Credentials never appear in browser storage, URL parameters, logs, or Git history.
- Dashboard shows account identity, last-seen time and stale/disconnected status.
- No route or EA code can submit, modify or close an order.
- Economic calendar remains unavailable => analysis remains NO TRADE.
