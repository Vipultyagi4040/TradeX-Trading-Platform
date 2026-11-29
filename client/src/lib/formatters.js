/**
 * Client-side display formatters for server-provided decimal money strings and timestamps.
 * Never performs financial calculation math in client JS numbers (PRD Section 20.9).
 */

function addThousandsCommas(intPart) {
  let out = '';
  for (let i = 0; i < intPart.length; i += 1) {
    if (i > 0 && (intPart.length - i) % 3 === 0) {
      out += ',';
    }
    out += intPart[i];
  }
  return out;
}

export function formatMoneyDisplay(valueStr, decimals = 2) {
  if (valueStr === null || valueStr === undefined || valueStr === '') return '—';
  const str = String(valueStr).trim();
  const isNegative = str.startsWith('-');
  const unsigned = isNegative || str.startsWith('+') ? str.slice(1) : str;
  const [intPart = '0', fracPart = ''] = unsigned.split('.');
  const formattedInt = addThousandsCommas(intPart);
  const paddedFrac = `${fracPart}${'0'.repeat(decimals)}`.slice(0, decimals);
  const body = decimals > 0 ? `$${formattedInt}.${paddedFrac}` : `$${formattedInt}`;
  return isNegative ? `-${body}` : body;
}

export function formatSignedMoney(valueStr) {
  if (valueStr === null || valueStr === undefined || valueStr === '') return '—';
  const str = String(valueStr).trim();
  if (str.startsWith('-')) return formatMoneyDisplay(str, 2);
  if (str === '0' || str === '0.00' || str === '0.0000') return '$0.00';
  return `+${formatMoneyDisplay(str, 2)}`;
}

export function formatPercent(valueStr) {
  if (valueStr === null || valueStr === undefined || valueStr === '') return '—';
  const str = String(valueStr).trim();
  if (str.startsWith('-')) return `${str}%`;
  if (str === '0' || str === '0.00') return '0.00%';
  return `+${str}%`;
}

export function formatTimestamp(iso) {
  if (!iso) return '—';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '—';
  return date.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

export function extractErrorMessage(err, fallback = 'Something went wrong. Please try again.') {
  const apiMsg = err?.response?.data?.error?.message || err?.data?.error?.message;
  if (apiMsg) return apiMsg;
  if (err?.message) return err.message;
  return fallback;
}

export function scorePasswordStrength(password = '') {
  if (!password) return { score: 0, label: 'Too short' };
  let score = 0;
  if (password.length >= 12) score += 1;
  if (password.length >= 16) score += 1;
  if (/[a-z]/.test(password) && /[A-Z]/.test(password)) score += 1;
  if (/\d/.test(password) || /[^A-Za-z0-9]/.test(password)) score += 1;
  const labels = ['Very weak', 'Weak', 'Fair', 'Good', 'Strong'];
  return { score, label: labels[score] };
}
