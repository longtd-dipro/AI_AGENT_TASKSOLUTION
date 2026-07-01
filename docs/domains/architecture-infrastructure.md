# Kiến trúc & Hạ tầng

> Nền tảng kỹ thuật của rakucho: cách một request đi từ trình duyệt tới controller, môi trường chạy local, cấu hình, và pipeline deploy. Đọc trang này trước khi đi sâu vào các domain nghiệp vụ.

## Tóm tắt

- **Runtime local:** Docker Compose với 3 container — MySQL 5.7 (`db`), PHP-FPM Laravel (`app`), nginx + Node (`web`).
- **Cấu hình:** 58 biến môi trường (`.env.example`) khai báo toàn bộ hệ thống ngoài mà app tích hợp (Cognito, S3, SES, reCAPTCHA, DB).
- **Routing:** `RouteServiceProvider` chia traffic thành 4 panel (`front` / `api` / `app` / `admin`), mỗi panel có middleware & rate-limit riêng.
- **Từ vựng nghiệp vụ:** `CommonConst.php` là file được import nhiều nhất (fan-in 44) — "từ điển Rosetta" giải mã mọi thuật ngữ nghiệp vụ Nhật.
- **CI/CD:** GitHub Actions SSH-deploy lên EC2 khi push `main` (prod) / nhánh dev.

---

## Luồng một request (từ HTTP đến controller)

```mermaid
flowchart LR
  REQ["HTTP request"] --> NGINX["nginx<br/>(.docker/web/default.conf)"]
  NGINX -->|Unix socket| FPM["PHP-FPM<br/>(.docker/app/Dockerfile)"]
  FPM --> KERNEL["HTTP Kernel<br/>middleware stack"]
  KERNEL --> RSP["RouteServiceProvider"]
  RSP --> R1["front.php<br/>guest"]
  RSP --> R2["api.php<br/>REST nội bộ"]
  RSP --> R3["app.php<br/>auth:sanctum + tenant-scope"]
  RSP --> R4["admin.php<br/>RBAC back-office"]
  R3 --> CTRL["Controller<br/>(request đã xác thực + scope theo account)"]
```

!!! note "Ghi chú nghiệp vụ (Nhật)"
    `RouteServiceProvider` map mỗi file route vào một nhóm *prefix + middleware*. Nhóm `app` áp `auth:sanctum` và middleware **tenant-scoping**, nên mọi controller trong nhóm này tự động nhận request đã xác thực và **đã giới hạn theo account** — không cần lặp lại logic scope trong từng controller.

---

## Môi trường local (Docker Compose)

```mermaid
flowchart TB
  subgraph compose["docker-compose.yml (v3.9)"]
    WEB["web<br/>nginx + Node.js<br/>(build asset, serve static)"]
    APP["app<br/>php:8.0-fpm-buster<br/>DomPDF, ImageMagick, font JP, xdebug"]
    DB[("db<br/>MySQL 5.7<br/>volume: mysql-data")]
  end
  WEB -->|PHP request| APP
  APP -->|depends_on| DB
```

!!! note "Ghi chú nghiệp vụ (Nhật)"
    Thứ tự `depends_on` quan trọng: `app` phụ thuộc `db` nên MySQL sẵn sàng trước khi PHP-FPM khởi động. Named volume `mysql-data` giữ dữ liệu qua các lần restart container mà không gắn chặt lưu trữ vào vòng đời container.

Container `app` cài sẵn phụ thuộc **DomPDF + ImageMagick + font tiếng Nhật** — chính là công cụ dùng khi app sinh PDF các sổ pháp định.

---

## Từ vựng nghiệp vụ — `CommonConst.php`

`CommonConst.php` là **file được import nhiều nhất toàn codebase** (fan-in 44). Nó định nghĩa:

- Mã vai trò: `admin`, `manager`, `employee`
- Enum trạng thái 勤怠 (kintai / chấm công)
- Chế độ tính 賃金 (chingin / lương)
- Trạng thái workflow phê duyệt (đơn sửa giờ)
- Các feature-flag constant

> **Trước khi đọc bất kỳ controller/service nào, hãy đọc file này** — nó giải mã toàn bộ thuật ngữ nghiệp vụ tiếng Nhật xuất hiện khắp ứng dụng.

---

## CI/CD — GitHub Actions

```mermaid
flowchart LR
  PUSH["git push main"] --> WF["deploy_prod.yml"]
  WF -->|SSH + GitHub Secrets| EC2["EC2 production"]
  EC2 --> S1["git pull"]
  S1 --> S2["composer install"]
  S2 --> S3["php artisan migrate"]
```

!!! warning "Merge vào main = deploy production"
    `deploy_prod.yml` trigger khi push `main` → tự động `git pull` + `composer install` + `artisan migrate` trên EC2 prod. Vì vậy **mọi PR vào `main` phải được xử lý với mức cẩn trọng production**. Credential (SSH key, host) nằm trong GitHub Secrets, không lưu trong repo.

---

## File then chốt

| File | Vai trò |
|---|---|
| `README.md` | Bối cảnh nghiệp vụ, setup qua Make, 3 panel (front/app/admin), tech stack |
| `docker-compose.yml` | Định nghĩa 3 container db/app/web cho môi trường local |
| `.docker/app/Dockerfile` | PHP-FPM 8.0 + DomPDF/ImageMagick/font JP/xdebug |
| `.docker/web/default.conf` | nginx forward PHP-FPM qua Unix socket |
| `laravel/.env.example` | 58 biến môi trường: Cognito, S3, SES, reCAPTCHA, DB |
| `laravel/composer.json` | Laravel 9, AWS SDK, hashids, column-sortable, laravel-dompdf |
| `laravel/app/Http/Kernel.php` | Đăng ký middleware stack (Sanctum, CORS, session, RBAC) |
| `laravel/app/Providers/RouteServiceProvider.php` | Chia route thành 4 panel + rate-limit |
| `laravel/routes/{front,api,app,admin}.php` | Định nghĩa route từng panel |
| `laravel/app/Consts/CommonConst.php` | Từ điển hằng số nghiệp vụ (fan-in 44) |
| `.github/workflows/deploy_{prod,dev}.yml` | SSH deploy lên EC2 |

!!! tip "Truy vấn graph"
    ```bash
    node knowledge/semantic-query.mjs "routing" --repo rakucho --layer "Infrastructure"
    node knowledge/semantic-query.mjs --dependents "laravel/app/Consts/CommonConst.php" --repo rakucho
    ```
