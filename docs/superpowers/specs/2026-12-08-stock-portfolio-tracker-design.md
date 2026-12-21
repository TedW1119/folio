# Stock Portfolio Tracker — Design

Date: 2026-12-08
Status: Approved by user, pending spec review

## Purpose

A personal, iPhone-only web app for tracking stock trades, current holdings, and Canadian
registered-account contribution room (TFSA, FHSA, RRSP) plus non-registered deposits. All data is
entered by hand. There is one user, with no server and no login.

## Decisions

| Topic | Decision |
| --- | --- |
| Platform | Static PWA, installed to the iPhone Home Screen via Safari |
| Stack | React + TypeScript + Vite, `vite-plugin-pwa` for offline/service worker |
| Storage | IndexedDB on the device (via Dexie). No network calls for data |
| Backup | Manual JSON export/import; reminder banner when last backup is older than 30 days |
| Prices | Entered manually per ticker, with an "updated at" timestamp |
| Currency | Trades in CAD or USD; one manual USD→CAD rate converts totals to CAD |
| Cost basis | Average cost (Canadian ACB style), fees included |
| Room tracking | User-entered starting room "as of" a date + rules engine |
| Hosting | GitHub Pages (HTTPS, needed for Home Screen install). Code is public; data never leaves the device. **Deploy only after explicit user confirmation.** |
| Design guidance | Apple HIG via the `apple-design` skill (github.com/dickwu/apple-design-skill) |

## Data model

```ts
type AccountType = 'TFSA' | 'FHSA' | 'RRSP' | 'NONREG';
type Currency = 'CAD' | 'USD';

interface Account { id: string; name: string; type: AccountType; createdAt: string }

interface Trade {
  id: string; accountId: string;
  side: 'BUY' | 'SELL';
  ticker: string;          // uppercased, e.g. "VFV.TO", "AAPL"
  currency: Currency;
  shares: number;          // fractional allowed, > 0
  price: number;           // per share, in trade currency, >= 0
  fee: number;             // in trade currency, >= 0
  executedAt: string;      // ISO datetime, local time entered by user
  note?: string;
}

type CashFlowKind = 'DEPOSIT' | 'WITHDRAWAL' | 'TRANSFER_IN' | 'TRANSFER_OUT';
interface CashFlow {
  id: string; accountId: string;
  kind: CashFlowKind;
  amountCad: number;       // > 0; room is always measured in CAD
  date: string;            // ISO date
  note?: string;
}

interface Price { ticker: string; currency: Currency; price: number; updatedAt: string }

interface RoomBaseline {   // one per registered account type
  type: 'TFSA' | 'FHSA' | 'RRSP';
  roomCad: number;         // TFSA/FHSA: room the user enters from their own records; RRSP: from the NOA
  asOf: string;            // ISO date; room at the START of this day: activity on or after it counts
  // FHSA only:
  fhsaLifetimeContributed?: number; // total contributed up to asOf
}

interface Settings {
  usdCadRate: number;                     // CAD per 1 USD
  tfsaAnnualLimits: Record<number, number>; // year -> limit; seeded 2009–2026, editable
  lastBackupAt?: string;
}
```

Holdings are derived from trades and are never stored. A holding is keyed by
`(accountId, ticker, currency)`.

## Calculations (pure functions in `src/domain/`, unit-tested)

### Holdings and gains
- Replay the trades for each key in `executedAt` order.
- **BUY:** `totalCost += shares*price + fee`, `qty += shares`.
- **SELL:**
  - `avg = totalCost/qty`
  - `realized += shares*price - fee - avg*shares`
  - `totalCost -= avg*shares`
  - `qty -= shares`
  - When `qty` reaches 0, reset `totalCost` to 0.
- **Overselling:** a sell larger than the current `qty` (at its `executedAt`) is rejected at entry. If an edit
  later causes an oversell, the calculation flags the holding as invalid instead of going negative.
- **Market value:** `qty * price`, using the manual price. Unrealized = market value − totalCost.
  With no price entered, show cost only and label it "No price". When a trade is saved for a
  ticker that has no price yet, seed the price from that trade's price.
- Portfolio total value counts unpriced holdings at cost. Unrealized gain covers priced holdings only,
  with a note giving the number of unpriced holdings.
- **Portfolio totals in CAD:** USD amounts × `usdCadRate`.
- Use a small floating-point tolerance (1e-9) for zero checks on fractional shares.

### Contribution room
Every room calculation sums all accounts of the same type, because CRA limits are per person. Only
`DEPOSIT` and `WITHDRAWAL` count. `TRANSFER_IN`/`TRANSFER_OUT` never affect room. A function takes
`today` as a parameter so the logic is testable.

**TFSA**
- `room = baseline.roomCad`
- For each calendar year Y after `year(asOf)` up to `year(today)`:
  `room += tfsaAnnualLimits[Y] + withdrawals made in Y−1 (only those on or after asOf)`
- `room -= deposits on or after asOf`
- Also show: deposits this year, and withdrawals this year that come back on Jan 1 next year.
- Missing limit for a year: treat it as 0 and show a prompt to enter it in Settings.

**Full-history setup (TFSA, FHSA)** — the only way to set TFSA/FHSA room (no manual amount; RRSP stays manual):
- TFSA: enter the year you turned 18 (or became a resident, if later). Baseline = that year's limit, as of
  Jan 1 of that year (no earlier than 2009). All later limits are added by the TFSA rules.
- FHSA: enter the year the first FHSA was opened (2023 or later). Baseline = $8,000 as of Jan 1 of that year, $0 lifetime contributed.
- The user then logs every deposit and withdrawal since that date.

**FHSA**
- Constants: annual 8,000; carry-forward cap 8,000; lifetime 40,000.
- Year of `asOf`: `available = baseline.roomCad`.
- **Each later year Y up to today:**
  - `carry = min(available_{Y-1} − deposits_{Y-1}, 8000)`, where `deposits_{Y-1}` counts
    only deposits on or after `asOf`, because the baseline already reflects earlier ones. The carry can be
    negative: an over-contribution is absorbed by the next year's new room instead of being forgiven.
  - `available_Y = 8000 + carry`
- Every year, cap by lifetime: `available ≤ 40000 − lifetimeContributed`, where
  `lifetimeContributed = fhsaLifetimeContributed + deposits on or after asOf (through that year)`.
- `remaining this year = available_currentYear − deposits this year (on or after asOf)`.
- Withdrawals never restore room.
- Shown: remaining this year, lifetime contributed / 40,000.
- Simplification: assumes the account stays open and eligible. There is no 15-year or age-71 closure logic.

**RRSP**
- `room = baseline.roomCad − deposits on or after asOf`. Withdrawals do not restore room.
- Show the $2,000 over-contribution buffer: "Over limit" appears only when room < −2,000. A negative
  room within the buffer shows "Using buffer".
- Tell the user to update the baseline each year from the new Notice of Assessment.

**Non-registered**
- Total deposited, total withdrawn, and net. No limit.

**Warnings:** a negative TFSA/FHSA room, or RRSP beyond the buffer, shows red text with the
label "Over-contributed by $X". The red is never the only signal.

## Screens

A bottom tab bar with 4 tabs, each with an SF-Symbols-style icon and a one-word label.

1. **Portfolio**
   - **Header:** a large title, then total market value in CAD, unrealized $ and %, and the FX rate used.
   - **Account filter:** a segmented control or menu (All / each account).
   - **Holdings list rows:** ticker, shares, market value, gain %. The gain uses a ▲/▼ glyph, not just color.
   - **Holding detail (tap a row):**
     - Summary: shares, average cost, market value, unrealized and realized gain.
     - An inline "Update price" field.
     - That holding's trades.
2. **Activity**
   - **List:** all trades and cash flows, newest first, grouped by month.
   - **Filter:** by account and by kind.
   - **Rows:** swipe to Edit or Delete. Delete has an Undo toast and no confirmation alert.
   - **Add:** a toolbar + button opens a sheet.
3. **Add/Edit sheet**
   - **Segmented control:** Trade | Cash.
   - **Inputs:** decimal keyboards for amounts and native date/time pickers. The account picker defaults to the last one used.
   - **Validation:** inline, with no alerts. Includes the oversell check.
   - **Buttons:** Cancel and a prominent "Save trade" / "Save deposit".
   - **Sheet behavior:** grabber; swipe to dismiss. If there are unsaved edits, dismissing asks to confirm discarding them.
4. **Room**
   - One card per type (TFSA, FHSA, RRSP, Non-registered).
   - Each card shows the remaining amount large, a progress bar with a text value, and the details above.
   - If no baseline is set, the empty state says: "Enter how much TFSA room you have to start tracking.".
5. **Settings**
   - Accounts (add/rename/delete; delete is blocked while the account has activity).
   - USD→CAD rate.
   - Room baselines.
   - TFSA limits table.
   - Export JSON / Import JSON. Import replaces all data after a confirmation dialog, and only after the file passes validation.
   - Last backup date.

**Backup banner** (on Portfolio when the last backup is over 30 days old, or has never happened): "Back up
your data — it only lives on this iPhone." with an Export button.

## Visual design (from the apple-design skill)

- System font stack (`-apple-system`), Dynamic-Type-friendly `rem` scale, body 17 px, minimum 11 px.
- Light appearance only (owner's choice; the system dark setting is ignored). Semantic colors defined as CSS variables, with an increased-contrast variant via `prefers-contrast: more`.
  There is no in-app theme toggle. Text contrast must be at least 4.5:1, and the chosen hex values are checked at build time
  with a small contrast test.
- Grouped inset lists (iOS Settings style) on a grouped background. Tap targets are at least 44×44 px.
- Safe areas: `viewport-fit=cover` plus `env(safe-area-inset-*)`. The tab bar is fixed at the bottom with a
  translucent material. That blur is only on the floating bar, never on content, and has a solid fallback for
  `prefers-reduced-transparency`.
- Numbers use `font-variant-numeric: tabular-nums` so the columns line up.
- Signature element: the Room tab cards, a calm and glanceable "how much can I still put in"
  view. Everything else stays quiet.
- Motion: sheet slide-up only, and none under `prefers-reduced-motion`.
- Apple-style copy: title-style capitalization on buttons and titles, and action-specific labels.

## Error handling

- Every form validates inline: required fields, positive numbers, valid ticker format, oversell.
- **Import:** the JSON is parsed and checked against a schema version (`{ version: 1, ... }`). An invalid file
  shows an inline error with the reason, and existing data is untouched.
- **IndexedDB not available or quota errors:** show a persistent error banner.
- **Storage persistence:** call `navigator.storage.persist()` on first launch to reduce the chance that iOS evicts the data.

## Testing

- **Vitest unit tests for `src/domain/`:**
  - holdings and average cost: buys, partial sells, full sell then rebuy, fees, fractional shares, oversell flag
  - FX totals
  - TFSA: year rollover, withdrawal restoration next year, transfers ignored
  - FHSA: carry-forward cap, lifetime cap
  - RRSP: buffer states
  - non-reg totals
  - export/import round trip
- **Component tests (React Testing Library):** add trade, oversell validation, delete and undo.
- **Manual check:** iPhone Safari, Add to Home Screen, offline launch, stays light when the iPhone is in Dark Mode, largest text size.

## Out of scope

Dividends, cash balances, tax-grade USD ACB (per-trade FX), charts, live quotes, multi-device sync,
multiple users, and FHSA closure rules.
