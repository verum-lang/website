---
sidebar_position: 14
title: Bộ nhớ đệm kiểm chứng gia tăng
description: "Tài liệu Verum: Bộ nhớ đệm kiểm chứng gia tăng."
locale: "vi"
canonicalId: "tooling/incremental-cache"
canonicalSha256: "d1d98445c791b085"
slug: "/vi/docs/tooling/incremental-cache"
---

# `verum cache-closure` — Bộ nhớ đệm kiểm chứng gia tăng theo từng định lý {#verum-cache-closure-per-theorem-incremental-verification-cache}

Đối với các kho ngữ liệu có hàng trăm định lý (một kho ngữ liệu nghiên cứu điển hình
dao động từ 30 đến hơn 1000 định lý), việc kiểm tra lại toàn bộ sau mỗi lần lưu là
không thể chấp nhận được. **Bộ nhớ đệm gia tăng băm bao đóng** (closure-hash incremental cache) của Verum lưu trữ
các bản ghi `(fingerprint → verdict)` theo từng định lý trên đĩa; khi một
lượt kiểm chứng thấy dấu vân tay khớp với một phán quyết `Ok`, nó sẽ bỏ qua
hoàn toàn việc kiểm tra lại bằng nhân chứng minh / SMT.

## Bắt đầu nhanh {#quick-start}

Tính toán một hằng số dấu vân tay tất định tại thời điểm biên dịch thông qua `@const fn`
và xác nhận kết quả giống hệt nhau tại thời điểm chạy:

```verum
@const
fn fingerprint_seed(a: Int, b: Int) -> Int {
    a * 31 + b
}

const CACHE_TAG: Int = fingerprint_seed(17, 42);

fn main() {
    assert_eq(CACHE_TAG, 569);
    assert_eq(fingerprint_seed(17, 42), CACHE_TAG);
    print(f"incremental-cache ok: tag={CACHE_TAG}");
}
```

## Mô hình tư duy {#mental-model}

Mỗi định lý có một **dấu vân tay bao đóng** (closure fingerprint) định kiểu:

```text
ClosureFingerprint = blake3(
    kernel_version       // được ghim theo từng bản phát hành nhân Verum
    +  signature         // tải trọng chữ ký định lý
    +  body              // tải trọng thân chứng minh
    +  citations         // các trích dẫn @framework đã sắp xếp + loại trùng
)
```

Dấu vân tay thay đổi khi:

- Chữ ký của định lý thay đổi (đổi tên, thêm mệnh đề `requires`,
  thay đổi kiểu trả về).
- Thân chứng minh thay đổi (thêm chiến thuật, đổi mục tiêu `apply`).
- Tập hợp trích dẫn `@framework(name, "citation")` bắc cầu thay đổi (sắp xếp
  + loại trùng được áp dụng trước khi băm — thứ tự không quan trọng).
- **Phiên bản nhân thay đổi.** Bất kỳ chỉnh sửa quy tắc nhân nào cũng làm thay đổi
  phiên bản nhân được ghim, từ đó vô hiệu hóa TẤT CẢ bộ nhớ đệm
  vô điều kiện — ranh giới tin cậy đã dịch chuyển.

Tra cứu bộ nhớ đệm trả về một **quyết định** định kiểu:

| Quyết định | Ý nghĩa |
|---|---|
| `Skip` | Dấu vân tay khớp, phán quyết đã lưu là Ok — bỏ qua hoàn toàn việc kiểm tra lại bằng nhân. |
| `Recheck (no_cache_entry)` | Lần đầu tiên thấy định lý này. |
| `Recheck (fingerprint_mismatch)` | Định lý đã thay đổi kể từ khi bộ nhớ đệm được ghi. |
| `Recheck (kernel_version_changed)` | Phiên bản nhân bị trôi — toàn bộ bộ nhớ đệm bị vô hiệu hóa. |
| `Recheck (previous_verdict_failed)` | Phán quyết đã lưu là thất bại; phải xác nhận lại (nhân có thể đã học được các quy tắc mới). |

Mọi lượt kiểm tra lại đều **truy vết được tới một nguyên nhân cụ thể** — không có
tình trạng rơi thẳng âm thầm (silent fall-through). Đây là cốt lõi của hợp đồng.

## Tích hợp trong môi trường chạy chính thức {#production-wiring}

Bộ nhớ đệm được nối trực tiếp vào đường ống chứng minh định lý của `verum verify`.
Hai cờ điều khiển tính năng này:

```bash
verum verify --closure-cache [--closure-cache-root <PATH>]
```

- `--closure-cache` — bật sử dụng bộ nhớ đệm. Mặc định là tắt.
- `--closure-cache-root <PATH>` — ghi đè thư mục gốc của bộ nhớ đệm. Ngầm bật
  `--closure-cache`. Cách dùng CI chuẩn là trỏ cờ này tới một đường dẫn
  NFS dùng chung để nhiều agent tái sử dụng các phán quyết đã lưu đệm.

Khi không đặt, thư mục gốc bộ nhớ đệm mặc định là:

```
<input.parent>/target/.verum_cache/closure-hashes/
```

— phản chiếu đúng bố cục đầu ra dựng `target/` của Verum.

Phần tóm tắt của lượt chạy `verify` bao gồm một dòng tỷ lệ trúng bộ nhớ đệm:

```
Theorem verification: 142/142 verified, 0 failed, 0 axioms
                       (search: 142 attempts, 142 hits)
Closure cache: 138 hit(s), 4 miss(es), 97.2% hit-ratio
```

Bộ nhớ đệm bao đóng được cấu hình qua các cờ CLI (`--closure-cache` và
`--closure-cache-root` trên `verum verify`, và `--root` trên
`verum cache-closure`). Mục `[verify]` trong `verum.toml` **không** định nghĩa
các khóa `closure_cache_*`; các khóa `cache_dir`, `cache_max_size`,
`cache_ttl`, `distributed_cache`, và `distributed_cache_trust` của nó cấu hình
bộ nhớ đệm kiểm chứng tổng quát tách biệt (xem
[Tham chiếu → verum.toml](/vi/docs/reference/verum-toml)).

## Tham chiếu lệnh con {#subcommand-reference}

Lệnh con `verum cache-closure` là bề mặt kiểm tra / điều khiển
cho bộ nhớ đệm:

```bash
verum cache-closure stat   [--root <P>] [--format plain|json]
verum cache-closure list   [--root <P>] [--format plain|json]
verum cache-closure get    <theorem> [--root <P>] [--format plain|json]
verum cache-closure clear  [--root <P>] [--format plain|json]
verum cache-closure decide <theorem> --signature <s> --body <s> \
                           [--cite <c>]… [--kernel-version <v>] \
                           [--root <P>] [--format plain|json]
```

`--root` ghi đè vị trí bộ nhớ đệm mặc định (cùng mặc định với cờ
bên phía `verify`). Mọi lệnh con tự động tạo thư mục gốc
nếu còn thiếu.

### `stat` {#stat}

Thống kê tóm tắt:

```bash
$ verum cache-closure stat
Closure cache statistics
  root          : /path/to/project/target/.verum_cache/closure-hashes
  entries       : 142
  size_bytes    : 56814
  hits          : 0
  misses        : 0
  hit_ratio     : 0.0000
```

`hits` và `misses` là các bộ đếm trực tiếp do thực thể bộ nhớ đệm trong tiến trình
quản lý; lệnh con `stat` báo cáo trạng thái **trên đĩa**
cộng với các bộ đếm đã lưu (vốn bắt đầu từ 0 đối với handle mới — chúng
dành cho phép đo từ xa theo từng lượt chạy của đường ống `verify`).

### `list` {#list}

Mỗi tên định lý hiện có trong bộ nhớ đệm, mỗi tên một dòng.

### `get <theorem>` {#get}

In một bản ghi đơn lẻ (dấu vân tay + phán quyết). Dạng văn bản thuần:

```bash
$ verum cache-closure get thm.example
Theorem      : thm.example
Recorded at  : 1714478400
Fingerprint:
  kernel_version  : 2.6.0
  signature_hash  : 5e9c1c…
  body_hash       : a04c8d…
  citations_hash  : 21f4e3…
  closure_hash    : 7b2a90…
Verdict:
  status  : ok
  elapsed : 142ms
```

Trả về mã thoát khác 0 nếu tên định lý không tồn tại.

### `clear` {#clear}

Xóa mọi mục. Lũy đẳng (xóa một bộ nhớ đệm rỗng thoát với mã
0 kèm `cleared: 0`).

### `decide <theorem> --signature <s> --body <s> --cite <c>… --kernel-version <v>` {#decide-signature-body-cite-kernel-version}

Thăm dò bộ nhớ đệm: báo cáo `Skip` / `Recheck` cho dấu vân tay đã cho
mà không cần gọi nhân chứng minh. Các tải trọng chữ ký / thân / trích dẫn
được băm bằng blake3 để tạo ra dấu vân tay. Bất kỳ
tuần tự hóa ổn định nào của định lý đã khai triển đều hoạt động (đường ống `verify`
tự động làm việc này); để sử dụng nhanh từ CLI,
chỉ cần truyền vào các chuỗi chuẩn.

`--kernel-version` mặc định lấy phiên bản nhân đang chạy.

```bash
$ verum cache-closure decide thm.example \
    --signature "forall x. x > 0 -> succ(x) > 0" \
    --body "apply succ_pos" \
    --cite "framework_msfs"
Theorem        : thm.example
Closure hash   : 7b2a90c4…
Kernel version : 2.6.0

Decision : skip   (cache hit)
  cached_at      : 1714478400
  cached_elapsed : 142ms
```

## Hợp đồng xác thực {#validation-contract}

<!-- Cố ý không gắn với một lệnh cụ thể: các quy tắc dưới đây
     trải rộng trên nhiều lệnh con của nhóm này, nên cổng kiểm tra cờ CLI
     không đọc chúng như bảng tùy chọn của một lệnh. -->

| Quy tắc | Lỗi |
|---|---|
| `--format` không phải `plain`/`json` | `--format must be 'plain' or 'json'` |
| `decide --signature` rỗng | `--signature must be non-empty` |
| `decide --body` rỗng | `--body must be non-empty` |
| Thiếu `get <theorem>` | ``no cache entry for theorem 'X' (run `verum cache-closure list` to see what's cached)`` |

`stat` / `list` / `clear` không thể thất bại (trả về mã thoát 0 ngay cả khi
thư mục gốc bộ nhớ đệm rỗng — chúng tự động tạo thư mục đó).

## Bố cục lưu trữ {#storage-layout}

Bộ nhớ đệm lưu một tệp JSON cho mỗi định lý dưới thư mục gốc bộ nhớ đệm:

```
target/.verum_cache/closure-hashes/
├── thm.example-7b2a90c4.json
├── thm.foo-bar-2c1f7e80.json
└── lemma.helper-9d8e2a4b.json
```

Tên tệp = `<sanitized_name>-<short_blake3>.json`. Tên được
làm sạch (giữ nguyên chữ-số / `.` / `-` / `_`; mọi thứ khác
được thay bằng `_`); một hậu tố blake3 32-bit đảm bảo các tên khác nhau
ánh xạ tới các tệp khác nhau ngay cả khi phần gốc đã làm sạch bị trùng nhau.

Cấu trúc tệp JSON:

```json
{
  "theorem_name": "thm.example",
  "fingerprint": {
    "kernel_version": "2.6.0",
    "signature_hash": "5e9c1c…",
    "body_hash":      "a04c8d…",
    "citations_hash": "21f4e3…"
  },
  "verdict": { "Ok": { "elapsed_ms": 142, "admitted": false } },
  "recorded_at": 1714478400
}
```

Các tệp bị hỏng / không đọc được được xem một cách âm thầm như "không có mục nào" —
lỗi phân tích cú pháp suy biến an toàn thành một lượt kiểm tra lại thay vì
làm hỏng toàn bộ lượt chạy.

## Bộ nhớ đệm phân tán (CI) {#distributed-cache-ci}

Đối với các agent CI dùng chung bộ nhớ đệm, hãy trỏ `--closure-cache-root` tới một
đường dẫn NFS đã gắn kết (hoặc đồng bộ qua `rsync` / kho lưu trữ đối tượng):

```bash
# Agent CI A, chạy lúc 09:00:
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main

# Agent CI B, chạy lúc 09:05 trên cùng nhánh:
#   định lý 137 → SKIP (trúng từ lượt chạy của agent A)
verum verify --closure-cache --closure-cache-root /nfs/verum-cache/main
```

Mô hình thư mục gốc dùng chung hoạt động với mọi phần phụ trợ lưu trữ phơi bày
một thư mục POSIX (đĩa cục bộ, NFS, ZFS, EFS). Đối với bộ nhớ đệm kiểm chứng
dùng kho lưu trữ đối tượng hoặc Redis, hãy sử dụng lớp bộ nhớ đệm tách biệt
`verum verify --distributed-cache URL` (`[verify].distributed_cache`).

## Chính sách vô hiệu hóa bộ nhớ đệm {#cache-invalidation-policies}

Bộ nhớ đệm tự động vô hiệu hóa các mục — không có bước phát hiện
"mục cũ" thủ công nào. Bốn tác nhân kích hoạt vô hiệu hóa gồm:

1. **Trôi phiên bản nhân** — mọi mục có `kernel_version` được lưu
   khác với nhân đang chạy đều được xem là
   `Recheck`. Các chỉnh sửa quy tắc nhân sẽ tăng phiên bản, vì vậy người dùng
   tự động kiểm chứng lại khi nâng cấp bộ công cụ.
2. **Không khớp dấu vân tay** — bất kỳ thay đổi nào đối với
   chữ ký, thân chứng minh hoặc tập trích dẫn của định lý đều tạo ra một
   dấu vân tay mới.
3. **Thất bại trước đó** — một phán quyết `Failed` được lưu đệm sẽ chạy lại ở
   mọi lần kiểm tra. Điều này là có chủ ý: nhân có thể đã học được
   các quy tắc mới giúp đóng một nghĩa vụ trước đó còn Mở; bạn không
   muốn tiếp tục tin vào thất bại đó nếu bộ công cụ đã tiến triển.
4. **Lệnh `clear` thủ công** — `verum cache-closure clear` xóa mọi
   mục; hữu ích trước khi đo chuẩn hiệu năng cho một bản dựng mới tinh.

## Tham chiếu chéo {#cross-references}

- **[Kiểm chứng → quy trình CLI](/vi/docs/verification/cli-workflow)**
  — ma trận cờ đầy đủ của lệnh `verum verify`, bao gồm tích hợp
  `--closure-cache`.
- **[Kiến trúc → biên dịch gia tăng](/vi/docs/architecture/incremental-compilation)**
  — đường ống biên dịch gia tăng rộng hơn (bộ nhớ đệm dựng, bộ nhớ đệm
  VBC, bộ nhớ đệm chứng minh).
- **[Trình tạo bài báo tự động](/vi/docs/tooling/auto-paper)** — mỗi
  định lý được kết xuất mang cùng mã băm bao đóng cho
  đường bao tái lập.
