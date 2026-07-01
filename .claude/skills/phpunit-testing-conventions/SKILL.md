---
name: phpunit-testing-conventions
description: Quy ước viết test PHPUnit/Pest cho TaskSolution (Laravel) — mock/fake strategy, cấu trúc AAA, real DB + seeder, dataProvider, coverage theo layer, cách cover Acceptance Criteria. Dùng khi qa-agent viết/chạy test.
metadata:
  tags: phpunit, pest, testing, laravel, rakucho, shacho-no-komon
---

# PHPUnit Testing Conventions — TaskSolution

> Áp dụng cho: `qa-agent` khi viết/chạy test tự động (Unit/Feature). KHÔNG phải methodology test thủ công.
> Framework: PHPUnit 9.5. `shacho-no-komon` có thêm Pest — theo pattern test hiện có của repo.

---

## Khi nào dùng skill này

- Trước khi viết file `tests/Unit|Feature/*Test.php` mới
- Khi cần quyết định mock/fake gì, không mock gì
- Khi cần map Acceptance Criteria trong SPEC.md/task-N.md sang test case cụ thể

---

## 1. Cấu trúc test — AAA (Arrange-Act-Assert)

```php
namespace Tests\Unit\Services;

use Tests\TestCase;

class FooServiceTest extends TestCase
{
    public function test_trả_về_lỗi_khi_kỳ_lương_đã_chốt(): void
    {
        // Arrange: seed dữ liệu, chuẩn bị input, fake external service
        // Act: gọi method/endpoint đang test
        // Assert: kiểm tra output/side-effect — luôn có ít nhất 1 assertion
    }
}
```

Tên test mô tả **behavior** ("trả về 404 khi bản ghi không tồn tại"), không mô tả implementation ("gọi Model::find 1 lần"). Dùng `@dataProvider` cho các case cùng logic khác input (vd. bảng thuế 甲欄/乙欄 trong rakucho).

## 2. Mock / Fake Strategy

| Loại | Mock/Fake hay không | Lý do |
|---|---|---|
| Database (MySQL/Eloquent) | ❌ Không mock model | Dùng real test DB + seeder (`RefreshDatabase` hoặc transaction). Đây là chuẩn của repo. |
| AWS Cognito / SES / S3 / SDK | ✅ Mock/Fake | Không gọi AWS thật trong test — fake service class hoặc mock qua container |
| Mail | ✅ `Mail::fake()` | phpunit.xml đã set `MAIL_MAILER=array`; assert bằng `Mail::assertSent(...)` |
| Queue / Job | ✅ `Queue::fake()` | Assert job được dispatch, không chạy thật (config `QUEUE_CONNECTION=sync` khi cần chạy) |
| HTTP ra ngoài | ✅ `Http::fake()` | Không phụ thuộc mạng |
| Auth/tenant session | Stub | Giả lập user/tenant hợp lệ và không hợp lệ để test authorization + cô lập tenant |
| Service nội bộ cùng codebase | Tuỳ — thật nếu integration, mock nếu unit thuần | |

Xác định dependency cần fake bằng `node knowledge/semantic-query.mjs --imports "<file-cần-test>" --repo <repo>` — fake đúng những gì là external (AWS/HTTP/Mail), KHÔNG mock Eloquent.

> Seeder nặng (vd. IncomeTaxSeeder ~6000 dòng ở rakucho): seed một lần bằng cờ static trong `setUp` để test chạy nhanh, theo pattern có sẵn.

## 3. Map Acceptance Criteria → Test Case

Với mỗi AC (Given-When-Then) trong SPEC.md/task-N.md, viết tối thiểu 1 test:

```
AC: Given admin tenant A社, kỳ 2026-06 đủ dữ liệu 勤怠
    When bấm xuất 賃金台帳 PDF
    Then sinh PDF chỉ chứa nhân viên tenant A社, ghi log

→ public function test_xuất_pdf_chỉ_gồm_nhân_viên_đúng_tenant_và_ghi_log(): void
```

Với mỗi edge case trong SPEC → 1 test riêng, không gộp vào happy path. Đặc biệt test **cô lập multi-tenant** (không lộ dữ liệu tenant khác) cho mọi feature rakucho có phạm vi tenant.

## 4. Coverage — gợi ý theo layer

| Layer | Gợi ý coverage | Ưu tiên |
|---|---|---|
| `app/Services/`, `app/Usecases/` (business logic: lương, thuế, tổng hợp 勤怠) | Cao | Test kỹ nhất — bug ở đây ảnh hưởng tiền/dữ liệu pháp định |
| `app/Http/Controllers/` | Trung bình-cao (Feature test) | Test validate, quyền, status/redirect, cô lập tenant |
| `app/Models/` (scope, accessor, relation có logic) | Trung bình | Ưu tiên scope/method có điều kiện |
| Blade view thuần | Thấp | Chỉ khi có logic điều kiện phức tạp |

Ưu tiên file được `semantic-query.mjs` gắn `complexity: complex` trước.

## 5. Chạy test

```bash
php artisan test                          # chạy toàn bộ
php artisan test --filter FooServiceTest  # chạy 1 class
php artisan test --coverage               # kèm coverage (cần Xdebug/PCOV)
./vendor/bin/phpunit                      # tương đương
```

Chạy trong container nếu repo dùng Docker (`docker compose exec app php artisan test`) — kiểm tra `docker-compose.yml`/`Makefile` của repo.

---

## Anti-Patterns

- ❌ Mock Eloquent/PrismaClient thay vì dùng real test DB + seeder
- ❌ `markTestSkipped`/skip một test fail mà không ghi lý do + báo user
- ❌ Test tên mô tả implementation ("calls Model::find") thay vì behavior
- ❌ Gộp nhiều assertion không liên quan vào 1 test — khó biết chỗ nào fail
- ❌ Bỏ qua edge case đã liệt kê trong SPEC, chỉ test happy path
- ❌ Bỏ test cô lập tenant cho feature multi-tenant rakucho
- ❌ Gọi AWS/HTTP/Mail thật trong test thay vì fake
