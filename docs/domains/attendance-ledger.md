# 勤怠台帳 — Sổ chấm công

> Sổ pháp định phức tạp nhất trong 3 sổ. Ghi nhận giờ vào/ra của từng nhân viên theo ngày, chạy qua engine tính giờ làm theo luật lao động Nhật, rồi xuất **出勤簿** (sổ chấm công chính thức) dạng PDF/CSV.

## Tóm tắt

- **Bản ghi lõi:** `Kintai` (fan-in 10) — một dòng / nhân viên / ngày.
- **Mẫu ca:** `KintaiPattern` — mẫu lịch làm tái sử dụng (giờ bắt đầu/kết thúc, tối đa 3 kỳ nghỉ).
- **Đơn sửa giờ:** `KintaiShinsei` (申請) — đi qua workflow phê duyệt/từ chối.
- **Engine tính:** `WorkingHourService` (lõi) + `WorkingSummaryService` (tổng hợp tháng) + `DateService` (số học ngày, fan-in 12).
- **Quy tắc làm tròn (丸め):** cấu hình theo từng công ty và theo kỳ (`KintaiRoundingPeriod`, `RoundingRuleResolver`).

---

## Cấu trúc dữ liệu & luồng tính giờ

```mermaid
flowchart TB
  subgraph model["Model dữ liệu"]
    K["Kintai (勤怠)<br/>1 dòng/nhân viên/ngày"]
    KP["KintaiPattern<br/>mẫu ca + 3 kỳ nghỉ"]
    KS["KintaiShinsei (申請)<br/>đơn sửa giờ"]
    KR["KintaiRoundingPeriod<br/>kỳ làm tròn 丸め"]
  end
  KP --> K
  KS -.phê duyệt.-> K
  KR --> RR["RoundingRuleResolver<br/>chọn quy tắc 丸め theo ngày"]

  K --> WH["WorkingHourService<br/>所定時間 · 時間外 · 深夜 · nghỉ"]
  KP --> WH
  RR --> WH
  DS["DateService<br/>ranh giới tháng tài khóa, tuần"] --> WH
  WH --> WS["WorkingSummaryService<br/>tổng hợp theo tháng"]
  WS --> SYUK["SyukkinboController<br/>出勤簿: list/edit/show/preview/PDF/CSV"]
  WS --> K2C["KintaiToChinginController<br/>→ chuyển sang 賃金"]
```

---

## Luồng chấm công & phê duyệt sửa giờ

```mermaid
sequenceDiagram
  participant E as Nhân viên
  participant KC as KintaiController
  participant K as Kintai (DB)
  participant M as Manager
  E->>KC: clock-in / clock-out
  KC->>K: ghi giờ vào/ra (theo pattern)
  E->>KC: gửi đơn sửa giờ (KintaiShinsei 申請)
  KC->>M: chờ phê duyệt
  alt Được duyệt
    M->>KC: approve
    KC->>K: cập nhật giờ theo đơn
  else Bị từ chối
    M->>KC: reject
    KC-->>E: thông báo lý do
  end
```

!!! note "Ghi chú nghiệp vụ (Nhật)"
    Luật lao động Nhật phân biệt **法定労働時間** (giờ luật định: 8h/ngày, 40h/tuần) với **所定労働時間** (giờ hợp đồng do chủ sử dụng đặt). Tăng ca vượt giới hạn luật định cần theo dõi riêng theo **三六協定 (36-agreement)** — vì vậy engine tính giờ theo dõi nhiều loại tăng ca khác nhau.

---

## Quy tắc làm tròn (丸め)

Giờ chấm công được làm tròn theo cấu hình từng công ty. `RoundingRuleResolver` quyết định quy tắc nào áp dụng cho account vào một ngày cụ thể bằng cách tra `KintaiRoundingPeriod` (mỗi kỳ có hiệu lực trong một khoảng thời gian, có kiểm tra chồng lấn khi tạo/sửa).

---

## File then chốt

| File | Vai trò |
|---|---|
| `laravel/app/Models/Kintai.php` | Bản ghi 勤怠 lõi (fan-in 10): relation account/user/pattern, scope, finder theo ngày |
| `laravel/app/Models/KintaiPattern.php` | Mẫu ca làm (giờ bắt đầu/kết thúc, tối đa 3 kỳ nghỉ) |
| `laravel/app/Models/KintaiShinsei.php` | Đơn sửa giờ (申請): vòng đời duyệt/từ chối |
| `laravel/app/Models/KintaiRoundingPeriod.php` | Kỳ làm tròn 丸め (có business logic hiệu lực theo ngày) |
| `laravel/app/Models/KintaiSetting.php` | Cài đặt kintai theo account |
| `laravel/app/Http/Controllers/App/Sancho/KintaiController.php` | Controller lõi: clock-in/out, timecard, schedule, đơn sửa (gộp 14 Request) |
| `laravel/app/Http/Controllers/App/Sancho/SyukkinboController.php` | 出勤簿: list/edit/show/preview + tải PDF/CSV |
| `laravel/app/Http/Controllers/Api/KintaiToChinginController.php` | API tổng hợp 勤怠 → chuyển sang bản ghi 賃金 |
| `laravel/app/Services/WorkingHourService.php` | Engine tính 所定時間, tăng ca, đêm khuya, làm tròn |
| `laravel/app/Services/WorkingSummaryService.php` | Tổng hợp giờ làm theo tháng cho payroll |
| `laravel/app/Services/DateService.php` | Tiện ích ngày (fan-in 12): năm-tháng, khoảng, Carbon |
| `laravel/app/Services/RoundingRuleResolver.php` | Chọn quy tắc làm tròn theo account & ngày |
| `laravel/app/Services/KintaiMarumeFormatterService.php` | Format cấu hình 丸め sang dạng người đọc |

!!! danger "Blast radius"
    `Kintai.php` (fan-in 10) và `DateService.php` (fan-in 12) là phụ thuộc chung của cả 勤怠 và 賃金.
    ```bash
    node knowledge/semantic-query.mjs --dependents "laravel/app/Services/DateService.php" --repo rakucho
    node knowledge/semantic-query.mjs "attendance" --repo rakucho --layer "Application Layer"
    ```
