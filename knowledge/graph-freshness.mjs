/**
 * graph-freshness.mjs — logic kiểm tra knowledge graph còn "tươi" không.
 *
 * Mốc so sánh: commit HEAD của repositories/<repo>/ (repo con là git riêng)
 *   vs commit đã được đóng dấu (`freshness.sourceCommit`) trong graph ở .claude/context/.
 * Nếu graph chưa có dấu → fallback so mtime file graph với thời điểm commit HEAD.
 *
 * Dùng chung bởi semantic-query.mjs (cảnh báo) và refresh-graph.mjs (báo cáo/sync).
 */
import fs from 'fs';
import path from 'path';
import { execFileSync } from 'child_process';

export const KNOWN_REPOS = ['rakucho', 'shacho-no-komon'];

export function repoDir(rootDir, repo) {
  return path.join(rootDir, 'repositories', repo);
}
export function contextGraphPath(rootDir, repo) {
  return path.join(rootDir, '.claude', 'context', `${repo}-knowledge-graph.json`);
}
export function sourceGraphPath(rootDir, repo) {
  return path.join(rootDir, 'repositories', repo, '.understand-anything', 'knowledge-graph.json');
}

/** Chạy git im lặng; trả về stdout đã trim, hoặc null nếu lỗi/không phải git. */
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

/**
 * Trả về trạng thái freshness của graph 1 repo.
 * { repo, graphPath, exists, head, sourceCommit, behind, stale, reason }
 * reason ∈ no-graph | up-to-date | behind-commits | unstamped | unstamped-stale | no-git
 */
export function checkFreshness(rootDir, repo) {
  const graphPath = contextGraphPath(rootDir, repo);
  const res = {
    repo,
    graphPath,
    exists: false,
    head: null,
    sourceCommit: null,
    behind: null,
    stale: false,
    reason: null,
  };

  if (!fs.existsSync(graphPath)) {
    res.reason = 'no-graph';
    res.stale = true;
    return res;
  }
  res.exists = true;

  const dir = repoDir(rootDir, repo);
  const head = git(dir, ['rev-parse', 'HEAD']);
  res.head = head;

  let stamp = null;
  try {
    const g = JSON.parse(fs.readFileSync(graphPath, 'utf8'));
    stamp = g.freshness || null; // { sourceCommit, generatedAt }
  } catch {
    /* graph không parse được — để semantic-query báo lỗi riêng */
  }
  if (stamp && stamp.sourceCommit) res.sourceCommit = stamp.sourceCommit;

  // Không xác định được HEAD (repo chưa init git / git không có) → không kết luận stale.
  if (!head) {
    res.reason = 'no-git';
    return res;
  }

  if (stamp && stamp.sourceCommit) {
    if (stamp.sourceCommit === head) {
      res.reason = 'up-to-date';
      return res;
    }
    const count = git(dir, ['rev-list', '--count', `${stamp.sourceCommit}..HEAD`]);
    res.behind = count != null ? parseInt(count, 10) : null;
    res.stale = true;
    res.reason = 'behind-commits';
    return res;
  }

  // Graph chưa đóng dấu — fallback so mtime graph vs thời điểm commit HEAD.
  const graphMtime = fs.statSync(graphPath).mtimeMs;
  const headDateStr = git(dir, ['log', '-1', '--format=%cI']);
  const headDate = headDateStr ? Date.parse(headDateStr) : null;
  if (headDate && headDate > graphMtime) {
    res.stale = true;
    res.reason = 'unstamped-stale';
  } else {
    res.reason = 'unstamped';
  }
  return res;
}

/** Một dòng cảnh báo ngắn (dùng cho semantic-query, in ra stderr). */
export function freshnessWarning(res) {
  if (!res.stale) return null;
  if (res.reason === 'no-graph') {
    return `⚠️  Chưa có knowledge graph cho repo "${res.repo}". Chạy: /understand ${res.repo}  rồi  node knowledge/refresh-graph.mjs --sync --repo ${res.repo}`;
  }
  const short = (c) => (c ? c.slice(0, 7) : '?');
  const behind = res.behind != null ? ` (repo đã đi ${res.behind} commit sau)` : '';
  const at = res.sourceCommit
    ? `graph@${short(res.sourceCommit)}, repo HEAD=${short(res.head)}`
    : `graph chưa đóng dấu commit, repo HEAD=${short(res.head)}`;
  return `⚠️  Graph "${res.repo}" có thể đã CŨ${behind} — ${at}. Kết quả query/blast-radius có thể sai. Refresh: node knowledge/refresh-graph.mjs --sync --repo ${res.repo}`;
}
