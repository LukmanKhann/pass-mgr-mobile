import { generatePassword } from '../src/screens/password-generator/utils/password-generator.util';

test('measure length-8 class coverage and index-0 distribution', () => {
  const samples = 10_000;
  let missingClassCount = 0;
  const index0 = { lower: 0, upper: 0, digits: 0, symbols: 0 };

  for (let i = 0; i < samples; i++) {
    const pw = generatePassword(8, { lowerCase: true, upperCase: true, numbers: true, symbols: true });
    expect(pw).toHaveLength(8);
    if (!/[a-z]/.test(pw) || !/[A-Z]/.test(pw) || !/[0-9]/.test(pw) || !/[^A-Za-z0-9]/.test(pw)) {
      missingClassCount++;
    }
    const ch = pw[0];
    index0[/[a-z]/.test(ch) ? 'lower' : /[A-Z]/.test(ch) ? 'upper' : /[0-9]/.test(ch) ? 'digits' : 'symbols']++;
  }

  const fmt = (n: number) => `${n} (${((n / samples) * 100).toFixed(2)}%)`;
  console.log({
    missingClassCount,
    missingPct: `${((missingClassCount / samples) * 100).toFixed(2)}%`,
    index0: {
      lower: fmt(index0.lower),
      upper: fmt(index0.upper),
      digits: fmt(index0.digits),
      symbols: fmt(index0.symbols),
    },
  });
  expect(index0.lower + index0.upper + index0.digits + index0.symbols).toBe(samples);
});
