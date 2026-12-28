---
sidebar_position: 2
title: Hệ thống dựng
description: "Tài liệu Verum: Hệ thống dựng."
locale: "vi"
canonicalId: "tooling/build-system"
canonicalSha256: "124e260b014778c0"
slug: "/vi/docs/tooling/build-system"
---

# Hệ thống dựng {#build-system}

`verum build` chạy toàn bộ đường ống biên dịch (xem
[kiến trúc](/vi/docs/architecture/compilation-pipeline)) với cơ chế thực thi
tăng dần và song song.

## Bắt đầu nhanh {#quick-start}

Kiểm chứng một mô-đun độc lập tối thiểu với hằng số thời điểm biên dịch (`const`) và
siêu dữ liệu mã nguồn (`@file()`) bằng `verum run --interp` hoặc `verum build`:

```verum
const PROFILE_TIER: Int = 1;

fn main() {
    assert_eq(PROFILE_TIER, 1);
    assert(@file().len() > 0);
    print(f"build-system ok: tier={PROFILE_TIER}");
}
```

## Hồ sơ dựng {#profiles}

Ba hồ sơ dựng (profile) tích hợp sẵn:

- **`dev`** (mặc định) — biên dịch nhanh, kèm thông tin gỡ lỗi, bật CBGR, `@verify(runtime)`.
- **`release`** — LLVM `-O3` (mặc định), LTO tùy chọn (`--lto` / `[linker].lto`), CBGR thăng hạng theo phân tích thoát (`--cbgr` / `[cbgr]`).
- **`bench`** — tối ưu hóa bản release nhưng giữ lại ký hiệu gỡ lỗi phục vụ đo hiệu năng (profiling).

### So sánh các hồ sơ dựng {#profile-comparison}

| Hồ sơ | Lệnh gọi | Tối ưu hóa | Thông tin gỡ lỗi | Mặc định CBGR & kiểm chứng |
|---|---|---|---|---|
| `dev` | `verum build` | Biên dịch nhanh (`opt_level = 0`) | Bật | Kiểm tra CBGR đầy đủ, `@verify(runtime)` |
| `release` | `verum build --release` | `-O3` (mặc định) + `--lto` / `[linker].lto` | Tắt | CBGR được thăng hạng theo phân tích thoát |
| `bench` | `verum bench` | `-O3` | Bật (cho công cụ đo hiệu năng) | Tối ưu hóa bản release kèm bảng ký hiệu |

Ngay cả khi `opt_level = 0`, `verum build --release` vẫn dùng `[profile.release.linker]` và ghi tệp thực thi vào `target/release/`. Hồ sơ `dev` dùng `[profile.dev.linker]` và `target/debug/`.

Để xem đầy đủ lược đồ tệp kê khai (`[profile.*]`, `[linker]`, `[runtime]`, `[verify]`), hãy xem **[tài liệu tham khảo `verum.toml`](/vi/docs/reference/verum-toml)**.

Tùy chỉnh trong `verum.toml` (các trường `[profile.<name>]` từ `Profile`):

```toml
[profile.release]
opt_level     = 3              # 0 | 1 | 2 | 3
debug         = false
incremental   = false          # buộc dựng sạch sau mỗi thay đổi

[profile.release.linker]
lto           = "thin"         # none | thin | fat (điều khiển LTO đang hoạt động)

[verify]
default_strategy  = "formal"
solver_timeout_ms = 10_000
```

`[profile.<name>]` cũng phân tích cú pháp `lto`, `codegen_units` và `cbgr_checks` để
tương thích tệp kê khai, tuy nhiên ba khóa cấp hồ sơ này chưa được đấu nối
vào `NewCompilerOptions` — hãy cấu hình LTO bằng `--lto` hoặc `[linker].lto` /
`[profile.release.linker].lto`, và chế độ CBGR bằng `--cbgr` hoặc `[cbgr]`.

## Biên dịch tăng dần {#incremental-compilation}

Các bộ nhớ đệm biên dịch nằm trong các thư mục chuyên biệt dưới `target/` và
`.verum/`:

- `target/.verum-cache/core/` — bộ nhớ đệm kho lưu trữ lõi stdlib biên dịch trước.
- `target/.verum-check-cache/v1.bin` — bộ nhớ đệm kiểm tra tăng dần được đánh khóa theo
  bản tóm tắt (digest) mã nguồn và phần phụ thuộc.
- `target/aot-object-cache/` — các tệp đối tượng AOT đã lưu đệm.
- `.verum/verify-cache` — các phán quyết kiểm chứng SMT đã lưu đệm.

Xem **[Kiến trúc → biên dịch tăng dần](/vi/docs/architecture/incremental-compilation)**
để biết chính xác các quy tắc làm mất hiệu lực.

## Song song hóa {#parallelism}

- **Suy diễn kiểu**: song song theo từng mô-đun thông qua `rayon`.
- **Sinh mã VBC & LLVM**: hạ bậc song song và các pass backend LLVM trên
  các mô-đun/hàm.
- **Kiểm chứng SMT**: song song theo từng nghĩa vụ, dùng chung bộ nhớ đệm.

`verum build -j 16` thiết lập mức độ song song một cách tường minh.

## Biên dịch chéo {#cross-compilation}

`--target <triple>` chọn đích sinh mã và được ưu tiên hơn `[llvm].target_triple` trong `Verum.toml`. Chỉ đặt `[linker].target` không làm thay đổi đích sinh mã. Mặc định là nền tảng của máy biên dịch. Để tạo tệp thực thi, trình liên kết cũng phải hỗ trợ đích đó. Nếu muốn xem mã hoặc dùng trình liên kết của nhà sản xuất bo mạch, hãy dừng trước bước liên kết.

```bash
verum build --target aarch64-unknown-linux-gnu --emit-obj -o target/linux.o
verum build --target thumbv7em-none-eabi --target-cpu cortex-m4 --emit-obj -o target/board.o
verum build --target riscv32-unknown-elf --target-cpu generic-rv32 \
  --target-features=+m,+c --emit-asm --output target/rv32.s
```

Để tạo ảnh firmware ELF tĩnh bằng `verum build --target thumbv7em-none-eabi`, hãy chỉ định cả hai tệp của bo mạch trong `Verum.toml`. Đường dẫn tương đối lấy thư mục chứa tệp kê khai làm gốc.

```toml
[linker]
use_lld = true
linker_script = "board.ld"
startup_object = "startup.o"
entry_point = "Reset_Handler"
```

`board.ld` mô tả sơ đồ bộ nhớ. Tệp đối tượng có thể tái định vị `startup.o` phải khớp với đích, xuất trình xử lý đặt lại và tham chiếu đến `verum_main` từ một phân đoạn có thể thực thi. Chỉ định trình xử lý trong `entry_point` hoặc dùng `ENTRY(Reset_Handler)` trong tập lệnh. Với Thumb, bit 0 của địa chỉ vào phải bằng 1.

Dùng trình liên kết ELF LLD tích hợp và bỏ đặt biến môi trường `VERUM_USE_SYSTEM_LINKER`. Bỏ các thư viện, đường dẫn tìm kiếm, ký hiệu xuất, `extra_flags`, LTO khi liên kết và `--strip`. Bước liên kết kiểm tra cấu trúc ELF. Hãy kiểm thử quá trình khởi động và khởi tạo bộ nhớ trên bo mạch.

[Cài đặt → Biên dịch chéo chương trình Verum](/vi/docs/getting-started/installation#cross-compiling-verum-programs)

## Kịch bản dựng — cố ý không có {#build-scripts-there-are-none-on-purpose}

Verum không có `build.vr` và không có pha kịch bản dựng. Một kịch bản dựng
là một chương trình thứ hai mà trình kiểm tra kiểu không thể nhìn thấy, giao tiếp với
quá trình dựng qua các quy ước stdout; hai việc mà nó thường được
dùng tới ở đây được thay bằng các cấu trúc ngôn ngữ hạng nhất.

**Thư viện gốc (native library)** được khai báo tại nơi chúng được sử dụng, và dòng lệnh liên kết
được suy ra từ chính khai báo đó:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Đọc tài nguyên tại thời điểm biên dịch và sinh mã** là các hàm `meta`,
chạy trong quá trình biên dịch và được kiểm tra kiểu như
mọi hàm khác. `BuildAssets` chỉ đọc và bị giới hạn trong
thư mục dự án; `CompileDiag` biến một đầu vào bị thiếu thành một
chẩn đoán thực sự thay vì một tiến trình thất bại:

```verum
mount core.meta.contexts.{BuildAssets, CompileDiag};
mount core.meta.span.{MetaSpan};

meta fn schema_text() -> Text using [BuildAssets, CompileDiag] {
    match BuildAssets.load_text("assets/schema.sql") {
        Result.Ok(text) => text,
        Result.Err(_) => {
            CompileDiag.emit_error("assets/schema.sql is missing", MetaSpan.call_site());
            ""
        }
    }
}
```

Xem [meta/staging](/vi/docs/language/meta/staging) để biết khi nào một hàm `meta`
chạy, và [meta/token-api](/vi/docs/language/meta/token-api)
để biết cách sinh mã thay vì đọc dữ liệu.

## Tính năng {#features}

Cờ tính năng theo phong cách Cargo:

```toml
[features]
default = ["std", "tls"]
std = []
tls = ["openssl"]
gpu = ["opencl"]
```

```bash
verum build --features gpu
verum build --no-default-features
verum build --all-features
```

## Liên kết {#linking}

Các cờ CLI xử lý các trường hợp phổ biến; phần `[linker]` trong tệp kê khai (manifest)
bao phủ các phần ghi đè theo từng nền tảng.

**Các nút bật/tắt nhanh** (ánh xạ 1-1 tới cờ CLI):

```bash
verum build --lto thin            # tối ưu hóa tại thời điểm liên kết
verum build --lto full            # tối ưu tối đa, liên kết lâu hơn
verum build --static-link         # yêu cầu liên kết tĩnh; kiểm tra đầu ra
verum build --strip               # lược bỏ tất cả ký hiệu
verum build --strip-debug         # chỉ lược bỏ thông tin gỡ lỗi, giữ lại tên
```

**Phần trong tệp kê khai**:

```toml
[linker]
# Giá trị mặc định toàn cục
extra_flags = ["-Wl,--as-needed"]
libraries   = ["m", "pthread"]

# Ghi đè theo từng nền tảng — được gộp với mặc định toàn cục trên
# đích khớp tương ứng.
[linker.macos]
extra_flags = ["-framework", "CoreFoundation"]

[linker.linux]
libraries   = ["dl", "rt"]

[linker.windows]
libraries   = ["kernel32", "user32"]
```

Các thư viện ngoài được yêu cầu tường minh vẫn là phần phụ thuộc của chương trình.
Cả `--static-link` lẫn việc nhúng tĩnh một thư viện ngoài đều không chứng minh được
[sự tuân thủ không phụ thuộc libc](/vi/docs/architecture/no-libc-architecture).

Ghi đè theo phạm vi hồ sơ dựng (các tối ưu cho sản xuất chỉ có hiệu lực trong `release`):

```toml
[profile.release.linker]
lto   = "full"
strip = true
```

Thứ tự ưu tiên cho một bản dựng cụ thể: `CLI flag > [profile.<active>.linker] >
[linker.<os>] > [linker] > default`.

## Xuất tạo tác trung gian {#emitting-intermediate-artefacts}

Khi bạn cần kiểm tra từng bước đầu ra của trình biên dịch:

```bash
verum build --emit-obj -o target/program.o
verum build --emit-asm --output target/program.s
verum build --emit-llvm     # → *.ll    (LLVM IR, con người đọc được)
verum build --emit-bc       # → *.bc    (mã bit LLVM, cho LTO ngoài)
verum build --emit-types    # → *.vtyp cạnh mã nguồn (bản chụp kiểu bị giới hạn)
verum build --emit-vbc      # → *.vbc.txt (mã tháo rời VBC)
verum build --keep-temps    # không xóa các tệp nháp sau khi dựng
```

Khi không có `-o` hoặc `--output`, tệp `.o` hoặc `.s` được tạo bên cạnh tệp nguồn riêng lẻ. Với dự án, `--emit-obj` tạo `target/debug/<cog>.o` hoặc `target/release/<cog>.o`, còn `--emit-asm` tạo `src.s` bên cạnh thư mục `src/`.

`--emit-obj` và `--emit-asm` đều dừng quá trình dựng trước bước liên kết. Không dùng `--emit-obj` cùng với `--emit-asm`, `--emit-llvm`, `--emit-bc` và `--emit-vbc`. Khi dùng `--emit-llvm` hoặc `--emit-bc`, quá trình dựng có thể tiếp tục đến bước liên kết.

`--emit-types` xuất một bản chụp `.vtyp` tùy chọn ngay cạnh tệp nguồn đầu vào.
Trình trích xuất mã nguồn của nó hỗ trợ một tập hạn chế các chú thích kiểu tường minh.
Nó báo lỗi đối với các hợp đồng mà nó không thể bảo toàn, bao gồm các khai báo tổng quát hoặc
phụ thuộc ngữ cảnh, kiểu trả về được suy diễn, và danh tính các khai báo được nhập vào.
Prelude ngầm định cũng là một phép nhập (import), nên các mô-đun thông thường sử dụng
nó hiện chưa được trình xuất này hỗ trợ. Một lỗi xuất không được phép coi
là một bản chụp thành công. Các kho lưu trữ VBC của thư viện chuẩn và siêu dữ liệu kiểm tra kiểu
của chúng sử dụng các định dạng riêng biệt.

## Suy giảm là một lỗi dựng {#degradation-is-a-build-error}

Khi trình biên dịch không thể hoàn thành một công việc một cách trọn vẹn, nó sẽ dừng lại thay vì
tạo ra thứ gì đó liên kết được rồi hành xử kỳ lạ. Hai ví dụ:
đơn hình hóa (monomorphisation) thất bại khiến các điểm gọi tổng quát phân giải về
phần thân đã bị xóa kiểu, và xung đột chữ ký khiến một hàm được khai báo
mà không có thân — tệp nhị phân vẫn liên kết, lời gọi chạm phải dữ liệu rác. Cả hai đều làm
bản dựng thất bại, và thông báo sẽ nêu rõ vị trí.

Nếu bạn cần hành vi dễ dãi cũ — chia đôi (bisect) một thay đổi thượng nguồn,
hoặc phát hành một bản dựng nơi một góc bị suy giảm đã được hiểu rõ
và chấp nhận được — hãy yêu cầu điều đó một cách tường minh:

```bash
verum build --lenient          # các điểm suy giảm chỉ cảnh báo thay vì báo lỗi
```

Cờ này áp dụng trên toàn tiến trình và có chủ đích: hãy ưu tiên sửa vị trí
được báo cáo, và chỉ giữ `--lenient` cho trường hợp bạn đã quyết định rằng
sự suy giảm là chấp nhận được trong lần này.

## Đầu ra {#output}

```
target/
├── debug/
│   ├── myprog                     # tệp thực thi
│   └── deps/                      # tạo tác phần phụ thuộc
├── release/
│   └── myprog                     # tệp nhị phân gốc đã tối ưu hóa
├── bench/drivers/                 # các trình điều khiển do `verum bench --aot` tổng hợp
├── test/
│   └── pbt-regressions.json       # cơ sở dữ liệu hồi quy PBT
├── aot-object-cache/              # bộ nhớ đệm tệp đối tượng AOT
├── .verum-cache/core/             # bộ nhớ đệm lõi stdlib biên dịch trước
└── .verum-check-cache/v1.bin      # bộ nhớ đệm kiểm tra tăng dần
```

`verum test --coverage` thu thập các bộ đếm nhánh và dòng trong bộ nhớ thông qua
`__verum_coverage_counters` thay vì phát sinh các tệp `.profraw` / `.profdata`
của LLVM trong `target/test/coverage/`.

## Không gian làm việc kiểu `cargo` {#cargo-like-workspace}

```toml
# verum.toml ở thư mục gốc không gian làm việc
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["scratch/*"]
```

`WorkspaceConfig` (`verum workspace`) hiện đọc `members` và `exclude`.
Các khóa như `default-members` và `[workspace.dependencies]` chưa được đấu nối
vào `Config::load`. Các thành viên không gian làm việc dùng chung một tệp khóa (lockfile).

## Xem thêm {#see-also}

- **[Gói Cog](/vi/docs/tooling/cog-packages)** — phân phối.
- **[Tham chiếu verum.toml](/vi/docs/reference/verum-toml)** — lược đồ
  tệp kê khai.
- **[Kiến trúc → đường ống biên dịch](/vi/docs/architecture/compilation-pipeline)**
  — những gì `verum build` thực sự thực hiện.
