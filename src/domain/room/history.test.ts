import { describe, expect, it } from 'vitest';
import { TFSA_ANNUAL_LIMITS } from '../tfsaLimits';
import { fhsaFromHistory, historyMode, tfsaFromHistory } from './history';
import { tfsaRoom } from './tfsa';

describe('room from full history', () => {
  it('starts TFSA room on Jan 1 of the year you turned 18 with that year’s limit', () => {
    expect(tfsaFromHistory(2020, TFSA_ANNUAL_LIMITS)).toEqual({ type: 'TFSA', roomCad: 6000, asOf: '2020-01-01' });
  });

  it('starts no earlier than 2009, when TFSAs began', () => {
    expect(tfsaFromHistory(1990, TFSA_ANNUAL_LIMITS)).toEqual({ type: 'TFSA', roomCad: 5000, asOf: '2009-01-01' });
  });

  it('adds up to the full room with no deposits logged', () => {
    const b = tfsaFromHistory(2020, TFSA_ANNUAL_LIMITS);
    expect(tfsaRoom(b, [], TFSA_ANNUAL_LIMITS, '2026-12-21').remaining).toBe(45500);
  });

  it('starts FHSA room on Jan 1 of the year it was opened with $8,000 and nothing contributed', () => {
    expect(fhsaFromHistory(2024)).toEqual({ type: 'FHSA', roomCad: 8000, asOf: '2024-01-01', fhsaLifetimeContributed: 0 });
  });

  it('recognizes a saved full-history baseline so the form can reopen in that mode', () => {
    expect(historyMode(tfsaFromHistory(2020, TFSA_ANNUAL_LIMITS), TFSA_ANNUAL_LIMITS)).toEqual({ year: 2020 });
    expect(historyMode(fhsaFromHistory(2024), TFSA_ANNUAL_LIMITS)).toEqual({ openedYear: 2024 });
    expect(historyMode({ type: 'FHSA', roomCad: 8000, asOf: '2024-04-10', fhsaLifetimeContributed: 0 }, TFSA_ANNUAL_LIMITS)).toEqual({ openedYear: 2024 });
    expect(historyMode({ type: 'TFSA', roomCad: 12345, asOf: '2026-01-01' }, TFSA_ANNUAL_LIMITS)).toBeNull();
    expect(historyMode({ type: 'RRSP', roomCad: 8000, asOf: '2026-03-03' }, TFSA_ANNUAL_LIMITS)).toBeNull();
  });
});
