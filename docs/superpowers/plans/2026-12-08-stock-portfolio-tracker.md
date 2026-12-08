# Folio (Stock Portfolio Tracker) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Build "Folio", an iPhone-only PWA for logging stock trades, viewing holdings, and tracking TFSA/FHSA/RRSP contribution room and non-registered deposits. All data stays on the device.

**Architecture:** A static React + TypeScript app built with Vite and installed to the iPhone Home Screen. The money math lives in pure, unit-tested functions under `src/domain/`. Persistence is IndexedDB through Dexie (`src/db/`). The UI (`src/ui/`) reads live queries through one `useAppData()` hook and follows Apple HIG conventions: bottom tab bar, grouped lists, sheets, and semantic light/dark colors.

**Tech Stack:** React 19, TypeScript 5.9, Vite 7, vite-plugin-pwa 1.x, Dexie 4 + dexie-react-hooks, Vitest 3 + jsdom 26 + fake-indexeddb + Testing Library. Versions are pinned to ones that run on the local Node 20.20.

**Spec:** `docs/superpowers/specs/2026-12-08-stock-portfolio-tracker-design.md`

**Ground rules for the implementer**
- The global npm registry on this machine is an expired internal CodeArtifact feed. Task 1 adds a project `.npmrc` that points at `https://registry.npmjs.org/`. Don't touch the global config.
- `npm run dev` binds to `127.0.0.1` only. **Do not** add `--host` or expose the dev server on the LAN without asking the user.
- **Do not** push to GitHub or deploy anything without explicit user confirmation (Task 19).
- Run every command from `/Volumes/workspace/stock_app`.
- UI copy uses Apple title-style capitalization for buttons and titles ("Save Trade") and typographic apostrophes (’).

---

## File Structure

```
.npmrc, .gitignore, package.json, tsconfig.json, vite.config.ts, index.html, README.md
scripts/make-icons.mjs            # generates PNG app icons (no deps)
public/*.png                      # generated icons (committed)
.github/workflows/deploy.yml      # GitHub Pages deploy (Task 19, push only after confirmation)
src/main.tsx                      # entry: theme CSS, global CSS, persistence request
src/App.tsx                       # ErrorBoundary + ToastProvider + tab shell
src/test/setup.ts                 # fake-indexeddb, jest-dom, jsdom shims
src/test/fixtures.ts              # makeTrade / makeFlow builders for domain tests
src/test/helpers.tsx              # resetDb / renderApp / goToTab for UI tests
src/domain/types.ts               # all data types + labels
src/domain/id.ts                  # newId()
src/domain/dates.ts               # local-date helpers + date formatting
src/domain/format.ts              # money / percent / shares formatting
src/domain/holdings.ts            # average-cost holdings, valuation, totals
src/domain/tfsaLimits.ts          # TFSA annual limits 2009–2026
src/domain/room/common.ts         # flow filtering helpers
src/domain/room/tfsa.ts | fhsa.ts | rrsp.ts | nonreg.ts | summary.ts
src/domain/validation.ts          # form drafts, validation, draft<->entity
src/domain/backup.ts              # JSON export/parse/validate, backup reminder
src/db/db.ts                      # Dexie schema
src/db/repo.ts                    # all writes + settings + export/replace
src/ui/global.css                 # all styles
src/ui/theme/tokens.ts            # color tokens (light/dark) -> CSS variables
src/ui/theme/contrast.ts          # WCAG contrast ratio
src/ui/useAppData.ts              # live data hook
src/ui/backupActions.ts           # export file (share sheet / download), read file
src/ui/tint.ts                    # account-type tint style helper
src/ui/components/*.tsx           # Icons, TabBar, NavBar, Sheet, SegmentedControl, SwipeRow,
                                  # Toast, ProgressBar, ErrorBoundary, Delta, Form, Empty
src/ui/entry/*                    # EntrySheet (Trade | Cash) + forms
src/ui/screens/*                  # Portfolio, HoldingDetail, Activity, Room, Settings
src/ui/settings/*                 # AccountSheet, BaselineSheet, LimitsSheet
```

---

### Task 1: Scaffold the project

**Files:**
- Create: `.npmrc`, `.gitignore`, `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `scripts/make-icons.mjs`, `src/main.tsx`, `src/App.tsx`, `src/test/setup.ts`

- [ ] **Step 1: Create config files**

`.npmrc`
```
registry=https://registry.npmjs.org/
```

`.gitignore`
```
node_modules
dist
dev-dist
*.log
.DS_Store
build.log
```

`package.json`
```json
{
  "name": "folio",
  "private": true,
  "version": "0.1.0",
  "type": "module",
  "scripts": {
    "dev": "vite --host 127.0.0.1",
    "build": "tsc --noEmit && vite build",
    "preview": "vite preview --host 127.0.0.1",
    "test": "vitest run",
    "test:watch": "vitest",
    "typecheck": "tsc --noEmit",
    "icons": "node scripts/make-icons.mjs"
  },
  "dependencies": {
    "dexie": "^4.4.7",
    "dexie-react-hooks": "^4.4.0",
    "react": "^19.3.1",
    "react-dom": "^19.3.1"
  },
  "devDependencies": {
    "@testing-library/jest-dom": "^6.10.0",
    "@testing-library/react": "^16.3.3",
    "@testing-library/user-event": "^14.6.14",
    "@types/react": "^19.3.3",
    "@types/react-dom": "^19.3.0",
    "@vitejs/plugin-react": "^5.2.0",
    "fake-indexeddb": "^6.2.9",
    "jsdom": "^26.1.0",
    "typescript": "~5.9.3",
    "vite": "^7.3.8",
    "vite-plugin-pwa": "^1.3.0",
    "vitest": "^3.2.7"
  }
}
```

`tsconfig.json`
```json
{
  "compilerOptions": {
    "target": "ES2022",
    "lib": ["ES2022", "DOM", "DOM.Iterable"],
    "module": "ESNext",
    "moduleResolution": "bundler",
    "jsx": "react-jsx",
    "strict": true,
    "noUnusedLocals": true,
    "noUnusedParameters": true,
    "noFallthroughCasesInSwitch": true,
    "skipLibCheck": true,
    "isolatedModules": true,
    "resolveJsonModule": true,
    "noEmit": true,
    "types": ["vite/client", "vitest/globals"]
  },
  "include": ["src", "vite.config.ts"]
}
```

`vite.config.ts`
```ts
/// <reference types="vitest/config" />
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import { VitePWA } from 'vite-plugin-pwa';

export default defineConfig({
  base: './',
  plugins: [
    react(),
    VitePWA({
      registerType: 'autoUpdate',
      injectRegister: 'auto',
      includeAssets: ['apple-touch-icon.png'],
      manifest: {
        name: 'Folio',
        short_name: 'Folio',
        description: 'Track trades, holdings, and contribution room.',
        start_url: './',
        scope: './',
        display: 'standalone',
        background_color: '#F2F2F7',
        theme_color: '#F2F2F7',
        icons: [
          { src: 'icon-192.png', sizes: '192x192', type: 'image/png' },
          { src: 'icon-512.png', sizes: '512x512', type: 'image/png' },
        ],
      },
      workbox: { globPatterns: ['**/*.{js,css,html,png,svg}'] },
    }),
  ],
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['src/test/setup.ts'],
  },
});
```

`index.html`
```html
<!doctype html>
<html lang="en-CA">
  <head>
    <meta charset="UTF-8" />
    <meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
    <meta name="apple-mobile-web-app-capable" content="yes" />
    <meta name="mobile-web-app-capable" content="yes" />
    <meta name="apple-mobile-web-app-status-bar-style" content="default" />
    <meta name="apple-mobile-web-app-title" content="Folio" />
    <meta name="theme-color" content="#F2F2F7" media="(prefers-color-scheme: light)" />
    <meta name="theme-color" content="#000000" media="(prefers-color-scheme: dark)" />
    <link rel="apple-touch-icon" href="./apple-touch-icon.png" />
    <title>Folio</title>
  </head>
  <body>
    <div id="root"></div>
    <script type="module" src="/src/main.tsx"></script>
  </body>
</html>
```

- [ ] **Step 2: Create the icon generator and run it**

`scripts/make-icons.mjs`
```js
// Generates solid PNG app icons (blue background, three rising white bars) with no dependencies.
import { deflateSync } from 'node:zlib';
import { mkdirSync, writeFileSync } from 'node:fs';

const crcTable = Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});
const crc32 = (buf) => {
  let c = 0xffffffff;
  for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const len = Buffer.alloc(4);
  len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
  const crc = Buffer.alloc(4);
  crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
};
function png(size, colorAt) {
  const stride = size * 3 + 1;
  const raw = Buffer.alloc(stride * size);
  for (let y = 0; y < size; y++) {
    raw[y * stride] = 0;
    for (let x = 0; x < size; x++) {
      const [r, g, b] = colorAt(x / size, y / size);
      const o = y * stride + 1 + x * 3;
      raw[o] = r; raw[o + 1] = g; raw[o + 2] = b;
    }
  }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(size, 0);
  ihdr.writeUInt32BE(size, 4);
  ihdr[8] = 8; ihdr[9] = 2; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
}
const BG = [0, 102, 204];
const FG = [255, 255, 255];
const bars = [
  { x0: 0.22, x1: 0.36, top: 0.58 },
  { x0: 0.43, x1: 0.57, top: 0.44 },
  { x0: 0.64, x1: 0.78, top: 0.28 },
];
const art = (u, v) => (bars.some((b) => u >= b.x0 && u < b.x1 && v >= b.top && v < 0.76) ? FG : BG);

mkdirSync('public', { recursive: true });
for (const [name, size] of [['apple-touch-icon.png', 180], ['icon-192.png', 192], ['icon-512.png', 512]]) {
  writeFileSync(`public/${name}`, png(size, art));
}
console.log('icons written to public/');
```

Run: `npm run icons`
Expected: `icons written to public/` and three PNGs in `public/`.

- [ ] **Step 3: Create a minimal entry, a placeholder App, and the test setup**

`src/main.tsx`
```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

`src/App.tsx` (replaced in Task 12)
```tsx
export default function App() {
  return <h1>Folio</h1>;
}
```

`src/test/setup.ts`
```ts
import 'fake-indexeddb/auto';
import '@testing-library/jest-dom/vitest';

// jsdom doesn't implement scrolling.
window.scrollTo = (() => {}) as typeof window.scrollTo;
```

- [ ] **Step 4: Install and build**

Run: `npm install`
Expected: completes with no `E401`. If you see `E401`, confirm that `.npmrc` exists in the project root.

Run: `npm run build`
Expected: `tsc` passes and Vite prints `✓ built in …` plus PWA lines (`sw.js`, `manifest.webmanifest`).

- [ ] **Step 5: Commit**

```bash
git add .npmrc .gitignore package.json package-lock.json tsconfig.json vite.config.ts index.html scripts public src
git commit -m "chore: scaffold Vite React TS PWA"
```

---

### Task 2: Domain types, ids, dates, formatting

**Files:**
- Create: `src/domain/types.ts`, `src/domain/id.ts`, `src/domain/dates.ts`, `src/domain/format.ts`, `src/test/fixtures.ts`
- Test: `src/domain/dates.test.ts`, `src/domain/format.test.ts`

- [ ] **Step 1: Write types, id, and fixtures (no behavior to test)**

`src/domain/types.ts`
```ts
export type AccountType = 'TFSA' | 'FHSA' | 'RRSP' | 'NONREG';
export type RegisteredType = Exclude<AccountType, 'NONREG'>;
export type Currency = 'CAD' | 'USD';

export const ACCOUNT_TYPES: AccountType[] = ['TFSA', 'FHSA', 'RRSP', 'NONREG'];
export const REGISTERED_TYPES: RegisteredType[] = ['TFSA', 'FHSA', 'RRSP'];
export const CURRENCIES: Currency[] = ['CAD', 'USD'];
export const ACCOUNT_TYPE_LABEL: Record<AccountType, string> = {
  TFSA: 'TFSA',
  FHSA: 'FHSA',
  RRSP: 'RRSP',
  NONREG: 'Non-registered',
};

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  createdAt: string; // ISO instant
}

export interface Trade {
  id: string;
  accountId: string;
  side: 'BUY' | 'SELL';
  ticker: string; // uppercased
  currency: Currency;
  shares: number; // > 0, fractional allowed
  price: number; // per share, trade currency, >= 0
  fee: number; // trade currency, >= 0
  executedAt: string; // local "YYYY-MM-DDTHH:mm"
  note?: string;
}

export type CashFlowKind = 'DEPOSIT' | 'WITHDRAWAL' | 'TRANSFER_IN' | 'TRANSFER_OUT';
export const CASH_FLOW_KINDS: CashFlowKind[] = ['DEPOSIT', 'WITHDRAWAL', 'TRANSFER_IN', 'TRANSFER_OUT'];
export const CASH_FLOW_LABEL: Record<CashFlowKind, string> = {
  DEPOSIT: 'Deposit',
  WITHDRAWAL: 'Withdrawal',
  TRANSFER_IN: 'Transfer in',
  TRANSFER_OUT: 'Transfer out',
};

export interface CashFlow {
  id: string;
  accountId: string;
  kind: CashFlowKind;
  amountCad: number; // > 0
  date: string; // local "YYYY-MM-DD"
  note?: string;
}

export interface Price {
  ticker: string;
  currency: Currency;
  price: number;
  updatedAt: string; // ISO instant
}

export interface RoomBaseline {
  type: RegisteredType;
  roomCad: number;
  asOf: string; // "YYYY-MM-DD"; only activity strictly after this date counts
  fhsaLifetimeContributed?: number; // FHSA only: total contributed up to asOf
}

export interface Settings {
  usdCadRate: number; // CAD per 1 USD
  tfsaAnnualLimits: Record<number, number>;
  lastBackupAt?: string; // ISO instant
  lastAccountId?: string; // default account for new entries
}

export interface AppData {
  accounts: Account[];
  trades: Trade[];
  cashFlows: CashFlow[];
  prices: Price[];
  baselines: RoomBaseline[];
  settings: Settings;
}
```

`src/domain/id.ts`
```ts
export const newId = (): string => crypto.randomUUID();
```

`src/test/fixtures.ts`
```ts
import type { CashFlow, Trade } from '../domain/types';

let n = 0;

export function makeTrade(p: Partial<Trade> = {}): Trade {
  n += 1;
  return {
    id: `t${n}`,
    accountId: 'a1',
    side: 'BUY',
    ticker: 'VFV.TO',
    currency: 'CAD',
    shares: 10,
    price: 100,
    fee: 0,
    executedAt: '2026-01-05T10:00',
    ...p,
  };
}

export function makeFlow(p: Partial<CashFlow> = {}): CashFlow {
  n += 1;
  return {
    id: `c${n}`,
    accountId: 'a1',
    kind: 'DEPOSIT',
    amountCad: 1000,
    date: '2026-02-01',
    ...p,
  };
}
```

- [ ] **Step 2: Write failing tests for dates and format**

`src/domain/dates.test.ts`
```ts
import { describe, expect, it } from 'vitest';
import { formatDate, formatMonth, formatShortDate, monthKey, nowLocalDateTime, todayIso, yearOf } from './dates';

describe('dates', () => {
  it('extracts the year', () => {
    expect(yearOf('2026-12-08')).toBe(2026);
    expect(yearOf('2027-01-01T09:30')).toBe(2027);
  });
  it('formats local today and now', () => {
    expect(todayIso(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(nowLocalDateTime(new Date(2026, 0, 5, 9, 7))).toBe('2026-01-05T09:07');
  });
  it('builds month keys and labels', () => {
    expect(monthKey('2026-12-08T10:00')).toBe('2026-12');
    expect(formatMonth('2026-12')).toBe('December 2026');
  });
  it('formats dates', () => {
    expect(formatDate('2026-12-08')).toBe('Dec 8, 2026');
    expect(formatShortDate('2026-12-08T10:00')).toBe('Dec 8');
  });
});
```

`src/domain/format.test.ts`
```ts
import { describe, expect, it } from 'vitest';
import { formatMoney, formatPercent, formatShares, formatSignedMoney } from './format';

describe('format', () => {
  it('formats money by currency', () => {
    expect(formatMoney(1234.5)).toBe('$1,234.50');
    expect(formatMoney(1234.5, 'USD')).toBe('US$1,234.50');
    expect(formatMoney(-0.001)).toBe('$0.00');
  });
  it('formats signed money with a real minus sign', () => {
    expect(formatSignedMoney(12)).toBe('+$12.00');
    expect(formatSignedMoney(-12)).toBe('−$12.00');
    expect(formatSignedMoney(0)).toBe('$0.00');
  });
  it('formats percent from a ratio', () => {
    expect(formatPercent(0.0321)).toBe('+3.21%');
    expect(formatPercent(-0.5)).toBe('−50.00%');
    expect(formatPercent(0)).toBe('0.00%');
  });
  it('formats fractional shares', () => {
    expect(formatShares(1234.1234567)).toBe('1,234.123457');
    expect(formatShares(10)).toBe('10');
  });
});
```

- [ ] **Step 3: Run tests to verify they fail**

Run: `npx vitest run src/domain`
Expected: FAIL, `Failed to resolve import "./dates"` / `"./format"`.

- [ ] **Step 4: Implement dates and format**

`src/domain/dates.ts`
```ts
const pad = (n: number) => String(n).padStart(2, '0');

export const yearOf = (iso: string): number => Number(iso.slice(0, 4));

export function todayIso(now: Date = new Date()): string {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

export function nowLocalDateTime(now: Date = new Date()): string {
  return `${todayIso(now)}T${pad(now.getHours())}:${pad(now.getMinutes())}`;
}

export const monthKey = (iso: string): string => iso.slice(0, 7);

/** Parses a local "YYYY-MM-DD" or "YYYY-MM-DDTHH:mm" string without timezone shifts. */
function parseLocal(iso: string): Date {
  const [datePart, timePart] = iso.split('T');
  const [y, m, d] = datePart.split('-').map(Number);
  const [hh, mm] = (timePart ?? '00:00').split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm);
}

const monthFmt = new Intl.DateTimeFormat('en-CA', { month: 'long', year: 'numeric' });
const dateFmt = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric', year: 'numeric' });
const shortFmt = new Intl.DateTimeFormat('en-CA', { month: 'short', day: 'numeric' });

export const formatMonth = (key: string): string => monthFmt.format(parseLocal(`${key}-01`));
export const formatDate = (iso: string): string => dateFmt.format(parseLocal(iso));
export const formatShortDate = (iso: string): string => shortFmt.format(parseLocal(iso));
/** For real instants such as `updatedAt` / `lastBackupAt` (ISO with timezone). */
export const formatInstant = (iso: string): string => dateFmt.format(new Date(iso));
```

`src/domain/format.ts`
```ts
import type { Currency } from './types';

const moneyFormats = new Map<Currency, Intl.NumberFormat>();
const sharesFormat = new Intl.NumberFormat('en-CA', { maximumFractionDigits: 6 });
const MINUS = '−';

export function formatMoney(amount: number, currency: Currency = 'CAD'): string {
  let f = moneyFormats.get(currency);
  if (!f) {
    f = new Intl.NumberFormat('en-CA', { style: 'currency', currency });
    moneyFormats.set(currency, f);
  }
  return f.format(Math.abs(amount) < 0.005 ? 0 : amount);
}

export function formatSignedMoney(amount: number, currency: Currency = 'CAD'): string {
  if (Math.abs(amount) < 0.005) return formatMoney(0, currency);
  const s = formatMoney(Math.abs(amount), currency);
  return amount > 0 ? `+${s}` : `${MINUS}${s}`;
}

export function formatPercent(ratio: number): string {
  const v = ratio * 100;
  if (Math.abs(v) < 0.005) return '0.00%';
  const s = `${Math.abs(v).toFixed(2)}%`;
  return v > 0 ? `+${s}` : `${MINUS}${s}`;
}

export const formatShares = (n: number): string => sharesFormat.format(n);
```

- [ ] **Step 5: Run tests to verify they pass**

Run: `npx vitest run src/domain`
Expected: PASS (8 tests).

- [ ] **Step 6: Commit**

```bash
git add src/domain src/test/fixtures.ts
git commit -m "feat(domain): types, dates, and formatting"
```

---

### Task 3: Holdings, valuation, and portfolio totals

**Files:**
- Create: `src/domain/holdings.ts`
- Test: `src/domain/holdings.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/domain/holdings.test.ts`
```ts
import { describe, expect, it } from 'vitest';
import { makeTrade } from '../test/fixtures';
import type { Price } from './types';
import { computeHoldings, portfolioTotals, sharesHeldAt, toCad, valueHolding } from './holdings';

const price = (ticker: string, p: number, currency: 'CAD' | 'USD' = 'CAD'): Price => ({
  ticker, currency, price: p, updatedAt: '2026-12-01T00:00:00.000Z',
});

describe('computeHoldings', () => {
  it('includes fees in average cost', () => {
    const [h] = computeHoldings([makeTrade({ shares: 10, price: 100, fee: 5 })]);
    expect(h.shares).toBe(10);
    expect(h.totalCost).toBe(1005);
    expect(h.avgCost).toBeCloseTo(100.5);
  });

  it('averages buys and realizes gains on partial sells', () => {
    const [h] = computeHoldings([
      makeTrade({ shares: 10, price: 100, executedAt: '2026-01-01T10:00' }),
      makeTrade({ shares: 10, price: 120, executedAt: '2026-01-02T10:00' }),
      makeTrade({ side: 'SELL', shares: 5, price: 130, fee: 2, executedAt: '2026-01-03T10:00' }),
    ]);
    expect(h.realized).toBeCloseTo(98); // 650 - 2 - 5*110
    expect(h.shares).toBe(15);
    expect(h.totalCost).toBeCloseTo(1650);
    expect(h.avgCost).toBeCloseTo(110);
  });

  it('resets cost after a full sell, then rebuys fresh', () => {
    const [h] = computeHoldings([
      makeTrade({ shares: 10, price: 10, executedAt: '2026-01-01T10:00' }),
      makeTrade({ side: 'SELL', shares: 10, price: 12, executedAt: '2026-01-02T10:00' }),
      makeTrade({ shares: 5, price: 20, executedAt: '2026-01-03T10:00' }),
    ]);
    expect(h.realized).toBeCloseTo(20);
    expect(h.shares).toBe(5);
    expect(h.avgCost).toBeCloseTo(20);
  });

  it('handles fractional shares down to exactly zero', () => {
    const [h] = computeHoldings([
      makeTrade({ shares: 0.1, price: 3, executedAt: '2026-01-01T10:00' }),
      makeTrade({ shares: 0.1, price: 3, executedAt: '2026-01-01T10:01' }),
      makeTrade({ shares: 0.1, price: 3, executedAt: '2026-01-01T10:02' }),
      makeTrade({ side: 'SELL', shares: 0.3, price: 4, executedAt: '2026-01-02T10:00' }),
    ]);
    expect(h.shares).toBe(0);
    expect(h.totalCost).toBe(0);
    expect(h.realized).toBeCloseTo(0.3);
  });

  it('flags an oversell instead of going negative', () => {
    const [h] = computeHoldings([
      makeTrade({ shares: 5, executedAt: '2026-01-01T10:00' }),
      makeTrade({ side: 'SELL', shares: 6, executedAt: '2026-01-02T10:00' }),
    ]);
    expect(h.invalid).toBe(true);
    expect(h.shares).toBe(5);
  });

  it('replays trades in executedAt order regardless of input order', () => {
    const [h] = computeHoldings([
      makeTrade({ side: 'SELL', shares: 5, price: 10, executedAt: '2026-01-02T10:00' }),
      makeTrade({ shares: 5, price: 8, executedAt: '2026-01-01T10:00' }),
    ]);
    expect(h.invalid).toBe(false);
    expect(h.realized).toBeCloseTo(10);
  });

  it('keeps holdings separate per account and currency', () => {
    const hs = computeHoldings([
      makeTrade({ accountId: 'a1', ticker: 'AAPL', currency: 'USD' }),
      makeTrade({ accountId: 'a2', ticker: 'AAPL', currency: 'USD' }),
      makeTrade({ accountId: 'a1', ticker: 'AAPL', currency: 'CAD' }),
    ]);
    expect(hs).toHaveLength(3);
  });
});

describe('valuation', () => {
  it('returns nulls without a price or with a currency mismatch', () => {
    const [h] = computeHoldings([makeTrade()]);
    expect(valueHolding(h, undefined)).toEqual({ marketValue: null, unrealized: null, unrealizedPct: null });
    expect(valueHolding(h, price('VFV.TO', 110, 'USD')).marketValue).toBeNull();
  });

  it('computes market value and unrealized gain', () => {
    const [h] = computeHoldings([makeTrade({ shares: 10, price: 100 })]);
    const v = valueHolding(h, price('VFV.TO', 110));
    expect(v.marketValue).toBe(1100);
    expect(v.unrealized).toBe(100);
    expect(v.unrealizedPct).toBeCloseTo(0.1);
  });

  it('converts USD to CAD', () => {
    expect(toCad(100, 'USD', 1.4)).toBeCloseTo(140);
    expect(toCad(100, 'CAD', 1.4)).toBe(100);
  });

  it('totals in CAD, counting unpriced holdings at cost', () => {
    const hs = computeHoldings([
      makeTrade({ ticker: 'VFV.TO', shares: 10, price: 100 }),
      makeTrade({ ticker: 'AAPL', currency: 'USD', shares: 2, price: 200 }),
      makeTrade({ ticker: 'XEQT.TO', shares: 1, price: 30 }),
    ]);
    const prices = new Map([
      ['VFV.TO', price('VFV.TO', 110)],
      ['AAPL', price('AAPL', 250, 'USD')],
    ]);
    const t = portfolioTotals(hs, prices, 1.4);
    expect(t.valueCad).toBeCloseTo(1100 + 700 + 30);
    expect(t.unrealizedCad).toBeCloseTo(100 + 140);
    expect(t.unrealizedPct).toBeCloseTo(240 / 1560);
    expect(t.unpricedCount).toBe(1);
  });
});

describe('sharesHeldAt', () => {
  it('counts only earlier trades and can exclude the trade being edited', () => {
    const trades = [
      makeTrade({ id: 'b1', shares: 10, executedAt: '2026-01-01T10:00' }),
      makeTrade({ id: 's1', side: 'SELL', shares: 4, executedAt: '2026-02-01T10:00' }),
      makeTrade({ id: 'b2', shares: 1, executedAt: '2026-03-01T10:00' }),
    ];
    expect(sharesHeldAt(trades, 'a1', 'VFV.TO', 'CAD', '2026-02-15T00:00')).toBe(6);
    expect(sharesHeldAt(trades, 'a1', 'VFV.TO', 'CAD', '2026-02-15T00:00', 's1')).toBe(10);
    expect(sharesHeldAt(trades, 'a1', 'AAPL', 'USD', '2026-12-01T00:00')).toBe(0);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/domain/holdings.test.ts`
Expected: FAIL, `Failed to resolve import "./holdings"`.

- [ ] **Step 3: Implement holdings**

`src/domain/holdings.ts`
```ts
import type { Currency, Price, Trade } from './types';

export const EPS = 1e-9;

export interface Holding {
  key: string;
  accountId: string;
  ticker: string;
  currency: Currency;
  shares: number;
  totalCost: number; // book cost incl. fees, trade currency
  avgCost: number;
  realized: number; // trade currency
  invalid: boolean; // a sell exceeded shares held
  trades: Trade[]; // chronological
}

export const holdingKey = (accountId: string, ticker: string, currency: Currency): string =>
  `${accountId}|${ticker}|${currency}`;

export function computeHoldings(trades: Trade[]): Holding[] {
  const sorted = [...trades].sort((a, b) => a.executedAt.localeCompare(b.executedAt));
  const byKey = new Map<string, Holding>();
  for (const t of sorted) {
    const key = holdingKey(t.accountId, t.ticker, t.currency);
    let h = byKey.get(key);
    if (!h) {
      h = {
        key, accountId: t.accountId, ticker: t.ticker, currency: t.currency,
        shares: 0, totalCost: 0, avgCost: 0, realized: 0, invalid: false, trades: [],
      };
      byKey.set(key, h);
    }
    h.trades.push(t);
    if (t.side === 'BUY') {
      h.totalCost += t.shares * t.price + t.fee;
      h.shares += t.shares;
    } else if (t.shares > h.shares + EPS) {
      h.invalid = true;
    } else {
      const avg = h.shares > EPS ? h.totalCost / h.shares : 0;
      h.realized += t.shares * t.price - t.fee - avg * t.shares;
      h.totalCost -= avg * t.shares;
      h.shares -= t.shares;
      if (h.shares <= EPS) {
        h.shares = 0;
        h.totalCost = 0;
      }
    }
    h.avgCost = h.shares > EPS ? h.totalCost / h.shares : 0;
  }
  return [...byKey.values()];
}

export function sharesHeldAt(
  trades: Trade[], accountId: string, ticker: string, currency: Currency, at: string, excludeId?: string,
): number {
  const key = holdingKey(accountId, ticker, currency);
  const relevant = trades.filter(
    (t) => t.id !== excludeId && t.executedAt <= at && holdingKey(t.accountId, t.ticker, t.currency) === key,
  );
  return computeHoldings(relevant)[0]?.shares ?? 0;
}

export interface Valuation {
  marketValue: number | null;
  unrealized: number | null;
  unrealizedPct: number | null;
}

export function valueHolding(h: Holding, price: Price | undefined): Valuation {
  if (!price || price.currency !== h.currency) return { marketValue: null, unrealized: null, unrealizedPct: null };
  const marketValue = h.shares * price.price;
  const unrealized = marketValue - h.totalCost;
  return { marketValue, unrealized, unrealizedPct: h.totalCost > EPS ? unrealized / h.totalCost : null };
}

export const toCad = (amount: number, currency: Currency, usdCadRate: number): number =>
  currency === 'USD' ? amount * usdCadRate : amount;

export interface PortfolioTotals {
  valueCad: number; // priced at market + unpriced at cost
  costCad: number;
  unrealizedCad: number; // priced holdings only
  unrealizedPct: number | null;
  realizedCad: number;
  unpricedCount: number;
}

export function portfolioTotals(holdings: Holding[], prices: Map<string, Price>, usdCadRate: number): PortfolioTotals {
  let valueCad = 0, costCad = 0, unrealizedCad = 0, pricedCost = 0, realizedCad = 0, unpricedCount = 0;
  for (const h of holdings) {
    realizedCad += toCad(h.realized, h.currency, usdCadRate);
    if (h.shares <= EPS) continue;
    const cost = toCad(h.totalCost, h.currency, usdCadRate);
    costCad += cost;
    const v = valueHolding(h, prices.get(h.ticker));
    if (v.marketValue === null || v.unrealized === null) {
      unpricedCount += 1;
      valueCad += cost;
    } else {
      valueCad += toCad(v.marketValue, h.currency, usdCadRate);
      unrealizedCad += toCad(v.unrealized, h.currency, usdCadRate);
      pricedCost += cost;
    }
  }
  return {
    valueCad, costCad, unrealizedCad, realizedCad, unpricedCount,
    unrealizedPct: pricedCost > EPS ? unrealizedCad / pricedCost : null,
  };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/domain/holdings.test.ts`
Expected: PASS (12 tests).

- [ ] **Step 5: Commit**

```bash
git add src/domain/holdings.ts src/domain/holdings.test.ts
git commit -m "feat(domain): average-cost holdings and portfolio totals"
```

---

### Task 4: TFSA limits and TFSA room

**Files:**
- Create: `src/domain/tfsaLimits.ts`, `src/domain/room/common.ts`, `src/domain/room/tfsa.ts`
- Test: `src/domain/room/tfsa.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/domain/room/tfsa.test.ts`
```ts
import { describe, expect, it } from 'vitest';
import { makeFlow } from '../../test/fixtures';
import { TFSA_ANNUAL_LIMITS } from '../tfsaLimits';
import type { RoomBaseline } from '../types';
import { tfsaRoom } from './tfsa';

const base: RoomBaseline = { type: 'TFSA', roomCad: 10000, asOf: '2026-01-15' };
const limits = { ...TFSA_ANNUAL_LIMITS, 2027: 7000 };

describe('tfsaRoom', () => {
  it('subtracts deposits after the baseline date', () => {
    const r = tfsaRoom(base, [makeFlow({ amountCad: 3000, date: '2026-03-01' })], limits, '2026-12-08');
    expect(r.remaining).toBe(7000);
    expect(r.depositsThisYear).toBe(3000);
    expect(r.withdrawalsReturningNextYear).toBe(0);
    expect(r.missingLimitYears).toEqual([]);
  });

  it('restores withdrawals on Jan 1 of the next year and adds the new limit', () => {
    const flows = [makeFlow({ kind: 'WITHDRAWAL', amountCad: 2000, date: '2026-06-01' })];
    const now = tfsaRoom(base, flows, limits, '2026-12-08');
    expect(now.remaining).toBe(10000);
    expect(now.withdrawalsReturningNextYear).toBe(2000);
    const next = tfsaRoom(base, flows, limits, '2027-01-01');
    expect(next.remaining).toBe(19000);
    expect(next.withdrawalsReturningNextYear).toBe(0);
  });

  it('ignores flows on or before the baseline date and future-dated flows', () => {
    const flows = [
      makeFlow({ amountCad: 500, date: '2026-01-10' }),
      makeFlow({ amountCad: 500, date: '2026-01-15' }),
      makeFlow({ amountCad: 500, date: '2026-12-31' }),
    ];
    expect(tfsaRoom(base, flows, limits, '2026-12-08').remaining).toBe(10000);
  });

  it('ignores transfers between institutions', () => {
    const flows = [
      makeFlow({ kind: 'TRANSFER_OUT', amountCad: 4000, date: '2026-05-01' }),
      makeFlow({ kind: 'TRANSFER_IN', amountCad: 4000, date: '2026-05-02' }),
    ];
    expect(tfsaRoom(base, flows, limits, '2027-02-01').remaining).toBe(17000);
  });

  it('reports years with no limit entered', () => {
    const r = tfsaRoom(base, [], TFSA_ANNUAL_LIMITS, '2028-01-02');
    expect(r.missingLimitYears).toEqual([2027, 2028]);
    expect(r.remaining).toBe(10000);
  });

  it('goes negative when over-contributed', () => {
    const r = tfsaRoom(base, [makeFlow({ amountCad: 12000, date: '2026-02-01' })], limits, '2026-12-08');
    expect(r.remaining).toBe(-2000);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/domain/room/tfsa.test.ts`
Expected: FAIL, `Failed to resolve import`.

- [ ] **Step 3: Implement**

`src/domain/tfsaLimits.ts`
```ts
/** CRA TFSA annual dollar limits. New years are added by the user in Settings. */
export const TFSA_ANNUAL_LIMITS: Record<number, number> = {
  2009: 5000, 2010: 5000, 2011: 5000, 2012: 5000,
  2013: 5500, 2014: 5500, 2015: 10000,
  2016: 5500, 2017: 5500, 2018: 5500,
  2019: 6000, 2020: 6000, 2021: 6000, 2022: 6000,
  2023: 6500, 2024: 7000, 2025: 7000, 2026: 7000,
};
```

`src/domain/room/common.ts`
```ts
import { yearOf } from '../dates';
import type { CashFlow } from '../types';

/** Deposits/withdrawals strictly after `asOf` and on or before `today`. Transfers never count. */
export function countedFlows(flows: CashFlow[], asOf: string, today: string): CashFlow[] {
  return flows.filter(
    (f) => (f.kind === 'DEPOSIT' || f.kind === 'WITHDRAWAL') && f.date > asOf && f.date <= today,
  );
}

export function sumKind(flows: CashFlow[], kind: 'DEPOSIT' | 'WITHDRAWAL', year?: number): number {
  return flows
    .filter((f) => f.kind === kind && (year === undefined || yearOf(f.date) === year))
    .reduce((s, f) => s + f.amountCad, 0);
}
```

`src/domain/room/tfsa.ts`
```ts
import { yearOf } from '../dates';
import type { CashFlow, RoomBaseline } from '../types';
import { countedFlows, sumKind } from './common';

export interface TfsaRoom {
  remaining: number;
  depositsThisYear: number;
  withdrawalsReturningNextYear: number;
  missingLimitYears: number[];
}

/** `flows` must already be limited to TFSA accounts. */
export function tfsaRoom(
  baseline: RoomBaseline, flows: CashFlow[], limits: Record<number, number>, today: string,
): TfsaRoom {
  const counted = countedFlows(flows, baseline.asOf, today);
  const thisYear = yearOf(today);
  let remaining = baseline.roomCad;
  const missingLimitYears: number[] = [];
  for (let y = yearOf(baseline.asOf) + 1; y <= thisYear; y++) {
    const limit = limits[y];
    if (limit === undefined) missingLimitYears.push(y);
    else remaining += limit;
    remaining += sumKind(counted, 'WITHDRAWAL', y - 1);
  }
  remaining -= sumKind(counted, 'DEPOSIT');
  return {
    remaining,
    depositsThisYear: sumKind(counted, 'DEPOSIT', thisYear),
    withdrawalsReturningNextYear: sumKind(counted, 'WITHDRAWAL', thisYear),
    missingLimitYears,
  };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/domain/room/tfsa.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 5: Commit**

```bash
git add src/domain/tfsaLimits.ts src/domain/room
git commit -m "feat(domain): TFSA contribution room"
```

---

### Task 5: FHSA room

**Files:**
- Create: `src/domain/room/fhsa.ts`
- Test: `src/domain/room/fhsa.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/domain/room/fhsa.test.ts`
```ts
import { describe, expect, it } from 'vitest';
import { makeFlow } from '../../test/fixtures';
import type { RoomBaseline } from '../types';
import { fhsaRoom } from './fhsa';

const base = (p: Partial<RoomBaseline> = {}): RoomBaseline => ({
  type: 'FHSA', roomCad: 8000, asOf: '2026-01-10', fhsaLifetimeContributed: 0, ...p,
});

describe('fhsaRoom', () => {
  it('subtracts deposits this year', () => {
    const r = fhsaRoom(base(), [makeFlow({ amountCad: 5000, date: '2026-02-01' })], '2026-12-08');
    expect(r.remaining).toBe(3000);
    expect(r.depositsThisYear).toBe(5000);
    expect(r.lifetimeContributed).toBe(5000);
    expect(r.lifetimeRemaining).toBe(35000);
  });

  it('carries unused room into the next year', () => {
    const flows = [
      makeFlow({ amountCad: 5000, date: '2026-02-01' }),
      makeFlow({ amountCad: 1000, date: '2027-02-01' }),
    ];
    const r = fhsaRoom(base(), flows, '2027-03-01');
    expect(r.remaining).toBe(10000); // 8000 + 3000 carry - 1000
    expect(r.lifetimeContributed).toBe(6000);
  });

  it('caps carry-forward at $8,000', () => {
    const r = fhsaRoom(base({ roomCad: 16000 }), [], '2027-06-01');
    expect(r.remaining).toBe(16000);
  });

  it('caps room by the $40,000 lifetime limit', () => {
    const r = fhsaRoom(
      base({ fhsaLifetimeContributed: 30000 }),
      [makeFlow({ amountCad: 8000, date: '2026-03-01' })],
      '2027-06-01',
    );
    expect(r.remaining).toBe(2000);
    expect(r.lifetimeRemaining).toBe(2000);
  });

  it('absorbs an over-contribution from next year’s new room', () => {
    const flows = [makeFlow({ amountCad: 9000, date: '2026-03-01' })];
    expect(fhsaRoom(base(), flows, '2026-12-08').remaining).toBe(-1000);
    expect(fhsaRoom(base(), flows, '2027-06-01').remaining).toBe(7000);
  });

  it('never restores room for withdrawals', () => {
    const flows = [
      makeFlow({ amountCad: 8000, date: '2026-03-01' }),
      makeFlow({ kind: 'WITHDRAWAL', amountCad: 3000, date: '2026-04-01' }),
    ];
    expect(fhsaRoom(base(), flows, '2026-12-08').remaining).toBe(0);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/domain/room/fhsa.test.ts`
Expected: FAIL, `Failed to resolve import "./fhsa"`.

- [ ] **Step 3: Implement**

`src/domain/room/fhsa.ts`
```ts
import { yearOf } from '../dates';
import type { CashFlow, RoomBaseline } from '../types';
import { countedFlows, sumKind } from './common';

export const FHSA_ANNUAL = 8000;
export const FHSA_CARRY_MAX = 8000;
export const FHSA_LIFETIME = 40000;

export interface FhsaRoom {
  remaining: number;
  depositsThisYear: number;
  lifetimeContributed: number;
  lifetimeRemaining: number;
}

/** `flows` must already be limited to FHSA accounts. Assumes the account stays open. */
export function fhsaRoom(baseline: RoomBaseline, flows: CashFlow[], today: string): FhsaRoom {
  const counted = countedFlows(flows, baseline.asOf, today);
  const thisYear = yearOf(today);
  let lifetime = baseline.fhsaLifetimeContributed ?? 0;
  let available = Math.min(baseline.roomCad, Math.max(FHSA_LIFETIME - lifetime, 0));
  for (let y = yearOf(baseline.asOf); y < thisYear; y++) {
    const deposited = sumKind(counted, 'DEPOSIT', y);
    lifetime += deposited;
    // Negative carry = over-contribution, absorbed by next year's new room.
    const carry = Math.min(available - deposited, FHSA_CARRY_MAX);
    available = Math.min(FHSA_ANNUAL + carry, Math.max(FHSA_LIFETIME - lifetime, 0));
  }
  const depositsThisYear = sumKind(counted, 'DEPOSIT', thisYear);
  lifetime += depositsThisYear;
  return {
    remaining: available - depositsThisYear,
    depositsThisYear,
    lifetimeContributed: lifetime,
    lifetimeRemaining: FHSA_LIFETIME - lifetime,
  };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/domain/room/fhsa.test.ts`
Expected: PASS (6 tests).

- [ ] **Step 5: Commit**

```bash
git add src/domain/room/fhsa.ts src/domain/room/fhsa.test.ts
git commit -m "feat(domain): FHSA contribution room"
```

---

### Task 6: RRSP room, non-registered totals, room summary

**Files:**
- Create: `src/domain/room/rrsp.ts`, `src/domain/room/nonreg.ts`, `src/domain/room/summary.ts`
- Test: `src/domain/room/rrsp.test.ts`, `src/domain/room/summary.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/domain/room/rrsp.test.ts`
```ts
import { describe, expect, it } from 'vitest';
import { makeFlow } from '../../test/fixtures';
import type { RoomBaseline } from '../types';
import { nonRegTotals } from './nonreg';
import { rrspRoom } from './rrsp';

const base: RoomBaseline = { type: 'RRSP', roomCad: 10000, asOf: '2026-03-02' };
const dep = (amountCad: number) => makeFlow({ amountCad, date: '2026-05-01' });

describe('rrspRoom', () => {
  it('is OK while room remains', () => {
    const r = rrspRoom(base, [dep(9000)], '2026-12-08');
    expect(r).toEqual({ remaining: 1000, depositsSinceAsOf: 9000, status: 'OK', overBy: 0 });
  });
  it('uses the $2,000 buffer before being over', () => {
    expect(rrspRoom(base, [dep(11500)], '2026-12-08').status).toBe('USING_BUFFER');
    const over = rrspRoom(base, [dep(12500)], '2026-12-08');
    expect(over.status).toBe('OVER');
    expect(over.overBy).toBe(500);
  });
  it('does not restore room for withdrawals', () => {
    const r = rrspRoom(base, [dep(5000), makeFlow({ kind: 'WITHDRAWAL', amountCad: 5000, date: '2026-06-01' })], '2026-12-08');
    expect(r.remaining).toBe(5000);
  });
});

describe('nonRegTotals', () => {
  it('sums deposits and withdrawals, ignoring transfers', () => {
    const t = nonRegTotals([
      makeFlow({ amountCad: 1000 }),
      makeFlow({ kind: 'WITHDRAWAL', amountCad: 300 }),
      makeFlow({ kind: 'TRANSFER_IN', amountCad: 5000 }),
    ]);
    expect(t).toEqual({ deposited: 1000, withdrawn: 300, net: 700 });
  });
});
```

`src/domain/room/summary.test.ts`
```ts
import { describe, expect, it } from 'vitest';
import { makeFlow } from '../../test/fixtures';
import { TFSA_ANNUAL_LIMITS } from '../tfsaLimits';
import type { Account, RoomBaseline } from '../types';
import { roomSummary } from './summary';

const acct = (id: string, type: Account['type']): Account => ({ id, name: id, type, createdAt: '2026-01-01T00:00:00Z' });

describe('roomSummary', () => {
  it('combines accounts of the same type and keeps types apart', () => {
    const accounts = [acct('t1', 'TFSA'), acct('t2', 'TFSA'), acct('r1', 'RRSP'), acct('n1', 'NONREG')];
    const flows = [
      makeFlow({ accountId: 't1', amountCad: 1000, date: '2026-02-01' }),
      makeFlow({ accountId: 't2', amountCad: 1000, date: '2026-03-01' }),
      makeFlow({ accountId: 'r1', amountCad: 4000, date: '2026-04-01' }),
      makeFlow({ accountId: 'n1', amountCad: 250, date: '2026-04-01' }),
    ];
    const baselines: RoomBaseline[] = [
      { type: 'TFSA', roomCad: 10000, asOf: '2026-01-01' },
      { type: 'RRSP', roomCad: 5000, asOf: '2026-01-01' },
    ];
    const s = roomSummary(accounts, flows, baselines, TFSA_ANNUAL_LIMITS, '2026-12-08');
    expect(s.TFSA?.remaining).toBe(8000);
    expect(s.RRSP?.remaining).toBe(1000);
    expect(s.FHSA).toBeNull();
    expect(s.NONREG.deposited).toBe(250);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/domain/room`
Expected: FAIL for `rrsp.test.ts` and `summary.test.ts` (imports unresolved).

- [ ] **Step 3: Implement**

`src/domain/room/rrsp.ts`
```ts
import type { CashFlow, RoomBaseline } from '../types';
import { countedFlows, sumKind } from './common';

export const RRSP_BUFFER = 2000;
export type RrspStatus = 'OK' | 'USING_BUFFER' | 'OVER';

export interface RrspRoom {
  remaining: number;
  depositsSinceAsOf: number;
  status: RrspStatus;
  overBy: number; // amount beyond the $2,000 buffer
}

/** `flows` must already be limited to RRSP accounts. */
export function rrspRoom(baseline: RoomBaseline, flows: CashFlow[], today: string): RrspRoom {
  const depositsSinceAsOf = sumKind(countedFlows(flows, baseline.asOf, today), 'DEPOSIT');
  const remaining = baseline.roomCad - depositsSinceAsOf;
  const status: RrspStatus = remaining >= 0 ? 'OK' : remaining >= -RRSP_BUFFER ? 'USING_BUFFER' : 'OVER';
  return { remaining, depositsSinceAsOf, status, overBy: status === 'OVER' ? -remaining - RRSP_BUFFER : 0 };
}
```

`src/domain/room/nonreg.ts`
```ts
import type { CashFlow } from '../types';
import { sumKind } from './common';

export interface NonRegTotals { deposited: number; withdrawn: number; net: number }

/** `flows` must already be limited to non-registered accounts. */
export function nonRegTotals(flows: CashFlow[]): NonRegTotals {
  const deposited = sumKind(flows, 'DEPOSIT');
  const withdrawn = sumKind(flows, 'WITHDRAWAL');
  return { deposited, withdrawn, net: deposited - withdrawn };
}
```

`src/domain/room/summary.ts`
```ts
import type { Account, AccountType, CashFlow, RoomBaseline } from '../types';
import { fhsaRoom, type FhsaRoom } from './fhsa';
import { nonRegTotals, type NonRegTotals } from './nonreg';
import { rrspRoom, type RrspRoom } from './rrsp';
import { tfsaRoom, type TfsaRoom } from './tfsa';

export interface RoomSummary {
  TFSA: TfsaRoom | null;
  FHSA: FhsaRoom | null;
  RRSP: RrspRoom | null;
  NONREG: NonRegTotals;
}

export function flowsForType(accounts: Account[], flows: CashFlow[], type: AccountType): CashFlow[] {
  const ids = new Set(accounts.filter((a) => a.type === type).map((a) => a.id));
  return flows.filter((f) => ids.has(f.accountId));
}

export function roomSummary(
  accounts: Account[], flows: CashFlow[], baselines: RoomBaseline[], tfsaLimits: Record<number, number>, today: string,
): RoomSummary {
  const find = (type: RoomBaseline['type']) => baselines.find((b) => b.type === type);
  const tfsa = find('TFSA');
  const fhsa = find('FHSA');
  const rrsp = find('RRSP');
  return {
    TFSA: tfsa ? tfsaRoom(tfsa, flowsForType(accounts, flows, 'TFSA'), tfsaLimits, today) : null,
    FHSA: fhsa ? fhsaRoom(fhsa, flowsForType(accounts, flows, 'FHSA'), today) : null,
    RRSP: rrsp ? rrspRoom(rrsp, flowsForType(accounts, flows, 'RRSP'), today) : null,
    NONREG: nonRegTotals(flowsForType(accounts, flows, 'NONREG')),
  };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/domain/room`
Expected: PASS (all room tests).

- [ ] **Step 5: Commit**

```bash
git add src/domain/room
git commit -m "feat(domain): RRSP room, non-registered totals, room summary"
```

---

### Task 7: Form drafts and validation

**Files:**
- Create: `src/domain/validation.ts`
- Test: `src/domain/validation.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/domain/validation.test.ts`
```ts
import { describe, expect, it } from 'vitest';
import { makeTrade } from '../test/fixtures';
import {
  draftToCashFlow, draftToTrade, parseAmount, tradeToDraft, validateCash, validateTrade,
  type CashDraft, type TradeDraft,
} from './validation';

const draft = (p: Partial<TradeDraft> = {}): TradeDraft => ({
  accountId: 'a1', side: 'BUY', ticker: 'vfv.to', currency: 'CAD', shares: '10', price: '100',
  fee: '', executedAt: '2026-03-01T10:00', note: '', ...p,
});

describe('parseAmount', () => {
  it('parses numbers with commas and dollar signs', () => {
    expect(parseAmount('1,234.50')).toBe(1234.5);
    expect(parseAmount('$7')).toBe(7);
    expect(parseAmount('')).toBeNull();
    expect(parseAmount('abc')).toBeNull();
  });
});

describe('validateTrade', () => {
  it('accepts a valid buy', () => {
    expect(validateTrade(draft(), { trades: [] })).toEqual({});
  });
  it('reports each invalid field', () => {
    const e = validateTrade(draft({ accountId: '', ticker: '!', shares: '0', price: '-1', fee: 'x', executedAt: '' }), { trades: [] });
    expect(Object.keys(e).sort()).toEqual(['accountId', 'executedAt', 'fee', 'price', 'shares', 'ticker']);
  });
  it('blocks selling more than was held at that time', () => {
    const e = validateTrade(draft({ side: 'SELL', ticker: 'AAPL', shares: '5' }), { trades: [] });
    expect(e.shares).toBe('You held 0 shares of AAPL at that time.');
  });
  it('allows a sell covered by earlier buys, excluding the trade being edited', () => {
    const buy = makeTrade({ id: 'b1', shares: 10, executedAt: '2026-01-01T10:00' });
    const sell = makeTrade({ id: 's1', side: 'SELL', shares: 8, executedAt: '2026-02-01T10:00' });
    const d = draft({ side: 'SELL', shares: '9' });
    expect(validateTrade(d, { trades: [buy, sell] }).shares).toBeDefined();
    expect(validateTrade(d, { trades: [buy, sell], editingId: 's1' })).toEqual({});
  });
});

describe('draft conversion', () => {
  it('normalizes a trade draft', () => {
    const t = draftToTrade(draft({ fee: '1.5', note: '  first buy ' }), 'id1');
    expect(t).toEqual({
      id: 'id1', accountId: 'a1', side: 'BUY', ticker: 'VFV.TO', currency: 'CAD', shares: 10, price: 100,
      fee: 1.5, executedAt: '2026-03-01T10:00', note: 'first buy',
    });
    expect(tradeToDraft(t).ticker).toBe('VFV.TO');
  });
  it('validates and converts cash drafts', () => {
    const c: CashDraft = { accountId: 'a1', kind: 'DEPOSIT', amount: '0', date: '', note: '' };
    expect(Object.keys(validateCash(c)).sort()).toEqual(['amount', 'date']);
    const ok = { ...c, amount: '500', date: '2026-04-01' };
    expect(validateCash(ok)).toEqual({});
    expect(draftToCashFlow(ok, 'c1')).toEqual({ id: 'c1', accountId: 'a1', kind: 'DEPOSIT', amountCad: 500, date: '2026-04-01' });
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/domain/validation.test.ts`
Expected: FAIL, `Failed to resolve import "./validation"`.

- [ ] **Step 3: Implement**

`src/domain/validation.ts`
```ts
import { formatShares } from './format';
import { EPS, sharesHeldAt } from './holdings';
import type { CashFlow, CashFlowKind, Currency, Trade } from './types';

export interface TradeDraft {
  accountId: string;
  side: 'BUY' | 'SELL';
  ticker: string;
  currency: Currency;
  shares: string;
  price: string;
  fee: string;
  executedAt: string;
  note: string;
}

export interface CashDraft {
  accountId: string;
  kind: CashFlowKind;
  amount: string;
  date: string;
  note: string;
}

export type Errors<T> = Partial<Record<keyof T, string>>;

export function parseAmount(s: string): number | null {
  const t = s.trim().replace(/[,$\s]/g, '');
  if (t === '') return null;
  const n = Number(t);
  return Number.isFinite(n) ? n : null;
}

export const normalizeTicker = (s: string): string => s.trim().toUpperCase();
const TICKER_RE = /^[A-Z0-9][A-Z0-9.-]{0,14}$/;
const DATETIME_RE = /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const parseFee = (s: string): number | null => (s.trim() === '' ? 0 : parseAmount(s));

export function validateTrade(d: TradeDraft, ctx: { trades: Trade[]; editingId?: string }): Errors<TradeDraft> {
  const e: Errors<TradeDraft> = {};
  if (!d.accountId) e.accountId = 'Choose an account.';
  const ticker = normalizeTicker(d.ticker);
  if (!TICKER_RE.test(ticker)) e.ticker = 'Enter a ticker like VFV.TO or AAPL.';
  const shares = parseAmount(d.shares);
  if (shares === null || shares <= 0) e.shares = 'Enter a number of shares greater than 0.';
  const price = parseAmount(d.price);
  if (price === null || price < 0) e.price = 'Enter the price per share.';
  const fee = parseFee(d.fee);
  if (fee === null || fee < 0) e.fee = 'Enter a fee of 0 or more, or leave it blank.';
  if (!DATETIME_RE.test(d.executedAt)) e.executedAt = 'Choose the date and time of the trade.';
  if (d.side === 'SELL' && shares !== null && !e.accountId && !e.ticker && !e.shares && !e.executedAt) {
    const held = sharesHeldAt(ctx.trades, d.accountId, ticker, d.currency, d.executedAt, ctx.editingId);
    if (shares > held + EPS) e.shares = `You held ${formatShares(held)} shares of ${ticker} at that time.`;
  }
  return e;
}

export function draftToTrade(d: TradeDraft, id: string): Trade {
  const note = d.note.trim();
  return {
    id,
    accountId: d.accountId,
    side: d.side,
    ticker: normalizeTicker(d.ticker),
    currency: d.currency,
    shares: parseAmount(d.shares)!,
    price: parseAmount(d.price)!,
    fee: parseFee(d.fee)!,
    executedAt: d.executedAt,
    ...(note ? { note } : {}),
  };
}

export function tradeToDraft(t: Trade): TradeDraft {
  return {
    accountId: t.accountId, side: t.side, ticker: t.ticker, currency: t.currency,
    shares: String(t.shares), price: String(t.price), fee: t.fee ? String(t.fee) : '',
    executedAt: t.executedAt, note: t.note ?? '',
  };
}

export function validateCash(d: CashDraft): Errors<CashDraft> {
  const e: Errors<CashDraft> = {};
  if (!d.accountId) e.accountId = 'Choose an account.';
  const amount = parseAmount(d.amount);
  if (amount === null || amount <= 0) e.amount = 'Enter an amount greater than 0.';
  if (!DATE_RE.test(d.date)) e.date = 'Choose a date.';
  return e;
}

export function draftToCashFlow(d: CashDraft, id: string): CashFlow {
  const note = d.note.trim();
  return {
    id, accountId: d.accountId, kind: d.kind, amountCad: parseAmount(d.amount)!, date: d.date,
    ...(note ? { note } : {}),
  };
}

export function cashFlowToDraft(c: CashFlow): CashDraft {
  return { accountId: c.accountId, kind: c.kind, amount: String(c.amountCad), date: c.date, note: c.note ?? '' };
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/domain/validation.test.ts`
Expected: PASS (7 tests).

- [ ] **Step 5: Commit**

```bash
git add src/domain/validation.ts src/domain/validation.test.ts
git commit -m "feat(domain): form drafts and validation"
```

---

### Task 8: Backup serialize/parse and reminder

**Files:**
- Create: `src/domain/backup.ts`
- Test: `src/domain/backup.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/domain/backup.test.ts`
```ts
import { describe, expect, it } from 'vitest';
import { makeFlow, makeTrade } from '../test/fixtures';
import { needsBackup, parseBackup, serializeBackup } from './backup';
import { TFSA_ANNUAL_LIMITS } from './tfsaLimits';
import type { AppData } from './types';

const data: AppData = {
  accounts: [{ id: 'a1', name: 'Wealthsimple TFSA', type: 'TFSA', createdAt: '2026-01-01T00:00:00.000Z' }],
  trades: [makeTrade()],
  cashFlows: [makeFlow()],
  prices: [{ ticker: 'VFV.TO', currency: 'CAD', price: 110, updatedAt: '2026-12-01T00:00:00.000Z' }],
  baselines: [{ type: 'TFSA', roomCad: 10000, asOf: '2026-01-01' }],
  settings: { usdCadRate: 1.38, tfsaAnnualLimits: TFSA_ANNUAL_LIMITS },
};

describe('backup', () => {
  it('round-trips', () => {
    const result = parseBackup(serializeBackup(data, new Date('2026-12-08T12:00:00Z')));
    expect(result.ok).toBe(true);
    if (result.ok) {
      expect(result.exportedAt).toBe('2026-12-08T12:00:00.000Z');
      expect(result.data.trades).toEqual(data.trades);
      expect(result.data.settings.usdCadRate).toBe(1.38);
    }
  });

  it('rejects non-JSON, foreign files, and other versions', () => {
    expect(parseBackup('nope')).toEqual({ ok: false, error: 'This file isn’t valid JSON. Choose a Folio backup file.' });
    expect(parseBackup('{"hello":1}')).toEqual({ ok: false, error: 'This file isn’t a Folio backup.' });
    const v2 = JSON.stringify({ ...JSON.parse(serializeBackup(data)), version: 2 });
    expect(parseBackup(v2)).toEqual({ ok: false, error: 'This backup uses version 2, but this app reads version 1.' });
  });

  it('rejects missing lists and invalid items', () => {
    const missing = JSON.parse(serializeBackup(data));
    delete missing.trades;
    expect(parseBackup(JSON.stringify(missing))).toEqual({ ok: false, error: 'The backup is missing its trades list.' });
    const bad = JSON.parse(serializeBackup(data));
    bad.trades[0].shares = -1;
    expect(parseBackup(JSON.stringify(bad))).toEqual({ ok: false, error: 'Item 1 in trades is not valid.' });
  });

  it('rejects activity that points at a missing account', () => {
    const orphan = JSON.parse(serializeBackup(data));
    orphan.trades[0].accountId = 'ghost';
    expect(parseBackup(JSON.stringify(orphan))).toEqual({
      ok: false, error: 'Some activity refers to an account that isn’t in the backup.',
    });
  });

  it('reminds after 30 days or when never backed up', () => {
    const now = new Date('2026-12-08T00:00:00Z');
    expect(needsBackup(undefined, now)).toBe(true);
    expect(needsBackup('2026-11-20T00:00:00Z', now)).toBe(false);
    expect(needsBackup('2026-11-01T00:00:00Z', now)).toBe(true);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/domain/backup.test.ts`
Expected: FAIL, `Failed to resolve import "./backup"`.

- [ ] **Step 3: Implement**

`src/domain/backup.ts`
```ts
import {
  ACCOUNT_TYPES, CASH_FLOW_KINDS, CURRENCIES,
  type Account, type AppData, type CashFlow, type Price, type RoomBaseline, type Settings, type Trade,
} from './types';

export const BACKUP_VERSION = 1;
export const BACKUP_REMINDER_DAYS = 30;

export interface BackupFile extends AppData {
  app: 'folio';
  version: number;
  exportedAt: string;
}

export function serializeBackup(data: AppData, now: Date = new Date()): string {
  const file: BackupFile = { app: 'folio', version: BACKUP_VERSION, exportedAt: now.toISOString(), ...data };
  return JSON.stringify(file, null, 2);
}

export type ParseResult = { ok: true; data: AppData; exportedAt: string } | { ok: false; error: string };

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null && !Array.isArray(v);
const isStr = (v: unknown): v is string => typeof v === 'string';
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);
const oneOf = <T extends string>(list: readonly T[], v: unknown): v is T => list.includes(v as T);

function checkList(value: unknown, name: string, guard: (v: Obj) => boolean): string | null {
  if (!Array.isArray(value)) return `The backup is missing its ${name} list.`;
  const bad = value.findIndex((v) => !isObj(v) || !guard(v));
  return bad === -1 ? null : `Item ${bad + 1} in ${name} is not valid.`;
}

export function parseBackup(text: string): ParseResult {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: 'This file isn’t valid JSON. Choose a Folio backup file.' };
  }
  if (!isObj(raw) || raw.app !== 'folio') return { ok: false, error: 'This file isn’t a Folio backup.' };
  if (raw.version !== BACKUP_VERSION) {
    return { ok: false, error: `This backup uses version ${String(raw.version)}, but this app reads version ${BACKUP_VERSION}.` };
  }
  const listError = [
    checkList(raw.accounts, 'accounts', (a) => isStr(a.id) && isStr(a.name) && oneOf(ACCOUNT_TYPES, a.type) && isStr(a.createdAt)),
    checkList(raw.trades, 'trades', (t) =>
      isStr(t.id) && isStr(t.accountId) && (t.side === 'BUY' || t.side === 'SELL') && isStr(t.ticker) &&
      oneOf(CURRENCIES, t.currency) && isNum(t.shares) && t.shares > 0 && isNum(t.price) && t.price >= 0 &&
      isNum(t.fee) && t.fee >= 0 && isStr(t.executedAt)),
    checkList(raw.cashFlows, 'cash flows', (c) =>
      isStr(c.id) && isStr(c.accountId) && oneOf(CASH_FLOW_KINDS, c.kind) && isNum(c.amountCad) && c.amountCad > 0 && isStr(c.date)),
    checkList(raw.prices, 'prices', (p) => isStr(p.ticker) && oneOf(CURRENCIES, p.currency) && isNum(p.price) && isStr(p.updatedAt)),
    checkList(raw.baselines, 'room baselines', (b) =>
      (b.type === 'TFSA' || b.type === 'FHSA' || b.type === 'RRSP') && isNum(b.roomCad) && isStr(b.asOf)),
  ].find((e) => e !== null);
  if (listError) return { ok: false, error: listError };

  const s = raw.settings;
  if (!isObj(s) || !isNum(s.usdCadRate) || s.usdCadRate <= 0 || !isObj(s.tfsaAnnualLimits)) {
    return { ok: false, error: 'The backup’s settings are not valid.' };
  }

  const accounts = raw.accounts as Account[];
  const trades = raw.trades as Trade[];
  const cashFlows = raw.cashFlows as CashFlow[];
  const ids = new Set(accounts.map((a) => a.id));
  if ([...trades, ...cashFlows].some((x) => !ids.has(x.accountId))) {
    return { ok: false, error: 'Some activity refers to an account that isn’t in the backup.' };
  }
  return {
    ok: true,
    exportedAt: isStr(raw.exportedAt) ? raw.exportedAt : '',
    data: {
      accounts, trades, cashFlows,
      prices: raw.prices as Price[],
      baselines: raw.baselines as RoomBaseline[],
      settings: s as unknown as Settings,
    },
  };
}

export function needsBackup(lastBackupAt: string | undefined, now: Date = new Date()): boolean {
  if (!lastBackupAt) return true;
  return now.getTime() - new Date(lastBackupAt).getTime() > BACKUP_REMINDER_DAYS * 86_400_000;
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/domain/backup.test.ts`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/domain/backup.ts src/domain/backup.test.ts
git commit -m "feat(domain): JSON backup with validation and reminder"
```

---

### Task 9: Theme tokens, contrast check, global CSS

**Files:**
- Create: `src/ui/theme/contrast.ts`, `src/ui/theme/tokens.ts`, `src/ui/global.css`, `src/ui/tint.ts`
- Modify: `src/main.tsx`
- Test: `src/ui/theme/tokens.test.ts`

- [ ] **Step 1: Write the failing test**

`src/ui/theme/tokens.test.ts`
```ts
import { describe, expect, it } from 'vitest';
import { contrastRatio } from './contrast';
import { TEXT_TOKENS, dark, light, themeCss } from './tokens';

describe('contrast', () => {
  it('computes WCAG ratios', () => {
    expect(contrastRatio('#000000', '#FFFFFF')).toBeCloseTo(21);
    expect(contrastRatio('#FFFFFF', '#FFFFFF')).toBeCloseTo(1);
  });
});

describe('tokens', () => {
  for (const [name, palette] of [['light', light], ['dark', dark]] as const) {
    for (const token of TEXT_TOKENS) {
      it(`${name} ${token} meets 4.5:1 on surface and background`, () => {
        expect(contrastRatio(palette[token], palette.surface)).toBeGreaterThanOrEqual(4.5);
        expect(contrastRatio(palette[token], palette.bg)).toBeGreaterThanOrEqual(4.5);
      });
    }
    it(`${name} onAccent meets 4.5:1 on accent`, () => {
      expect(contrastRatio(palette.onAccent, palette.accent)).toBeGreaterThanOrEqual(4.5);
    });
  }

  it('emits CSS variables for both appearances', () => {
    const css = themeCss();
    expect(css).toContain('--on-accent:#FFFFFF;');
    expect(css).toContain('@media (prefers-color-scheme: dark)');
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/ui/theme`
Expected: FAIL, imports unresolved.

- [ ] **Step 3: Implement the tokens and contrast check**

`src/ui/theme/contrast.ts`
```ts
const channel = (v: number) => {
  const c = v / 255;
  return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
};

export function luminance(hex: string): number {
  const h = hex.replace('#', '');
  const [r, g, b] = [0, 2, 4].map((i) => channel(parseInt(h.slice(i, i + 2), 16)));
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

export function contrastRatio(a: string, b: string): number {
  const [hi, lo] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (hi + 0.05) / (lo + 0.05);
}
```

`src/ui/theme/tokens.ts`
```ts
export interface Palette {
  bg: string; surface: string; fill: string; label: string; secondary: string; separator: string;
  accent: string; onAccent: string; gain: string; loss: string; warn: string;
  tfsa: string; fhsa: string; rrsp: string; nonreg: string; barBg: string; overlay: string;
}

// Contrast (on surface / on bg) was verified with the test in tokens.test.ts.
export const light: Palette = {
  bg: '#F2F2F7', surface: '#FFFFFF', fill: '#E9E9EE', label: '#000000', secondary: '#6C6C70', separator: '#C6C6C8',
  accent: '#0066CC', onAccent: '#FFFFFF', gain: '#1B7A36', loss: '#C42B1C', warn: '#A35200',
  tfsa: '#00776B', fhsa: '#7A3FB8', rrsp: '#B04A00', nonreg: '#4F5B66',
  barBg: 'rgba(249,249,249,0.82)', overlay: 'rgba(0,0,0,0.35)',
};

export const dark: Palette = {
  bg: '#000000', surface: '#1C1C1E', fill: '#2C2C2E', label: '#FFFFFF', secondary: '#AEAEB2', separator: '#38383A',
  accent: '#4DA3FF', onAccent: '#000000', gain: '#3DD16A', loss: '#FF6B60', warn: '#FFB340',
  tfsa: '#45D6C4', fhsa: '#C49BFF', rrsp: '#FF9F5A', nonreg: '#A7B4C0',
  barBg: 'rgba(22,22,24,0.82)', overlay: 'rgba(0,0,0,0.55)',
};

export const TEXT_TOKENS = ['label', 'secondary', 'accent', 'gain', 'loss', 'warn', 'tfsa', 'fhsa', 'rrsp', 'nonreg'] as const;

const kebab = (k: string) => k.replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
const vars = (p: Palette) => Object.entries(p).map(([k, v]) => `--${kebab(k)}:${v};`).join('');

export const themeCss = (): string =>
  `:root{color-scheme:light dark;${vars(light)}}@media (prefers-color-scheme: dark){:root{${vars(dark)}}}`;
```

`src/ui/tint.ts`
```ts
import type { CSSProperties } from 'react';
import type { AccountType } from '../domain/types';

/** Sets `--tint` to the account type's color (used by .chip, .room-card, .progress). */
export const tint = (type: AccountType): CSSProperties =>
  ({ '--tint': `var(--${type.toLowerCase()})` }) as CSSProperties;
```

- [ ] **Step 4: Run the test to verify it passes**

Run: `npx vitest run src/ui/theme`
Expected: PASS (24 tests).

- [ ] **Step 5: Write global CSS**

`src/ui/global.css`
```css
*, *::before, *::after { box-sizing: border-box; }
/* -apple-system-body makes rem follow iOS Dynamic Type (17px at the default size). */
html { font: -apple-system-body; -webkit-text-size-adjust: 100%; }
html, body { margin: 0; background: var(--bg); color: var(--label); }
body {
  font-family: -apple-system, BlinkMacSystemFont, "SF Pro Text", system-ui, sans-serif;
  line-height: 1.3; -webkit-font-smoothing: antialiased; overscroll-behavior-y: none;
  -webkit-tap-highlight-color: transparent;
}
button, input, select, textarea { font: inherit; color: inherit; }
h1, h2, p { margin: 0; }
.num { font-variant-numeric: tabular-nums; }
.gain { color: var(--gain); }
.loss { color: var(--loss); }
.warn { color: var(--warn); }
.muted { color: var(--secondary); }
.accent { color: var(--accent); }
.visually-hidden { position: absolute; width: 1px; height: 1px; overflow: hidden; clip: rect(0 0 0 0); white-space: nowrap; }
:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; }

/* Layout */
.app { min-height: 100dvh; padding-bottom: calc(72px + env(safe-area-inset-bottom)); }
.screen {
  padding: env(safe-area-inset-top) max(16px, env(safe-area-inset-right)) 24px max(16px, env(safe-area-inset-left));
  max-width: 720px; margin: 0 auto;
}
.nav { padding: 12px 0 8px; }
.nav-leading { margin-left: -8px; }
.nav-row { display: flex; align-items: flex-end; justify-content: space-between; gap: 12px; }
.large-title { font-size: 2.125rem; font-weight: 700; letter-spacing: 0.01em; overflow-wrap: anywhere; }
.nav-action {
  min-width: 44px; min-height: 44px; border: 0; background: none; color: var(--accent);
  font-size: 1.0625rem; display: inline-flex; align-items: center; justify-content: center; gap: 2px;
  padding: 0 4px; cursor: pointer;
}
.nav-action:disabled { color: var(--secondary); }
.nav-action svg { width: 24px; height: 24px; }

/* Grouped lists */
.section-header { font-size: 0.8125rem; font-weight: 400; text-transform: uppercase; color: var(--secondary); margin: 24px 16px 6px; letter-spacing: 0.02em; }
.section-footer { font-size: 0.8125rem; color: var(--secondary); margin: 6px 16px 0; }
.footnote { font-size: 0.8125rem; color: var(--secondary); }
.group { background: var(--surface); border-radius: 10px; overflow: hidden; }
.group > * + * { position: relative; }
.group > * + *::before {
  content: ""; position: absolute; top: 0; left: 16px; right: 0; border-top: 0.5px solid var(--separator); z-index: 1;
}
.group > .field-error::before { display: none; }
.row {
  display: flex; align-items: center; gap: 12px; min-height: 44px; padding: 11px 16px;
  background: var(--surface); width: 100%; border: 0; text-align: left; font-size: 1.0625rem;
}
.row-button { cursor: pointer; }
.row-button:active { background: var(--fill); }
.row-main { flex: 1; min-width: 0; display: block; }
.row-title { display: block; font-size: 1.0625rem; overflow-wrap: anywhere; }
.row-sub { display: block; font-size: 0.9375rem; color: var(--secondary); margin-top: 2px; }
.row-trailing { display: block; text-align: right; flex-shrink: 0; }
.row svg { width: 16px; height: 16px; color: var(--secondary); flex-shrink: 0; }
.chip {
  display: inline-block; font-size: 0.75rem; font-weight: 600; color: var(--tint, var(--secondary));
  border: 1px solid currentColor; border-radius: 6px; padding: 1px 6px; margin-left: 6px; vertical-align: 2px;
}

/* Hero */
.hero { padding: 4px 0 8px; }
.hero-value { font-size: 2.5rem; font-weight: 700; letter-spacing: -0.01em; }
.hero-sub { font-size: 1.0625rem; margin-top: 4px; }
.hero .footnote { margin-top: 6px; }

/* Filters */
.filters { display: flex; gap: 8px; margin: 4px 0 8px; flex-wrap: wrap; }
.pill {
  appearance: none; -webkit-appearance: none; border: 0; background: var(--fill); color: var(--accent);
  border-radius: 999px; padding: 0 14px; min-height: 36px; font-size: 0.9375rem; font-weight: 500;
}

/* Buttons */
.btn { min-height: 50px; border-radius: 12px; border: 0; font-size: 1.0625rem; font-weight: 600; padding: 0 20px; cursor: pointer; width: 100%; }
.btn-primary { background: var(--accent); color: var(--on-accent); }
.btn-primary:disabled { opacity: 0.4; }
.btn-plain { background: var(--fill); color: var(--accent); }
.btn-destructive { background: var(--fill); color: var(--loss); }
.stack { display: flex; flex-direction: column; gap: 12px; margin-top: 24px; }

/* Segmented control */
.segmented { display: flex; background: var(--fill); border-radius: 9px; padding: 2px; gap: 2px; }
.segmented button {
  flex: 1; min-height: 36px; border: 0; border-radius: 7px; background: transparent;
  font-size: 0.9375rem; font-weight: 500; cursor: pointer;
}
.segmented button[aria-checked="true"] { background: var(--surface); box-shadow: 0 1px 3px rgba(0, 0, 0, 0.15); font-weight: 600; }

/* Form fields */
.field { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 12px; min-height: 44px; padding: 6px 16px; background: var(--surface); }
.field label { flex: 0 0 auto; min-width: 7rem; font-size: 1.0625rem; }
.field input, .field select {
  flex: 1; min-width: 8rem; border: 0; background: transparent; font-size: 1.0625rem; text-align: right;
  padding: 8px 0; min-height: 32px;
}
.field input::placeholder { color: var(--secondary); }
.field input:focus-visible, .field select:focus-visible { outline: 2px solid var(--accent); outline-offset: 2px; border-radius: 4px; }
.field select:disabled { color: var(--secondary); opacity: 1; }
.field-error { color: var(--loss); font-size: 0.8125rem; padding: 0 16px 8px; background: var(--surface); }

/* Tab bar: the only translucent material, floating above content */
.tabbar {
  position: fixed; left: 0; right: 0; bottom: 0; z-index: 10; display: flex; justify-content: space-around;
  padding: 4px max(8px, env(safe-area-inset-left)) calc(4px + env(safe-area-inset-bottom));
  background: var(--bar-bg); -webkit-backdrop-filter: saturate(180%) blur(20px); backdrop-filter: saturate(180%) blur(20px);
  border-top: 0.5px solid var(--separator);
}
@media (prefers-reduced-transparency: reduce) {
  .tabbar { background: var(--surface); -webkit-backdrop-filter: none; backdrop-filter: none; }
}
.tab {
  flex: 1; min-height: 50px; border: 0; background: none; color: var(--secondary); display: flex;
  flex-direction: column; align-items: center; justify-content: center; gap: 2px;
  font-size: 0.6875rem; font-weight: 500; cursor: pointer;
}
.tab[aria-current="page"] { color: var(--accent); }
.tab svg { width: 26px; height: 26px; }

/* Sheet */
.sheet-backdrop { position: fixed; inset: 0; z-index: 20; background: var(--overlay); display: flex; align-items: flex-end; }
.sheet {
  width: 100%; max-height: calc(100dvh - env(safe-area-inset-top) - 12px); background: var(--bg);
  border-radius: 14px 14px 0 0; display: flex; flex-direction: column; outline: none;
  animation: sheet-in 0.28s cubic-bezier(0.2, 0.8, 0.2, 1);
}
.sheet-header { padding: 6px 16px 8px; touch-action: none; }
.grabber { width: 36px; height: 5px; border-radius: 3px; background: var(--separator); margin: 0 auto 4px; }
.sheet-bar { display: grid; grid-template-columns: 1fr auto 1fr; align-items: center; }
.sheet-bar .nav-action { justify-self: start; }
.sheet-title { font-size: 1.0625rem; font-weight: 600; text-align: center; }
.sheet-body { overflow-y: auto; padding: 0 16px calc(24px + env(safe-area-inset-bottom)); }
.sheet-section { margin: 4px 0 16px; }
@keyframes sheet-in { from { transform: translateY(100%); } to { transform: none; } }

/* Swipe rows */
.swipe { position: relative; overflow: hidden; background: var(--surface); }
.swipe-actions { position: absolute; top: 0; right: 0; bottom: 0; display: flex; }
.swipe-actions button { width: 80px; border: 0; color: #FFFFFF; font-size: 0.9375rem; font-weight: 600; cursor: pointer; }
.swipe-edit { background: #0066CC; }
.swipe-delete { background: #C42B1C; }
.swipe-content { position: relative; transition: transform 0.2s ease; touch-action: pan-y; }
.swipe-content.dragging { transition: none; }

/* Toast and banners */
.toast {
  position: fixed; left: 16px; right: 16px; bottom: calc(80px + env(safe-area-inset-bottom)); z-index: 30;
  background: var(--label); color: var(--surface); border-radius: 12px; padding: 4px 4px 4px 16px;
  display: flex; align-items: center; justify-content: space-between; gap: 12px; font-size: 0.9375rem;
  max-width: 688px; margin: 0 auto;
}
.toast span { padding: 10px 0; }
.toast button { min-height: 44px; min-width: 64px; border: 0; background: none; color: inherit; font-weight: 700; cursor: pointer; }
.banner { display: flex; gap: 12px; align-items: center; background: var(--surface); border-radius: 10px; padding: 12px 12px 12px 16px; margin: 8px 0; font-size: 0.9375rem; }
.banner .btn { width: auto; min-height: 44px; flex-shrink: 0; }
.banner-error { color: var(--loss); }

/* Room */
.room-card { background: var(--surface); border-radius: 14px; padding: 16px; margin-top: 12px; }
.room-type { font-size: 0.9375rem; font-weight: 600; color: var(--tint); letter-spacing: 0.02em; }
.room-amount { font-size: 2rem; font-weight: 700; margin-top: 4px; }
.room-caption { font-size: 0.9375rem; color: var(--secondary); }
.room-card .btn { margin-top: 12px; }
.room-details { margin: 12px 0 0; display: grid; grid-template-columns: 1fr auto; gap: 6px 12px; font-size: 0.9375rem; }
.room-details dt { color: var(--secondary); }
.room-details dd { margin: 0; text-align: right; }
.room-warning { color: var(--loss); font-weight: 600; margin-top: 8px; font-size: 0.9375rem; }
.room-warning.warn { color: var(--warn); }
.progress { height: 8px; border-radius: 4px; background: var(--fill); overflow: hidden; margin: 12px 0 4px; }
.progress > div { height: 100%; border-radius: 4px; background: var(--tint, var(--accent)); }

/* Empty states */
.empty { text-align: center; color: var(--secondary); padding: 48px 24px; }
.empty h2 { color: var(--label); font-size: 1.25rem; margin-bottom: 6px; }
.empty .btn { margin-top: 16px; width: auto; }

@media (prefers-reduced-motion: reduce) {
  .sheet { animation: none; }
  .swipe-content { transition: none; }
}
```

- [ ] **Step 6: Wire theme and CSS into the entry**

Replace `src/main.tsx`:
```tsx
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import App from './App';
import { themeCss } from './ui/theme/tokens';
import './ui/global.css';

const style = document.createElement('style');
style.textContent = themeCss();
document.head.appendChild(style);

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
```

- [ ] **Step 7: Verify the build and commit**

Run: `npm run build`
Expected: success.

```bash
git add src/ui src/main.tsx
git commit -m "feat(ui): semantic color tokens with contrast tests and global styles"
```

---

### Task 10: Database and repository

**Files:**
- Create: `src/db/db.ts`, `src/db/repo.ts`
- Test: `src/db/repo.test.ts`

- [ ] **Step 1: Write the failing tests**

`src/db/repo.test.ts`
```ts
import { beforeEach, describe, expect, it } from 'vitest';
import { makeFlow, makeTrade } from '../test/fixtures';
import { db } from './db';
import {
  addAccount, deleteAccount, exportAll, getSettings, replaceAll, saveCashFlow, saveTrade, setPrice, updateSettings,
} from './repo';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('repo', () => {
  it('returns default settings and merges updates', async () => {
    const s = await getSettings();
    expect(s.usdCadRate).toBe(1.38);
    expect(s.tfsaAnnualLimits[2026]).toBe(7000);
    await updateSettings({ usdCadRate: 1.4, tfsaAnnualLimits: { 2027: 7000 } });
    const s2 = await getSettings();
    expect(s2.usdCadRate).toBe(1.4);
    expect(s2.tfsaAnnualLimits[2027]).toBe(7000);
    expect(s2.tfsaAnnualLimits[2009]).toBe(5000);
  });

  it('blocks deleting an account that has activity', async () => {
    const a = await addAccount('  Questrade TFSA ', 'TFSA');
    expect(a.name).toBe('Questrade TFSA');
    await saveCashFlow(makeFlow({ accountId: a.id }));
    await expect(deleteAccount(a.id)).rejects.toThrow('This account has activity');
    const b = await addAccount('Empty', 'RRSP');
    await deleteAccount(b.id);
    expect(await db.accounts.count()).toBe(1);
  });

  it('exports everything and replaces everything', async () => {
    const a = await addAccount('TFSA', 'TFSA');
    await saveTrade(makeTrade({ accountId: a.id }));
    await setPrice('VFV.TO', 'CAD', 110, new Date('2026-12-01T00:00:00Z'));
    const snapshot = await exportAll();
    expect(snapshot.trades).toHaveLength(1);
    expect(snapshot.prices[0].updatedAt).toBe('2026-12-01T00:00:00.000Z');

    await replaceAll({ ...snapshot, trades: [], accounts: [] });
    expect(await db.trades.count()).toBe(0);
    expect(await db.accounts.count()).toBe(0);
    expect(await db.prices.count()).toBe(1);
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/db`
Expected: FAIL, imports unresolved.

- [ ] **Step 3: Implement**

`src/db/db.ts`
```ts
import Dexie, { type EntityTable } from 'dexie';
import type { Account, CashFlow, Price, RoomBaseline, Trade } from '../domain/types';

export interface MetaRow { key: string; value: unknown }

export class FolioDB extends Dexie {
  accounts!: EntityTable<Account, 'id'>;
  trades!: EntityTable<Trade, 'id'>;
  cashFlows!: EntityTable<CashFlow, 'id'>;
  prices!: EntityTable<Price, 'ticker'>;
  baselines!: EntityTable<RoomBaseline, 'type'>;
  meta!: EntityTable<MetaRow, 'key'>;

  constructor(name = 'folio') {
    super(name);
    this.version(1).stores({
      accounts: 'id',
      trades: 'id, accountId, executedAt, ticker',
      cashFlows: 'id, accountId, date',
      prices: 'ticker',
      baselines: 'type',
      meta: 'key',
    });
  }
}

export const db = new FolioDB();
```

`src/db/repo.ts`
```ts
import { newId } from '../domain/id';
import { TFSA_ANNUAL_LIMITS } from '../domain/tfsaLimits';
import type { Account, AccountType, AppData, CashFlow, Currency, RoomBaseline, Settings, Trade } from '../domain/types';
import { db } from './db';

export const DEFAULT_SETTINGS: Settings = { usdCadRate: 1.38, tfsaAnnualLimits: { ...TFSA_ANNUAL_LIMITS } };

export async function getSettings(): Promise<Settings> {
  const stored = (await db.meta.get('settings'))?.value as Partial<Settings> | undefined;
  return {
    ...DEFAULT_SETTINGS,
    ...stored,
    tfsaAnnualLimits: { ...DEFAULT_SETTINGS.tfsaAnnualLimits, ...(stored?.tfsaAnnualLimits ?? {}) },
  };
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  const current = await getSettings();
  await db.meta.put({ key: 'settings', value: { ...current, ...patch } });
}

export async function addAccount(name: string, type: AccountType): Promise<Account> {
  const account: Account = { id: newId(), name: name.trim(), type, createdAt: new Date().toISOString() };
  await db.accounts.add(account);
  return account;
}

export async function renameAccount(id: string, name: string): Promise<void> {
  await db.accounts.update(id, { name: name.trim() });
}

export async function deleteAccount(id: string): Promise<void> {
  const [trades, flows] = await Promise.all([
    db.trades.where('accountId').equals(id).count(),
    db.cashFlows.where('accountId').equals(id).count(),
  ]);
  if (trades + flows > 0) throw new Error('This account has activity. Delete its trades and cash flows first.');
  await db.accounts.delete(id);
}

export const saveTrade = (t: Trade) => db.trades.put(t);
export const deleteTrade = (id: string) => db.trades.delete(id);
export const saveCashFlow = (c: CashFlow) => db.cashFlows.put(c);
export const deleteCashFlow = (id: string) => db.cashFlows.delete(id);
export const saveBaseline = (b: RoomBaseline) => db.baselines.put(b);

export async function setPrice(ticker: string, currency: Currency, price: number, now: Date = new Date()): Promise<void> {
  await db.prices.put({ ticker, currency, price, updatedAt: now.toISOString() });
}

export async function exportAll(): Promise<AppData> {
  const [accounts, trades, cashFlows, prices, baselines, settings] = await Promise.all([
    db.accounts.toArray(), db.trades.toArray(), db.cashFlows.toArray(),
    db.prices.toArray(), db.baselines.toArray(), getSettings(),
  ]);
  return { accounts, trades, cashFlows, prices, baselines, settings };
}

export async function replaceAll(data: AppData): Promise<void> {
  await db.transaction('rw', [db.accounts, db.trades, db.cashFlows, db.prices, db.baselines, db.meta], async () => {
    await Promise.all([
      db.accounts.clear(), db.trades.clear(), db.cashFlows.clear(),
      db.prices.clear(), db.baselines.clear(), db.meta.clear(),
    ]);
    await db.accounts.bulkAdd(data.accounts);
    await db.trades.bulkAdd(data.trades);
    await db.cashFlows.bulkAdd(data.cashFlows);
    await db.prices.bulkAdd(data.prices);
    await db.baselines.bulkAdd(data.baselines);
    await db.meta.put({ key: 'settings', value: data.settings });
  });
}

export async function markBackedUp(now: Date = new Date()): Promise<void> {
  await updateSettings({ lastBackupAt: now.toISOString() });
}

/** Asks Safari not to evict our storage. Safe to call repeatedly. */
export async function requestPersistence(): Promise<void> {
  try {
    if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
  } catch {
    // Not supported; nothing else to do.
  }
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/db`
Expected: PASS (3 tests).

- [ ] **Step 5: Request persistence on launch**

In `src/main.tsx`, add the import below the others and the call before `createRoot`:
```tsx
import { requestPersistence } from './db/repo';
```
```tsx
void requestPersistence();
```

- [ ] **Step 6: Commit**

```bash
git add src/db src/main.tsx
git commit -m "feat(db): Dexie schema and repository"
```

---

### Task 11: UI primitives

**Files:**
- Create: `src/ui/components/Icons.tsx`, `TabBar.tsx`, `NavBar.tsx`, `Sheet.tsx`, `SegmentedControl.tsx`, `SwipeRow.tsx`, `Toast.tsx`, `ProgressBar.tsx`, `ErrorBoundary.tsx`, `Delta.tsx`, `Form.tsx`, `Empty.tsx` (all under `src/ui/components/`)
- Test: `src/ui/components/components.test.tsx`

- [ ] **Step 1: Write the failing tests**

`src/ui/components/components.test.tsx`
```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { describe, expect, it, vi } from 'vitest';
import { Delta } from './Delta';
import { SegmentedControl } from './SegmentedControl';
import { Sheet } from './Sheet';
import { TabBar } from './TabBar';
import { ToastProvider, useToast } from './Toast';

describe('components', () => {
  it('TabBar marks the current tab and switches', async () => {
    const onChange = vi.fn();
    render(<TabBar current="portfolio" onChange={onChange} />);
    expect(screen.getByRole('button', { name: 'Portfolio' })).toHaveAttribute('aria-current', 'page');
    await userEvent.click(screen.getByRole('button', { name: 'Room' }));
    expect(onChange).toHaveBeenCalledWith('room');
  });

  it('SegmentedControl is a radiogroup', async () => {
    const onChange = vi.fn();
    render(<SegmentedControl label="Side" value="BUY" onChange={onChange}
      options={[{ value: 'BUY', label: 'Buy' }, { value: 'SELL', label: 'Sell' }]} />);
    expect(screen.getByRole('radio', { name: 'Buy' })).toHaveAttribute('aria-checked', 'true');
    await userEvent.click(screen.getByRole('radio', { name: 'Sell' }));
    expect(onChange).toHaveBeenCalledWith('SELL');
  });

  it('Sheet asks before discarding unsaved changes', async () => {
    const onClose = vi.fn();
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false);
    render(<Sheet title="New Activity" onClose={onClose} dirty><p>body</p></Sheet>);
    expect(screen.getByRole('dialog', { name: 'New Activity' })).toBeInTheDocument();
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(confirm).toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
    confirm.mockReturnValue(true);
    await userEvent.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onClose).toHaveBeenCalled();
    confirm.mockRestore();
  });

  it('Delta shows sign and glyph, not just color', () => {
    render(<Delta amount={-12} pct={-0.1} />);
    expect(screen.getByText('−$12.00 (−10.00%)')).toHaveClass('loss');
  });

  it('Toast offers Undo', async () => {
    const onUndo = vi.fn();
    function Trigger() {
      const toast = useToast();
      return <button type="button" onClick={() => toast('Trade deleted', onUndo)}>go</button>;
    }
    render(<ToastProvider><Trigger /></ToastProvider>);
    await userEvent.click(screen.getByRole('button', { name: 'go' }));
    expect(screen.getByRole('status')).toHaveTextContent('Trade deleted');
    await userEvent.click(screen.getByRole('button', { name: 'Undo' }));
    expect(onUndo).toHaveBeenCalled();
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/ui/components`
Expected: FAIL, imports unresolved.

- [ ] **Step 3: Implement the components**

`src/ui/components/Icons.tsx`
```tsx
import type { SVGProps } from 'react';

const base: SVGProps<SVGSVGElement> = {
  viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8,
  strokeLinecap: 'round', strokeLinejoin: 'round', 'aria-hidden': true, focusable: false,
};

export const IconPortfolio = () => <svg {...base}><path d="M4 19V11M10 19V6M16 19v-6M21 19H3" /></svg>;
export const IconActivity = () => (
  <svg {...base}><path d="M9 6h12M9 12h12M9 18h12" /><circle cx="4.5" cy="6" r="1" /><circle cx="4.5" cy="12" r="1" /><circle cx="4.5" cy="18" r="1" /></svg>
);
export const IconRoom = () => <svg {...base}><path d="M4 16a8 8 0 1 1 16 0" /><path d="M12 16l4-5" /></svg>;
export const IconSettings = () => (
  <svg {...base}><path d="M4 6h9M17 6h3M4 12h3M11 12h9M4 18h11M19 18h1" /><circle cx="15" cy="6" r="2" /><circle cx="9" cy="12" r="2" /><circle cx="17" cy="18" r="2" /></svg>
);
export const IconPlus = () => <svg {...base}><path d="M12 5v14M5 12h14" /></svg>;
export const IconChevronRight = () => <svg {...base}><path d="M9 6l6 6-6 6" /></svg>;
export const IconChevronLeft = () => <svg {...base}><path d="M15 6l-6 6 6 6" /></svg>;
```

`src/ui/components/TabBar.tsx`
```tsx
import type { ComponentType } from 'react';
import { IconActivity, IconPortfolio, IconRoom, IconSettings } from './Icons';

export type TabId = 'portfolio' | 'activity' | 'room' | 'settings';

const TABS: { id: TabId; label: string; Icon: ComponentType }[] = [
  { id: 'portfolio', label: 'Portfolio', Icon: IconPortfolio },
  { id: 'activity', label: 'Activity', Icon: IconActivity },
  { id: 'room', label: 'Room', Icon: IconRoom },
  { id: 'settings', label: 'Settings', Icon: IconSettings },
];

export function TabBar({ current, onChange }: { current: TabId; onChange: (tab: TabId) => void }) {
  return (
    <nav className="tabbar" aria-label="Main">
      {TABS.map(({ id, label, Icon }) => (
        <button key={id} type="button" className="tab" aria-current={current === id ? 'page' : undefined} onClick={() => onChange(id)}>
          <Icon />
          <span>{label}</span>
        </button>
      ))}
    </nav>
  );
}
```

`src/ui/components/NavBar.tsx`
```tsx
import type { ReactNode } from 'react';

export function NavBar({ title, leading, trailing }: { title: string; leading?: ReactNode; trailing?: ReactNode }) {
  return (
    <header className="nav">
      {leading && <div className="nav-leading">{leading}</div>}
      <div className="nav-row">
        <h1 className="large-title">{title}</h1>
        {trailing}
      </div>
    </header>
  );
}
```

`src/ui/components/Sheet.tsx`
```tsx
import { useEffect, useRef, useState, type PointerEvent, type ReactNode } from 'react';

interface SheetProps {
  title: string;
  onClose: () => void;
  dirty?: boolean;
  children: ReactNode;
}

const DISMISS_DISTANCE = 120;

export function Sheet({ title, onClose, dirty = false, children }: SheetProps) {
  const panelRef = useRef<HTMLDivElement>(null);
  const startY = useRef<number | null>(null);
  const [dragY, setDragY] = useState(0);

  const requestClose = () => {
    if (dirty && !window.confirm('Discard your changes?')) {
      setDragY(0);
      return;
    }
    onClose();
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') requestClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  useEffect(() => {
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    panelRef.current?.focus();
    return () => {
      document.body.style.overflow = previous;
    };
  }, []);

  const onPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return;
    startY.current = e.clientY;
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (startY.current === null) return;
    setDragY(Math.max(0, e.clientY - startY.current));
  };
  const onPointerUp = () => {
    if (startY.current === null) return;
    startY.current = null;
    if (dragY > DISMISS_DISTANCE) requestClose();
    else setDragY(0);
  };

  return (
    <div className="sheet-backdrop" onClick={(e) => { if (e.target === e.currentTarget) requestClose(); }}>
      <div
        className="sheet" role="dialog" aria-modal="true" aria-labelledby="sheet-title" tabIndex={-1} ref={panelRef}
        style={dragY ? { transform: `translateY(${dragY}px)` } : undefined}
      >
        <div className="sheet-header" onPointerDown={onPointerDown} onPointerMove={onPointerMove} onPointerUp={onPointerUp} onPointerCancel={onPointerUp}>
          <div className="grabber" aria-hidden="true" />
          <div className="sheet-bar">
            <button type="button" className="nav-action" onClick={requestClose}>Cancel</button>
            <h2 id="sheet-title" className="sheet-title">{title}</h2>
            <span />
          </div>
        </div>
        <div className="sheet-body">{children}</div>
      </div>
    </div>
  );
}
```

`src/ui/components/SegmentedControl.tsx`
```tsx
interface Props<T extends string> {
  label: string;
  options: { value: T; label: string }[];
  value: T;
  onChange: (value: T) => void;
}

export function SegmentedControl<T extends string>({ label, options, value, onChange }: Props<T>) {
  return (
    <div className="segmented" role="radiogroup" aria-label={label}>
      {options.map((o) => (
        <button key={o.value} type="button" role="radio" aria-checked={o.value === value} onClick={() => onChange(o.value)}>
          {o.label}
        </button>
      ))}
    </div>
  );
}
```

`src/ui/components/SwipeRow.tsx`
```tsx
import { useRef, useState, type PointerEvent, type ReactNode } from 'react';

export interface SwipeAction {
  label: string;
  tone: 'edit' | 'delete';
  onAction: () => void;
}

const ACTION_WIDTH = 80;
const DRAG_THRESHOLD = 8;

/** A tappable row that reveals actions on a left swipe. Every action is also reachable by tapping (opens the editor). */
export function SwipeRow({ actions, onTap, children }: { actions: SwipeAction[]; onTap: () => void; children: ReactNode }) {
  const width = actions.length * ACTION_WIDTH;
  const [offset, setOffset] = useState(0);
  const [dragging, setDragging] = useState(false);
  const startX = useRef<number | null>(null);
  const startOffset = useRef(0);
  const moved = useRef(false);

  const down = (e: PointerEvent) => {
    startX.current = e.clientX;
    startOffset.current = offset;
    moved.current = false;
  };
  const move = (e: PointerEvent) => {
    if (startX.current === null) return;
    const dx = e.clientX - startX.current;
    if (!moved.current && Math.abs(dx) > DRAG_THRESHOLD) {
      moved.current = true;
      setDragging(true);
    }
    if (moved.current) setOffset(Math.min(0, Math.max(-width, startOffset.current + dx)));
  };
  const up = () => {
    if (startX.current === null) return;
    startX.current = null;
    setDragging(false);
    if (moved.current) setOffset((o) => (o < -width / 2 ? -width : 0));
  };
  const click = () => {
    if (moved.current) {
      moved.current = false;
      return;
    }
    if (offset !== 0) {
      setOffset(0);
      return;
    }
    onTap();
  };

  return (
    <div className="swipe">
      <div className="swipe-actions" aria-hidden="true">
        {actions.map((a) => (
          <button key={a.label} type="button" tabIndex={-1} className={`swipe-${a.tone}`} onClick={() => { setOffset(0); a.onAction(); }}>
            {a.label}
          </button>
        ))}
      </div>
      <button
        type="button"
        className={`row row-button swipe-content${dragging ? ' dragging' : ''}`}
        style={{ transform: `translateX(${offset}px)` }}
        onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} onClick={click}
      >
        {children}
      </button>
    </div>
  );
}
```

`src/ui/components/Toast.tsx`
```tsx
import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';

type ShowToast = (message: string, onUndo?: () => void) => void;
interface ToastState { id: number; message: string; onUndo?: () => void }

const ToastContext = createContext<ShowToast>(() => {});
const TOAST_MS = 5000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<ToastState | null>(null);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), TOAST_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const show = useCallback<ShowToast>((message, onUndo) => setToast({ id: Date.now(), message, onUndo }), []);

  return (
    <ToastContext.Provider value={show}>
      {children}
      <div role="status" aria-live="polite">
        {toast && (
          <div className="toast" key={toast.id}>
            <span>{toast.message}</span>
            {toast.onUndo && (
              <button type="button" onClick={() => { toast.onUndo?.(); setToast(null); }}>Undo</button>
            )}
          </div>
        )}
      </div>
    </ToastContext.Provider>
  );
}

export const useToast = (): ShowToast => useContext(ToastContext);
```

`src/ui/components/ProgressBar.tsx`
```tsx
export function ProgressBar({ value, max, label }: { value: number; max: number; label: string }) {
  const clamped = Math.min(Math.max(value, 0), Math.max(max, 0));
  const pct = max > 0 ? (clamped / max) * 100 : 0;
  return (
    <div className="progress" role="progressbar" aria-label={label} aria-valuemin={0} aria-valuemax={Math.round(max)} aria-valuenow={Math.round(clamped)}>
      <div style={{ width: `${pct}%` }} />
    </div>
  );
}
```

`src/ui/components/ErrorBoundary.tsx`
```tsx
import { Component, type ReactNode } from 'react';

export class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  render() {
    if (this.state.error) {
      return (
        <div className="screen">
          <div className="banner banner-error" role="alert">
            <span className="row-main">
              <strong>Folio can’t read its data.</strong> {this.state.error.message} Close and reopen the app. Private
              Browsing can’t save data, so turn it off if it’s on.
            </span>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}
```

`src/ui/components/Delta.tsx`
```tsx
import { formatPercent, formatSignedMoney } from '../../domain/format';
import type { Currency } from '../../domain/types';

const tone = (v: number) => (v > 0.005 ? 'gain' : v < -0.005 ? 'loss' : 'muted');
const glyph = (v: number) => (v > 0.005 ? '▲ ' : v < -0.005 ? '▼ ' : '');

/** Gain/loss with sign and ▲/▼ so meaning never depends on color alone. */
export function Delta({ amount, pct, currency = 'CAD' }: { amount: number; pct: number | null; currency?: Currency }) {
  const g = glyph(amount);
  return (
    <span className={`num ${tone(amount)}`}>
      {g && <span aria-hidden="true">{g}</span>}
      {formatSignedMoney(amount, currency)}
      {pct !== null && ` (${formatPercent(pct)})`}
    </span>
  );
}

export function PctDelta({ value }: { value: number }) {
  const g = glyph(value);
  return (
    <span className={`num ${tone(value)}`}>
      {g && <span aria-hidden="true">{g}</span>}
      {formatPercent(value)}
    </span>
  );
}
```

`src/ui/components/Form.tsx`
```tsx
import type { ReactNode } from 'react';

/** A labeled row inside a .group. The child control must use `id`. */
export function Field({ id, label, error, children }: { id: string; label: string; error?: string; children: ReactNode }) {
  return (
    <>
      <div className="field">
        <label htmlFor={id}>{label}</label>
        {children}
      </div>
      {error && <div className="field-error" id={`${id}-error`} role="alert">{error}</div>}
    </>
  );
}

export function InfoRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="row">
      <span className="row-main">{label}</span>
      <span className="row-trailing num">{value}</span>
    </div>
  );
}
```

`src/ui/components/Empty.tsx`
```tsx
import type { ReactNode } from 'react';

export function Empty({ title, body, action }: { title: string; body: string; action?: ReactNode }) {
  return (
    <div className="empty">
      <h2>{title}</h2>
      <p>{body}</p>
      {action}
    </div>
  );
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/ui/components`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/ui/components
git commit -m "feat(ui): HIG-style primitives (tab bar, sheet, segmented, swipe row, toast)"
```

---

### Task 12: Data hook, backup actions, App shell with stub screens

**Files:**
- Create: `src/ui/useAppData.ts`, `src/ui/backupActions.ts`, `src/ui/entry/types.ts`, `src/ui/screens/types.ts`, `src/ui/screens/PortfolioScreen.tsx`, `ActivityScreen.tsx`, `RoomScreen.tsx`, `SettingsScreen.tsx` (stubs), `src/ui/entry/EntrySheet.tsx` (stub), `src/test/helpers.tsx`
- Modify: `src/App.tsx` (replace)
- Test: `src/App.test.tsx`

- [ ] **Step 1: Write the failing test**

`src/test/helpers.tsx`
```tsx
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from '../App';
import { db } from '../db/db';

export async function resetDb() {
  await db.delete();
  await db.open();
}

export async function renderApp() {
  const user = userEvent.setup();
  render(<App />);
  await screen.findByRole('heading', { name: 'Portfolio', level: 1 });
  return user;
}

export async function goToTab(user: ReturnType<typeof userEvent.setup>, name: 'Portfolio' | 'Activity' | 'Room' | 'Settings') {
  await user.click(screen.getByRole('button', { name }));
  await screen.findByRole('heading', { name, level: 1 });
}
```

`src/App.test.tsx`
```tsx
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { goToTab, renderApp, resetDb } from './test/helpers';

beforeEach(resetDb);

describe('App shell', () => {
  it('starts on Portfolio and switches tabs', async () => {
    const user = await renderApp();
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeInTheDocument();
    await goToTab(user, 'Activity');
    await goToTab(user, 'Room');
    await goToTab(user, 'Settings');
    expect(screen.getByRole('button', { name: 'Settings' })).toHaveAttribute('aria-current', 'page');
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/App.test.tsx`
Expected: FAIL, because the placeholder App has no navigation and the `findByRole` heading lookup times out.

- [ ] **Step 3: Implement the data hook, backup actions, and shared types**

`src/ui/useAppData.ts`
```ts
import { useLiveQuery } from 'dexie-react-hooks';
import { useMemo } from 'react';
import { db } from '../db/db';
import { DEFAULT_SETTINGS, getSettings } from '../db/repo';
import type { AppData, Price } from '../domain/types';

export interface AppDataView extends AppData {
  loaded: boolean;
  priceMap: Map<string, Price>;
}

export function useAppData(): AppDataView {
  const accounts = useLiveQuery(() => db.accounts.toArray(), []);
  const trades = useLiveQuery(() => db.trades.toArray(), []);
  const cashFlows = useLiveQuery(() => db.cashFlows.toArray(), []);
  const prices = useLiveQuery(() => db.prices.toArray(), []);
  const baselines = useLiveQuery(() => db.baselines.toArray(), []);
  const settings = useLiveQuery(() => getSettings(), []);

  return useMemo(
    () => ({
      accounts: [...(accounts ?? [])].sort((a, b) => a.createdAt.localeCompare(b.createdAt)),
      trades: trades ?? [],
      cashFlows: cashFlows ?? [],
      prices: prices ?? [],
      baselines: baselines ?? [],
      settings: settings ?? DEFAULT_SETTINGS,
      priceMap: new Map((prices ?? []).map((p) => [p.ticker, p])),
      loaded: [accounts, trades, cashFlows, prices, baselines, settings].every((x) => x !== undefined),
    }),
    [accounts, trades, cashFlows, prices, baselines, settings],
  );
}
```

`src/ui/backupActions.ts`
```ts
import { exportAll, markBackedUp } from '../db/repo';
import { serializeBackup } from '../domain/backup';
import { todayIso } from '../domain/dates';

/** Exports via the iOS share sheet when available, else a file download. Returns false if the user cancelled. */
export async function exportBackupFile(): Promise<boolean> {
  const text = serializeBackup(await exportAll());
  const name = `folio-backup-${todayIso()}.json`;
  const file = new File([text], name, { type: 'application/json' });
  if (navigator.canShare?.({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: 'Folio backup' });
    } catch (e) {
      if ((e as Error).name === 'AbortError') return false;
      throw e;
    }
  } else {
    const url = URL.createObjectURL(file);
    const a = document.createElement('a');
    a.href = url;
    a.download = name;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }
  await markBackedUp();
  return true;
}

export function readFileText(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('Couldn’t read the file.'));
    reader.readAsText(file);
  });
}
```

`src/ui/entry/types.ts`
```ts
import type { CashFlow, Trade } from '../../domain/types';

export type EntryTarget = { kind: 'new' } | { kind: 'trade'; trade: Trade } | { kind: 'cash'; flow: CashFlow };
```

`src/ui/screens/types.ts`
```ts
import type { TabId } from '../components/TabBar';
import type { EntryTarget } from '../entry/types';
import type { AppDataView } from '../useAppData';

export interface ScreenProps {
  data: AppDataView;
  openEntry: (target: EntryTarget) => void;
  goTo: (tab: TabId) => void;
}
```

- [ ] **Step 4: Create stub screens (replaced in Tasks 14–17) and the stub EntrySheet (replaced in Task 13)**

`src/ui/screens/PortfolioScreen.tsx`
```tsx
import { NavBar } from '../components/NavBar';
import type { ScreenProps } from './types';

export function PortfolioScreen(_props: ScreenProps) {
  return <div className="screen"><NavBar title="Portfolio" /></div>;
}
```

`src/ui/screens/ActivityScreen.tsx`
```tsx
import { NavBar } from '../components/NavBar';
import type { ScreenProps } from './types';

export function ActivityScreen(_props: ScreenProps) {
  return <div className="screen"><NavBar title="Activity" /></div>;
}
```

`src/ui/screens/RoomScreen.tsx`
```tsx
import { NavBar } from '../components/NavBar';
import type { ScreenProps } from './types';

export function RoomScreen(_props: ScreenProps) {
  return <div className="screen"><NavBar title="Room" /></div>;
}
```

`src/ui/screens/SettingsScreen.tsx`
```tsx
import { NavBar } from '../components/NavBar';
import type { ScreenProps } from './types';

export function SettingsScreen(_props: ScreenProps) {
  return <div className="screen"><NavBar title="Settings" /></div>;
}
```

`src/ui/entry/EntrySheet.tsx`
```tsx
import { Sheet } from '../components/Sheet';
import type { AppDataView } from '../useAppData';
import type { EntryTarget } from './types';

export function EntrySheet({ onClose }: { target: EntryTarget; data: AppDataView; onClose: () => void }) {
  return <Sheet title="New Activity" onClose={onClose}><p>Coming soon</p></Sheet>;
}
```

- [ ] **Step 5: Replace App**

`src/App.tsx`
```tsx
import { useEffect, useState } from 'react';
import { ErrorBoundary } from './ui/components/ErrorBoundary';
import { TabBar, type TabId } from './ui/components/TabBar';
import { ToastProvider } from './ui/components/Toast';
import { EntrySheet } from './ui/entry/EntrySheet';
import type { EntryTarget } from './ui/entry/types';
import { ActivityScreen } from './ui/screens/ActivityScreen';
import { PortfolioScreen } from './ui/screens/PortfolioScreen';
import { RoomScreen } from './ui/screens/RoomScreen';
import { SettingsScreen } from './ui/screens/SettingsScreen';
import type { ScreenProps } from './ui/screens/types';
import { useAppData } from './ui/useAppData';

export default function App() {
  return (
    <ErrorBoundary>
      <ToastProvider>
        <Shell />
      </ToastProvider>
    </ErrorBoundary>
  );
}

function Shell() {
  const [tab, setTab] = useState<TabId>('portfolio');
  const [entry, setEntry] = useState<EntryTarget | null>(null);
  const data = useAppData();

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [tab]);

  const props: ScreenProps = { data, openEntry: setEntry, goTo: setTab };

  return (
    <div className="app">
      {data.loaded && (
        <main>
          {tab === 'portfolio' && <PortfolioScreen {...props} />}
          {tab === 'activity' && <ActivityScreen {...props} />}
          {tab === 'room' && <RoomScreen {...props} />}
          {tab === 'settings' && <SettingsScreen {...props} />}
        </main>
      )}
      <TabBar current={tab} onChange={setTab} />
      {entry && data.loaded && <EntrySheet target={entry} data={data} onClose={() => setEntry(null)} />}
    </div>
  );
}
```

- [ ] **Step 6: Run all tests and the build**

Run: `npm test`
Expected: PASS (all suites).

Run: `npm run build`
Expected: success.

- [ ] **Step 7: Commit**

```bash
git add src
git commit -m "feat(ui): app shell with tab navigation and live data hook"
```

---

### Task 13: Entry sheet (Trade | Cash)

**Files:**
- Create: `src/ui/entry/defaults.ts`, `src/ui/entry/TradeForm.tsx`, `src/ui/entry/CashForm.tsx`
- Modify: `src/ui/entry/EntrySheet.tsx` (replace the stub)
- Test: `src/ui/entry/EntrySheet.test.tsx`

- [ ] **Step 1: Write the failing tests**

`src/ui/entry/EntrySheet.test.tsx`
```tsx
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../db/db';
import { addAccount, saveTrade } from '../../db/repo';
import { makeTrade } from '../../test/fixtures';
import { resetDb } from '../../test/helpers';
import { ToastProvider } from '../components/Toast';
import { useAppData } from '../useAppData';
import { EntrySheet } from './EntrySheet';
import type { EntryTarget } from './types';

function Harness({ target, onClose }: { target: EntryTarget; onClose: () => void }) {
  const data = useAppData();
  return data.loaded ? <ToastProvider><EntrySheet target={target} data={data} onClose={onClose} /></ToastProvider> : null;
}

beforeEach(resetDb);

describe('EntrySheet', () => {
  it('saves a buy and seeds the ticker price', async () => {
    const account = await addAccount('Wealthsimple TFSA', 'TFSA');
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<Harness target={{ kind: 'new' }} onClose={onClose} />);
    await user.type(await screen.findByLabelText('Ticker'), 'vfv.to');
    await user.type(screen.getByLabelText('Shares'), '10');
    await user.type(screen.getByLabelText('Price'), '100');
    expect(screen.getByText('Total cost: $1,000.00')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Save Trade' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const [trade] = await db.trades.toArray();
    expect(trade).toMatchObject({ accountId: account.id, side: 'BUY', ticker: 'VFV.TO', shares: 10, price: 100, fee: 0 });
    expect((await db.prices.get('VFV.TO'))?.price).toBe(100);
  });

  it('blocks an oversell with an inline error', async () => {
    await addAccount('TFSA', 'TFSA');
    const user = userEvent.setup();
    render(<Harness target={{ kind: 'new' }} onClose={vi.fn()} />);
    await user.click(await screen.findByRole('radio', { name: 'Sell' }));
    await user.type(screen.getByLabelText('Ticker'), 'AAPL');
    await user.type(screen.getByLabelText('Shares'), '5');
    await user.type(screen.getByLabelText('Price'), '10');
    await user.click(screen.getByRole('button', { name: 'Save Trade' }));
    expect(await screen.findByText('You held 0 shares of AAPL at that time.')).toBeInTheDocument();
    expect(await db.trades.count()).toBe(0);
  });

  it('picks the currency of a known ticker', async () => {
    const account = await addAccount('RRSP', 'RRSP');
    await saveTrade(makeTrade({ accountId: account.id, ticker: 'AAPL', currency: 'USD' }));
    const user = userEvent.setup();
    render(<Harness target={{ kind: 'new' }} onClose={vi.fn()} />);
    await user.type(await screen.findByLabelText('Ticker'), 'aapl');
    expect(screen.getByLabelText('Currency')).toHaveValue('USD');
  });

  it('saves a deposit', async () => {
    await addAccount('TFSA', 'TFSA');
    const onClose = vi.fn();
    const user = userEvent.setup();
    render(<Harness target={{ kind: 'new' }} onClose={onClose} />);
    await user.click(await screen.findByRole('radio', { name: 'Cash' }));
    await user.type(screen.getByLabelText('Amount (CAD)'), '500');
    await user.click(screen.getByRole('button', { name: 'Save Deposit' }));
    await waitFor(() => expect(onClose).toHaveBeenCalled());
    const [flow] = await db.cashFlows.toArray();
    expect(flow).toMatchObject({ kind: 'DEPOSIT', amountCad: 500 });
  });

  it('deletes a trade with Undo', async () => {
    const account = await addAccount('TFSA', 'TFSA');
    const trade = makeTrade({ accountId: account.id });
    await saveTrade(trade);
    const user = userEvent.setup();
    render(<Harness target={{ kind: 'trade', trade }} onClose={vi.fn()} />);
    await user.click(await screen.findByRole('button', { name: 'Delete Trade' }));
    await waitFor(async () => expect(await db.trades.count()).toBe(0));
    await user.click(await screen.findByRole('button', { name: 'Undo' }));
    await waitFor(async () => expect(await db.trades.count()).toBe(1));
  });
});
```

- [ ] **Step 2: Run the tests to verify they fail**

Run: `npx vitest run src/ui/entry`
Expected: FAIL, because the stub has no "Ticker" field (`findByLabelText` times out).

- [ ] **Step 3: Implement**

`src/ui/entry/defaults.ts`
```ts
import type { AppDataView } from '../useAppData';

export function defaultAccountId(data: AppDataView): string {
  const last = data.settings.lastAccountId;
  if (last && data.accounts.some((a) => a.id === last)) return last;
  return data.accounts[0]?.id ?? '';
}
```

`src/ui/entry/TradeForm.tsx`
```tsx
import { useMemo, useState, type FormEvent } from 'react';
import { deleteTrade, saveTrade, setPrice, updateSettings } from '../../db/repo';
import { nowLocalDateTime } from '../../domain/dates';
import { formatMoney } from '../../domain/format';
import { newId } from '../../domain/id';
import type { Trade } from '../../domain/types';
import {
  draftToTrade, normalizeTicker, parseAmount, tradeToDraft, validateTrade, type TradeDraft,
} from '../../domain/validation';
import { Field } from '../components/Form';
import { SegmentedControl } from '../components/SegmentedControl';
import { useToast } from '../components/Toast';
import type { AppDataView } from '../useAppData';
import { defaultAccountId } from './defaults';

interface Props {
  trade?: Trade;
  data: AppDataView;
  onDirtyChange: (dirty: boolean) => void;
  onDone: () => void;
}

export function TradeForm({ trade, data, onDirtyChange, onDone }: Props) {
  const toast = useToast();
  const [initial] = useState<TradeDraft>(() =>
    trade
      ? tradeToDraft(trade)
      : {
          accountId: defaultAccountId(data), side: 'BUY', ticker: '', currency: 'CAD',
          shares: '', price: '', fee: '', executedAt: nowLocalDateTime(), note: '',
        },
  );
  const [draft, setDraft] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const knownTickers = useMemo(() => [...new Set(data.trades.map((t) => t.ticker))].sort(), [data.trades]);

  const errors = submitted ? validateTrade(draft, { trades: data.trades, editingId: trade?.id }) : {};

  function update<K extends keyof TradeDraft>(key: K, value: TradeDraft[K]) {
    const next = { ...draft, [key]: value };
    if (key === 'ticker') {
      const match = data.trades.find((t) => t.ticker === normalizeTicker(String(value)));
      if (match) next.currency = match.currency;
    }
    setDraft(next);
    onDirtyChange(JSON.stringify(next) !== JSON.stringify(initial));
  }

  const shares = parseAmount(draft.shares) ?? 0;
  const price = parseAmount(draft.price) ?? 0;
  const fee = parseAmount(draft.fee) ?? 0;
  const total = draft.side === 'BUY' ? shares * price + fee : shares * price - fee;

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    const errs = validateTrade(draft, { trades: data.trades, editingId: trade?.id });
    if (Object.keys(errs).length > 0) return;
    setSaving(true);
    const saved = draftToTrade(draft, trade?.id ?? newId());
    await saveTrade(saved);
    if (!data.priceMap.has(saved.ticker)) await setPrice(saved.ticker, saved.currency, saved.price);
    await updateSettings({ lastAccountId: saved.accountId });
    onDone();
  }

  async function remove() {
    if (!trade) return;
    await deleteTrade(trade.id);
    toast('Trade deleted', () => { void saveTrade(trade); });
    onDone();
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="sheet-section">
        <SegmentedControl label="Side" value={draft.side} onChange={(v) => update('side', v)}
          options={[{ value: 'BUY', label: 'Buy' }, { value: 'SELL', label: 'Sell' }]} />
      </div>
      <div className="group">
        <Field id="t-account" label="Account" error={errors.accountId}>
          <select id="t-account" value={draft.accountId} onChange={(e) => update('accountId', e.target.value)} aria-invalid={!!errors.accountId}>
            {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Field>
        <Field id="t-ticker" label="Ticker" error={errors.ticker}>
          <input id="t-ticker" value={draft.ticker} onChange={(e) => update('ticker', e.target.value)} placeholder="VFV.TO"
            autoCapitalize="characters" autoCorrect="off" spellCheck={false} autoComplete="off" list="known-tickers"
            aria-invalid={!!errors.ticker} />
        </Field>
        <Field id="t-currency" label="Currency">
          <select id="t-currency" value={draft.currency} onChange={(e) => update('currency', e.target.value as TradeDraft['currency'])}>
            <option value="CAD">CAD</option>
            <option value="USD">USD</option>
          </select>
        </Field>
        <Field id="t-shares" label="Shares" error={errors.shares}>
          <input id="t-shares" inputMode="decimal" value={draft.shares} onChange={(e) => update('shares', e.target.value)} placeholder="0" aria-invalid={!!errors.shares} />
        </Field>
        <Field id="t-price" label="Price" error={errors.price}>
          <input id="t-price" inputMode="decimal" value={draft.price} onChange={(e) => update('price', e.target.value)} placeholder="0.00" aria-invalid={!!errors.price} />
        </Field>
        <Field id="t-fee" label="Fee" error={errors.fee}>
          <input id="t-fee" inputMode="decimal" value={draft.fee} onChange={(e) => update('fee', e.target.value)} placeholder="0.00" aria-invalid={!!errors.fee} />
        </Field>
        <Field id="t-date" label="Date & Time" error={errors.executedAt}>
          <input id="t-date" type="datetime-local" value={draft.executedAt} onChange={(e) => update('executedAt', e.target.value)} aria-invalid={!!errors.executedAt} />
        </Field>
        <Field id="t-note" label="Note">
          <input id="t-note" value={draft.note} onChange={(e) => update('note', e.target.value)} placeholder="Optional" />
        </Field>
      </div>
      <datalist id="known-tickers">{knownTickers.map((t) => <option key={t} value={t} />)}</datalist>
      <p className="section-footer num">{draft.side === 'BUY' ? 'Total cost' : 'Net proceeds'}: {formatMoney(total, draft.currency)}</p>
      <div className="stack">
        <button type="submit" className="btn btn-primary" disabled={saving}>Save Trade</button>
        {trade && <button type="button" className="btn btn-destructive" onClick={() => void remove()}>Delete Trade</button>}
      </div>
    </form>
  );
}
```

`src/ui/entry/CashForm.tsx`
```tsx
import { useState, type FormEvent } from 'react';
import { deleteCashFlow, saveCashFlow, updateSettings } from '../../db/repo';
import { todayIso } from '../../domain/dates';
import { newId } from '../../domain/id';
import { CASH_FLOW_KINDS, CASH_FLOW_LABEL, type CashFlow, type CashFlowKind } from '../../domain/types';
import { cashFlowToDraft, draftToCashFlow, validateCash, type CashDraft } from '../../domain/validation';
import { Field } from '../components/Form';
import { useToast } from '../components/Toast';
import type { AppDataView } from '../useAppData';
import { defaultAccountId } from './defaults';

const NOUN: Record<CashFlowKind, string> = {
  DEPOSIT: 'Deposit', WITHDRAWAL: 'Withdrawal', TRANSFER_IN: 'Transfer', TRANSFER_OUT: 'Transfer',
};

interface Props {
  flow?: CashFlow;
  data: AppDataView;
  onDirtyChange: (dirty: boolean) => void;
  onDone: () => void;
}

export function CashForm({ flow, data, onDirtyChange, onDone }: Props) {
  const toast = useToast();
  const [initial] = useState<CashDraft>(() =>
    flow ? cashFlowToDraft(flow) : { accountId: defaultAccountId(data), kind: 'DEPOSIT', amount: '', date: todayIso(), note: '' },
  );
  const [draft, setDraft] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const [saving, setSaving] = useState(false);
  const errors = submitted ? validateCash(draft) : {};
  const isTransfer = draft.kind === 'TRANSFER_IN' || draft.kind === 'TRANSFER_OUT';

  function update<K extends keyof CashDraft>(key: K, value: CashDraft[K]) {
    const next = { ...draft, [key]: value };
    setDraft(next);
    onDirtyChange(JSON.stringify(next) !== JSON.stringify(initial));
  }

  async function submit(e: FormEvent) {
    e.preventDefault();
    setSubmitted(true);
    if (Object.keys(validateCash(draft)).length > 0) return;
    setSaving(true);
    const saved = draftToCashFlow(draft, flow?.id ?? newId());
    await saveCashFlow(saved);
    await updateSettings({ lastAccountId: saved.accountId });
    onDone();
  }

  async function remove() {
    if (!flow) return;
    await deleteCashFlow(flow.id);
    toast(`${NOUN[flow.kind]} deleted`, () => { void saveCashFlow(flow); });
    onDone();
  }

  return (
    <form onSubmit={submit} noValidate>
      <div className="group">
        <Field id="c-account" label="Account" error={errors.accountId}>
          <select id="c-account" value={draft.accountId} onChange={(e) => update('accountId', e.target.value)}>
            {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
          </select>
        </Field>
        <Field id="c-kind" label="Type">
          <select id="c-kind" value={draft.kind} onChange={(e) => update('kind', e.target.value as CashFlowKind)}>
            {CASH_FLOW_KINDS.map((k) => <option key={k} value={k}>{CASH_FLOW_LABEL[k]}</option>)}
          </select>
        </Field>
        <Field id="c-amount" label="Amount (CAD)" error={errors.amount}>
          <input id="c-amount" inputMode="decimal" value={draft.amount} onChange={(e) => update('amount', e.target.value)} placeholder="0.00" aria-invalid={!!errors.amount} />
        </Field>
        <Field id="c-date" label="Date" error={errors.date}>
          <input id="c-date" type="date" value={draft.date} onChange={(e) => update('date', e.target.value)} aria-invalid={!!errors.date} />
        </Field>
        <Field id="c-note" label="Note">
          <input id="c-note" value={draft.note} onChange={(e) => update('note', e.target.value)} placeholder="Optional" />
        </Field>
      </div>
      <p className="section-footer">
        {isTransfer
          ? 'Transfers between institutions don’t change contribution room.'
          : 'Room is always measured in CAD. For a USD deposit, enter the CAD amount.'}
      </p>
      <div className="stack">
        <button type="submit" className="btn btn-primary" disabled={saving}>Save {NOUN[draft.kind]}</button>
        {flow && <button type="button" className="btn btn-destructive" onClick={() => void remove()}>Delete {NOUN[flow.kind]}</button>}
      </div>
    </form>
  );
}
```

`src/ui/entry/EntrySheet.tsx` (replace)
```tsx
import { useState } from 'react';
import { Empty } from '../components/Empty';
import { SegmentedControl } from '../components/SegmentedControl';
import { Sheet } from '../components/Sheet';
import type { AppDataView } from '../useAppData';
import { CashForm } from './CashForm';
import { TradeForm } from './TradeForm';
import type { EntryTarget } from './types';

export function EntrySheet({ target, data, onClose }: { target: EntryTarget; data: AppDataView; onClose: () => void }) {
  const [mode, setMode] = useState<'trade' | 'cash'>(target.kind === 'cash' ? 'cash' : 'trade');
  const [dirty, setDirty] = useState(false);
  const title = target.kind === 'new' ? 'New Activity' : target.kind === 'trade' ? 'Edit Trade' : 'Edit Cash Flow';

  return (
    <Sheet title={title} onClose={onClose} dirty={dirty}>
      {data.accounts.length === 0 ? (
        <Empty title="No accounts yet" body="Add an account in Settings first." />
      ) : (
        <>
          {target.kind === 'new' && (
            <div className="sheet-section">
              <SegmentedControl label="Activity type" value={mode} onChange={(m) => { setMode(m); setDirty(false); }}
                options={[{ value: 'trade', label: 'Trade' }, { value: 'cash', label: 'Cash' }]} />
            </div>
          )}
          {mode === 'trade' ? (
            <TradeForm trade={target.kind === 'trade' ? target.trade : undefined} data={data} onDirtyChange={setDirty} onDone={onClose} />
          ) : (
            <CashForm flow={target.kind === 'cash' ? target.flow : undefined} data={data} onDirtyChange={setDirty} onDone={onClose} />
          )}
        </>
      )}
    </Sheet>
  );
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/ui/entry`
Expected: PASS (5 tests).

- [ ] **Step 5: Commit**

```bash
git add src/ui/entry
git commit -m "feat(ui): trade and cash entry sheet with inline validation"
```

---

### Task 14: Activity screen

**Files:**
- Modify: `src/ui/screens/ActivityScreen.tsx` (replace the stub)
- Test: `src/ui/screens/ActivityScreen.test.tsx`

- [ ] **Step 1: Write the failing test**

`src/ui/screens/ActivityScreen.test.tsx`
```tsx
import { screen } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { addAccount, saveCashFlow, saveTrade } from '../../db/repo';
import { makeFlow, makeTrade } from '../../test/fixtures';
import { goToTab, renderApp, resetDb } from '../../test/helpers';

beforeEach(resetDb);

describe('ActivityScreen', () => {
  it('shows an empty state without accounts', async () => {
    const user = await renderApp();
    await goToTab(user, 'Activity');
    expect(screen.getByText('No accounts yet')).toBeInTheDocument();
  });

  it('lists activity by month, filters, and opens editors', async () => {
    const a = await addAccount('Questrade TFSA', 'TFSA');
    await saveTrade(makeTrade({ accountId: a.id, executedAt: '2026-11-20T10:00' }));
    await saveCashFlow(makeFlow({ accountId: a.id, date: '2026-11-01' }));
    const user = await renderApp();
    await goToTab(user, 'Activity');

    expect(await screen.findByRole('heading', { name: 'November 2026' })).toBeInTheDocument();
    expect(screen.getByText('Buy VFV.TO')).toBeInTheDocument();
    expect(screen.getByText('Deposit')).toBeInTheDocument();

    await user.selectOptions(screen.getByLabelText('Show'), 'TRADES');
    expect(screen.queryByText('Deposit')).not.toBeInTheDocument();

    await user.click(screen.getByText('Buy VFV.TO'));
    expect(await screen.findByRole('dialog', { name: 'Edit Trade' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));

    await user.click(screen.getByRole('button', { name: 'Add Activity' }));
    expect(await screen.findByRole('dialog', { name: 'New Activity' })).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/ui/screens/ActivityScreen.test.tsx`
Expected: FAIL, `Unable to find an element with the text: No accounts yet`.

- [ ] **Step 3: Implement**

`src/ui/screens/ActivityScreen.tsx` (replace)
```tsx
import { useMemo, useState } from 'react';
import { deleteCashFlow, deleteTrade, saveCashFlow, saveTrade } from '../../db/repo';
import { formatMonth, formatShortDate, monthKey } from '../../domain/dates';
import { formatMoney, formatShares } from '../../domain/format';
import { CASH_FLOW_LABEL, type CashFlow, type Trade } from '../../domain/types';
import { Empty } from '../components/Empty';
import { IconPlus } from '../components/Icons';
import { NavBar } from '../components/NavBar';
import { SwipeRow } from '../components/SwipeRow';
import { useToast } from '../components/Toast';
import type { EntryTarget } from '../entry/types';
import type { ScreenProps } from './types';

type Filter = 'ALL' | 'TRADES' | 'CASH' | 'TRANSFERS';
type Item =
  | { id: string; sortKey: string; kind: 'trade'; trade: Trade }
  | { id: string; sortKey: string; kind: 'cash'; flow: CashFlow };

const isTransfer = (f: CashFlow) => f.kind === 'TRANSFER_IN' || f.kind === 'TRANSFER_OUT';
const accountOf = (i: Item) => (i.kind === 'trade' ? i.trade.accountId : i.flow.accountId);
const matches = (i: Item, filter: Filter) =>
  filter === 'ALL' ||
  (filter === 'TRADES' && i.kind === 'trade') ||
  (filter === 'CASH' && i.kind === 'cash' && !isTransfer(i.flow)) ||
  (filter === 'TRANSFERS' && i.kind === 'cash' && isTransfer(i.flow));

export function ActivityScreen({ data, openEntry }: ScreenProps) {
  const toast = useToast();
  const [accountId, setAccountId] = useState('ALL');
  const [filter, setFilter] = useState<Filter>('ALL');
  const names = useMemo(() => new Map(data.accounts.map((a) => [a.id, a.name])), [data.accounts]);

  const groups = useMemo(() => {
    const items: Item[] = [
      ...data.trades.map((t) => ({ id: t.id, sortKey: t.executedAt, kind: 'trade' as const, trade: t })),
      ...data.cashFlows.map((f) => ({ id: f.id, sortKey: f.date, kind: 'cash' as const, flow: f })),
    ]
      .filter((i) => (accountId === 'ALL' || accountOf(i) === accountId) && matches(i, filter))
      .sort((a, b) => b.sortKey.localeCompare(a.sortKey));
    const out: [string, Item[]][] = [];
    for (const item of items) {
      const key = monthKey(item.sortKey);
      const last = out[out.length - 1];
      if (last && last[0] === key) last[1].push(item);
      else out.push([key, [item]]);
    }
    return out;
  }, [data.trades, data.cashFlows, accountId, filter]);

  const target = (i: Item): EntryTarget => (i.kind === 'trade' ? { kind: 'trade', trade: i.trade } : { kind: 'cash', flow: i.flow });

  async function remove(i: Item) {
    if (i.kind === 'trade') {
      await deleteTrade(i.id);
      toast('Trade deleted', () => { void saveTrade(i.trade); });
    } else {
      await deleteCashFlow(i.id);
      toast(`${CASH_FLOW_LABEL[i.flow.kind]} deleted`, () => { void saveCashFlow(i.flow); });
    }
  }

  const hasAny = data.trades.length + data.cashFlows.length > 0;

  return (
    <div className="screen">
      <NavBar
        title="Activity"
        trailing={
          <button type="button" className="nav-action" aria-label="Add Activity" disabled={data.accounts.length === 0} onClick={() => openEntry({ kind: 'new' })}>
            <IconPlus />
          </button>
        }
      />
      {data.accounts.length === 0 ? (
        <Empty title="No accounts yet" body="Add an account in Settings to start recording activity." />
      ) : (
        <>
          <div className="filters">
            <label className="visually-hidden" htmlFor="f-account">Account</label>
            <select id="f-account" className="pill" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
              <option value="ALL">All Accounts</option>
              {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
            </select>
            <label className="visually-hidden" htmlFor="f-kind">Show</label>
            <select id="f-kind" className="pill" value={filter} onChange={(e) => setFilter(e.target.value as Filter)}>
              <option value="ALL">All Activity</option>
              <option value="TRADES">Trades</option>
              <option value="CASH">Deposits &amp; Withdrawals</option>
              <option value="TRANSFERS">Transfers</option>
            </select>
          </div>
          {groups.length === 0 ? (
            hasAny
              ? <Empty title="Nothing matches" body="Try a different account or filter." />
              : <Empty title="No activity yet" body="Tap + to record your first trade or deposit." />
          ) : (
            groups.map(([key, items]) => (
              <section key={key}>
                <h2 className="section-header">{formatMonth(key)}</h2>
                <div className="group">
                  {items.map((i) => (
                    <SwipeRow key={i.id} onTap={() => openEntry(target(i))} actions={[
                      { label: 'Edit', tone: 'edit', onAction: () => openEntry(target(i)) },
                      { label: 'Delete', tone: 'delete', onAction: () => void remove(i) },
                    ]}>
                      {i.kind === 'trade' ? (
                        <>
                          <span className="row-main">
                            <span className="row-title">{i.trade.side === 'BUY' ? 'Buy' : 'Sell'} {i.trade.ticker}</span>
                            <span className="row-sub num">
                              {formatShares(i.trade.shares)} @ {formatMoney(i.trade.price, i.trade.currency)} · {names.get(i.trade.accountId)}
                            </span>
                          </span>
                          <span className="row-trailing">
                            <span className="row-title num">
                              {formatMoney(
                                i.trade.side === 'BUY'
                                  ? i.trade.shares * i.trade.price + i.trade.fee
                                  : i.trade.shares * i.trade.price - i.trade.fee,
                                i.trade.currency,
                              )}
                            </span>
                            <span className="row-sub">{formatShortDate(i.trade.executedAt)}</span>
                          </span>
                        </>
                      ) : (
                        <>
                          <span className="row-main">
                            <span className="row-title">{CASH_FLOW_LABEL[i.flow.kind]}</span>
                            <span className="row-sub">{names.get(i.flow.accountId)}</span>
                          </span>
                          <span className="row-trailing">
                            <span className="row-title num">{formatMoney(i.flow.amountCad)}</span>
                            <span className="row-sub">{formatShortDate(i.flow.date)}</span>
                          </span>
                        </>
                      )}
                    </SwipeRow>
                  ))}
                </div>
              </section>
            ))
          )}
        </>
      )}
    </div>
  );
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/ui/screens/ActivityScreen.test.tsx`
Expected: PASS (2 tests).

- [ ] **Step 5: Commit**

```bash
git add src/ui/screens/ActivityScreen.tsx src/ui/screens/ActivityScreen.test.tsx
git commit -m "feat(ui): activity list with month grouping, filters, swipe actions"
```

---

### Task 15: Portfolio screen and holding detail

**Files:**
- Create: `src/ui/screens/HoldingDetail.tsx`
- Modify: `src/ui/screens/PortfolioScreen.tsx` (replace the stub)
- Test: `src/ui/screens/PortfolioScreen.test.tsx`

- [ ] **Step 1: Write the failing test**

`src/ui/screens/PortfolioScreen.test.tsx`
```tsx
import { screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../db/db';
import { addAccount, saveTrade, setPrice, updateSettings } from '../../db/repo';
import { makeTrade } from '../../test/fixtures';
import { renderApp, resetDb } from '../../test/helpers';

beforeEach(resetDb);

describe('PortfolioScreen', () => {
  it('shows an empty state', async () => {
    await renderApp();
    expect(screen.getByText('No holdings yet')).toBeInTheDocument();
  });

  it('totals holdings in CAD and opens a holding to update its price', async () => {
    const a = await addAccount('Questrade TFSA', 'TFSA');
    await saveTrade(makeTrade({ accountId: a.id, ticker: 'VFV.TO', shares: 10, price: 100 }));
    await saveTrade(makeTrade({ accountId: a.id, ticker: 'AAPL', currency: 'USD', shares: 2, price: 200 }));
    await setPrice('VFV.TO', 'CAD', 110);
    await setPrice('AAPL', 'USD', 250);
    await updateSettings({ usdCadRate: 1.4, lastBackupAt: new Date().toISOString() });
    const user = await renderApp();

    expect(await screen.findByText('$1,800.00')).toBeInTheDocument();
    expect(screen.getByText('+$240.00 (+15.38%)')).toBeInTheDocument();

    await user.click(screen.getByText('VFV.TO'));
    expect(await screen.findByRole('heading', { name: 'VFV.TO', level: 1 })).toBeInTheDocument();
    const input = screen.getByLabelText('Price (CAD)');
    await user.clear(input);
    await user.type(input, '120');
    await user.click(screen.getByRole('button', { name: 'Update Price' }));
    await waitFor(async () => expect((await db.prices.get('VFV.TO'))?.price).toBe(120));

    await user.click(screen.getByRole('button', { name: 'Back to Portfolio' }));
    expect(await screen.findByRole('heading', { name: 'Portfolio', level: 1 })).toBeInTheDocument();
  });

  it('shows the backup banner when never backed up', async () => {
    const a = await addAccount('TFSA', 'TFSA');
    await saveTrade(makeTrade({ accountId: a.id }));
    await renderApp();
    expect(await screen.findByText('Back up your data — it only lives on this iPhone.')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/ui/screens/PortfolioScreen.test.tsx`
Expected: FAIL, `Unable to find an element with the text: No holdings yet`.

- [ ] **Step 3: Implement HoldingDetail**

`src/ui/screens/HoldingDetail.tsx`
```tsx
import { useState, type FormEvent } from 'react';
import { setPrice } from '../../db/repo';
import { formatInstant, formatShortDate } from '../../domain/dates';
import { formatMoney, formatShares } from '../../domain/format';
import { valueHolding, type Holding } from '../../domain/holdings';
import { parseAmount } from '../../domain/validation';
import { Delta } from '../components/Delta';
import { Field, InfoRow } from '../components/Form';
import { IconChevronLeft } from '../components/Icons';
import { NavBar } from '../components/NavBar';
import { useToast } from '../components/Toast';
import type { EntryTarget } from '../entry/types';
import type { AppDataView } from '../useAppData';

interface Props {
  holding: Holding;
  data: AppDataView;
  onBack: () => void;
  openEntry: (target: EntryTarget) => void;
}

export function HoldingDetail({ holding: h, data, onBack, openEntry }: Props) {
  const toast = useToast();
  const price = data.priceMap.get(h.ticker);
  const v = valueHolding(h, price);
  const [priceText, setPriceText] = useState(price && price.currency === h.currency ? String(price.price) : '');
  const [priceError, setPriceError] = useState('');
  const account = data.accounts.find((a) => a.id === h.accountId);

  async function savePrice(e: FormEvent) {
    e.preventDefault();
    const p = parseAmount(priceText);
    if (p === null || p < 0) {
      setPriceError('Enter a price of 0 or more.');
      return;
    }
    setPriceError('');
    await setPrice(h.ticker, h.currency, p);
    toast(`${h.ticker} price updated`);
  }

  return (
    <div className="screen">
      <NavBar
        title={h.ticker}
        leading={
          <button type="button" className="nav-action" aria-label="Back to Portfolio" onClick={onBack}>
            <IconChevronLeft />Portfolio
          </button>
        }
      />
      <p className="footnote">{account?.name} · {h.currency}</p>
      {h.invalid && (
        <p className="banner banner-error" role="alert">
          A sell is larger than the shares held at that time. Check this holding’s trades.
        </p>
      )}
      <h2 className="section-header">Position</h2>
      <div className="group">
        <InfoRow label="Shares" value={formatShares(h.shares)} />
        <InfoRow label="Average Cost" value={formatMoney(h.avgCost, h.currency)} />
        <InfoRow label="Book Cost" value={formatMoney(h.totalCost, h.currency)} />
        <InfoRow label="Market Value" value={v.marketValue === null ? 'No price' : formatMoney(v.marketValue, h.currency)} />
        <InfoRow label="Unrealized Gain" value={v.unrealized === null ? '—' : <Delta amount={v.unrealized} pct={v.unrealizedPct} currency={h.currency} />} />
        <InfoRow label="Realized Gain" value={<Delta amount={h.realized} pct={null} currency={h.currency} />} />
      </div>

      <h2 className="section-header">Current Price</h2>
      <form className="group" onSubmit={savePrice} noValidate>
        <Field id="h-price" label={`Price (${h.currency})`} error={priceError}>
          <input id="h-price" inputMode="decimal" value={priceText} onChange={(e) => setPriceText(e.target.value)} placeholder="0.00" />
        </Field>
        <div className="row"><button type="submit" className="btn btn-plain">Update Price</button></div>
      </form>
      <p className="section-footer">
        {price ? `Updated ${formatInstant(price.updatedAt)}.` : 'No price yet. Enter the latest price to see market value.'}
      </p>

      <h2 className="section-header">Trades</h2>
      <div className="group">
        {[...h.trades].reverse().map((t) => (
          <button key={t.id} type="button" className="row row-button" onClick={() => openEntry({ kind: 'trade', trade: t })}>
            <span className="row-main">
              <span className="row-title">{t.side === 'BUY' ? 'Buy' : 'Sell'} {formatShares(t.shares)} @ {formatMoney(t.price, t.currency)}</span>
              <span className="row-sub">{formatShortDate(t.executedAt)}, {t.executedAt.slice(0, 4)}</span>
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}
```

- [ ] **Step 4: Implement PortfolioScreen**

`src/ui/screens/PortfolioScreen.tsx` (replace)
```tsx
import { useMemo, useState } from 'react';
import { needsBackup } from '../../domain/backup';
import { formatMoney, formatShares } from '../../domain/format';
import { EPS, computeHoldings, portfolioTotals, toCad, valueHolding } from '../../domain/holdings';
import { exportBackupFile } from '../backupActions';
import { Delta, PctDelta } from '../components/Delta';
import { Empty } from '../components/Empty';
import { IconChevronRight } from '../components/Icons';
import { NavBar } from '../components/NavBar';
import { useToast } from '../components/Toast';
import { HoldingDetail } from './HoldingDetail';
import type { ScreenProps } from './types';

export function PortfolioScreen({ data, openEntry, goTo }: ScreenProps) {
  const toast = useToast();
  const [accountId, setAccountId] = useState('ALL');
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const rate = data.settings.usdCadRate;
  const names = useMemo(() => new Map(data.accounts.map((a) => [a.id, a.name])), [data.accounts]);

  const holdings = useMemo(
    () => computeHoldings(accountId === 'ALL' ? data.trades : data.trades.filter((t) => t.accountId === accountId)),
    [data.trades, accountId],
  );
  const totals = useMemo(() => portfolioTotals(holdings, data.priceMap, rate), [holdings, data.priceMap, rate]);
  const open = holdings
    .filter((h) => h.shares > EPS)
    .map((h) => ({ h, v: valueHolding(h, data.priceMap.get(h.ticker)) }))
    .sort((a, b) => toCad(b.v.marketValue ?? b.h.totalCost, b.h.currency, rate) - toCad(a.v.marketValue ?? a.h.totalCost, a.h.currency, rate));
  const closed = holdings.filter((h) => h.shares <= EPS);

  const selected = holdings.find((h) => h.key === selectedKey);
  if (selected) {
    return <HoldingDetail holding={selected} data={data} onBack={() => setSelectedKey(null)} openEntry={openEntry} />;
  }

  const showBackup = needsBackup(data.settings.lastBackupAt) && data.trades.length + data.cashFlows.length > 0;

  async function onExport() {
    try {
      if (await exportBackupFile()) toast('Backup exported');
    } catch (e) {
      toast(`Couldn’t export: ${(e as Error).message}`);
    }
  }

  return (
    <div className="screen">
      <NavBar title="Portfolio" />
      {showBackup && (
        <div className="banner" role="note">
          <span className="row-main">Back up your data — it only lives on this iPhone.</span>
          <button type="button" className="btn btn-primary" onClick={() => void onExport()}>Export</button>
        </div>
      )}
      {data.trades.length === 0 ? (
        <Empty
          title="No holdings yet"
          body="Record a buy in Activity to see it here."
          action={
            data.accounts.length > 0
              ? <button type="button" className="btn btn-primary" onClick={() => openEntry({ kind: 'new' })}>Add Trade</button>
              : <button type="button" className="btn btn-primary" onClick={() => goTo('settings')}>Add Account</button>
          }
        />
      ) : (
        <>
          {data.accounts.length > 1 && (
            <div className="filters">
              <label className="visually-hidden" htmlFor="p-account">Account</label>
              <select id="p-account" className="pill" value={accountId} onChange={(e) => setAccountId(e.target.value)}>
                <option value="ALL">All Accounts</option>
                {data.accounts.map((a) => <option key={a.id} value={a.id}>{a.name}</option>)}
              </select>
            </div>
          )}
          <section className="hero" aria-label="Portfolio total">
            <div className="hero-value num">{formatMoney(totals.valueCad)}</div>
            <div className="hero-sub">
              <Delta amount={totals.unrealizedCad} pct={totals.unrealizedPct} /> <span className="muted">unrealized</span>
            </div>
            <p className="footnote">
              USD converted at {rate} CAD.
              {totals.unpricedCount > 0 && ` ${totals.unpricedCount} without a price ${totals.unpricedCount === 1 ? 'is' : 'are'} counted at cost.`}
            </p>
          </section>

          <h2 className="section-header">Holdings</h2>
          {open.length === 0 ? (
            <p className="section-footer">No open positions.</p>
          ) : (
            <div className="group">
              {open.map(({ h, v }) => (
                <button key={h.key} type="button" className="row row-button" onClick={() => setSelectedKey(h.key)}>
                  <span className="row-main">
                    <span className="row-title">{h.ticker}{h.currency === 'USD' && <span className="chip">USD</span>}</span>
                    <span className="row-sub num">{formatShares(h.shares)} shares{accountId === 'ALL' && ` · ${names.get(h.accountId)}`}</span>
                    {h.invalid && <span className="row-sub loss">Check trades: a sell exceeds shares held</span>}
                  </span>
                  <span className="row-trailing">
                    {v.marketValue === null ? (
                      <>
                        <span className="row-title num">{formatMoney(h.totalCost, h.currency)}</span>
                        <span className="row-sub">No price</span>
                      </>
                    ) : (
                      <>
                        <span className="row-title num">{formatMoney(v.marketValue, h.currency)}</span>
                        <span className="row-sub">{v.unrealizedPct !== null && <PctDelta value={v.unrealizedPct} />}</span>
                      </>
                    )}
                  </span>
                  <IconChevronRight />
                </button>
              ))}
            </div>
          )}

          {closed.length > 0 && (
            <>
              <h2 className="section-header">Closed Positions</h2>
              <div className="group">
                {closed.map((h) => (
                  <button key={h.key} type="button" className="row row-button" onClick={() => setSelectedKey(h.key)}>
                    <span className="row-main">
                      <span className="row-title">{h.ticker}</span>
                      <span className="row-sub">Sold · {names.get(h.accountId)}</span>
                    </span>
                    <span className="row-trailing"><Delta amount={h.realized} pct={null} currency={h.currency} /></span>
                    <IconChevronRight />
                  </button>
                ))}
              </div>
            </>
          )}
        </>
      )}
    </div>
  );
}
```

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run src/ui/screens/PortfolioScreen.test.tsx`
Expected: PASS (3 tests).

- [ ] **Step 6: Commit**

```bash
git add src/ui/screens/PortfolioScreen.tsx src/ui/screens/HoldingDetail.tsx src/ui/screens/PortfolioScreen.test.tsx
git commit -m "feat(ui): portfolio totals, holdings list, holding detail with price update"
```

---

### Task 16: Room screen

**Files:**
- Modify: `src/ui/screens/RoomScreen.tsx` (replace the stub)
- Test: `src/ui/screens/RoomScreen.test.tsx`

- [ ] **Step 1: Write the failing test**

`src/ui/screens/RoomScreen.test.tsx`
```tsx
import { screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { addAccount, saveBaseline, saveCashFlow } from '../../db/repo';
import { makeFlow } from '../../test/fixtures';
import { goToTab, renderApp, resetDb } from '../../test/helpers';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 8, 12, 0));
  await resetDb();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('RoomScreen', () => {
  it('prompts to set up room when no baseline exists', async () => {
    const user = await renderApp();
    await goToTab(user, 'Room');
    expect(screen.getByRole('button', { name: 'Set Up TFSA Room' })).toBeInTheDocument();
  });

  it('shows remaining TFSA room and an over-contribution warning', async () => {
    const a = await addAccount('TFSA', 'TFSA');
    await saveBaseline({ type: 'TFSA', roomCad: 10000, asOf: '2026-01-01' });
    await saveCashFlow(makeFlow({ accountId: a.id, amountCad: 3000, date: '2026-03-01' }));
    const user = await renderApp();
    await goToTab(user, 'Room');
    expect(await screen.findByText('$7,000.00')).toBeInTheDocument();

    await saveCashFlow(makeFlow({ accountId: a.id, amountCad: 9000, date: '2026-04-01' }));
    expect(await screen.findByText('Over-contributed by $2,000.00')).toBeInTheDocument();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/ui/screens/RoomScreen.test.tsx`
Expected: FAIL, `Unable to find an accessible element with the role "button" and name "Set Up TFSA Room"`.

- [ ] **Step 3: Implement**

`src/ui/screens/RoomScreen.tsx` (replace)
```tsx
import { useMemo, type ReactNode } from 'react';
import { formatDate, formatShortDate, todayIso, yearOf } from '../../domain/dates';
import { formatMoney } from '../../domain/format';
import { FHSA_LIFETIME } from '../../domain/room/fhsa';
import { RRSP_BUFFER } from '../../domain/room/rrsp';
import { roomSummary } from '../../domain/room/summary';
import { ACCOUNT_TYPE_LABEL, type AccountType, type RegisteredType } from '../../domain/types';
import type { TabId } from '../components/TabBar';
import { NavBar } from '../components/NavBar';
import { ProgressBar } from '../components/ProgressBar';
import { tint } from '../tint';
import type { ScreenProps } from './types';

function RoomCard({ type, children }: { type: AccountType; children: ReactNode }) {
  return (
    <section className="room-card" style={tint(type)} aria-labelledby={`room-${type}`}>
      <h2 className="room-type" id={`room-${type}`}>{ACCOUNT_TYPE_LABEL[type]}</h2>
      {children}
    </section>
  );
}

function SetupPrompt({ type, goTo }: { type: RegisteredType; goTo: (tab: TabId) => void }) {
  const source = type === 'RRSP' ? 'your latest Notice of Assessment' : 'CRA My Account';
  return (
    <>
      <p className="room-caption">Set your {type} room from {source} to start tracking.</p>
      <button type="button" className="btn btn-plain" onClick={() => goTo('settings')}>Set Up {type} Room</button>
    </>
  );
}

function Remaining({ amount }: { amount: number }) {
  if (amount >= 0) {
    return (
      <>
        <div className="room-amount num">{formatMoney(amount)}</div>
        <div className="room-caption">left to contribute</div>
      </>
    );
  }
  return (
    <>
      <div className="room-amount num loss">{formatMoney(0)}</div>
      <p className="room-warning" role="alert"><span aria-hidden="true">⚠︎ </span>Over-contributed by {formatMoney(-amount)}</p>
    </>
  );
}

export function RoomScreen({ data, goTo }: ScreenProps) {
  const today = todayIso();
  const thisYear = yearOf(today);
  const summary = useMemo(
    () => roomSummary(data.accounts, data.cashFlows, data.baselines, data.settings.tfsaAnnualLimits, today),
    [data.accounts, data.cashFlows, data.baselines, data.settings.tfsaAnnualLimits, today],
  );
  const baseline = (type: RegisteredType) => data.baselines.find((b) => b.type === type);
  const sinceLabel = (asOf: string) => (yearOf(asOf) === thisYear ? ` after ${formatShortDate(asOf)}` : '');

  const tfsa = summary.TFSA, tfsaBase = baseline('TFSA');
  const fhsa = summary.FHSA, fhsaBase = baseline('FHSA');
  const rrsp = summary.RRSP, rrspBase = baseline('RRSP');
  const nonreg = summary.NONREG;

  return (
    <div className="screen">
      <NavBar title="Room" />
      <p className="footnote">As of {formatDate(today)}. Only deposits and withdrawals count, not trades.</p>

      <RoomCard type="TFSA">
        {!tfsa || !tfsaBase ? <SetupPrompt type="TFSA" goTo={goTo} /> : (
          <>
            <Remaining amount={tfsa.remaining} />
            <ProgressBar label="TFSA contributed this year" value={tfsa.depositsThisYear} max={tfsa.depositsThisYear + Math.max(tfsa.remaining, 0)} />
            <dl className="room-details">
              <dt>Deposited in {thisYear}{sinceLabel(tfsaBase.asOf)}</dt><dd className="num">{formatMoney(tfsa.depositsThisYear)}</dd>
              <dt>Withdrawn in {thisYear}, returns Jan 1, {thisYear + 1}</dt><dd className="num">{formatMoney(tfsa.withdrawalsReturningNextYear)}</dd>
              <dt>Starting room ({formatDate(tfsaBase.asOf)})</dt><dd className="num">{formatMoney(tfsaBase.roomCad)}</dd>
            </dl>
            {tfsa.missingLimitYears.length > 0 && (
              <p className="room-warning warn">Enter the TFSA limit for {tfsa.missingLimitYears.join(', ')} in Settings.</p>
            )}
          </>
        )}
      </RoomCard>

      <RoomCard type="FHSA">
        {!fhsa || !fhsaBase ? <SetupPrompt type="FHSA" goTo={goTo} /> : (
          <>
            <Remaining amount={fhsa.remaining} />
            <ProgressBar label="FHSA lifetime contributed" value={fhsa.lifetimeContributed} max={FHSA_LIFETIME} />
            <dl className="room-details">
              <dt>Deposited in {thisYear}{sinceLabel(fhsaBase.asOf)}</dt><dd className="num">{formatMoney(fhsa.depositsThisYear)}</dd>
              <dt>Lifetime contributed</dt><dd className="num">{formatMoney(fhsa.lifetimeContributed)} of {formatMoney(FHSA_LIFETIME)}</dd>
              <dt>Starting room ({formatDate(fhsaBase.asOf)})</dt><dd className="num">{formatMoney(fhsaBase.roomCad)}</dd>
            </dl>
            <p className="footnote">Withdrawals don’t restore FHSA room.</p>
          </>
        )}
      </RoomCard>

      <RoomCard type="RRSP">
        {!rrsp || !rrspBase ? <SetupPrompt type="RRSP" goTo={goTo} /> : (
          <>
            {rrsp.status === 'OK' && <Remaining amount={rrsp.remaining} />}
            {rrsp.status === 'USING_BUFFER' && (
              <>
                <div className="room-amount num">{formatMoney(0)}</div>
                <p className="room-warning warn">Using {formatMoney(-rrsp.remaining)} of the {formatMoney(RRSP_BUFFER)} over-contribution buffer</p>
              </>
            )}
            {rrsp.status === 'OVER' && (
              <>
                <div className="room-amount num loss">{formatMoney(0)}</div>
                <p className="room-warning" role="alert">
                  <span aria-hidden="true">⚠︎ </span>Over-contributed by {formatMoney(rrsp.overBy)} beyond the {formatMoney(RRSP_BUFFER)} buffer
                </p>
              </>
            )}
            <ProgressBar label="RRSP room used" value={rrsp.depositsSinceAsOf} max={rrspBase.roomCad} />
            <dl className="room-details">
              <dt>Deposited since {formatDate(rrspBase.asOf)}</dt><dd className="num">{formatMoney(rrsp.depositsSinceAsOf)}</dd>
              <dt>Deduction limit from NOA</dt><dd className="num">{formatMoney(rrspBase.roomCad)}</dd>
            </dl>
            <p className="footnote">Update this each year from your Notice of Assessment.</p>
          </>
        )}
      </RoomCard>

      <RoomCard type="NONREG">
        <div className="room-amount num">{formatMoney(nonreg.net)}</div>
        <div className="room-caption">net deposited, no limit</div>
        <dl className="room-details">
          <dt>Deposited</dt><dd className="num">{formatMoney(nonreg.deposited)}</dd>
          <dt>Withdrawn</dt><dd className="num">{formatMoney(nonreg.withdrawn)}</dd>
        </dl>
      </RoomCard>
    </div>
  );
}
```

- [ ] **Step 4: Run the tests to verify they pass**

Run: `npx vitest run src/ui/screens/RoomScreen.test.tsx`
Expected: PASS (2 tests). If fake `Date` makes Dexie live queries hang, change the `beforeEach` to call `resetDb()` *before* `vi.useFakeTimers({ toFake: ['Date'] })`.

- [ ] **Step 5: Commit**

```bash
git add src/ui/screens/RoomScreen.tsx src/ui/screens/RoomScreen.test.tsx
git commit -m "feat(ui): contribution room cards for TFSA, FHSA, RRSP, non-registered"
```

---

### Task 17: Settings screen and its sheets

**Files:**
- Create: `src/ui/settings/AccountSheet.tsx`, `src/ui/settings/BaselineSheet.tsx`, `src/ui/settings/LimitsSheet.tsx`
- Modify: `src/ui/screens/SettingsScreen.tsx` (replace the stub)
- Test: `src/ui/screens/SettingsScreen.test.tsx`

- [ ] **Step 1: Write the failing test**

`src/ui/screens/SettingsScreen.test.tsx`
```tsx
import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../../db/db';
import { getSettings } from '../../db/repo';
import { serializeBackup } from '../../domain/backup';
import { TFSA_ANNUAL_LIMITS } from '../../domain/tfsaLimits';
import { goToTab, renderApp, resetDb } from '../../test/helpers';

beforeEach(resetDb);

describe('SettingsScreen', () => {
  it('adds an account', async () => {
    const user = await renderApp();
    await goToTab(user, 'Settings');
    await user.click(screen.getByRole('button', { name: 'Add Account' }));
    const dialog = await screen.findByRole('dialog', { name: 'New Account' });
    await user.type(within(dialog).getByLabelText('Name'), 'Wealthsimple RRSP');
    await user.selectOptions(within(dialog).getByLabelText('Type'), 'RRSP');
    await user.click(within(dialog).getByRole('button', { name: 'Add Account' }));
    expect(await screen.findByText('Wealthsimple RRSP')).toBeInTheDocument();
    expect((await db.accounts.toArray())[0].type).toBe('RRSP');
  });

  it('saves the exchange rate on blur', async () => {
    const user = await renderApp();
    await goToTab(user, 'Settings');
    const input = screen.getByLabelText('USD → CAD');
    await user.clear(input);
    await user.type(input, '1.5');
    await user.tab();
    await waitFor(async () => expect((await getSettings()).usdCadRate).toBe(1.5));
  });

  it('sets a TFSA baseline', async () => {
    const user = await renderApp();
    await goToTab(user, 'Settings');
    await user.click(screen.getByRole('button', { name: /^TFSA Not set/ }));
    const dialog = await screen.findByRole('dialog', { name: 'TFSA Room' });
    await user.type(within(dialog).getByLabelText('Room (CAD)'), '7000');
    await user.click(within(dialog).getByRole('button', { name: 'Save Room' }));
    await waitFor(async () => expect((await db.baselines.get('TFSA'))?.roomCad).toBe(7000));
  });

  it('rejects an invalid backup and restores a valid one', async () => {
    const user = await renderApp();
    await goToTab(user, 'Settings');
    const input = screen.getByLabelText('Backup file');
    fireEvent.change(input, { target: { files: [new File(['nope'], 'b.json', { type: 'application/json' })] } });
    expect(await screen.findByText('This file isn’t valid JSON. Choose a Folio backup file.')).toBeInTheDocument();

    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    const backup = serializeBackup({
      accounts: [{ id: 'a1', name: 'Restored TFSA', type: 'TFSA', createdAt: '2026-01-01T00:00:00.000Z' }],
      trades: [], cashFlows: [], prices: [], baselines: [],
      settings: { usdCadRate: 1.35, tfsaAnnualLimits: TFSA_ANNUAL_LIMITS },
    });
    fireEvent.change(input, { target: { files: [new File([backup], 'b.json', { type: 'application/json' })] } });
    expect(await screen.findByText('Restored TFSA')).toBeInTheDocument();
    expect(confirm).toHaveBeenCalled();
    confirm.mockRestore();
  });
});
```

- [ ] **Step 2: Run the test to verify it fails**

Run: `npx vitest run src/ui/screens/SettingsScreen.test.tsx`
Expected: FAIL, `Unable to find an accessible element with the role "button" and name "Add Account"`.

- [ ] **Step 3: Implement the sheets**

`src/ui/settings/AccountSheet.tsx`
```tsx
import { useState, type FormEvent } from 'react';
import { addAccount, deleteAccount, renameAccount } from '../../db/repo';
import { ACCOUNT_TYPES, ACCOUNT_TYPE_LABEL, type Account, type AccountType } from '../../domain/types';
import { Field } from '../components/Form';
import { Sheet } from '../components/Sheet';
import { useToast } from '../components/Toast';

export function AccountSheet({ account, onClose }: { account?: Account; onClose: () => void }) {
  const toast = useToast();
  const [name, setName] = useState(account?.name ?? '');
  const [type, setType] = useState<AccountType>(account?.type ?? 'TFSA');
  const [error, setError] = useState('');
  const [deleteError, setDeleteError] = useState('');
  const dirty = name !== (account?.name ?? '') || type !== (account?.type ?? 'TFSA');

  async function save(e: FormEvent) {
    e.preventDefault();
    if (!name.trim()) {
      setError('Enter a name, like “Wealthsimple TFSA”.');
      return;
    }
    if (account) await renameAccount(account.id, name);
    else await addAccount(name, type);
    onClose();
  }

  async function remove() {
    if (!account) return;
    try {
      await deleteAccount(account.id);
      toast('Account deleted');
      onClose();
    } catch (err) {
      setDeleteError((err as Error).message);
    }
  }

  return (
    <Sheet title={account ? 'Edit Account' : 'New Account'} onClose={onClose} dirty={dirty}>
      <form onSubmit={save} noValidate>
        <div className="group">
          <Field id="a-name" label="Name" error={error}>
            <input id="a-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Wealthsimple TFSA" autoComplete="off" />
          </Field>
          <Field id="a-type" label="Type">
            <select id="a-type" value={type} onChange={(e) => setType(e.target.value as AccountType)} disabled={!!account}>
              {ACCOUNT_TYPES.map((t) => <option key={t} value={t}>{ACCOUNT_TYPE_LABEL[t]}</option>)}
            </select>
          </Field>
        </div>
        {account && <p className="section-footer">An account’s type can’t change after it’s created.</p>}
        <div className="stack">
          <button type="submit" className="btn btn-primary">{account ? 'Save Account' : 'Add Account'}</button>
          {account && <button type="button" className="btn btn-destructive" onClick={() => void remove()}>Delete Account</button>}
          {deleteError && <p className="section-footer loss" role="alert">{deleteError}</p>}
        </div>
      </form>
    </Sheet>
  );
}
```

`src/ui/settings/BaselineSheet.tsx`
```tsx
import { useState, type FormEvent } from 'react';
import { saveBaseline } from '../../db/repo';
import { todayIso } from '../../domain/dates';
import type { RegisteredType, RoomBaseline } from '../../domain/types';
import { parseAmount } from '../../domain/validation';
import { Field } from '../components/Form';
import { Sheet } from '../components/Sheet';

const HELP: Record<RegisteredType, string> = {
  TFSA: 'Enter the room CRA My Account shows and the date it applies to (usually January 1). Log every deposit and withdrawal after that date in Activity.',
  FHSA: 'Enter your FHSA participation room from CRA My Account and the total you’ve contributed to FHSAs so far. Log deposits after the as-of date in Activity.',
  RRSP: 'Enter the RRSP deduction limit from your latest Notice of Assessment. Deposits after the as-of date reduce it.',
};

export function BaselineSheet({ type, baseline, onClose }: { type: RegisteredType; baseline?: RoomBaseline; onClose: () => void }) {
  const initialRoom = baseline ? String(baseline.roomCad) : '';
  const initialAsOf = baseline?.asOf ?? todayIso();
  const initialLifetime = baseline?.fhsaLifetimeContributed !== undefined ? String(baseline.fhsaLifetimeContributed) : '';
  const [room, setRoom] = useState(initialRoom);
  const [asOf, setAsOf] = useState(initialAsOf);
  const [lifetime, setLifetime] = useState(initialLifetime);
  const [errors, setErrors] = useState<{ room?: string; asOf?: string; lifetime?: string }>({});
  const dirty = room !== initialRoom || asOf !== initialAsOf || lifetime !== initialLifetime;

  async function save(e: FormEvent) {
    e.preventDefault();
    const errs: typeof errors = {};
    const roomCad = parseAmount(room);
    if (roomCad === null) errs.room = 'Enter your room in dollars.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(asOf)) errs.asOf = 'Choose a date.';
    let lifetimeCad: number | undefined;
    if (type === 'FHSA') {
      const v = lifetime.trim() === '' ? 0 : parseAmount(lifetime);
      if (v === null || v < 0) errs.lifetime = 'Enter 0 or more.';
      else lifetimeCad = v;
    }
    setErrors(errs);
    if (Object.keys(errs).length > 0 || roomCad === null) return;
    await saveBaseline({ type, roomCad, asOf, ...(type === 'FHSA' ? { fhsaLifetimeContributed: lifetimeCad } : {}) });
    onClose();
  }

  return (
    <Sheet title={`${type} Room`} onClose={onClose} dirty={dirty}>
      <form onSubmit={save} noValidate>
        <div className="group">
          <Field id="b-room" label="Room (CAD)" error={errors.room}>
            <input id="b-room" inputMode="decimal" value={room} onChange={(e) => setRoom(e.target.value)} placeholder="0.00" />
          </Field>
          <Field id="b-asof" label="As Of" error={errors.asOf}>
            <input id="b-asof" type="date" value={asOf} onChange={(e) => setAsOf(e.target.value)} />
          </Field>
          {type === 'FHSA' && (
            <Field id="b-lifetime" label="Lifetime Contributed" error={errors.lifetime}>
              <input id="b-lifetime" inputMode="decimal" value={lifetime} onChange={(e) => setLifetime(e.target.value)} placeholder="0.00" />
            </Field>
          )}
        </div>
        <p className="section-footer">{HELP[type]}</p>
        <div className="stack"><button type="submit" className="btn btn-primary">Save Room</button></div>
      </form>
    </Sheet>
  );
}
```

`src/ui/settings/LimitsSheet.tsx`
```tsx
import { useState, type FormEvent } from 'react';
import { updateSettings } from '../../db/repo';
import { todayIso, yearOf } from '../../domain/dates';
import { parseAmount } from '../../domain/validation';
import { Field } from '../components/Form';
import { Sheet } from '../components/Sheet';

export function LimitsSheet({ limits, onClose }: { limits: Record<number, number>; onClose: () => void }) {
  const years: number[] = [];
  for (let y = yearOf(todayIso()) + 1; y >= 2009; y--) years.push(y);
  const toText = (y: number) => (limits[y] !== undefined ? String(limits[y]) : '');
  const [values, setValues] = useState<Record<number, string>>(() => Object.fromEntries(years.map((y) => [y, toText(y)])));
  const [error, setError] = useState('');
  const dirty = years.some((y) => values[y] !== toText(y));

  async function save(e: FormEvent) {
    e.preventDefault();
    const next: Record<number, number> = {};
    for (const y of years) {
      const s = values[y].trim();
      if (s === '') continue;
      const n = parseAmount(s);
      if (n === null || n < 0) {
        setError(`Check the limit for ${y}.`);
        return;
      }
      next[y] = n;
    }
    await updateSettings({ tfsaAnnualLimits: next });
    onClose();
  }

  return (
    <Sheet title="TFSA Annual Limits" onClose={onClose} dirty={dirty}>
      <form onSubmit={save} noValidate>
        <p className="section-footer" style={{ marginBottom: 12 }}>
          The CRA announces each year’s limit in the fall. Add it here once it’s announced.
        </p>
        <div className="group">
          {years.map((y) => (
            <Field key={y} id={`l-${y}`} label={String(y)}>
              <input id={`l-${y}`} inputMode="decimal" value={values[y]} placeholder="Not announced"
                onChange={(e) => setValues({ ...values, [y]: e.target.value })} />
            </Field>
          ))}
        </div>
        {error && <p className="section-footer loss" role="alert">{error}</p>}
        <div className="stack"><button type="submit" className="btn btn-primary">Save Limits</button></div>
      </form>
    </Sheet>
  );
}
```

- [ ] **Step 4: Implement SettingsScreen**

`src/ui/screens/SettingsScreen.tsx` (replace)
```tsx
import { useEffect, useRef, useState } from 'react';
import { replaceAll, updateSettings } from '../../db/repo';
import { parseBackup } from '../../domain/backup';
import { formatDate, formatInstant } from '../../domain/dates';
import { formatMoney } from '../../domain/format';
import { ACCOUNT_TYPE_LABEL, REGISTERED_TYPES, type Account, type RegisteredType } from '../../domain/types';
import { parseAmount } from '../../domain/validation';
import { exportBackupFile, readFileText } from '../backupActions';
import { Field } from '../components/Form';
import { IconChevronRight } from '../components/Icons';
import { NavBar } from '../components/NavBar';
import { useToast } from '../components/Toast';
import { AccountSheet } from '../settings/AccountSheet';
import { BaselineSheet } from '../settings/BaselineSheet';
import { LimitsSheet } from '../settings/LimitsSheet';
import { tint } from '../tint';
import type { ScreenProps } from './types';

type OpenSheet =
  | { kind: 'account'; account?: Account }
  | { kind: 'baseline'; type: RegisteredType }
  | { kind: 'limits' }
  | null;

export function SettingsScreen({ data }: ScreenProps) {
  const toast = useToast();
  const [sheet, setSheet] = useState<OpenSheet>(null);
  const [rateText, setRateText] = useState(String(data.settings.usdCadRate));
  const [rateError, setRateError] = useState('');
  const [importError, setImportError] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  useEffect(() => setRateText(String(data.settings.usdCadRate)), [data.settings.usdCadRate]);

  async function saveRate() {
    const r = parseAmount(rateText);
    if (r === null || r <= 0) {
      setRateError('Enter a rate greater than 0, like 1.38.');
      return;
    }
    setRateError('');
    if (r !== data.settings.usdCadRate) {
      await updateSettings({ usdCadRate: r });
      toast('Exchange rate updated');
    }
  }

  async function onExport() {
    try {
      if (await exportBackupFile()) toast('Backup exported');
    } catch (e) {
      toast(`Couldn’t export: ${(e as Error).message}`);
    }
  }

  async function onImportFile(file: File) {
    setImportError('');
    const result = parseBackup(await readFileText(file));
    if (!result.ok) {
      setImportError(result.error);
      return;
    }
    const when = result.exportedAt ? formatInstant(result.exportedAt) : 'an unknown date';
    if (!window.confirm(`Replace all data on this iPhone with the backup from ${when}? This can’t be undone.`)) return;
    await replaceAll(result.data);
    toast('Backup restored');
  }

  return (
    <div className="screen">
      <NavBar title="Settings" />

      <h2 className="section-header">Accounts</h2>
      <div className="group">
        {data.accounts.map((a) => (
          <button key={a.id} type="button" className="row row-button" onClick={() => setSheet({ kind: 'account', account: a })}>
            <span className="row-main"><span className="row-title">{a.name}</span></span>
            <span className="chip" style={tint(a.type)}>{ACCOUNT_TYPE_LABEL[a.type]}</span>
            <IconChevronRight />
          </button>
        ))}
        <button type="button" className="row row-button accent" onClick={() => setSheet({ kind: 'account' })}>Add Account</button>
      </div>

      <h2 className="section-header">Exchange Rate</h2>
      <div className="group">
        <Field id="s-rate" label="USD → CAD" error={rateError}>
          <input id="s-rate" inputMode="decimal" value={rateText} onChange={(e) => setRateText(e.target.value)}
            onBlur={() => void saveRate()}
            onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void saveRate(); } }} />
        </Field>
      </div>
      <p className="section-footer">CAD per 1 USD. Used to include USD holdings in your CAD totals.</p>

      <h2 className="section-header">Contribution Room</h2>
      <div className="group">
        {REGISTERED_TYPES.map((type) => {
          const b = data.baselines.find((x) => x.type === type);
          return (
            <button key={type} type="button" className="row row-button" onClick={() => setSheet({ kind: 'baseline', type })}>
              <span className="row-main">
                <span className="row-title">{type}</span>
                <span className="row-sub num">{b ? `${formatMoney(b.roomCad)} as of ${formatDate(b.asOf)}` : 'Not set'}</span>
              </span>
              <IconChevronRight />
            </button>
          );
        })}
        <button type="button" className="row row-button" onClick={() => setSheet({ kind: 'limits' })}>
          <span className="row-main"><span className="row-title">TFSA Annual Limits</span></span>
          <IconChevronRight />
        </button>
      </div>
      <p className="section-footer">Find TFSA and FHSA room in CRA My Account and RRSP room on your Notice of Assessment.</p>

      <h2 className="section-header">Backup</h2>
      <div className="group">
        <button type="button" className="row row-button accent" onClick={() => void onExport()}>Export Backup</button>
        <button type="button" className="row row-button accent" onClick={() => fileRef.current?.click()}>Import Backup</button>
      </div>
      <input ref={fileRef} type="file" accept="application/json,.json" hidden aria-label="Backup file"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = '';
          if (f) void onImportFile(f);
        }} />
      {importError && <p className="section-footer loss" role="alert">{importError}</p>}
      <p className="section-footer">
        {data.settings.lastBackupAt ? `Last backup ${formatInstant(data.settings.lastBackupAt)}.` : 'Never backed up.'} Your data
        only lives on this iPhone. Export a backup regularly and keep it in Files or iCloud Drive.
      </p>

      {sheet?.kind === 'account' && <AccountSheet account={sheet.account} onClose={() => setSheet(null)} />}
      {sheet?.kind === 'baseline' && (
        <BaselineSheet type={sheet.type} baseline={data.baselines.find((b) => b.type === sheet.type)} onClose={() => setSheet(null)} />
      )}
      {sheet?.kind === 'limits' && <LimitsSheet limits={data.settings.tfsaAnnualLimits} onClose={() => setSheet(null)} />}
    </div>
  );
}
```

Note: in the import test the `fireEvent.change` sets `files` and `value = ''` resets the input, which jsdom allows for file inputs.

- [ ] **Step 5: Run the tests to verify they pass**

Run: `npx vitest run src/ui/screens/SettingsScreen.test.tsx`
Expected: PASS (4 tests).

- [ ] **Step 6: Commit**

```bash
git add src/ui/settings src/ui/screens/SettingsScreen.tsx src/ui/screens/SettingsScreen.test.tsx
git commit -m "feat(ui): settings for accounts, FX rate, room baselines, TFSA limits, backup"
```

---

### Task 18: Full verification and design review

**Files:**
- Modify: only what the checks below turn up

- [ ] **Step 1: Run the full suite, typecheck, and build**

Run: `npm test && npm run build`
Expected: every test suite passes and the build succeeds. Fix any failure before continuing.

- [ ] **Step 2: Run in a desktop browser at iPhone size**

Run: `npm run dev` (binds `127.0.0.1:5173`).
Open it in Safari or Chrome with responsive mode set to 390×844, then:
- Add a TFSA account, set a TFSA baseline, add a deposit, and add a buy and a sell. Check the Portfolio, Activity, and Room tabs.
- Toggle the OS between light and dark mode. Both should look correct.
- Swipe a row left with the mouse drag in touch emulation, then delete it and tap Undo.
- Export a backup, import it again, and confirm the data survives.

- [ ] **Step 3: Apple HIG review**

Load the `apple-design` skill. It is cloned at `/tmp/apple-skill-src/apple-design-skill`; if `/tmp` was cleared, run `git clone --depth 1 https://github.com/dickwu/apple-design-skill.git` into a fresh directory first. Review `src/ui` against its five lenses, loading `accessibility.md`, `layout.md`, `typography.md`, `color.md`, `designing-for-ios.md`, `tab-bars.md`, `sheets.md`, `lists-and-tables.md`, `entering-data.md`, and `references/cross-platform.md`. Fix every Critical and High finding and commit each fix separately with `fix(ui): …`.

- [ ] **Step 4: Commit any remaining fixes**

```bash
git add -A
git commit -m "fix(ui): address verification findings"
```
(Skip this commit if there are no changes.)

---

### Task 19: README and deploy workflow (push only with user confirmation)

**Files:**
- Create: `README.md`, `.github/workflows/deploy.yml`

- [ ] **Step 1: Write the README**

`README.md`
````markdown
# Folio

A personal iPhone web app for tracking stock trades, holdings, and Canadian contribution room
(TFSA, FHSA, RRSP, and non-registered). Everything is stored on the iPhone in IndexedDB. Nothing is sent anywhere.

## Develop

```bash
npm install
npm run dev      # http://127.0.0.1:5173 (local only)
npm test
npm run build    # outputs dist/
```

## Install on iPhone

1. Open the deployed URL in Safari.
2. Tap Share, then **Add to Home Screen**.
3. Launch Folio from the Home Screen. It works offline.

## Back up

Data lives only on this iPhone. Clearing Safari website data deletes it. Use
**Settings → Export Backup** regularly and save the file to Files or iCloud Drive. **Import Backup**
replaces all data with a backup file.

## How room is calculated

- **TFSA**: starting room, plus each new year's limit (editable in Settings), plus last year's withdrawals (added back on Jan 1), minus deposits.
- **FHSA**: $8,000 per year, up to $8,000 carried forward, $40,000 lifetime cap. Withdrawals don't restore room.
- **RRSP**: the deduction limit from your Notice of Assessment, minus deposits. Shows the $2,000 buffer.
- Transfers between institutions never affect room.
````

- [ ] **Step 2: Write the GitHub Pages workflow**

`.github/workflows/deploy.yml`
```yaml
name: Deploy to GitHub Pages

on:
  push:
    branches: [main]
  workflow_dispatch:

permissions:
  contents: read
  pages: write
  id-token: write

concurrency:
  group: pages
  cancel-in-progress: true

jobs:
  build:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 20
          cache: npm
      - run: npm ci
      - run: npm test
      - run: npm run build
      - uses: actions/upload-pages-artifact@v3
        with:
          path: dist
  deploy:
    needs: build
    runs-on: ubuntu-latest
    environment:
      name: github-pages
      url: ${{ steps.deployment.outputs.page_url }}
    steps:
      - id: deployment
        uses: actions/deploy-pages@v4
```

- [ ] **Step 3: Commit locally**

```bash
git add README.md .github
git commit -m "docs: README and GitHub Pages workflow"
```

- [ ] **Step 4: STOP and ask the user before publishing**

Publishing makes the site publicly reachable. First load the `AmazonBuilderCoreAIAgents-core:builder-security` skill and follow it. Then tell the user:
- The repo and built site will be public. The site contains no data; each user's data stays on their own device.
- What you need from them: the GitHub repo name/owner, and confirmation to create it and push.
- After the push they must enable Pages: **Settings → Pages → Source: GitHub Actions**.

Do not run `gh repo create`, `git remote add`, or `git push` until the user confirms.

- [ ] **Step 5 (after confirmation): Publish**

```bash
gh repo create <owner>/<name> --public --source . --push
```
Then watch the run with `gh run watch` and share the Pages URL (`https://<owner>.github.io/<name>/`). On iPhone, check that Add to Home Screen works, the app launches offline, light/dark mode both look right, and the largest Dynamic Type size is still usable.
