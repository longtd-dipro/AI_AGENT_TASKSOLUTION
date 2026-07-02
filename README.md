# TaskSolution — AI Agent System

Hệ thống AI Agent hỗ trợ phát triển 2 dự án Laravel với 4 persona: **BA · Techlead · Dev · QA**.

Repos: `rakucho` (3cho / サンチョ — クラウド法定三帳簿) và `shacho-no-komon`.

---

## Tổng quan cấu trúc

```
AI_AGENT_TaskSolution/
├── CLAUDE.md                   ← Context tự động load cho mọi session
├── POLICIES.md                 ← Luật bất biến cho mọi agent
├── README.md                   ← File này
├── mkdocs.yml                  ← Cấu hình site tài liệu (MkDocs + Mermaid)
├── knowledge/
│   ├── semantic-query.mjs      ← Query knowledge graph (đa-repo, qua --repo)
│   ├── refresh-graph.mjs       ← Check/sync graph (đóng dấu commit, tránh stale)
│   └── graph-freshness.mjs     ← Logic freshness dùng chung (2 script trên)
├── guideline/
│   └── How_to_run_doc.md       ← Cách build & chạy tài liệu MkDocs
├── .claude/
│   ├── context/
│   │   ├── rakucho-knowledge-graph.json          ← Graph rakucho (understand-anything)
│   │   └── shacho-no-komon-knowledge-graph.json  ← (sinh sau khi chạy plugin cho repo này)
│   ├── agents/
│   │   ├── pm-agent.md         ← PM persona (điều phối cả pipeline — 1 điểm vào)
│   │   ├── ba-agent.md         ← BA persona
│   │   ├── techlead-agent.md   ← Techlead persona
│   │   ├── dev-agent.md        ← Dev persona
│   │   └── qa-agent.md         ← QA persona
│   └── skills/
│       ├── business-analyst/          ← Discovery/SPEC methodology cho BA
│       ├── task-decomposition/        ← Methodology cắt task cho Techlead
│       ├── laravel-stack-conventions/ ← Quy ước code Laravel cho Dev
│       └── phpunit-testing-conventions/ ← Quy ước viết test PHPUnit/Pest cho QA
├── docs/                       ← Nội dung site tài liệu (MkDocs)
│   ├── index.md                ← Trang chủ tài liệu
│   ├── domains/                ← Tài liệu feature rakucho (đọc từ knowledge graph)
│   │   ├── overview.md         ← Tổng quan + sơ đồ luồng liên domain
│   │   └── *.md                ← 勤怠 / 賃金 / 名簿 / auth / admin / lambda
│   ├── javascripts/            ← mermaid-init.js (render sơ đồ)
│   └── features/               ← Output pipeline agent (KHÔNG thuộc site tài liệu)
│       └── <feature-slug>/     ← 1 folder / feature
│           ├── SPEC.md         ← Output của BA Agent
│           └── tasks/
│               └── task-N.md   ← Output của Techlead Agent
└── repositories/
    ├── rakucho/                ← Laravel ở laravel/, thêm lambda/ (repo riêng)
    └── shacho-no-komon/        ← Laravel ở root (repo riêng)
```

---

## 4 AI Agents (+ 1 orchestrator)

Pipeline: **BA → Techlead → Dev → QA**, mỗi bước có gate người dùng duyệt trước khi qua bước tiếp theo.
Muốn chạy cả pipeline bằng 1 lệnh thay vì gọi tay từng persona → dùng **PM Agent** (điều phối, vẫn giữ nguyên các gate).

| Agent | Dùng khi | Skill | Input | Output |
|---|---|---|---|---|
| **PM** | Muốn chạy cả pipeline từ 1 điểm vào | (điều phối) | Mô tả yêu cầu + repo | Điều phối BA→Techlead→Dev→QA |
| BA | Có yêu cầu tính năng mới | `business-analyst` | Mô tả yêu cầu (lời) | `SPEC.md` |
| Techlead | SPEC.md đã được duyệt | `task-decomposition` | `SPEC.md` | `tasks/task-N.md` |
| Dev | Có task-N.md (hoặc SPEC.md) | `laravel-stack-conventions` | `task-N.md` | Source code + test |
| QA | Dev implement xong | `phpunit-testing-conventions` | `task-N.md` hoặc module | Test + QA report |

Gọi agent bằng ngôn ngữ tự nhiên ("Bạn là ... Agent, ...") — mọi agent tự đọc skill + query semantic graph tương ứng khi được invoke.

### Cách gọi từng agent

```
Bạn là PM Agent. [Mô tả yêu cầu] — repo: rakucho | shacho-no-komon   # chạy cả pipeline, dừng xin duyệt mỗi bước

Bạn là BA Agent. [Mô tả yêu cầu — nói rõ thuộc repo rakucho hay shacho-no-komon nếu biết]

Bạn là Techlead Agent. Đọc SPEC.md và tạo task: docs/features/<feature-slug>/SPEC.md

Bạn là Dev Agent. Implement task: docs/features/<feature-slug>/tasks/task-1.md

Bạn là QA Agent. Viết test cho: docs/features/<feature-slug>/tasks/task-1.md
```

---

## Tài liệu dự án (MkDocs)

Site tài liệu feature của **rakucho** (nội dung đọc từ knowledge graph, có sơ đồ Mermaid) nằm trong `docs/`, cấu hình ở `mkdocs.yml`.

```bash
mkdocs serve        # xem live tại http://127.0.0.1:8000 (khuyến nghị — Mermaid render sẵn)
mkdocs build        # xuất site tĩnh ra thư mục site/
```

Hướng dẫn chi tiết (cài đặt, cổng, thêm trang, xử lý lỗi): [`guideline/How_to_run_doc.md`](guideline/How_to_run_doc.md).

> Lưu ý: `docs/domains/` là **site tài liệu**; `docs/features/` là **output pipeline agent** (SPEC/task) — hai thứ khác nhau, không trộn.

---

## Pipeline Flow

```
        YÊU CẦU MỚI
             │
             ▼
  BƯỚC 1 · BA — query graph → hỏi 10 câu → viết SPEC.md
             │  (user duyệt SPEC)
             ▼
  BƯỚC 2 · TECHLEAD — query graph + blast radius → cắt task INVEST → task-N.md
             │  (user duyệt task)
             ▼
  BƯỚC 3 · DEV — query graph → implement trong scope + unit test → chờ confirm
             │  (user duyệt code)
             ▼
  BƯỚC 4 · QA — viết test (real DB, fake external) → chạy → QA report
             │
     ┌───────┴───────┐
   có bug          all pass
   → Dev fix        → DONE ✅
   → QA re-test
```

Sơ đồ trên là pipeline khi **gọi tay từng persona**. Muốn chạy cả chuỗi từ 1 điểm vào → dùng **PM Agent** (bên dưới).

---

## PM Agent Flow (điều phối 1 điểm vào)

User mô tả yêu cầu **1 lần**, PM tự chạy 4 bước và **dừng xin user duyệt sau mỗi bước**.

```
PM Agent  →  BA  →  ✋duyệt  →  Techlead  →  ✋duyệt  →  Dev  →  ✋duyệt  →  QA  →  ✅
                                                          ▲                    │
                                                          └──── có bug ────────┘
```

PM chỉ **điều phối** (không tự viết SPEC/task/code — chỉ Dev sửa source). Có thể vào giữa nếu đã có sẵn SPEC/tasks.

---

## Policies

Toàn bộ luật hoạt động của agents xem tại [`POLICIES.md`](POLICIES.md).

Tóm tắt nhanh:
- Chỉ **Dev** được sửa source code
- Mọi agent phải **query knowledge graph trước** khi đọc file
- **Blast radius** (`--dependents`) bắt buộc trước khi sửa model/interface dùng chung
- Không ai được tự `git commit` / `git push`
- Không đưa source code ra ngoài (public tools, external API)
- Stack cứng: PHP 8 · Laravel 9 · MySQL/Eloquent · REST · PHPUnit
- Không trộn lẫn 2 repo — mỗi task thuộc đúng 1 repo
