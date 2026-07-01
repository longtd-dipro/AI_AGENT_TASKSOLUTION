---
name: task-decomposition
description: Methodology phân rã SPEC.md thành task files atomic cho Laravel (rakucho / shacho-no-komon) — INVEST criteria, dependency detection, estimation heuristics cho PHP/Laravel/Eloquent. Dùng khi techlead-agent cần quyết định cắt task ở đâu và estimate bao nhiêu giờ.
metadata:
  tags: task-decomposition, agile, story-splitting, estimation, laravel
---

# Task Decomposition — TaskSolution (Laravel)

> Áp dụng cho: `techlead-agent` khi phân rã SPEC.md → task files

---

## Khi nào dùng skill này

- Quyết định cắt 1 feature thành bao nhiêu tasks
- Detect dependency ẩn giữa các tasks
- Estimate giờ cho từng task Laravel/Eloquent
- Quyết định tasks nào có thể làm song song vs phải tuần tự

---

## 1. INVEST Criteria — kiểm tra mỗi task trước khi tạo

| Tiêu chí | Câu hỏi kiểm tra | Fail → hành động |
|---|---|---|
| **I**ndependent | Task này có thể implement mà không cần task khác chưa xong? | Split hoặc reorder |
| **N**egotiable | Scope có thể điều chỉnh nếu phát sinh vấn đề? | Ghi "Không được làm" rõ ràng |
| **V**aluable | Task này deliver giá trị gì (dù nhỏ)? | Merge vào task khác nếu không có giá trị độc lập |
| **E**stimable | Có thể ước lượng giờ trong khoảng ±50%? | Break nhỏ hơn nếu không estimate được |
| **S**mall | ≤ 8h thực hiện? | Split thành 2+ tasks nếu > 8h |
| **T**estable | Có thể viết unit/feature test verify behavior? | Thiếu test = task chưa đủ spec |

---

## 2. Nhóm task theo layer Laravel

Khi feature chạm nhiều layer, gợi ý thứ tự implement:

```
1. Database   — database/migrations/ (+ Model app/Models/)
   └─ Tạo/sửa bảng, tạo migration mới bằng `php artisan make:migration`
   └─ KHÔNG viết business logic ở bước này

2. Service / Usecase — app/Services/, app/Usecases/
   └─ Business logic + unit test
   └─ (rakucho tách rõ Usecases/ cho luồng nghiệp vụ, Services/ cho tích hợp/tính toán)

3. Controller + Request — app/Http/Controllers/, app/Http/Requests/
   └─ Handler mỏng gọi Service/Usecase, validate qua FormRequest, trả response/redirect

4. View / Frontend — resources/views/ (Blade), resources/js|css/
   └─ Màn hình + asset (Laravel Mix ở rakucho / Vite ở shacho-no-komon)
```

**Rule:** Service/Usecase chỉ bắt đầu khi Model/migration đã tồn tại. View chỉ bắt đầu khi Controller đã có shape dữ liệu rõ ràng (ghi trong task, không để Frontend tự đoán).

---

## 3. Dấu hiệu task cần split

```
❌ Cần split khi:
- Estimate > 8h
- Task chạm > 3 file lớn không liên quan (migration + model + service + controller + view cùng lúc)
- Task vừa tạo migration vừa viết business logic (luôn tách DB và Service)
- "Implement module X" không có file path cụ thể → chưa đủ spec

✅ Không cần split khi:
- Controller + FormRequest validate cùng 1 endpoint (cohesive, < 4h)
- Migration + Model của cùng 1 bảng (atomic DB change)
- Blade view + partial của cùng màn hình đó
```

---

## 4. Dependency Detection — pattern ẩn thường gặp

### Pattern 1: Shared Eloquent model
```
task-1 tạo model/bảng Foo (migration)  →  task-2 dùng Foo trong Service
→ task-2 depends on task-1, không song song được
```

### Pattern 2: Shared service/usecase method
```
task-2 export method FooUsecase::create() trong app/Usecases/  →  task-3 (controller) gọi method đó
→ task-3 chỉ bắt đầu sau khi interface (tên method, tham số, return type) đã chốt
```

### Pattern 3: Shared response/view data shape
```
task-3 định nghĩa dữ liệu controller đẩy sang Blade (compact([...]))
→ task-4 (View) render dữ liệu này — phải ghi rõ tên biến/kiểu vào task-4
```

### Pattern 4: Shared model đang có nhiều dependents
```
Sửa cột/relation của model dùng chung (vd. Account, User trong rakucho)
→ Chạy `--dependents` — nếu nhiều file phụ thuộc → SEQUENTIAL + ghi Non-Regression đầy đủ
```

---

## 5. Estimation Heuristics — Laravel

> Baseline. Tăng 50% nếu: chạm nhiều bảng liên quan, cần multi-tenant/Cognito, hoặc có edge case xuất PDF/CSV.

| Loại task | Estimate |
|---|---|
| Migration (thêm cột/index) | 1h |
| Migration (tạo bảng mới) + Model | 2h |
| Service/Usecase đơn giản (CRUD) | 2h |
| Service/Usecase có business logic phức tạp (tính lương, tổng hợp 勤怠) | 3–5h |
| Controller + FormRequest (1 resource, có validate) | 2–3h |
| Controller CRUD resource đầy đủ | 4h |
| Middleware / Policy / Gate mới | 2–3h |
| Blade màn hình list + filter | 4–5h |
| Blade form create/edit | 3–4h |
| Export PDF (DomPDF) / CSV mới | 3–4h |
| Batch/Lambda job (rakucho lambda/) | 3–5h |
| Unit/Feature test viết song song với code | 1–2h |
| Test retro (code đã có sẵn) | 2–3h |

---

## 6. Checklist trước khi finalize task list

- [ ] Mỗi task ≤ 8h?
- [ ] Mỗi task ghi rõ repo đích + file path cụ thể (không phải "implement module X")?
- [ ] Migration tách khỏi Service/Controller nếu cả hai đều đáng kể?
- [ ] Dependency giữa các task được ghi rõ trong task file?
- [ ] Mọi task code mới đều có section Unit/Feature Tests?
- [ ] Non-Regression table đã điền từ kết quả `--dependents`?

---

## Anti-Patterns

- ❌ Task "Implement toàn bộ module 勤怠" — quá rộng, phải break down
- ❌ Task Service tạo migration trong lúc viết business logic — 2 việc khác nhau
- ❌ Estimate "1–2 ngày" — phải quy về giờ cụ thể
- ❌ View task không ghi rõ dữ liệu controller đẩy sang — dẫn đến làm lại
- ❌ Bỏ qua Non-Regression table — dễ gây regression ở model/service dùng chung
