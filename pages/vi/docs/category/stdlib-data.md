---
id: "page:/vi/docs/category/stdlib-data"
slug: "/vi/docs/category/stdlib-data"
title: "Cơ sở dữ liệu, Bộ nhớ đệm & Lưu trữ"
description: "Mục lục các trang tài liệu Verum thuộc mục Cơ sở dữ liệu, Bộ nhớ đệm & Lưu trữ."
locale: "vi"
canonicalId: "page:/docs/category/stdlib-data"
canonicalSha256: "6384761a8d0d02e1"
---

# Cơ sở dữ liệu, Bộ nhớ đệm & Lưu trữ {#databases-caching-storage}

Duyệt tất cả hướng dẫn và trang tham chiếu trong **Cơ sở dữ liệu, Bộ nhớ đệm & Lưu trữ**:

- [core.database — Khung cơ sở dữ liệu Spindle & SQLite thuần ("loom")](/vi/docs/stdlib/database) — Spindle — khung cơ sở dữ liệu đa backend thống nhất của Verum (SQLite, PostgreSQL, MySQL) với các giao thức độc lập nhà cung cấp, giao dịch affine, nhóm kết nối (pooling) và engine SQLite nhúng thuần Verum ("loom").
- [Loom — Phân tích chuyên sâu engine SQLite](/vi/docs/stdlib/database-sqlite-architecture) — Kiến trúc theo từng tầng của core.database.sqlite.native — từ VFS đến API công khai, kèm phân tích chi tiết cấp mô-đun, luồng dữ liệu, bất biến và liên kết tới các mục đặc tả.
- [core.database.postgres — trình điều khiển PostgreSQL thuần Verum](/vi/docs/stdlib/database-postgres) — Cài đặt thuần Verum giao thức truyền dẫn PostgreSQL v3 — không libpq, không lớp đệm FFI. Giao dịch affine, hủy truy vấn, LISTEN/NOTIFY, truyền luồng COPY, xác thực SCRAM-SHA-256, giao thức mở rộng kèm bộ nhớ đệm câu lệnh chuẩn bị sẵn (prepared-statement cache).
- [core.database.mysql — trình điều khiển MySQL 8 thuần Verum](/vi/docs/stdlib/database-mysql) — Cài đặt thuần Verum giao thức nhị phân MySQL 8 — không libmysqlclient, không lớp đệm FFI. Giao dịch affine, câu lệnh chuẩn bị sẵn COM_STMT_PREPARE/EXECUTE, xác thực caching_sha2_password, mức cô lập mặc định REPEATABLE READ.
- [redis](/vi/docs/stdlib/redis) — Hệ thống con Redis đa năng — trình khách RESP3 + các lệnh + pub/sub + stream + giao dịch + kịch bản (scripting).
- [cache](/vi/docs/stdlib/cache) — Hệ thống con bộ nhớ đệm trừu tượng — giao thức CacheBackend + các bộ điều hợp cụ thể (Redis, và LRU/Memcached trong tương lai).
- [storage](/vi/docs/stdlib/storage) — Hệ thống con lưu trữ đối tượng trừu tượng — giao thức ObjectStore + các bộ điều hợp cụ thể (hiện tại tương thích S3; tương lai hỗ trợ GCS / Azure Blob / hệ thống tệp cục bộ).
- [search](/vi/docs/stdlib/search) — Khởi tạo truy vấn tìm kiếm định kiểu, tiêu thụ kết quả và kết nối chỉ mục với bộ điều hợp HTTP Meilisearch.
- [Money — giá trị tiền tệ nhận thức loại tiền](/vi/docs/stdlib/money) — Kiểu Currency với đơn vị nhỏ nhất theo ISO 4217, kiểu Money với phép toán đúng theo đơn vị tiền tệ, chia đều công bằng (fair-split) và lỗi tường minh khi loại tiền không tương thích.
