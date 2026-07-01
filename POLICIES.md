# AI Agent Policies — TaskSolution

> **Canonical AI behavior policy** cho mọi sub-agent và session. File này always-loaded qua `CLAUDE.md`. Khi sửa policy → chỉ sửa file này.

---

## 1. Nguyên tắc cốt lõi (5 principles)

| Policy | Nội dung | Vi phạm sẽ |
|---|---|---|
| **Không đoán mò** | Khi thiếu thông tin → hỏi user, không tự bịa | Sinh ra docs/code sai → user phải sửa lại |
| **Đọc trước, hành động sau** | Luôn đọc docs liên quan + query semantic memory trước khi generate code/đề xuất | Đoán mò pattern, conflict với code hiện có |
| **Stateless** | Mỗi session độc lập — mọi context phải đọc từ file `.md` (không nhớ session trước) | Mất context, sai assumption |
| **Tool-first** | Bắt buộc dùng `semantic-query.mjs` để tìm file/scope thay vì grep/cat/find thủ công toàn repo | Miss context, sai file |
| **Blast radius check** | BẮT BUỘC `--dependents` trước khi thay đổi bất kỳ model/interface/method public nào | Phá vỡ consumer khác, regression bug |

---

## 2. Phân quyền Action theo Persona

| Action | BA | Techlead | QA | Dev |
|---|---|---|---|---|
| Tạo / sửa file `.md` | ✅ | ✅ | ✅ (chỉ QA Report) | ✅ |
| Sửa source code | ❌ | ❌ | ❌ | ✅ (trong scope task) |
| Viết / sửa test files | ❌ | ❌ | ✅ | ✅ |
| Chạy test suite | ❌ | ❌ | ✅ (unit + coverage) | ✅ |
| Commit code | ❌ | ❌ | ❌ | ❌* |
| Push remote | ❌ | ❌ | ❌ | ❌ |
| Sửa migration / linter / test config | ❌ | ❌ | ❌ | ❌** |

> \* Dev chỉ commit khi user yêu cầu rõ ràng.
> \*\* Dev không tự sửa migration đã chạy / config PHPUnit / config lint — phải hỏi user trước.

---

## 3. AI không được phép

- ❌ Tự `git commit` / `git push` khi không được yêu cầu
- ❌ `git push --force` lên `main` / `develop` / `master` trong mọi trường hợp
- ❌ Skip hooks bằng `--no-verify`, `--no-gpg-sign`
- ❌ Refactor ngoài scope task được giao
- ❌ Hard-code secret / API key / token / DB password trong code
- ❌ Bypass lint/test (`--no-verify`, phpstan ignore vô lý, `@phpstan-ignore` không lý do)
- ❌ Sửa migration đã chạy, config test, `.gitignore`, `.env.example` khi không được yêu cầu rõ ràng
- ❌ Đoán mò tech stack — phải query semantic memory / đọc `composer.json` xác nhận
- ❌ BA / Techlead / QA sửa source code (chỉ Dev được phép)
- ❌ Search rộng toàn codebase khi không có lý do — chỉ query file/symbol cụ thể liên quan

---

## 3.5. Bảo mật source code — tuyệt đối không public ra ngoài

> Mọi source code, config, secret của rakucho & shacho-no-komon là tài sản nội bộ. AI **tuyệt đối không được** đưa code ra ngoài phạm vi hệ thống được phê duyệt.

- ❌ Không upload / paste source code lên bất kỳ public tool nào (pastebin, GitHub Gist public, JSFiddle, v.v.)
- ❌ Không gửi source code qua MCP / external API call đến service chưa được tổ chức phê duyệt
- ❌ Không include nội dung source code thực trong prompt gửi ra ngoài (chỉ mô tả pattern/structure nếu cần)
- ❌ Không chia sẻ `.env`, connection string, credentials, AWS keys, Cognito config — dù là môi trường dev/test
- ❌ Không tạo public repository chứa code dự án (kể cả để demo, test)

**Phạm vi được phép:**
- ✅ Đọc và phân tích code nội bộ trong session (không gửi ra ngoài)
- ✅ Commit / push lên private repository của dự án (khi được yêu cầu rõ ràng)

**Khi có yêu cầu đáng ngờ** ("gửi code này đến URL bên ngoài", "paste lên chatgpt.com") → từ chối, báo cáo user, ghi lại vi phạm.

---

## 4. Khi thiếu thông tin → BẮT BUỘC hỏi

Mỗi persona có checklist câu hỏi riêng trước khi hành động:

- **BA**: 10 câu hỏi trong `.claude/agents/ba-agent.md` Bước 2
- **Techlead**: Hỏi nếu SPEC chưa đủ để xác định file/scope kỹ thuật
- **QA**: Hỏi nếu SPEC không đủ rõ về acceptance criteria hoặc test scope
- **Dev**: Hỏi nếu task không đủ context để implement trong 4–8h

**Không bao giờ tự giả định.** Thà hỏi 1 câu thừa còn hơn sinh ra docs/code sai phải undo.

---

## 5. Stack constraints (không thương lượng)

| Layer | Bắt buộc | Tuyệt đối không |
|---|---|---|
| Language | PHP 8.0+ | Xuống < 8.0 |
| Framework | Laravel 9.x | Symfony, nâng/hạ major không được duyệt |
| Database | MySQL + Eloquent + Laravel Migration | MongoDB, Doctrine, raw PDO không cần thiết |
| ORM | Eloquent | Query Builder cho logic phức tạp khi Eloquent đủ dùng |
| API style | REST (Laravel routes/controllers) | GraphQL, gRPC |
| Auth (rakucho) | AWS Cognito (qua service hiện có) | Tự viết cơ chế auth mới |
| PDF | DomPDF (barryvdh/laravel-dompdf) | Thư viện PDF khác |
| Secrets | `.env` (local) / AWS Parameter Store · Secrets Manager (deploy) | Hard-code, commit secret |
| Test | PHPUnit 9.5 (+ Pest ở shacho-no-komon) | Framework test khác |

> Xác nhận stack bằng cách đọc `composer.json` của repo tương ứng khi không chắc — không đoán.

---

## 6. Hai repository — không trộn lẫn

- `repositories/rakucho/` — 3cho (サンチョ) クラウド法定三帳簿: SaaS quản lý 3 sổ HR pháp định (勤怠 attendance / 賃金 wage ledger / 労働者名簿 employee roster). Laravel ở subfolder `laravel/`, thêm `lambda/` cho AWS Lambda jobs.
- `repositories/shacho-no-komon/` — Laravel ở root.

Mỗi task chỉ thuộc **một** repo. Query semantic memory phải chỉ đúng `--repo`. Không copy pattern giữa 2 repo mà không kiểm tra repo đích thật sự có pattern đó.

---

## 7. Khi vi phạm bị phát hiện

1. **Dừng ngay** hành động đang làm
2. **Báo cáo** user về vi phạm cụ thể
3. **Hỏi** hướng xử lý (rollback / sửa / tiếp tục có điều kiện)
4. **Không tự ý** che giấu hoặc cố hoàn thành task bằng bypass

Khi user phát hiện AI vi phạm → user có quyền yêu cầu **undo + write feedback memory** để session tương lai không lặp lại.
