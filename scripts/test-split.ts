// 用法: npx tsx scripts/test-split.ts （依赖 server workspace 的 tsx）
import { readFileSync } from 'node:fs';
import { splitScript } from '../client/src/lib/splitScript';

const cases: { file: string; expect: number }[] = [
  { file: 'fixtures/scene-markers.txt', expect: 3 },
  { file: 'fixtures/numbered.txt', expect: 3 },
  { file: 'fixtures/blank-lines.txt', expect: 3 },
  { file: 'fixtures/single.txt', expect: 1 },
];

let fail = 0;
for (const c of cases) {
  const scenes = splitScript(readFileSync(c.file, 'utf8'));
  const ok = scenes.length === c.expect;
  if (!ok) fail++;
  console.log(`${ok ? 'PASS' : 'FAIL'} ${c.file}: ${scenes.length} 段（期望 ${c.expect}）`);
  for (const s of scenes) console.log(`  - [${s.label ?? ''}] ${s.text.slice(0, 30).replace(/\n/g, ' ')}…`);
}
process.exit(fail ? 1 : 0);
