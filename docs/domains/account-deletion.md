# Xóa tài khoản (Serverless Lambda)

> Xóa vật lý (physical delete) toàn bộ dữ liệu của một account được xử lý bởi **AWS Lambda + Step Functions**, không phải trong app Laravel — vì đây là tác vụ chạy dài, bất đồng bộ, purge dữ liệu qua nhiều bảng.

## Tóm tắt

- **Handler:** `lambda/08_feature_release/account_physical_delete/index.mjs` điều phối một state machine 3 giai đoạn.
- **State machine:** định nghĩa trong `state-machine.asl.json` (Amazon States Language).
- **Vì sao tách khỏi Laravel:** offload thao tác hủy diệt khỏi vòng đời HTTP request, cho một quy trình xóa **đáng tin cậy và có audit**.

---

## Quy trình xóa 3 giai đoạn (Step Functions)

```mermaid
flowchart TB
  TRIGGER["Admin đánh dấu account<br/>cần xóa"] --> SM["Step Functions<br/>(state-machine.asl.json)"]
  SM --> S1["Giai đoạn 1 · Orchestrate<br/>đánh dấu account = pending-delete (MySQL)"]
  S1 --> S2["Giai đoạn 2 · Process<br/>duyệt PURGE_MANIFEST<br/>xóa từng bảng theo kế hoạch"]
  S2 --> S3["Giai đoạn 3 · Finalize<br/>xóa Cognito user pool entries<br/>+ gửi email admin (SES)"]
  S3 --> DONE["Hoàn tất — dữ liệu đã purge"]
```

- **Giai đoạn 1:** đánh dấu account là *pending-delete* trong MySQL.
- **Giai đoạn 2:** lặp qua `PURGE_MANIFEST` — kế hoạch xóa theo từng bảng.
- **Giai đoạn 3:** gỡ các entry user pool trên Cognito và gửi email thông báo cho admin qua SES.

!!! note "Ghi chú nghiệp vụ (Nhật / AWS)"
    AWS Step Functions dùng **Amazon States Language (ASL)** định nghĩa workflow dưới dạng state machine JSON. Mỗi state có thể là *Task* (gọi Lambda), *Choice* (rẽ nhánh), *Wait* hoặc *Parallel*. Khác với gọi SQS/Lambda trực tiếp, Step Functions **theo dõi trạng thái thực thi và tự retry** khi có lỗi tạm thời — điều then chốt cho quy trình purge nhiều bước qua database.

---

## Quan hệ với phần còn lại của hệ thống

```mermaid
flowchart LR
  ADMIN["Admin panel<br/>(admin.php)"] -->|đánh dấu xóa| LAMBDA["Lambda handler<br/>index.mjs"]
  LAMBDA --> DB[("MySQL<br/>purge theo manifest")]
  LAMBDA --> COG["AWS Cognito<br/>xóa user pool entries"]
  LAMBDA --> SES["AWS SES<br/>email thông báo admin"]
```

Fixture test cho luồng này được sinh bởi artisan command `CreatePhysicalDeleteTestFixture.php` (tạo Cognito identity, account rakucho, và bản ghi liên quan qua nhiều bảng).

---

## File then chốt

| File | Vai trò |
|---|---|
| `lambda/08_feature_release/account_physical_delete/index.mjs` | Handler Lambda điều phối workflow xóa vật lý |
| `lambda/08_feature_release/account_physical_delete/state-machine.asl.json` | Định nghĩa Step Functions 3 giai đoạn (ASL) |
| `lambda/08_feature_release/account_physical_delete/purge-manifest.mjs` | Kế hoạch xóa theo từng bảng (PURGE_MANIFEST) |
| `lambda/08_feature_release/account_physical_delete/mail-template.mjs` | Template email thông báo admin |
| `laravel/app/Console/Commands/CreatePhysicalDeleteTestFixture.php` | Artisan command sinh fixture test cho luồng xóa |

!!! danger "Tác vụ không hồi phục"
    Đây là **xóa vật lý** — khác với soft-delete dùng ở phần còn lại của app. Mọi thay đổi phải rà kỹ `PURGE_MANIFEST` (đủ bảng? đúng thứ tự khóa ngoại?) và test bằng fixture trước khi chạy thật.
    ```bash
    node knowledge/semantic-query.mjs "physical delete" --repo rakucho --limit 10
    ```
