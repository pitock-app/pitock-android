// Genera docs/parity/web/dash-masks.json dai JSON di stili: contenuti dinamici (importi, date, email, grafici) con selettore e bbox CSS px.
import fs from 'node:fs';
import path from 'node:path';
import { PARITY } from './lib.mjs';
const NUM = /\d[\d.,]*\s*(€|%)|\b\d{1,2} (gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic)\b|\d{2}\/\d{2}\/\d{4}|@|\b(gen|feb|mar|apr|mag|giu|lug|ago|set|ott|nov|dic) \d{2}\b|\d+ (scontrin|voci|mesi|mese)/i;
const CHART = /^(svg|canvas)$/;
const out = {};
for (const f of fs.readdirSync(path.join(PARITY, 'styles')).filter((x) => /^(dashboard|shell|chat)__.*\.json$/.test(x))) {
  const j = JSON.parse(fs.readFileSync(path.join(PARITY, 'styles', f), 'utf8'));
  const m = [];
  for (const e of j.elements) {
    const dyn = e.text && NUM.test(e.text);
    const chart = CHART.test(e.tag) && e.bbox.w > 100 && e.bbox.h > 80 && /recharts/.test(e.classes);
    if (!dyn && !chart) continue;
    m.push({ selector: e.selector, kind: chart ? 'chart' : 'text', text: e.text.slice(0, 40), bbox: e.bbox });
  }
  out[f.replace('.json', '')] = m;
}
fs.writeFileSync(path.join(PARITY, 'web/dash-masks.json'), JSON.stringify({ note: 'bbox in CSS px (y = coordinata di pagina); moltiplicare per dsf per i px immagine', states: out }, null, 1));
console.log(Object.entries(out).map(([k, v]) => `${k}:${v.length}`).join(' '));
