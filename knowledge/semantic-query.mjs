#!/usr/bin/env node
/**
 * Semantic Memory Query — TaskSolution knowledge graph (rakucho / shacho-no-komon)
 *
 * Graph nguồn: understand-anything (.claude/context/<repo>-knowledge-graph.json)
 *
 * Usage:
 *   node knowledge/semantic-query.mjs "<keyword>"                       # mặc định repo rakucho
 *   node knowledge/semantic-query.mjs "<keyword>" --repo shacho-no-komon
 *   node knowledge/semantic-query.mjs "<keyword>" --layer "Presentation"
 *   node knowledge/semantic-query.mjs "<keyword>" --tag "auth"
 *   node knowledge/semantic-query.mjs --layer "Data" --limit 20
 *   node knowledge/semantic-query.mjs --imports "laravel/app/Http/Controllers/FooController.php" --repo rakucho
 *   node knowledge/semantic-query.mjs --dependents "laravel/app/Models/Account.php" --repo rakucho
 */

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { checkFreshness, freshnessWarning } from './graph-freshness.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));

const args = process.argv.slice(2);
function getArg(flag) { const i = args.indexOf(flag); return i !== -1 ? args[i + 1] : undefined; }
const flagValues = new Set(['--repo', '--layer', '--tag', '--imports', '--dependents', '--limit'].map(f => getArg(f)).filter(Boolean));
const keyword = args.find(a => !a.startsWith('--') && !flagValues.has(a));
const repo = getArg('--repo') || 'rakucho';
const layerFilter = getArg('--layer');
const tagFilter = getArg('--tag');
const importsOf = getArg('--imports');
const dependentsOf = getArg('--dependents');
const limit = parseInt(getArg('--limit')) || 15;
const json = args.includes('--json');

const KNOWN_REPOS = ['rakucho', 'shacho-no-komon'];
if (!KNOWN_REPOS.includes(repo)) {
  console.error(`Repo không hợp lệ: "${repo}". Chọn một trong: ${KNOWN_REPOS.join(', ')}`);
  process.exit(1);
}

const GRAPH_PATH = path.resolve(__dirname, '..', '.claude', 'context', `${repo}-knowledge-graph.json`);
if (!fs.existsSync(GRAPH_PATH)) {
  console.error(`Chưa có knowledge graph cho repo "${repo}" tại: ${GRAPH_PATH}`);
  console.error(`→ Chạy plugin understand-anything cho repositories/${repo}/ trước, rồi copy graph vào .claude/context/.`);
  process.exit(1);
}

// Cảnh báo (không chặn) nếu graph có thể đã cũ hơn code repo. Tắt bằng --no-freshness.
if (!args.includes('--no-freshness')) {
  try {
    const w = freshnessWarning(checkFreshness(path.resolve(__dirname, '..'), repo));
    if (w) console.error(w);
  } catch { /* freshness là best-effort — không được làm hỏng query */ }
}

const graph = JSON.parse(fs.readFileSync(GRAPH_PATH, 'utf8'));
const fileLevelTypes = new Set(['file', 'config', 'document', 'service', 'pipeline', 'table', 'schema', 'resource', 'endpoint']);
const nodeMap = {};
graph.nodes.forEach(n => nodeMap[n.id] = n);

// Một filePath có thể có nhiều node (file: + class: + function:). Ưu tiên node
// file-level vì các edge imports/dependents nối theo node file:, không phải class:.
const pathMap = {};
graph.nodes.forEach(n => {
  if (!n.filePath) return;
  const existing = pathMap[n.filePath];
  if (!existing || (!fileLevelTypes.has(existing.type) && fileLevelTypes.has(n.type))) {
    pathMap[n.filePath] = n;
  }
});

// Các loại edge tính là "phụ thuộc" khi đo blast radius.
const DEP_EDGE_TYPES = new Set(['imports', 'depends_on', 'calls']);
const uniq = arr => [...new Set(arr)];

// --imports: file này phụ thuộc vào những file nào?
if (importsOf) {
  const node = pathMap[importsOf];
  if (!node) { console.log('File not found:', importsOf); process.exit(1); }
  const imports = uniq(graph.edges
    .filter(e => e.source === node.id && DEP_EDGE_TYPES.has(e.type))
    .map(e => nodeMap[e.target]?.filePath).filter(Boolean));
  output({ query: `[${repo}] imports of ${importsOf}`, results: imports.map(p => ({ path: p, summary: pathMap[p]?.summary || '' })) });
  process.exit(0);
}

// --dependents: những file nào phụ thuộc vào file này? (blast radius)
if (dependentsOf) {
  const node = pathMap[dependentsOf];
  if (!node) { console.log('File not found:', dependentsOf); process.exit(1); }
  const dependents = uniq(graph.edges
    .filter(e => e.target === node.id && DEP_EDGE_TYPES.has(e.type))
    .map(e => nodeMap[e.source]?.filePath).filter(Boolean));
  output({ query: `[${repo}] dependents of ${dependentsOf}`, results: dependents.map(p => ({ path: p, summary: pathMap[p]?.summary || '' })) });
  process.exit(0);
}

// Keyword + filter search
const kw = keyword?.toLowerCase() || '';
const fileNodes = graph.nodes.filter(n => fileLevelTypes.has(n.type));

let candidates = fileNodes;

if (layerFilter) {
  const matchedLayer = graph.layers.find(l => l.name.toLowerCase().includes(layerFilter.toLowerCase()));
  if (matchedLayer) {
    const ids = new Set(matchedLayer.nodeIds);
    candidates = candidates.filter(n => ids.has(n.id));
  }
}

if (tagFilter) {
  candidates = candidates.filter(n => (n.tags || []).some(t => t.toLowerCase().includes(tagFilter.toLowerCase())));
}

function score(node) {
  if (!kw) return 1;
  let s = 0;
  const fp = (node.filePath || '').toLowerCase();
  const sum = (node.summary || '').toLowerCase();
  const tags = (node.tags || []).join(' ').toLowerCase();
  if (fp.includes(kw)) s += 3;
  if (path.basename(fp).includes(kw)) s += 2;
  if (sum.includes(kw)) s += 2;
  if (tags.includes(kw)) s += 1;
  return s;
}

const results = candidates
  .map(n => ({ node: n, score: score(n) }))
  .filter(r => !kw || r.score > 0)
  .sort((a, b) => b.score - a.score)
  .slice(0, limit)
  .map(r => ({
    path: r.node.filePath,
    type: r.node.type,
    summary: r.node.summary,
    tags: r.node.tags,
    complexity: r.node.complexity,
    score: r.score
  }));

output({
  query: [`[${repo}]`, keyword, layerFilter && `layer:${layerFilter}`, tagFilter && `tag:${tagFilter}`].filter(Boolean).join(' '),
  totalCandidates: candidates.length,
  returned: results.length,
  results
});

function output(data) {
  if (json) {
    console.log(JSON.stringify(data, null, 2));
    return;
  }
  console.log(`\n🔍 Query: "${data.query}" — ${data.returned ?? data.results.length} results\n`);
  data.results.forEach((r, i) => {
    console.log(`${i + 1}. ${r.path}`);
    if (r.summary) console.log(`   ${r.summary}`);
    if (r.tags?.length) console.log(`   tags: ${r.tags.join(', ')}`);
    if (r.complexity) console.log(`   complexity: ${r.complexity}`);
    console.log();
  });
}
