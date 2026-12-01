const ILLIONS = [
  '', 'thousand', 'million', 'billion', 'trillion', 'quadrillion', 'quintillion',
  'sextillion', 'septillion', 'octillion', 'nonillion', 'decillion', 'undecillion',
  'duodecillion', 'tredecillion', 'quattuordecillion', 'quindecillion', 'sexdecillion',
  'septendecillion', 'octodecillion', 'novemdecillion', 'vigintillion', 'unvigintillion',
  'duovigintillion', 'trevigintillion', 'quattuorvigintillion', 'quinvigintillion',
  'sexvigintillion', 'septenvigintillion', 'octovigintillion', 'novemvigintillion',
  'trigintillion', 'untrigintillion', 'duotrigintillion', 'tretrigintillion',
  'quattuortrigintillion', 'quintrigintillion', 'sextrigintillion', 'septentrigintillion',
  'octotrigintillion', 'novemtrigintillion', 'quadragintillion',
];

export function formatMoney(value, { compact = false, symbol = '£' } = {}) {
  const n = Number(value);
  if (!Number.isFinite(n)) return `${symbol}0`;
  const sign = n < 0 ? '-' : '';
  const abs = Math.abs(n);
  if (abs < 1000) {
    const decimals = abs < 10 && abs !== Math.floor(abs) ? 2 : abs < 100 && abs !== Math.floor(abs) ? 1 : 0;
    return `${sign}${symbol}${abs.toFixed(decimals)}`;
  }
  const tier = Math.min(ILLIONS.length - 1, Math.floor(Math.log10(abs) / 3));
  const scaled = abs / 10 ** (tier * 3);
  const digits = scaled >= 100 ? 0 : scaled >= 10 ? 1 : 2;
  // Thousands use compact "k" (saves space on buttons); larger units stay spaced words.
  if (tier === 1) {
    return `${sign}${symbol}${scaled.toFixed(digits)}k`;
  }
  const name = ILLIONS[tier];
  if (compact && !name) return `${sign}${symbol}${Math.round(scaled)}`;
  return name
    ? `${sign}${symbol}${scaled.toFixed(digits)} ${name}`
    : `${sign}${symbol}${scaled.toFixed(digits)}`;
}
