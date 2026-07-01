---
name: laravel-stack-conventions
description: Quy ước code cho stack thật của TaskSolution — Laravel 9.x, PHP 8.0, MySQL/Eloquent, AWS Cognito, DomPDF. Có pattern riêng của rakucho (Controller+Request+Usecase gộp 1 file). Dùng khi dev-agent implement task.
metadata:
  tags: laravel, php, eloquent, mysql, cognito, rakucho, shacho-no-komon
---

# Laravel Stack Conventions — TaskSolution

> Áp dụng cho: `dev-agent` khi implement task. Quy ước theo stack THẬT (Laravel 9.x + PHP 8.0 + MySQL + Eloquent) — không phải Symfony/Doctrine.
> Luôn xác định repo (`rakucho` hoặc `shacho-no-komon`) trước — 2 repo có khác biệt convention.

---

## Khi nào dùng skill này

- Trước khi tạo/sửa file trong `database/migrations/`, `app/Models/`, `app/Services/`, `app/Usecases/`, `app/Http/`, `resources/views/`
- Khi không chắc pattern hiện có cho một loại thay đổi (migration, controller, service, view)

---

## 0. Pattern kiến trúc riêng của rakucho — Controller + Request + Usecase gộp 1 file

rakucho **không** tách Controller/Request/Usecase ra nhiều file như Laravel mặc định. Nhiều endpoint gộp cả 3 class vào **cùng 1 file**, kế thừa base class ở namespace global (`\Controller`, `\Request`, `\Usecase`). `Usecase` là **invokable** — controller chỉ gọi `return $usecase($request);`.

```php
class FooController extends \Controller
{
    public function index(FooRequest $request, FooUsecase $usecase)
    {
        return $usecase($request);   // controller mỏng tuyệt đối
    }
}

class FooRequest extends \Request
{
    public function rules() { return [ /* validate */ ]; }
    public function attributes() { return [ /* nhãn tiếng Nhật */ ]; }
}

class FooUsecase extends \Usecase
{
    protected function process(\Request $request) { /* business logic, trả data/response */ }
}
```

→ Khi thêm endpoint mới cho rakucho: **theo đúng pattern gộp file này**, không tự tách ra kiểu Laravel chuẩn. Trước khi tạo, đọc 1 controller cùng nhóm bằng `semantic-query.mjs "<feature>" --repo rakucho --layer "Presentation Layer"` để copy đúng skeleton.

> `shacho-no-komon` dùng cấu trúc Laravel gần chuẩn hơn — kiểm tra pattern hiện có của repo đó trước khi áp dụng, không bê nguyên convention rakucho sang.

---

## 1. Database — MySQL + Eloquent

- Đổi schema → tạo migration mới `php artisan make:migration <mo_ta>`, KHÔNG sửa migration đã chạy/đã merge.
- Không tự đổi kiểu cột đã có dữ liệu production mà không hỏi user (rủi ro mất dữ liệu).
- Soft delete: nếu model dùng `SoftDeletes` (có `deleted_at`), dùng đúng pattern đó thay vì hard delete — kiểm tra bằng `semantic-query.mjs "<Model>" --repo <repo> --layer "Data Layer"` trước khi viết logic xóa.
- Multi-tenant (rakucho): dữ liệu cô lập theo account/tenant + AWS Cognito. Query luôn scope theo tenant hiện tại — không trả dữ liệu tenant khác.
- Transaction: thao tác ghi nhiều bảng liên quan phải bọc trong `DB::transaction(...)`.
- Tránh N+1: dùng eager loading `with()`/`load()` thay vì query lặp trong vòng lặp.

## 2. Routes & Controllers — `routes/`, `app/Http/Controllers/`

- REST-style, resource theo danh từ; validate qua FormRequest (hoặc `\Request` bundled ở rakucho) trước khi chạm DB.
- Business logic KHÔNG viết trong controller — đẩy xuống `app/Usecases/` (rakucho) hoặc `app/Services/`.
- Trả status/redirect rõ ràng theo chuẩn (422 validation, 401/403 auth, 404 not found, 409 conflict với API).
- Auth (rakucho): dùng AWS Cognito qua service hiện có (`AwsCognitoService` và tương tự), không tự viết cơ chế auth mới.

## 3. Business logic — `app/Services/`, `app/Usecases/`

- 1 service = 1 trách nhiệm rõ ràng. Tính toán nghiệp vụ (lương 賃金, tổng hợp 勤怠, thuế) nằm ở Service; điều phối 1 use-case đầu-cuối nằm ở Usecase (rakucho).
- External integration (AWS Cognito, SES, S3, Lambda trigger, DomPDF) luôn qua service/lớp riêng, không gọi thẳng SDK từ controller/view.
- Secrets (Cognito pool, AWS key, merchant...) lấy từ `.env`/config (`config('...')`) đã cấu hình — không hard-code, không thêm secret vào `.env.example`/commit.

## 4. Views & Frontend — `resources/`

- Blade view mới đặt cạnh view cùng nhóm chức năng hiện có — dùng `semantic-query.mjs "<feature>" --repo <repo> --layer "View Layer"` để tìm đúng chỗ.
- Asset: rakucho dùng **Laravel Mix**, shacho-no-komon dùng **Vite** — build đúng công cụ của repo, không trộn.
- Không tự tạo pattern UI mới nếu đã có màn hình tương tự — ưu tiên tái sử dụng/mở rộng partial.

## 5. Export (PDF/CSV)

- PDF: DomPDF (`barryvdh/laravel-dompdf`) — theo template Blade export hiện có, không thêm lib PDF khác.
- Chú ý encoding tiếng Nhật + layout khi sinh 台帳 (ledger) PDF.

## 6. Testing hook (chi tiết xem skill `phpunit-testing-conventions` của QA)

- Task có yêu cầu Unit/Feature Tests → viết test cùng lúc với code, không để lại hết cho QA.
- Test dùng real DB (seeder + RefreshDatabase/transaction), external service thì fake/mock.

---

## Anti-Patterns

- ❌ Viết business logic trực tiếp trong controller thay vì Usecase/Service
- ❌ Tách Controller/Request/Usecase ra nhiều file khi cả nhóm rakucho đang gộp 1 file (phá vỡ convention repo)
- ❌ Query Eloquent trong vòng lặp (N+1) thay vì `with()`/`load()`
- ❌ Sửa migration đã chạy thay vì tạo migration mới
- ❌ Hard-code Cognito pool id / AWS key / DB password thay vì đọc từ config
- ❌ Gọi thẳng AWS SDK / DomPDF từ controller/view thay vì qua service
- ❌ Query bỏ scope tenant ở rakucho → rò rỉ dữ liệu multi-tenant
