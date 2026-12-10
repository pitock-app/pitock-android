// Rigenera src/ui/lucide.ts con i nodi SVG delle icone lucide-react usate dalla web
// (stessa versione installata in ../pitock-web), più quelle che l'app usa già per nome.
// Uso: node tools/parity/gen-icons.mjs (dalla root del repo).
import assert from "node:assert/strict";
import { readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const ROOT = resolve(dirname(fileURLToPath(import.meta.url)), "../..");
const WEB = resolve(ROOT, "../pitock-web");
const LUCIDE = join(WEB, "node_modules/lucide-react/dist/esm");

// Nomi esportati -> file dell'icona canonica (gli alias puntano allo stesso file).
const exportsMap = new Map();
for (const m of readFileSync(join(LUCIDE, "lucide-react.mjs"), "utf8").matchAll(/export \{([^}]+)\} from '\.\/icons\/([\w-]+)\.mjs'/g))
  for (const part of m[1].split(",")) {
    const name = /as (\w+)/.exec(part)?.[1];
    if (name) exportsMap.set(name, m[2]);
  }

// Icone importate da lucide-react nel sorgente web.
const used = new Set();
const walk = (dir) => {
  for (const f of readdirSync(dir)) {
    const p = join(dir, f);
    if (statSync(p).isDirectory()) walk(p);
    else if (/\.tsx?$/.test(f))
      for (const m of readFileSync(p, "utf8").matchAll(/import \{([^}]+)\} from "lucide-react"/g))
        for (const n of m[1].split(",").map((s) => s.trim().replace(/^type /, "").replace(/ as .*/, "")))
          if (n && !n.startsWith("Lucide")) used.add(n);
  }
};
walk(join(WEB, "src"));
// Nomi usati oggi dall'app (alias in src/ui/icons.tsx) che la web non importa direttamente.
for (const n of ["Calendar", "File", "Pencil", "Trash", "Send", "Image", "Key", "ChartLine", "CircleCheck"]) used.add(n);

const icons = {};
for (const name of [...used].sort()) {
  const file = exportsMap.get(name);
  assert(file, `icona lucide sconosciuta: ${name}`);
  const src = readFileSync(join(LUCIDE, "icons", file + ".mjs"), "utf8");
  const literal = /const __iconData = (\{[\s\S]*?\n\});/.exec(src)?.[1];
  assert(literal, `formato inatteso in ${file}.mjs`);
  // I file sono dati statici di lucide (letterale oggetto senza riferimenti esterni).
  const data = new Function(`return (${literal});`)();
  icons[file] = data.node.map(([tag, { key: _key, ...attrs }]) => [tag, attrs]);
}

writeFileSync(
  join(ROOT, "src/ui/lucide.ts"),
  `// GENERATO da tools/parity/gen-icons.mjs (lucide-react ${JSON.parse(readFileSync(join(WEB, "node_modules/lucide-react/package.json"), "utf8")).version}): non modificare a mano.
export type LucideNode = readonly [tag: "path" | "circle" | "rect" | "line" | "polyline" | "polygon" | "ellipse", attrs: Readonly<Record<string, string | number>>];

export const LUCIDE = ${JSON.stringify(icons, null, 1)} as const satisfies Record<string, readonly LucideNode[]>;

export type LucideName = keyof typeof LUCIDE;
`,
);
console.log("scritto src/ui/lucide.ts:", Object.keys(icons).length, "icone");
