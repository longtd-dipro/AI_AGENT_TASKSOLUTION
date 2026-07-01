# rakucho (サンチョ / 3cho) — Tài liệu dự án

**rakucho** (サンチョ — 三帳 / *3cho*) là nền tảng SaaS trên cloud giúp doanh nghiệp Nhật quản lý **3 sổ lao động pháp định** (法定三帳簿) mà luật lao động Nhật bắt buộc mọi chủ sử dụng lao động phải duy trì:

| Sổ pháp định | Tên Nhật | Nội dung |
|---|---|---|
| Sổ chấm công | 勤怠台帳 / 出勤簿 | Giờ vào/ra, tăng ca, đêm khuya, nghỉ giải lao theo từng nhân viên/ngày |
| Sổ lương | 賃金台帳 | Lương cơ bản, phụ cấp, các khoản khấu trừ (bảo hiểm, thuế), lương thực nhận |
| Sổ danh bạ lao động | 労働者名簿 | Hồ sơ lao động: họ tên, địa chỉ, ngày sinh, ngày vào làm, loại hình lao động |

> Tài liệu này được biên soạn từ **knowledge graph** của repo `rakucho` (sinh bởi plugin *understand-anything*, lưu tại `.claude/context/rakucho-knowledge-graph.json`). Truy vấn chi tiết bằng `node knowledge/semantic-query.mjs "<keyword>" --repo rakucho`.

---

## Tech stack

- **Ngôn ngữ / Framework:** PHP 8.0 · Laravel 9.x
- **Database:** MySQL 5.7 · Eloquent ORM
- **Xác thực:** AWS Cognito User Pools (SSO, không dùng password local)
- **Hạ tầng:** Docker Compose (MySQL + PHP-FPM + nginx/Node) · AWS (S3, SES, Lambda + Step Functions)
- **Xuất tài liệu:** DomPDF (barryvdh/laravel-dompdf) — sinh PDF sổ pháp định, hỗ trợ font tiếng Nhật
- **Khác:** Laravel Socialite (Google), vinkla/laravel-hashids (che ID trên URL), Kyslik/column-sortable, reCAPTCHA
- **CI/CD:** GitHub Actions → SSH deploy lên EC2

## Kiến trúc 4 panel

Ứng dụng chia traffic thành 4 nhóm route riêng (xem `RouteServiceProvider`):

- `front.php` — Landing page / trang công khai (guest)
- `api.php` — REST endpoint nội bộ (tính toán bảo hiểm/thuế, chuyển 勤怠 → 賃金)
- `app.php` — Ứng dụng cho tenant đã đăng nhập (phần lớn tính năng nghiệp vụ nằm ở đây)
- `admin.php` — Bảng điều khiển back-office (quản trị account, dữ liệu tham chiếu thuế/bảo hiểm)

---

## Bản đồ tài liệu

Bắt đầu từ **[Tổng quan hệ thống](domains/overview.md)** để thấy bức tranh toàn cảnh và sơ đồ luồng liên domain, rồi đi sâu vào từng feature:

1. [Kiến trúc & Hạ tầng](domains/architecture-infrastructure.md) — Docker, cấu hình, routing 4-panel, từ vựng nghiệp vụ, CI/CD
2. [Multi-tenant & Xác thực (Cognito)](domains/tenancy-authentication.md) — mô hình Account/User, tích hợp Cognito, phân quyền
3. [勤怠台帳 — Sổ chấm công](domains/attendance-ledger.md) — chấm công, mẫu ca, đơn sửa giờ, engine tính giờ làm
4. [賃金台帳 — Sổ lương](domains/wage-ledger.md) — bảng lương, thuế nguồn 源泉徴収, bảo hiểm xã hội
5. [労働者名簿 — Sổ danh bạ lao động](domains/employee-roster.md) — hồ sơ lao động, phiếu chi tiết lương, PDF
6. [Quản trị & Dữ liệu tham chiếu](domains/admin-reference-data.md) — admin panel, quản lý bảng thuế/bảo hiểm
7. [Xóa tài khoản Serverless (Lambda)](domains/account-deletion.md) — purge dữ liệu qua AWS Step Functions

> Các sơ đồ trong tài liệu dùng **Mermaid**, render trực tiếp khi mở bằng MkDocs (`mkdocs serve`).
