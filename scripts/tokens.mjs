// README의 "개발에 쓴 토큰" 표를 Claude Code 작업 기록으로 갱신한다. .claude/settings.json의 훅이 git commit 직전에 부른다.
// 기록 파일은 작업한 컴퓨터에만 있으므로, 단계별 합계를 scripts/tokens.json에 세션마다 쌓아 둔다(대화 내용은 저장하지 않는다).
// 직접 실행: node scripts/tokens.mjs <세션 기록.jsonl>
import { readFileSync, writeFileSync, existsSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import { join, basename } from 'node:path';

const ROOT = fileURLToPath(new URL('..', import.meta.url)), at = (f) => join(ROOT, f), read = (f) => readFileSync(at(f), 'utf8');
let file = process.argv[2]; const hook = !file;
if (hook) {
  const d = JSON.parse(readFileSync(0, 'utf8') || '{}'); file = d.transcript_path;
  if (!/\bgit\b[^\n;|&]*\scommit\b/.test(d.tool_input?.command || '')) process.exit(0);
}
if (!file || !existsSync(file)) process.exit(0);

// 1. 이 세션의 응답별 사용량. 한 응답이 여러 줄로 나뉘어 적히므로 응답 번호로 묶고 큰 값을 쓴다
const use = new Map(), dir = file.replace(/\.jsonl$/, '');
const subs = existsSync(dir) ? readdirSync(dir, { recursive: true }).filter((f) => f.endsWith('.jsonl')).map((f) => join(dir, f)) : [];
for (const f of [file, ...subs]) for (const l of readFileSync(f, 'utf8').split('\n')) {
  if (!l.includes('"usage"')) continue; let d; try { d = JSON.parse(l); } catch { continue; }
  const u = d.message?.usage; if (d.type !== 'assistant' || !u) continue;
  const k = d.message.id || d.uuid, v = [1, u.output_tokens || 0, (u.input_tokens || 0) + (u.cache_creation_input_tokens || 0), u.cache_read_input_tokens || 0], o = use.get(k);
  use.set(k, o ? { t: o.t < d.timestamp ? o.t : d.timestamp, v: v.map((x, i) => Math.max(x, o.v[i])) } : { t: d.timestamp, v });
}

// 2. 단계 나누기. 새 버전으로 올린 커밋에서 그 버전의 단계가 끝난다
const data = JSON.parse(read('scripts/tokens.json')), ver = JSON.parse(read('package.json')).version, now = new Date().toISOString();
const title = (md) => md.match(new RegExp(`^## ${ver.replaceAll('.', '\\.')} .*? - (.+)$`, 'm'))?.[1];
if (!data.phases.some((p) => p.version === ver)) data.phases.push({ version: ver, ko: title(read('CHANGELOG.md')) || '', en: read('CHANGELOG.md').match(new RegExp(`^## ${ver.replaceAll('.', '\\.')} [^\\n]*\\n+_(.+)_$`, 'm'))?.[1] || '', end: now });
const sum = {}; for (const { t, v } of use.values()) { let i = data.phases.findIndex((p) => t < p.end); if (i < 0) i = 'next'; sum[i] = (sum[i] || [0, 0, 0, 0]).map((x, k) => x + v[k]); }
const id = createHash('sha256').update(basename(dir)).digest('hex').slice(0, 10), n = (s) => Object.values(s || {}).reduce((a, r) => a + r[0], 0);
if (n(sum) >= n(data.sessions[id])) data.sessions[id] = sum;
writeFileSync(at('scripts/tokens.json'), JSON.stringify(data, null, 1).replace(/\[\s+([\d,\s]+?)\s+\]/g, (_, a) => `[${a.replace(/\s+/g, ' ')}]`) + '\n');

// 3. 두 README의 표시 사이를 새 표로 바꾼다
const L = {
  'README.md': { num: (x) => `${Math.round(x / 1e4).toLocaleString('en-US')}만`, name: (p) => (p.version ? `v${p.version} ` : '') + p.ko, next: '다음 버전', total: '합계', head: (d) => `Claude Code 작업 기록에서 집계했습니다(${d} 기준, 함께 돌린 서브에이전트 포함). 커밋할 때마다 자동으로 갱신됩니다.\n\n| | 단계 | AI 응답 수 | 출력 | 새 입력 | 캐시 읽기 |` },
  'README.en.md': { num: (x) => `${(x / 1e6).toFixed(2)}M`, name: (p) => (p.version ? `v${p.version} ` : '') + p.en, next: 'Next version', total: 'Total', head: (d) => `Counted from the Claude Code session logs, subagents included (as of ${d}). Updated automatically on every commit.\n\n| | Phase | AI responses | Output | New input | Cache reads |` },
};
const rows = [...data.phases.map((p, i) => [i, p]), ['next', null]].map(([i, p]) => [p, Object.values(data.sessions).reduce((a, s) => a.map((x, k) => x + (s[i]?.[k] || 0)), [0, 0, 0, 0])]).filter(([p, r]) => p || r[0]);
const all = rows.reduce((a, [, r]) => a.map((x, k) => x + r[k]), [0, 0, 0, 0]);
for (const [f, l] of Object.entries(L)) {
  const md = read(f), re = /(<!-- tokens -->\n)[\s\S]*?(<!-- \/tokens -->)/; if (!re.test(md)) throw new Error(`${f}에 토큰 표 자리가 없습니다`);
  const line = (a, b, r, w = (x) => x) => `| ${a} | ${w(b)} | ${w(r[0].toLocaleString('en-US'))} | ${r.slice(1).map((x) => w(l.num(x))).join(' | ')} |`;
  const t = [l.head(now.slice(0, 10)), '|---|---|---:|---:|---:|---:|', ...rows.map(([p, r], i) => line(i + 1, p ? l.name(p) : l.next, r)), line('', l.total, all, (x) => `**${x}**`)].join('\n');
  writeFileSync(at(f), md.replace(re, (_, a, b) => `${a}${t}\n${b}`));
}
if (hook) execFileSync('git', ['add', 'README.md', 'README.en.md', 'scripts/tokens.json'], { cwd: ROOT });
