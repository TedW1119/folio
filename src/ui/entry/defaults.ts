import type { AppDataView } from '../useAppData';

export function defaultAccountId(data: AppDataView): string {
  const last = data.settings.lastAccountId;
  if (last && data.accounts.some((a) => a.id === last)) return last;
  return data.accounts[0]?.id ?? '';
}
