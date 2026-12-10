export type FeeStatus = 'unpaid' | 'processing' | 'failed' | 'paid' | 'settled';
export function registered(signed: boolean, payment: FeeStatus) { return signed && payment === 'settled'; }
export function advance(current: FeeStatus, incoming: FeeStatus): FeeStatus {
  if (current === 'settled' || (current === 'paid' && incoming !== 'settled')) return current;
  if (incoming === 'settled' && current !== 'paid') return current;
  return incoming;
}
