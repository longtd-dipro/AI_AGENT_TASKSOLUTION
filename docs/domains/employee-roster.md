# 労働者名簿 — Sổ danh bạ lao động

> Sổ pháp định thứ ba. Lưu hồ sơ lao động đầy đủ theo luật: họ tên, địa chỉ, ngày sinh, ngày vào làm, vai trò, loại hình lao động. Cùng với sổ chấm công và sổ lương, đây là 3 sổ mà mọi chủ sử dụng lao động Nhật buộc phải duy trì.

## Tóm tắt

- **Model lõi:** `Meibo` — liên kết `Account`, `User`, và `Meisai` (chi tiết chi trả).
- **Controller lớn thứ hai:** `MeiboController` (fan-out 17) — quản lý toàn bộ vòng đời hồ sơ: onboarding, sửa hồ sơ, xuất PDF **名簿** và đơn **名簿申請書**, offboarding qua soft-delete.
- **Phiếu chi tiết lương:** `ShiharaiMeisaiController` xử lý 支払明細 (phiếu chi tiết chi trả) — hiển thị, tải PDF, gửi email kèm đính kèm.

---

## Vòng đời hồ sơ lao động

```mermaid
flowchart LR
  ON["Onboarding<br/>tạo hồ sơ nhân viên mới"] --> M["Meibo (名簿)<br/>họ tên · địa chỉ · ngày sinh<br/>ngày vào làm · loại hình LĐ"]
  M --> EDIT["Sửa hồ sơ<br/>(tab: cơ bản/việc làm/履歴)"]
  M --> PDF1["Xuất 労働者名簿 (PDF)"]
  M --> PDF2["Xuất 名簿申請書<br/>(đơn đăng ký)"]
  M --> OFF["Offboarding<br/>soft-delete (giữ audit)"]
  M -.quan hệ.-> ACC["Account"]
  M -.quan hệ.-> USR["User"]
  M -.quan hệ.-> MS["Meisai (支払明細)"]
```

---

## Phiếu chi tiết lương (支払明細)

```mermaid
sequenceDiagram
  participant A as Admin/Manager
  participant SC as ShiharaiMeisaiController
  participant CH as Chingin (賃金)
  participant PDF as DomPDF
  participant SES as AWS SES
  participant E as Nhân viên
  A->>SC: yêu cầu tạo 支払明細 kỳ X
  SC->>CH: đọc dữ liệu lương kỳ X
  SC->>PDF: render phiếu chi tiết
  SC->>SES: gửi email (ShiharaiMeisaiMail) + đính kèm PDF
  SES-->>E: nhận phiếu chi tiết lương
```

Hồ sơ trong `Meibo` (số người phụ thuộc, loại hình lao động...) cũng là đầu vào cho tính thuế/lương ở [賃金台帳](wage-ledger.md).

---

## File then chốt

| File | Vai trò |
|---|---|
| `laravel/app/Models/Meibo.php` | Model 名簿: relation Account/User/Meisai, scope tìm kiếm partial |
| `laravel/app/Http/Controllers/App/Sancho/MeiboController.php` | Controller roster lớn (fan-out 17): onboarding, sửa, PDF, offboarding |
| `laravel/app/Http/Controllers/Api/MeiboController.php` | API expose dữ liệu 名簿 + tính thành phần lương |
| `laravel/app/Http/Controllers/App/Sancho/ShiharaiMeisaiController.php` | 支払明細: hiển thị, tải PDF, gửi email |
| `laravel/app/Mail/ShiharaiMeisaiMail.php` | Mailable gửi phiếu 支払明細 kèm PDF cho nhân viên |
| `laravel/app/Services/MeiboShinseishoService.php` | Sinh 名簿申請書 (đơn đăng ký roster) bằng tổng hợp dữ liệu |
| `laravel/database/migrations/2022_04_01_000002_create_meibos_table.php` | Migration tạo bảng `meibos` |
| `laravel/database/factories/MeiboFactory.php` | Factory sinh dữ liệu test cho Meibo |
| `laravel/resources/views/app/3cho/meibo/index.blade.php` | Danh sách 労働者名簿 (sortable, phân trang) |
| `laravel/resources/views/app/3cho/meibo/edit.blade.php` | Form sửa hồ sơ đầy đủ (tab cơ bản/việc làm/履歴) |
| `laravel/resources/views/app/3cho/meibo/edit-profile.blade.php` | Tab tự sửa hồ sơ 労働者名簿 của chính user |

!!! tip "Truy vấn graph"
    ```bash
    node knowledge/semantic-query.mjs "meibo" --repo rakucho --limit 15
    node knowledge/semantic-query.mjs --dependents "laravel/app/Models/Meibo.php" --repo rakucho
    ```
