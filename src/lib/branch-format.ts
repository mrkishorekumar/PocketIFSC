import { type Branch, displayValue, NOT_LISTED, type PaymentSystem, PaymentFlag } from './ifsc';

/**
 * Returns a `tel:` URL only when the listed contact is a usable Indian number: +91 or 0 followed by
 * a 10-digit national number, a bare 10-digit mobile number, or an 1800 toll-free number. Anything
 * else (truncated, concatenated or placeholder values) gets no dial action.
 */
export function dialableNumber(contact: string | null | undefined): string | null {
  if (!contact) return null;
  const compact = contact.replace(/[\s\-().]/g, '');
  if (!/^\+?\d+$/.test(compact)) return null;
  let national: string | null = null;
  if (/^\+91\d{10}$/.test(compact)) national = compact.slice(3);
  else if (/^0\d{10}$/.test(compact)) national = compact.slice(1);
  else if (/^[6-9]\d{9}$/.test(compact)) national = compact;
  else if (/^1800\d{6,7}$/.test(compact)) return `tel:${compact}`;
  if (!national || national[0] === '0' || /^(\d)\1+$/.test(national)) return null;
  return `tel:+91${national}`;
}

export function paymentSupport(flags: number): { system: PaymentSystem; reported: boolean }[] {
  return (Object.keys(PaymentFlag) as PaymentSystem[]).map((system) => ({
    system,
    reported: (flags & PaymentFlag[system]) !== 0,
  }));
}

/** Plain-text card for the native share sheet. Missing values are written as "Not listed". */
export function formatShareCard(branch: Branch, dataDate: string | null): string {
  const lines = [
    `${displayValue(branch.bankName)} – ${displayValue(branch.branch)}`,
    `IFSC: ${branch.ifsc}`,
    `MICR: ${displayValue(branch.micr)}`,
  ];
  if (branch.swift) lines.push(`SWIFT/BIC: ${branch.swift}`);
  lines.push(`Address: ${displayValue(branch.address)}`);
  if (branch.location) lines.push(branch.location);
  lines.push('', `Source: ${dataDate ?? NOT_LISTED} via Pocket IFSC (offline). Confirm with the bank before payments.`);
  return lines.join('\n');
}

/** Short list label, e.g. "Reports NEFT, RTGS, IMPS" – never a claim about live availability. */
export function describeReported(flags: number): string {
  const reported = paymentSupport(flags).filter((p) => p.reported).map((p) => p.system);
  return reported.length ? `Reports ${reported.join(', ')}` : 'No payment systems reported';
}
