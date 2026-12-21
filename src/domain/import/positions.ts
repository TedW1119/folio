/** Running share count and cost per (account, ticker, currency), to price currency journals at book value. */
export class Positions {
  private pos = new Map<string, [number, number]>();

  track(key: string, side: 'BUY' | 'SELL', shares: number, price: number, fee: number): void {
    const p = this.pos.get(key) ?? [0, 0];
    if (side === 'BUY') {
      p[0] += shares;
      p[1] += shares * price + fee;
    } else {
      const avg = p[0] ? p[1] / p[0] : 0;
      p[1] -= avg * shares;
      p[0] -= shares;
    }
    this.pos.set(key, p);
  }

  avg(key: string): number {
    const p = this.pos.get(key);
    return p && p[0] ? p[1] / p[0] : 0;
  }
}
