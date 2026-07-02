# TaskSolution — AI Agent Context

## Policies
Đọc và tuân thủ `POLICIES.md` trước khi hành động. Đây là luật, không thương lượng.

## Repositories (Laravel 9 / PHP 8 / MySQL)
- **rakucho** (`repositories/rakucho/`) — 3cho クラウド法定三帳簿. Laravel ở `laravel/`, thêm `lambda/`. AWS Cognito, DomPDF.
- **shacho-no-komon** (`repositories/shacho-no-komon/`) — Laravel ở root. AWS SDK, DomPDF, Vite, Pest.

> Mỗi task thuộc đúng 1 repo — không trộn lẫn.

## AI Agents — pipeline BA → Techlead → Dev → QA
Persona/quy trình đầy đủ ở `.claude/agents/*.md` (mỗi agent tự đọc skill + query graph khi được gọi). Chỉ **Dev** sửa source code. Chi tiết: `README.md`.
**PM Agent** (`.claude/agents/pm-agent.md`) là điểm vào điều phối cả pipeline bằng 1 lệnh, delegate sang 4 persona và dừng xin duyệt ở mỗi gate ("Bạn là PM Agent. <yêu cầu> — repo: ...").

## Semantic Memory — BẮT BUỘC trước khi đọc/sửa code
Knowledge graph (plugin understand-anything) ở `.claude/context/<repo>-knowledge-graph.json`. Query qua script, KHÔNG load thẳng file graph:

```bash
node knowledge/semantic-query.mjs "<keyword>" --repo <repo> --limit 10   # tìm file (có --layer để thu hẹp)
node knowledge/semantic-query.mjs --dependents "<file-path>" --repo <repo>  # blast radius — BẮT BUỘC trước khi sửa model/interface
node knowledge/semantic-query.mjs --imports "<file-path>" --repo <repo>     # deps để biết cần mock gì khi test
```

Graph có thể **cũ** khi code repo đổi. `semantic-query` tự cảnh báo nếu graph cũ hơn commit HEAD của `repositories/<repo>/`. Kiểm tra / làm mới:

```bash
node knowledge/refresh-graph.mjs --check                 # trạng thái tươi/cũ mọi repo
# graph do plugin sinh: /understand <repo>  → sau đó:
node knowledge/refresh-graph.mjs --sync --repo <repo>    # copy graph nguồn vào context + đóng dấu commit
```

- `--repo`: `rakucho` (mặc định) hoặc `shacho-no-komon`. Path trong graph tính từ root repo (vd. `laravel/app/Models/Account.php`).
- Layer rakucho: `Infrastructure`, `Data Layer`, `Application Layer`, `Presentation Layer`, `View Layer`, `Frontend Assets`, `Test Layer`, `Tooling & Documentation`.
- Keyword phải cụ thể theo task — không query rộng (POLICIES §1, §3). `shacho-no-komon` cần sinh graph trước khi query được.

## Tài liệu nghiệp vụ (rakucho)
Bối cảnh feature ở `docs/domains/` (bắt đầu `overview.md`) — đọc để hiểu domain trước khi query. Cách chạy site: `guideline/How_to_run_doc.md`.
