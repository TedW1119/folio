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
**Settings → Export Backup** regularly and save the file to Files or iCloud Drive.
**Import Backup** replaces all data with a backup file. Your previous data is kept until you're sure,
and **Restore Previous Data** puts it back.

## How room is calculated

- **TFSA**: starting room, plus each new year's limit (editable in Settings), plus last year's withdrawals (added back on Jan 1), minus deposits.
- **FHSA**: $8,000 per year, up to $8,000 carried forward, $40,000 lifetime cap. Withdrawals don't restore room.
- **RRSP**: the deduction limit from your Notice of Assessment, minus deposits. Shows the $2,000 buffer.
- Transfers between institutions never affect room.

## Known limitations

- Prices are entered by hand and keyed by ticker. A ticker held in both CAD and USD shares one price.
- USD gains use the current exchange rate, so they're not tax-grade adjusted cost base.
- A back-dated sell that exceeds the shares held is flagged on the holding after saving, not blocked at entry.
