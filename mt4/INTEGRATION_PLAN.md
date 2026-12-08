# FOREX AI + HFM MT4 integration plan

**Status: Initial native MQL4 HTTPS bridge, one-time pairing, read-only telemetry, revocation, and an explicitly approved command queue have been implemented in the repository and deployed to Vercel. The EA has not yet been compiled in MetaEditor or tested against an HFM demo account. Trade approvals remain server-side fail-closed until the verified calendar and demo-validation gates are deliberately enabled.**

## Target operating model

1. FOREX AI analyses verified market data and produces a complete trade proposal.
2. The proposal identifies broker symbol, direction, order type, entry tolerance, volume, stop loss, take profit, account-equity basis, planned cash risk, spread and commission assumptions, margin estimate, expiry and unique proposal ID.
3. The user explicitly approves that exact proposal in FOREX AI. Every new position requires a new approval.
4. A local MetaTrader 4 Expert Advisor (EA) retrieves only the one-time approved instruction over HTTPS after the authenticated bridge is implemented.
5. The EA independently checks account/server binding, quote freshness, symbol contract details, lot step/minimum/maximum, stop and freeze levels, free margin, spread, expiry, risk and duplicate state.
6. Only after all checks pass may a future execution-enabled version submit an order with protective stop-loss and take-profit parameters.
7. The EA reports accepted/rejected execution and position state to FOREX AI. It may manage only the already-approved position and only within approved management rules.

## Authorization and broker conditions

HFM Trading Department has now confirmed in writing that custom MQL4 Expert Advisors are supported on HFM MT4 Zero Spread accounts and that MT4 native HTTPS WebRequest communication to the user's private app is permitted after explicit URL whitelisting. HFM also confirmed that externally generated trade ideas manually approved by the account holder before execution are permitted for personal trading, subject to its Client Agreement and restrictions on latency arbitrage, price-feed manipulation, execution exploitation, order limits, request rates and VPS conditions.

This confirmation clears the broker-permission gate for the described MT4 workflow. It does not implement the integration, provide a broker-side API, or replace demo testing. Do not disguise the EA, its origin, logic or communication path. No latency arbitrage, price-feed manipulation, execution-error exploitation or abusive request loops.

## Components

### FOREX AI web application
- Proposal generation with exact versioned terms and explicit approve/reject controls.
- Durable server-side proposal state, expiry, single-use approval and append-only audit history.
- Authenticated EA pairing with revocable device identity.
- Endpoints for pending approved instructions, execution acknowledgements, heartbeats and position snapshots.
- No broker password, investor password, OTP or MT4 terminal credentials collected or stored.

### Local Windows MT4 terminal
- Official HFM MT4 desktop terminal, signed in directly by the user.
- Custom MQL4 EA attached to a chart.
- Future bridge uses MT4's native WebRequest over HTTPS after URL whitelisting and HFM confirmation.
- Terminal and EA must remain online for continuous automatic management. VPS use requires HFM conditions to be checked.

## Mandatory risk and execution controls

- Maximum planned risk per new trade: 0.5% of current account equity.
- Calculate volume using actual symbol tick size, tick value, contract size, account currency conversion, stop distance and realistic commission assumptions. Never assume a universal pip value.
- Round lots down to the broker's lot step. Reject below minimum or above maximum.
- Recalculate risk immediately before submission. Reject if equity or price changes make the approved risk invalid.
- Validate MODE_MINLOT, MODE_MAXLOT, MODE_LOTSTEP, MODE_TICKSIZE, MODE_TICKVALUE, MODE_STOPLEVEL, MODE_FREEZELEVEL, spread and trade permission against the live terminal.
- Require protective SL and TP in the initial order request where broker rules allow. Verify broker-side protection.
- If a protective stop cannot be attached or verified, attempt a controlled close, issue a critical alert and disable new entries.
- Never widen the approved stop or increase approved risk. Any new position requires fresh user approval.
- Reject stale/changed prices, excessive spread, insufficient margin, market-closed conditions, symbol mismatch, invalid lot sizing, invalid stop distances, expired instructions and broker pre-check failures.
- Enforce daily loss, maximum positions, symbol and correlated exposure limits, duplicate-order prevention, persistent audit records and a global kill switch.
- The 0.5% figure is a planned-risk ceiling, not a guaranteed maximum loss. Gaps, slippage, execution failures and outages can cause larger losses.

## Fail-closed analysis requirements

The current analysis API returns NO TRADE while a verified economic-calendar feed is unavailable. Keep this server-side gate in place until the event feed, timestamps, currency mapping, impact classification and blackout policy are implemented and tested. Neither MT4 nor MT5 may bypass it.

## Implementation phases

### Phase 0: MT4 broker confirmation and account setup
- Obtain HFM's separate written MT4 confirmation described above.
- Open an HFM MT4 demo account of the intended account type.
- Install the official HFM MT4 desktop terminal and sign in locally.
- Record the exact server name, account currency and broker symbol names/suffixes from Market Watch. Do not hard-code symbols from another account type.

### Phase 1: read-only diagnostics
- Compile and attach FOREX_AI_MT4_ReadOnly_Connector.mq4 to a demo chart.
- Confirm terminal connection, account metadata, equity/margin, open orders and current chart-symbol contract metadata.
- Confirm that no trading operation is performed.
- This initial scaffold does not communicate with FOREX AI and does not contain WebRequest or order-submission calls.

### Phase 2: authenticated HTTPS read-only bridge
- Follow mt4/BRIDGE_SECURITY_DESIGN.md for the API contract, pairing, data model and security requirements.
- Implement authenticated pairing, heartbeat, account snapshot and open-order reporting.
- Use HTTPS, short-lived one-time pairing challenges, revocable device credentials, account/server binding, request IDs, replay protection and rate limits.
- Do not create any order-command endpoint or reuse a read-only credential for execution.

### Phase 3: demo-only execution
- Only after HFM MT4 written confirmation, implement execution behind a server-side and EA-side disabled-by-default gate.
- Test approval expiry, replay, wrong account, stale quotes, lot sizing, stop/freeze levels, margin, commission, requotes, partial fills, disconnects, restart recovery and duplicate prevention.
- Verify broker-side SL/TP after every order and reconcile every action against MT4 history and the FOREX AI audit log.
- Keep live-account execution disabled throughout demo testing.

### Phase 4: controlled live readiness
- Requires HFM MT4 written permission, completed demo evidence, explicit user activation, tested kill switch and emergency-close procedure.
- Start with minimum permitted volume and active supervision.
- Keep MT5 and MT4 execution agents independently account-bound; never let one agent issue commands to the other terminal.

## Current implementation status

- Existing MT5 read-only diagnostic scaffold: mt5/FOREX_AI_ReadOnly_Connector.mq5.
- New MT4 read-only diagnostic scaffold: mt4/FOREX_AI_MT4_ReadOnly_Connector.mq4.\n- Paired MT4 bridge EA: mt4/FOREX_AI_MT4_Bridge.mq4. It reports telemetry and can poll explicitly approved commands; execution is disabled by default and live-account execution requires a separate EA input.\n- Server routes: pair/start, pair/complete, heartbeat, terminals list/revoke, command approval, command polling and acknowledgement under app/api/mt4/.\n- Dashboard workspace: /mt4, linked from the main navigation.\n- Trade-command schema: forex_private.mt4_trade_commands in the forex-ai-mt4 Neon project.\n- Server execution gate: MT4_EXECUTION_ENABLED=true and ECONOMIC_CALENDAR_VERIFIED=true are both required; neither is enabled by default.
- HFM MT4 permission is confirmed in writing. Pairing, heartbeat telemetry, terminal revocation, approved-command queueing, polling and acknowledgements are implemented. The command queue is not yet exposed through an AI-generated proposal approval UI.
- No MT4 source has been compiled in MetaEditor or tested against an HFM demo account yet. Treat the EA as unverified until compilation and demo testing are completed.
- The app's analysis endpoint remains fail-closed while the verified economic calendar is unavailable.
- Do not describe FOREX AI as connected to MT4 or capable of MT4 live automated trading until the read-only bridge is implemented and demo-verified, followed by a separately tested demo execution phase.