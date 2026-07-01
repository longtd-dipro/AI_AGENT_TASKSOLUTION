---
name: business-analyst
description: Methodology thu thập yêu cầu và viết SPEC.md cho TaskSolution (rakucho / shacho-no-komon) — kỹ thuật discovery, cách viết Acceptance Criteria rõ ràng, phân biệt business rule vs UI rule, phát hiện ambiguity. Dùng khi ba-agent nhận yêu cầu tính năng mới.
metadata:
  tags: business-analyst, discovery, requirements, spec-writing, laravel, rakucho, shacho-no-komon
---

# Business Analyst — TaskSolution

> Áp dụng cho: `ba-agent` khi phân tích yêu cầu và viết SPEC.md

---

## Khi nào dùng skill này

- Nhận một yêu cầu tính năng mới, còn mơ hồ, cần discovery trước khi viết SPEC.md
- Cần quyết định câu hỏi nào phải hỏi user, câu hỏi nào có thể tự suy ra từ codebase hiện có
- Viết Acceptance Criteria sao cho Techlead/Dev/QA hiểu giống nhau, không cần đoán

---

## 1. Trình tự Discovery

```
1. Xác định repo (rakucho / shacho-no-komon) — feature thuộc hệ nào?

2. Query semantic memory (đã có trong ba-agent.md Bước 1)
   → hiểu domain/feature đã tồn tại, tránh đề xuất trùng lặp
   → rakucho là hệ 3 sổ HR pháp định (勤怠 attendance / 賃金 wage / 労働者名簿 roster),
     multi-tenant qua AWS Cognito — nhiều feature đã có sẵn ở dạng gần giống

3. Áp dụng checklist 10 câu hỏi (ba-agent.md Bước 2)
   → mỗi câu trả lời PHẢI cụ thể, không được để "TBD" hay giả định ngầm

4. Với mỗi câu trả lời mơ hồ → hỏi lại "5 Whys rút gọn":
   hỏi "tại sao cần như vậy?" tối đa 1-2 lần để lộ ra business rule thật
```

---

## 2. Phân biệt Business Rule vs UI Rule

Đây là lỗi phổ biến nhất khi viết SPEC — trộn lẫn 2 loại làm Dev không biết đâu là ràng buộc bắt buộc, đâu là gợi ý UI có thể đổi.

| Loại | Đặc điểm | Ví dụ | Viết ở đâu trong SPEC |
|---|---|---|---|
| **Business Rule** | Bất biến, đúng với mọi kênh (web/admin/batch), vi phạm = sai nghiệp vụ | "Bản ghi 勤怠 không được sửa sau khi kỳ lương đã chốt", "Mỗi user chỉ thuộc 1 tenant" | `## Acceptance Criteria` |
| **UI Rule** | Chỉ liên quan cách hiển thị/tương tác, có thể đổi mà không ảnh hưởng nghiệp vụ | "Nút Submit disable khi đang loading", "Field ngày dùng date-picker" | `## Screens` (mô tả màn hình), không phải AC |

Nếu không chắc → hỏi user: "Nếu đổi kênh (vd. từ màn user sang admin thao tác hộ), quy tắc này còn áp dụng không?" — còn áp dụng = business rule.

---

## 3. Viết Acceptance Criteria — định dạng Given-When-Then

```
❌ "User có thể xuất bảng lương" — quá chung, không test được
✅ Given: admin của tenant "A社" đã đăng nhập, kỳ lương 2026-06 đã có dữ liệu 勤怠 đầy đủ
   When: admin chọn kỳ 2026-06 và bấm "賃金台帳 PDF出力"
   Then: hệ thống sinh PDF DomPDF đúng layout, chỉ chứa nhân viên thuộc tenant A社,
         và ghi log thao tác xuất
```

Mỗi flow chính trong SPEC nên có ít nhất: 1 AC happy path + 1 AC cho mỗi edge case đã liệt kê ở Bước 2.

---

## 4. Phát hiện Ambiguity — dấu hiệu cần hỏi lại ngay

```
❌ Dấu hiệu SPEC chưa đủ rõ, PHẢI hỏi user trước khi viết tiếp:
- Danh từ số nhiều không rõ giới hạn ("một vài", "nhiều lần" — bao nhiêu?)
- Có 2+ actor có thể thực hiện cùng hành động nhưng chưa rõ ai có quyền
- Có nhắc đến trạng thái mới (status) nhưng chưa liệt kê đủ transition
- Có ràng buộc multi-tenant nhưng chưa rõ dữ liệu có bị cô lập theo tenant không
- Có nhắc external service (Cognito, SES, S3, Lambda, DomPDF) nhưng chưa rõ xử lý khi lỗi
- Rollback/undo chưa được mô tả cho hành động có thể gây mất dữ liệu (vd. physical delete)
```

Không tự chọn giá trị mặc định rồi viết vào SPEC như thể đã chốt — đánh dấu rõ trong `## Open Questions`, và KHÔNG coi SPEC là sẵn sàng cho Techlead cho đến khi mục này rỗng.

---

## 5. Out of Scope — tại sao quan trọng

`## Out of Scope` ngăn Techlead/Dev tự ý mở rộng phạm vi. Với mỗi tính năng, liệt kê rõ ít nhất:
- Các luồng liên quan nhưng KHÔNG làm trong feature này
- Các kênh/repo KHÔNG áp dụng (vd. "chỉ áp dụng rakucho, không đụng shacho-no-komon")

---

## Anti-Patterns

- ❌ Viết AC dạng "hệ thống hoạt động đúng" — không kiểm chứng được
- ❌ Tự quyết định technical solution trong SPEC (vd. "dùng Redis cache", "thêm cột X") — việc của Techlead
- ❌ Bỏ qua câu hỏi vì "chắc user cũng nghĩ vậy" — luôn hỏi khi không chắc 100%
- ❌ Gộp feature của cả 2 repo vào 1 SPEC — mỗi SPEC là 1 feature-slug thuộc 1 repo
- ❌ Để `## Open Questions` còn mục chưa trả lời mà vẫn báo SPEC "sẵn sàng"
