# Hướng dẫn chạy tài liệu

Có 2 thứ chạy độc lập:
- **MkDocs** — tài liệu nghiệp vụ (`docs/`), xem ở cổng `:8000`.
- **Dashboard understand-anything** — trực quan hóa knowledge graph, xem ở cổng `:5173`.

> **Trước tiên** set biến trỏ tới thư mục dự án (dùng ở cả 2 session):
> ```bash
> export PROJECT_ROOT=~/Desktop/WORK/AI_AGENTS/AI_AGENT_TaskSolution   # thay bằng đường dẫn thực tế
> cd $PROJECT_ROOT
> ```

---

## Session 1 — Chạy MkDocs

```bash
pip install mkdocs        # chỉ cần lần đầu
cd $PROJECT_ROOT
mkdocs serve
```

Mở **http://127.0.0.1:8000** — sửa file `.md` trong `docs/` là tự reload. Dừng: `Ctrl + C`.

---

## Session 2 — Chạy dashboard understand-anything

Cần có sẵn `repositories/rakucho/.understand-anything/knowledge-graph.json` (rakucho đã có; repo khác chạy `/understand <repo>` trước).

**Cách nhanh** — gõ trong Claude Code, nó tự chạy và trả URL kèm token:
```
/understand-dashboard repositories/rakucho
```

**Chạy tay:**
```bash
DASH=$(ls -d ~/.claude/plugins/cache/understand-anything/understand-anything/*/packages/dashboard | sort -V | tail -1)
cd "$DASH" && GRAPH_DIR=$PROJECT_ROOT/repositories/rakucho npx vite --host 127.0.0.1
```

Mở URL server in ra (**phải kèm `?token=...`**, thiếu token sẽ bị chặn). Dừng: `Ctrl + C`.
