# 賃金台帳 — Sổ lương

> Sổ pháp định thứ hai. Mỗi dòng ghi lương một nhân viên trong một tháng: lương cơ bản, phụ cấp, từng loại khấu trừ (bảo hiểm y tế, hưu trí, bảo hiểm thất nghiệp, thuế thu nhập, thuế cư trú) và lương thực nhận.

## Tóm tắt

- **Bản ghi lõi:** `Chingin` (fan-in 6) — một dòng 賃金台帳.
- **Controller lớn nhất codebase:** `ChinginController` (fan-out 64) — gộp HTTP controller với toàn bộ logic tính lương phức tạp.
- **Thuế nguồn:** `WithholdingTaxService` cài đặt quy tắc 源泉徴収 (khấu trừ thuế thu nhập) tra theo bảng chính phủ ban hành, dựa trên lương tháng và số người phụ thuộc.
- **Dữ liệu tham chiếu:** bảng thuế CSV (Reiwa 7/8) + tỉ lệ bảo hiểm 47 tỉnh, seed vào DB — cập nhật thuế chỉ cần reseed CSV, không sửa code.

---

## Luồng lắp ráp một dòng bảng lương

```mermaid
flowchart TB
  WS["WorkingSummary<br/>(giờ làm + tăng ca của tháng)"] --> CC["ChinginController<br/>(fan-out 64)"]
  BASE["Lương cơ bản + phụ cấp<br/>(hồ sơ nhân viên)"] --> CC
  CC --> TAX["WithholdingTaxService<br/>源泉徴収 (thuế thu nhập)"]
  CC --> INS["API bảo hiểm<br/>(y tế/hưu trí/thất nghiệp)"]
  TAXDATA["WithholdingTaxData<br/>bảng thuế Reiwa 7/8"] --> TAX
  RATES["Tỉ lệ bảo hiểm 47 tỉnh<br/>(協会けんぽ)"] --> INS
  TAX --> ROW["Chingin (dòng 賃金台帳)<br/>lương gộp − khấu trừ = thực nhận"]
  INS --> ROW
  ROW --> OUT["Xuất 賃金台帳<br/>PDF / CSV"]
```

`ChinginController` đọc `WorkingSummary` để lấy số giờ tăng ca, gọi API bảo hiểm/thuế để tính các khoản khấu trừ, lắp ráp bản ghi sổ lương, và có thể xuất toàn bộ sổ ra PDF hoặc CSV.

---

## Tính thuế & bảo hiểm (dữ liệu tham chiếu)

```mermaid
flowchart LR
  subgraph seed["Seed lúc khởi tạo DB"]
    C7["month_tax_7.csv<br/>244 bậc thu nhập (Reiwa 7 / 2025)"]
    C8["month_tax_8.csv<br/>bậc thu nhập (Reiwa 8 / 2026)"]
    HI["health_insurance_...rates.csv<br/>47 tỉnh (協会けんぽ)"]
  end
  C7 --> ITAX["InsuranceSeeder / income_taxes"]
  C8 --> ITAX
  HI --> ITAX
  ITAX --> API["InsuranceAndTaxFeeCalculationController<br/>(API tính khấu trừ /nhân viên)"]
  API --> FE["Frontend: preview khấu trừ theo nhân viên"]
```

!!! note "Ghi chú nghiệp vụ (Nhật)"
    Bảo hiểm xã hội Nhật được **đồng chi trả**: nhân viên và chủ sử dụng mỗi bên trả khoảng một nửa. Tỉ lệ **bảo hiểm y tế theo tỉnh** (協会けんぽ khác nhau theo vùng), còn **bảo hiểm hưu trí đồng nhất toàn quốc**. Cả hai tính theo **標準報酬月額** (thù lao tháng chuẩn hóa), không phải lương thô. Kiến trúc reference-data này giúp cập nhật thuế/tỉ lệ chỉ bằng reseed CSV, không đụng code ứng dụng.

---

## File then chốt

| File | Vai trò |
|---|---|
| `laravel/app/Models/Chingin.php` | Model 賃金台帳 lõi (fan-in 6): khởi tạo cột lương phức tạp, tính tổng |
| `laravel/app/Http/Controllers/App/Sancho/ChinginController.php` | Controller lương lớn nhất (fan-out 64): validate + usecase + xuất PDF/CSV |
| `laravel/app/Services/WithholdingTaxService.php` | Tính thuế 源泉徴収 cho tháng/ngày/thưởng theo bậc chính thức |
| `laravel/app/Services/WithholdingTaxData.php` | Data-access tĩnh cho bảng thuế tham chiếu |
| `laravel/app/Http/Controllers/Api/InsuranceAndTaxFeeCalculationController.php` | API tính bảo hiểm (y tế/điều dưỡng/hưu trí/thất nghiệp) + thuế |
| `laravel/database/data/month_tax_7.csv` | Bảng khấu trừ thuế Reiwa 7 (2025), 244 bậc từ 88.000 yên/tháng |
| `laravel/database/data/month_tax_8.csv` | Bảng khấu trừ thuế Reiwa 8 (2026) |
| `laravel/database/data/health_insurance_association_premium_rates.csv` | Tỉ lệ bảo hiểm y tế 協会けんぽ cho 47 tỉnh (phía nhân viên & chủ) |
| `laravel/database/seeders/InsuranceSeeder.php` | Seed 3 bảng bảo hiểm từ CSV + dữ liệu inline |
| `laravel/app/Models/HealthInsuranceAssociationPremiumRate.php` | Model tỉ lệ bảo hiểm y tế (belongs-to tỉnh) |
| `laravel/app/Models/EmploymentInsurancePremiumRate.php` | Model tỉ lệ bảo hiểm thất nghiệp |
| `laravel/app/Models/EmployeePensionInsurancePremiumAmount.php` | Model mức bảo hiểm hưu trí |

!!! danger "Blast radius & rủi ro tiền/dữ liệu pháp định"
    `ChinginController` (fan-out 64) chạm rất nhiều thành phần; bug ở đây ảnh hưởng **tiền lương thực trả**. Ưu tiên test kỹ `WithholdingTaxService`, `WorkingSummaryService` (xem quy ước test tại `.claude/skills/phpunit-testing-conventions/SKILL.md`).
    ```bash
    node knowledge/semantic-query.mjs "chingin" --repo rakucho --layer "Application Layer"
    node knowledge/semantic-query.mjs --imports "laravel/app/Http/Controllers/App/Sancho/ChinginController.php" --repo rakucho
    ```
