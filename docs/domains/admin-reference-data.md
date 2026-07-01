# Quản trị & Dữ liệu tham chiếu

> Bảng điều khiển back-office (`admin.php`) cho đội vận hành: quản lý vòng đời account/user, xem activity log, và — quan trọng nhất — **duy trì các bảng thuế & bảo hiểm** mà toàn bộ tính lương phụ thuộc vào.

## Tóm tắt

- **Quản lý account/user:** `AccountController`, `UserController` — search, đăng ký, cập nhật, bật/tắt, soft-delete, khôi phục; tích hợp Cognito.
- **Xác thực admin:** `AdminAuthController` — login/logout + "super-logout", tách biệt với auth tenant.
- **Dữ liệu tham chiếu (cốt lõi):** admin CRUD bảng thuế thu nhập 源泉徴収税額表 và các tỉ lệ bảo hiểm (y tế 協会けんぽ, hưu trí, thất nghiệp). Đây là nguồn dữ liệu cho toàn bộ tính lương ở [賃金台帳](wage-ledger.md).
- **Activity log:** `ActivityLogController` — tra cứu log thao tác.

---

## Cấu trúc bảng điều khiển admin

```mermaid
flowchart TB
  ADMINU["Quản trị viên"] --> AUTH["AdminAuthController<br/>login / logout / super-logout"]
  AUTH --> DASH["ManageController<br/>(dashboard)"]
  DASH --> ACC["AccountController<br/>vòng đời doanh nghiệp"]
  DASH --> USR["UserController<br/>quản lý user + Cognito"]
  DASH --> LOG["ActivityLogController<br/>nhật ký thao tác"]
  subgraph REF["Dữ liệu tham chiếu thuế & bảo hiểm"]
    IT["IncomeTaxController<br/>源泉徴収税額表"]
    HI["HealthInsuranceAssociationController<br/>協会けんぽ 47 tỉnh"]
    EI["EmploymentInsuranceController<br/>bảo hiểm thất nghiệp"]
    EP["EmployeePensionInsuranceController<br/>bảo hiểm hưu trí"]
  end
  DASH --> REF
  REF -->|cung cấp bảng tra| PAY["Tính lương 賃金台帳"]
```

---

## Vì sao dữ liệu tham chiếu tách khỏi code

```mermaid
flowchart LR
  ADMIN["Admin cập nhật bảng<br/>(khi chính phủ đổi tỉ lệ)"] --> TBL[("Bảng thuế/bảo hiểm<br/>trong MySQL")]
  CSV["CSV seed<br/>month_tax_*.csv, rates.csv"] -.reseed.-> TBL
  TBL --> API["InsuranceAndTaxFeeCalculationController"]
  API --> PAY["ChinginController<br/>(tính khấu trừ)"]
```

Khi luật thuế/tỉ lệ bảo hiểm Nhật thay đổi (thường theo năm Reiwa), đội vận hành chỉ cần **cập nhật bảng qua admin panel hoặc reseed CSV** — không phải sửa và deploy lại code ứng dụng. Đây là lý do các controller CRUD này quan trọng dù nghiệp vụ đơn giản.

!!! warning "Thay đổi ở đây ảnh hưởng toàn bộ tính lương"
    Mọi chỉnh sửa bảng thuế/bảo hiểm tác động trực tiếp tới số tiền khấu trừ của **mọi nhân viên, mọi tenant**. Kiểm chứng dữ liệu (năm áp dụng, tỉnh, bậc thu nhập) cực kỳ cẩn thận và test lại luồng tính lương sau khi đổi.

---

## File then chốt

| File | Vai trò |
|---|---|
| `laravel/app/Http/Controllers/Admin/AdminAuthController.php` | Xác thực admin: login/logout/super-logout |
| `laravel/app/Http/Controllers/Admin/ManageController.php` | Dashboard quản trị |
| `laravel/app/Http/Controllers/Admin/AccountController.php` | Vòng đời account: search/đăng ký/cập nhật/bật-tắt/soft-delete/khôi phục |
| `laravel/app/Http/Controllers/Admin/UserController.php` | Quản lý user: CRUD + Cognito identity/password |
| `laravel/app/Http/Controllers/Admin/ActivityLogController.php` | Tra cứu activity log |
| `laravel/app/Http/Controllers/Admin/IncomeTaxController.php` | CRUD bảng thuế 源泉徴収税額表 |
| `laravel/app/Http/Controllers/Admin/HealthInsuranceAssociationController.php` | CRUD tỉ lệ bảo hiểm y tế 協会けんぽ (theo tỉnh) |
| `laravel/app/Http/Controllers/Admin/EmploymentInsuranceController.php` | CRUD tỉ lệ bảo hiểm thất nghiệp |
| `laravel/app/Http/Controllers/Admin/EmployeePensionInsuranceController.php` | CRUD mức bảo hiểm hưu trí |
| `laravel/app/Http/Requests/Admin/StoreIncomeTaxRequest.php` | Validate tạo dòng bảng thuế |
| `laravel/app/Http/Requests/Admin/HealthInsuranceAssociationFormRequest.php` | Validate tỉ lệ bảo hiểm y tế |
| `laravel/routes/admin.php` | Định nghĩa route panel admin |

!!! tip "Truy vấn graph"
    ```bash
    node knowledge/semantic-query.mjs "insurance" --repo rakucho --layer "Presentation Layer"
    node knowledge/semantic-query.mjs "income tax" --repo rakucho --limit 15
    ```
