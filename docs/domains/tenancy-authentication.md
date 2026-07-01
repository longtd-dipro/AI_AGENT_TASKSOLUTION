# Multi-tenant & Xác thực (Cognito)

> Mô hình sở hữu dữ liệu (Account → User) và cách rakucho ủy quyền toàn bộ danh tính cho **AWS Cognito** thay vì lưu mật khẩu local.

## Tóm tắt

- **Multi-tenant:** `Account` = một doanh nghiệp (業者) đã đăng ký dịch vụ; mọi dữ liệu HR đều scope theo account.
- **Danh tính:** `User` (fan-in 26) là model danh tính lõi — soft-delete, lưu thuộc tính Cognito (`sub`, `username`), có trường `role`.
- **Xác thực:** `AwsCognitoService` (được 9 file phụ thuộc) bọc AWS SDK để tạo user, đặt mật khẩu, bật/tắt tài khoản, tra cứu thuộc tính — tất cả keyed theo Cognito `sub` (UUID).
- **Phân quyền:** `AuthServiceProvider` đăng ký Gate/Policy map session Cognito → quyền theo vai trò (vd. chỉ `admin` mới vào cài đặt lương).

---

## Mô hình dữ liệu multi-tenant

```mermaid
flowchart TB
  ACC["Account (業者)<br/>= một doanh nghiệp<br/>soft-delete"]
  USR["User<br/>role: admin/manager/employee<br/>cognito sub + username<br/>soft-delete"]
  BASE["Model.php (base)<br/>Hashids + global scopes"]
  KINTAI["Kintai (勤怠)"]
  CHINGIN["Chingin (賃金)"]
  MEIBO["Meibo (名簿)"]

  ACC -->|has many| USR
  BASE -.kế thừa.-> ACC
  BASE -.kế thừa.-> USR
  USR --> KINTAI
  USR --> CHINGIN
  USR --> MEIBO
  ACC --> KINTAI
  ACC --> CHINGIN
  ACC --> MEIBO
```

Mọi bản ghi sổ pháp định (勤怠 / 賃金 / 名簿) đều thuộc một cặp **account–user**. Đây là gốc rễ ràng buộc cô lập dữ liệu giữa các tenant.

!!! note "Ghi chú nghiệp vụ (Nhật)"
    Trait `SoftDeletes` thêm cột `deleted_at` — bản ghi không bao giờ bị xóa thật, chỉ biến mất khỏi query nhưng có thể phục hồi. Điều này **bắt buộc để tuân thủ luật lao động Nhật**, nơi audit trail phải được bảo toàn.

---

## Luồng đăng nhập qua Cognito

```mermaid
sequenceDiagram
  participant U as Người dùng
  participant F as AuthController (front)
  participant C as AwsCognitoService
  participant COG as AWS Cognito
  participant DB as MySQL (User)

  U->>F: email + mật khẩu
  F->>C: authenticate()
  C->>COG: InitiateAuth (User Pool)
  COG-->>C: token + cognito sub
  C->>DB: tìm User theo sub
  DB-->>C: User (role, account_id)
  C-->>F: session hợp lệ
  F-->>U: vào app.php (đã scope theo account)
```

rakucho **không có cột password local** — mọi quản lý danh tính (tạo user, đổi mật khẩu, bật/tắt) đều đi qua `AwsCognitoService`. Khi sửa bất kỳ luồng liên quan auth, đây là điểm tích hợp trọng yếu (9 file phụ thuộc).

---

## Phân quyền theo vai trò (RBAC)

`AuthServiceProvider` đăng ký Gate/Policy ánh xạ session Cognito đã xác thực sang quyền theo `role`:

- `admin` — toàn quyền quản trị, cấu hình lương/thuế
- `manager` — quản lý thành viên trong account
- `employee` — thao tác chấm công, xem sổ của bản thân

---

## File then chốt

| File | Vai trò |
|---|---|
| `laravel/app/Models/Account.php` | Model doanh nghiệp (業者), soft-delete, scope admin-visibility/trạng thái |
| `laravel/app/Models/User.php` | Model danh tính lõi (fan-in 26): soft-delete, thuộc tính Cognito, role helper |
| `laravel/app/Models/Model.php` | Base model chung (Hashids, global scope) cho toàn bộ model |
| `laravel/app/Models/AuthProviders.php` | Ghi liên kết provider ngoài (Cognito) với user |
| `laravel/app/Models/BackOfficeUser.php` | User panel admin (role, hash password) |
| `laravel/app/Services/AwsCognitoService.php` | Bọc AWS Cognito User Pools API (tạo/đổi mật khẩu/bật-tắt/tra cứu) |
| `laravel/app/Services/AccountService.php` | Business logic mức account (tính trạng thái, ...) |
| `laravel/app/Providers/AuthServiceProvider.php` | Đăng ký Gate/Policy RBAC |
| `laravel/app/Http/Controllers/Front/AuthController.php` | Đăng nhập email/mật khẩu qua Cognito |
| `laravel/app/Http/Controllers/App/Common/ProfileController.php` | Cập nhật hồ sơ + đổi mật khẩu (tích hợp Cognito) |
| `laravel/app/Http/Controllers/App/Common/MemberController.php` | Quản lý thành viên trong account |
| `laravel/app/Console/Commands/BackfillSanchoUserCognitoIdentity.php` | Backfill `username`/`sub` Cognito cho user cũ |

!!! danger "Blast radius — kiểm tra trước khi sửa"
    `User.php` (fan-in 26) và `AwsCognitoService.php` (fan-in 9) có rất nhiều consumer. **Bắt buộc** chạy blast-radius trước khi đổi interface:
    ```bash
    node knowledge/semantic-query.mjs --dependents "laravel/app/Models/User.php" --repo rakucho
    node knowledge/semantic-query.mjs --dependents "laravel/app/Services/AwsCognitoService.php" --repo rakucho
    ```
    Đồng thời mọi thay đổi query phải **giữ scope theo tenant** — rò rỉ dữ liệu sang account khác là lỗi nghiêm trọng.
