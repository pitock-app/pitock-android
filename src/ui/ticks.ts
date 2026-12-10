/**
 * Tacche "nice" dell'asse numerico di recharts 3 (YAxis con domain [0, "auto"], tickCount 5,
 * niceTicks "auto" = adaptive): stesso algoritmo di getNiceTickValues/getAdaptiveStep di
 * recharts, con l'aritmetica decimale sostituita da arrotondamenti a 12 cifre.
 * Il dominio dell'asse diventa [prima tacca, ultima tacca].
 */
const fix = (v: number) => Number(v.toPrecision(12));
const digitCount = (v: number) => (v === 0 ? 1 : Math.floor(Math.log10(Math.abs(v))) + 1);

function adaptiveStep(rough: number, correction: number) {
  if (rough <= 0) return 0;
  const digits = digitCount(rough);
  const pow = 10 ** digits;
  const scale = digits !== 1 ? 0.05 : 0.1;
  return fix(fix((Math.ceil(fix(rough / pow / scale)) + correction) * scale) * pow);
}

function calculateStep(min: number, max: number, count: number, correction = 0): { step: number; lo: number; hi: number } {
  const step = adaptiveStep(fix((max - min) / (count - 1)), correction);
  let middle: number;
  if (min <= 0 && max >= 0) middle = 0;
  else {
    middle = fix((min + max) / 2);
    middle = fix(middle - (middle % step));
  }
  let below = Math.ceil(fix((middle - min) / step));
  let up = Math.ceil(fix((max - middle) / step));
  const scaled = below + up + 1;
  if (scaled > count) return calculateStep(min, max, count, correction + 1);
  if (scaled < count) {
    if (max > 0) up += count - scaled;
    else below += count - scaled;
  }
  return { step, lo: fix(middle - below * step), hi: fix(middle + up * step) };
}

export function niceTicks(max: number, min = 0, count = 5): number[] {
  if (min === max) {
    // getTickOfSingleValue: passo 1 intorno al valore (0 → 0..count-1)
    const mid = min === 0 ? Math.floor((count - 1) / 2) : Math.floor(min);
    return Array.from({ length: count }, (_, i) => mid + i - Math.floor((count - 1) / 2));
  }
  const { step, lo, hi } = calculateStep(Math.min(min, max), Math.max(min, max), Math.max(count, 2));
  const out: number[] = [];
  for (let v = lo; v < hi + step * 0.1 && out.length < 1000; v = fix(v + step)) out.push(v);
  return out;
}
