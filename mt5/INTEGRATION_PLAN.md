# FOREX AI + HFM MT5 integration plan

**Status: design approved; live execution remains disabled pending HFM written compliance confirmation and demo validation.**

## Target operating model

1. FOREX AI obtains verified market data and produces a trade proposal.
2. The proposal includes symbol, direction, order type, entry/price tolerance, volume, stop loss, take profit, equity basis, planned cash risk, estimated commission/spread, margin estimate, expiry, and a unique proposal ID.
3. The user explicitly approves that exact proposal in FOREX AI.
4. A local MetaTrader 5 Expert Advisor (EA) on the user's Windows computer retrieves the one-time approved instruction over HTTPS.
5. The EA independently validates the instruction against the connected HFM MT5 account, current quote, symbol contract specifications, volume step/minimum, stop levels, free margin, spread, expiry, and local risk limits.
6. The EA sends the order with protective SL and TP included in the initial trade request where supported, then verifies the resulting broker-side position and protection levels.
7. The EA reports execution/rejection and position state to FOREX AI. It manages only the already-approved position under the approved rules. It cannot create another position without a fresh user approval.

## Components

### FOREX AI web application
- Proposal generation and explicit approve/reject workflow.
- Server-side proposal state, expiry, single-use approval and audit history.
- Device pairing and revocable local EA identity.
- Authenticated endpoints for pending instructions, execution acknowledgements, heartbeats and position snapshots.
- No broker password, investor password, OTP or MT5 terminal credentials stored in the web app.

### Windows MT5 execution terminal
- HFM MT5 desktop terminal signed in directly by the user.
- Custom MQL5 EA attached to a chart or running as a single account-level execution agent.
- EA uses MT5's native trading functions and HTTPS WebRequest to communicate with FOREX AI.
- Terminal and EA must remain online for continuous automated management. A VPS can be considered later, after compliance and reliability testing.

### Approval message security
- One-time proposal ID, account binding, device binding, expiry and nonce.
- Authenticated HTTPS transport and signed instruction payloads.
- Reject replayed, expired, altered, duplicate or account-mismatched instructions.
- Never accept a command that changes the approved entry, volume, stop, target or risk.
- Do not expose a general-purpose remote command endpoint.

## Mandatory risk controls

- Hard maximum planned risk: 0.5% of current MT5 equity per new trade.
- Calculate volume from the actual symbol tick size, tick value, contract specification, account currency conversion, stop distance and commission estimate. Do not use a fixed pip-value assumption across symbols.
- Round volume down to the broker's permitted step. Reject if the resulting volume is below minimum or exceeds maximum.
- Recalculate risk immediately before sending the order. Reject if equity changed materially or risk exceeds 0.5%.
- Include SL and TP in the opening request where broker execution rules permit. Confirm both are visible on the broker-side position after execution.
- If protective SL cannot be attached or verified, do not leave the position unmanaged: immediately attempt a controlled close, raise a critical alert, and disable further entries.
- Never widen an approved stop or increase the approved risk. A stop may only be tightened under an explicit pre-approved rule.
- Reject stale prices, excessive spread, insufficient margin, invalid trading hours, market-closed status, symbol mismatch, unsupported filling mode, or failed broker pre-check.
- Enforce daily loss limit, maximum open positions, per-symbol exposure, correlated exposure, and a global kill switch.
- Duplicate-order protection and persistent audit records are mandatory.
- A 0.5% planned-risk limit is not a guaranteed maximum loss. Gaps, slippage, execution failures and outages can cause larger losses.

## Fail-closed analysis requirements

The existing analysis endpoint currently returns NO TRADE because a verified economic-calendar feed is not connected. This gate must remain in place until a reliable event feed, event timestamps, currency mapping, impact classification and blackout policy are implemented and tested. No approval button or EA command may bypass the server-side gate.

## HFM compliance gate

HFM's current Kenya Client Agreement includes restrictions on AI software HFM determines is intended to gain an unfair advantage or exploit its platform, and on certain concealed or disguised automated trading behaviour. HFM also advertises MT5 Expert Advisors. These statements do not establish that this particular transparent, user-approved AI workflow is permitted.

Before enabling live execution, obtain written confirmation from HFM Kenya that:
1. A custom MT5 EA is permitted on the user's specific HFM Kenya entity and MT5 account.
2. The EA may receive trade proposals from an external AI application after explicit client approval.
3. The described use of AI for market analysis, sizing and rule-based position management is permitted and is not considered platform exploitation or prohibited automation.
4. There are no additional EA restrictions, VPS restrictions, order-rate limits or symbol-specific limitations relevant to this workflow.

Do not conceal the EA's identity, logic, origin or communication path. Do not use latency arbitrage, price-feed exploitation, execution-error exploitation or other abusive strategies.

## Implementation phases

### Phase 0: HFM confirmation and account setup
- Obtain HFM's written compliance response before live execution.
- Open an HFM MT5 account. If retaining Zero conditions, confirm the account is specifically a Zero MT5 account.
- Record the exact MT5 server name and symbol names/suffixes from the terminal. HFM documents a b suffix for many Zero-account MT5 symbols (for example, EURUSDb); the EA must discover and validate actual broker symbols rather than hard-code generic names.
- Install MT5 desktop from HFM's official download route. Do not share account credentials with FOREX AI.

### Phase 1: read-only connectivity
- Pair the local EA with FOREX AI.
- Read account login identifier (masked in the UI), server, balance, equity, free margin, open positions, symbol metadata and quotes.
- Display connection heartbeat and data freshness.
- No order-send functions enabled.

### Phase 2: demo execution
- Use an HFM MT5 demo account.
- Test approval expiry, replay rejection, wrong-account rejection, stale quote rejection, risk sizing, commission assumptions, stop-distance validation, broker rejections, partial fills, disconnects and restart recovery.
- Verify broker-side SL/TP after every test order.
- Confirm that closing or modifying a position is limited to the pre-approved management policy.
- Keep live-account execution disabled.

### Phase 3: controlled live readiness
- Require HFM written permission, successful demo test evidence, explicit user enablement, a working kill switch, and a tested emergency close path.
- Start with minimum permitted volume and manual supervision.
- Reconcile every EA action against MT5 trade history and FOREX AI's audit log.

## Current repository state

- FOREX AI currently has analysis, HFM manual account snapshot and approval-oriented UI elements.
- There is no MT5 EA, no authenticated EA command channel, and no live broker execution implementation yet.
- The analysis API currently fails closed with NO TRADE while calendar data is unavailable.
- Do not describe the application as connected to MT5 or capable of live automated execution until the above phases are implemented and verified.
## HFM Trading Department confirmation received

The user supplied written confirmation from HFM Trading Department that:
- Personal Expert Advisor trading is permitted under the HFM Kenya Client Agreement when it avoids prohibited practices.
- Custom EAs are supported on HFM MT5 Zero Spread accounts.
- External HTTPS communication from an EA using native MT5 WebRequest is permitted after the app URL is whitelisted in MT5 Options.
- Standard order/lot limits and server-load restrictions apply; HFM does not provide support for custom third-party code.
- Demo-account testing is recommended before live use.

This confirmation clears the previously identified broker-permission gate for the described user-approved EA workflow, subject to the conditions in HFM's email and account agreement.

## Phase 1 read-only EA scaffold

`FOREX_AI_ReadOnly_Connector.mq5` is an initial local MT5 diagnostic EA. It reports account/server metadata, balance, equity, margin, and open positions to the MT5 Experts log and chart. It has no order-send, modify, close, or WebRequest functionality. It is not yet connected to FOREX AI. Compile and test this read-only component on an HFM demo account before adding the authenticated HTTPS bridge.
