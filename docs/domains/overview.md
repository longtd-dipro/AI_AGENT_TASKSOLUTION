# Tổng quan hệ thống

rakucho là ứng dụng **Laravel 9 monolith** phục vụ 3 sổ lao động pháp định của Nhật, kiến trúc **multi-tenant** (mỗi *Account* = một doanh nghiệp, sở hữu nhiều *User*), xác thực qua **AWS Cognito**, và một hàm **AWS Lambda** riêng cho tác vụ xóa dữ liệu nặng.

Toàn bộ nghiệp vụ xoay quanh một chuỗi giá trị cốt lõi:

> **Chấm công (勤怠)** → tổng hợp giờ làm → **Tính lương (賃金)** dựa trên bảng thuế & bảo hiểm → hồ sơ lao động trong **Danh bạ (名簿)** → xuất **PDF/CSV** các sổ pháp định.

**8 nhóm tính năng · 914 node · 8 layer kiến trúc** (trích từ knowledge graph rakucho, commit `b58a88e`).

---

## Sơ đồ kiến trúc tổng quan

```mermaid
flowchart TB
  subgraph Client["Trình duyệt / Người dùng"]
    GUEST["Khách (guest)"]
    TENANT["Nhân viên & Quản lý<br/>(tenant đã đăng nhập)"]
    ADMINU["Quản trị viên<br/>(back-office)"]
  end

  subgraph Laravel["Laravel 9 (PHP-FPM)"]
    KERNEL["HTTP Kernel<br/>middleware: Sanctum, CORS, tenant-scope, RBAC"]
    subgraph Panels["4 nhóm route"]
      FRONT["front.php<br/>Landing / công khai"]
      API["api.php<br/>REST nội bộ"]
      APP["app.php<br/>Ứng dụng tenant"]
      ADMIN["admin.php<br/>Back-office"]
    end
    subgraph Domains["Domain nghiệp vụ"]
      AUTH["Xác thực & Multi-tenant"]
      KINTAI["勤怠 Chấm công"]
      CHINGIN["賃金 Lương"]
      MEIBO["名簿 Danh bạ"]
      REFDATA["Dữ liệu tham chiếu<br/>thuế & bảo hiểm"]
    end
  end

  subgraph AWS["AWS"]
    COGNITO["Cognito User Pools"]
    S3["S3 (file upload)"]
    SES["SES (email)"]
    LAMBDA["Lambda + Step Functions<br/>(xóa account)"]
  end

  DB[("MySQL 5.7")]

  GUEST --> FRONT
  TENANT --> APP
  ADMINU --> ADMIN
  FRONT --> KERNEL
  API --> KERNEL
  APP --> KERNEL
  ADMIN --> KERNEL
  KERNEL --> AUTH
  AUTH --> COGNITO
  APP --> KINTAI
  APP --> CHINGIN
  APP --> MEIBO
  API --> REFDATA
  ADMIN --> REFDATA
  KINTAI --> CHINGIN
  CHINGIN --> REFDATA
  MEIBO --> CHINGIN
  KINTAI --> DB
  CHINGIN --> DB
  MEIBO --> DB
  AUTH --> DB
  MEIBO -.PDF/CSV.-> S3
  AUTH -.notify.-> SES
  ADMIN -.trigger xóa.-> LAMBDA
  LAMBDA --> DB
  LAMBDA --> COGNITO
```

---

## Luồng nghiệp vụ cốt lõi: từ chấm công đến 3 sổ pháp định

```mermaid
flowchart LR
  A["Nhân viên<br/>clock-in / clock-out"] --> B["Kintai<br/>(bản ghi 勤怠/ngày)"]
  P["KintaiPattern<br/>(mẫu ca làm)"] --> WH
  B --> WH["WorkingHourService<br/>tính 所定時間 · tăng ca · đêm khuya · 丸め"]
  WH --> SUM["WorkingSummaryService<br/>tổng hợp theo tháng"]
  SUM --> SYUK["出勤簿<br/>(Sổ chấm công · PDF/CSV)"]
  SUM --> CH["ChinginController<br/>lắp ráp bảng lương"]
  REF["Bảng thuế 源泉徴収<br/>+ bảo hiểm 47 tỉnh"] --> CH
  CH --> LEDGER["賃金台帳<br/>(Sổ lương · PDF/CSV)"]
  M["Meibo<br/>(hồ sơ lao động 名簿)"] --> CH
  M --> ROSTER["労働者名簿<br/>(Sổ danh bạ · PDF)"]
  CH --> SLIP["支払明細<br/>(phiếu chi tiết lương · email)"]
```

Ba đầu ra PDF/CSV — **出勤簿**, **賃金台帳**, **労働者名簿** — chính là 3 sổ pháp định mà mọi doanh nghiệp Nhật phải lưu giữ.

---

## Danh sách nhóm tính năng

| Nhóm tính năng | Độ phức tạp | Vai trò |
|---|---|---|
| [Kiến trúc & Hạ tầng](architecture-infrastructure.md) | `trung bình` | Docker, cấu hình, routing 4-panel, từ vựng nghiệp vụ, CI/CD |
| [Multi-tenant & Xác thực (Cognito)](tenancy-authentication.md) | `phức tạp` | Account/User, SSO Cognito, phân quyền theo vai trò |
| [勤怠台帳 — Sổ chấm công](attendance-ledger.md) | `phức tạp` | Chấm công, mẫu ca, đơn sửa giờ, engine tính giờ làm |
| [賃金台帳 — Sổ lương](wage-ledger.md) | `phức tạp` | Bảng lương, thuế nguồn, bảo hiểm xã hội |
| [労働者名簿 — Sổ danh bạ lao động](employee-roster.md) | `phức tạp` | Hồ sơ lao động, phiếu chi tiết lương, PDF |
| [Quản trị & Dữ liệu tham chiếu](admin-reference-data.md) | `phức tạp` | Admin panel, quản lý bảng thuế/bảo hiểm, account, log |
| [Xóa tài khoản Serverless](account-deletion.md) | `trung bình` | Purge dữ liệu qua Lambda + Step Functions |

---

## Quan hệ liên domain

| Từ | Đến | Mô tả |
|---|---|---|
| Chấm công (勤怠) | Lương (賃金) | `WorkingSummaryService` cung cấp số giờ làm/tăng ca; `KintaiToChinginController` chuyển dữ liệu 勤怠 → 賃金 |
| Lương (賃金) | Dữ liệu tham chiếu | `ChinginController` gọi `WithholdingTaxService` + bảng bảo hiểm để tính khấu trừ |
| Danh bạ (名簿) | Lương (賃金) | Hồ sơ lao động trong `Meibo` cung cấp thông tin nhân viên & số người phụ thuộc cho tính thuế; xuất 支払明細 |
| Mọi domain | Xác thực & Multi-tenant | Mọi bản ghi thuộc một cặp *Account–User*; middleware `app` scope dữ liệu theo tenant + session Cognito |
| Quản trị | Dữ liệu tham chiếu | Admin cập nhật bảng thuế 源泉徴収 và tỉ lệ bảo hiểm 協会けんぽ — reseed dữ liệu, không sửa code |
| Quản trị | Xóa tài khoản | Admin đánh dấu account cần xóa → kích hoạt workflow Lambda purge toàn bộ dữ liệu |

---

## Layer kiến trúc (theo knowledge graph)

| Layer | Thư mục chính | Ghi chú |
|---|---|---|
| `Infrastructure` | `.docker/`, `.github/workflows/`, `lambda/`, `config/` | Docker, CI/CD, serverless |
| `Data Layer` | `app/Models/`, `database/migrations/`, `database/data/` | Eloquent model, migration, CSV tham chiếu |
| `Application Layer` | `app/Services/`, `app/Usecases/` | Business logic: tính giờ, lương, thuế |
| `Presentation Layer` | `app/Http/Controllers/`, `app/Http/Requests/`, `app/Mail/` | Controller (gộp Request+Usecase), email |
| `View Layer` | `resources/views/` | Blade template (3 panel: front/app/admin) |
| `Frontend Assets` | `resources/js/`, `resources/css/` | Laravel Mix |
| `Test Layer` | `tests/` | PHPUnit |
| `Tooling & Documentation` | `README`, scripts | — |
