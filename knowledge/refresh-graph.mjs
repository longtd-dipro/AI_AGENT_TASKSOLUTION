#!/usr/bin/env node
/**
 * refresh-graph.mjs — kiểm tra & đồng bộ knowledge graph cho TaskSolution.
 *
 * QUAN TRỌNG: script này KHÔNG tự sinh graph. Việc sinh graph là do plugin
 * understand-anything làm — chạy trong session bằng:  /understand <repo>
 * Plugin ghi ra: repositories/<repo>/.understand-anything/knowledge-graph.json
 *
 * Script này lo phần còn lại: verify độ tươi + copy graph nguồn vào
 * .claude/context/<repo>-knowledge-graph.json + đóng dấu commit HEAD để lần sau
 * biết graph ứng với commit nào.
 *
 * Usage:
 *   node knowledge/refresh-graph.mjs                         # check tất cả repo
 *   node knowledge/refresh-graph.mjs --check --repo rakucho  # check 1 repo
 *   node knowledge/refresh-graph.mjs --sync  --repo rakucho  # copy graph nguồn -> context + stamp
 *   node knowledge/refresh-graph.mjs --sync                  # sync mọi repo có graph nguồn
 *
 * Exit code (mode check): 0 = tất cả tươi, 3 = có repo cũ/thiếu graph.
 */
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { execFileSync } from 'child_process';
import {
  KNOWN_REPOS,
  checkFreshness,
  repoDir,
  contextGraphPath,
  sourceGraphPath,
} from './graph-freshness.mjs';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, '..');

const args = process.argv.slice(2);
function getArg(flag) {
  const i = args.indexOf(flag);
  return i !== -1 ? args[i + 1] : undefined;
}
const repoArg = getArg('--repo');
const mode = args.includes('--sync') ? 'sync' : 'check';

if (repoArg && !KNOWN_REPOS.includes(repoArg)) {
  console.error(`Repo không hợp lệ: "${repoArg}". Chọn một trong: ${KNOWN_REPOS.join(', ')}`);
  process.exit(1);
}
const repos = repoArg ? [repoArg] : KNOWN_REPOS;

function git(dir, gitArgs) {
  try {
    return execFileSync('git', ['-C', dir, ...gitArgs], {
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
  } catch {
    return null;
  }
}

function describe(res) {
  switch (res.reason) {
    case 'no-graph':
      return `❌ THIẾU — chưa có graph. Chạy: /understand ${res.repo}  →  node knowledge/refresh-graph.mjs --sync --repo ${res.repo}`;
    case 'up-to-date':
      return `✅ TƯƠI — khớp commit ${res.head.slice(0, 7)}`;
    case 'behind-commits':
      return `⚠️  CŨ — graph@${(res.sourceCommit || '?').slice(0, 7)}, repo đã đi ${res.behind ?? '?'} commit tới ${res.head.slice(0, 7)}`;
    case 'unstamped-stale':
      return `⚠️  CŨ (chưa đóng dấu) — file graph cũ hơn commit HEAD ${res.head.slice(0, 7)}`;
    case 'unstamped':
      return `➖ KHÔNG RÕ — graph chưa đóng dấu commit; sync lại để đóng dấu`;
    case 'no-git':
      return `➖ KHÔNG RÕ — repositories/${res.repo} chưa phải git repo`;
    default:
      return res.reason;
  }
}

function doCheck() {
  let anyStale = false;
  console.log('Knowledge graph freshness:\n');
  for (const repo of repos) {
    const res = checkFreshness(ROOT, repo);
    if (res.stale) anyStale = true;
    console.log(`  ${repo.padEnd(16)} ${describe(res)}`);
  }
  console.log('');
  process.exit(anyStale ? 3 : 0);
}

function doSyncOne(repo) {
  const src = sourceGraphPath(ROOT, repo);
  const dst = contextGraphPath(ROOT, repo);
  if (!fs.existsSync(src)) {
    console.error(
      `❌ ${repo}: không thấy graph nguồn tại ${path.relative(ROOT, src)}\n` +
        `   → Sinh graph trước bằng plugin trong session:  /understand ${repo}`
    );
    return false;
  }

  let graph;
  try {
    graph = JSON.parse(fs.readFileSync(src, 'utf8'));
  } catch (e) {
    console.error(`❌ ${repo}: graph nguồn không parse được JSON — ${e.message}`);
    return false;
  }

  const dir = repoDir(ROOT, repo);
  const head = git(dir, ['rev-parse', 'HEAD']);
  const headDate = git(dir, ['log', '-1', '--format=%cI']);

  graph.freshness = {
    sourceCommit: head, // null nếu repo chưa phải git — vẫn ghi để minh bạch
    sourceCommitDate: headDate || null,
    generatedAt: new Date().toISOString(),
    sourceGraph: path.relative(ROOT, src),
  };

  fs.mkdirSync(path.dirname(dst), { recursive: true });
  fs.writeFileSync(dst, JSON.stringify(graph, null, 2));
  const stampMsg = head ? `đóng dấu commit ${head.slice(0, 7)}` : 'repo chưa git — không đóng dấu commit';
  console.log(`✅ ${repo}: đã copy graph → ${path.relative(ROOT, dst)} (${stampMsg})`);
  return true;
}

function doSync() {
  let ok = true;
  for (const repo of repos) {
    if (!doSyncOne(repo)) ok = false;
  }
  process.exit(ok ? 0 : 1);
}

if (mode === 'sync') doSync();
else doCheck();
