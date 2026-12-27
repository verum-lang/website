---
sidebar_position: 8
title: Chẩn đoán sự cố
description: Cách bộ công cụ Verum ghi nhận các panic và tín hiệu nghiêm trọng, cũng như cách kiểm tra các báo cáo sự cố có cấu trúc mà nó tạo ra.
locale: "vi"
canonicalId: "tooling/diagnostics"
canonicalSha256: "7b05d54b226b97d9"
slug: "/vi/docs/tooling/diagnostics"
---

# Chẩn đoán sự cố {#crash-diagnostics}

Tệp nhị phân `verum` cài đặt một trình báo cáo sự cố ngay khi tiến trình khởi động. Mọi
panic và mọi tín hiệu nghiêm trọng (`SIGSEGV`, `SIGBUS`, `SIGILL`, `SIGFPE`,
`SIGABRT` trên Unix; `SetUnhandledExceptionFilter` trên Windows) đều tạo ra
một báo cáo có cấu trúc trên đĩa gồm:

- lệnh mà người dùng đã chạy, thư mục làm việc hiện tại (`cwd`), và góc nhìn đã lọc của
  môi trường tiến trình (các khóa trông giống bí mật được ẩn đi);
- danh tính bản dựng đóng băng — phiên bản `verum`, git SHA,
  hồ sơ dựng (build profile), target triple, `rustc --version`;
- pha của trình biên dịch nơi lỗi xảy ra, thông qua một **chuỗi dấu vết ngữ cảnh** (breadcrumb trail)
  theo cơ chế RAII do pipeline duy trì;
- một dấu vết ngăn xếp Rust (Rust backtrace), phân giải thành `file:line` khi tệp nhị phân
  đi kèm bảng dòng DWARF (xem [hồ sơ](#debug-info-profile)).

Siêu dữ liệu bản dựng đến từ tệp thực thi cài đặt trình báo cáo. CLI
`verum` và lệnh `lsp` của nó sử dụng cùng một danh tính nhúng, bao gồm
bản sửa đổi Git và trạng thái dirty, target triple và build-host triple, phiên bản trình biên dịch,
hồ sơ dựng và dấu thời gian. Một kho lưu trữ mã nguồn không có siêu dữ liệu Git sẽ báo cáo
`unknown` cho bản sửa đổi và trạng thái dirty.

Các báo cáo nằm dưới `~/.verum/crashes/` dưới dạng một cặp `.log` (dễ đọc cho người)
và `.json` (có phiên bản lược đồ) khớp nhau. Theo mặc định, trình báo cáo giữ lại 50
báo cáo gần nhất và xoay vòng xóa các báo cáo cũ hơn.

Lệnh con `verum diagnose` là giao diện hướng người dùng cho kho
báo cáo — liệt kê, hiển thị, làm sạch thông tin nhạy cảm, đóng gói và gửi báo cáo.

## Bắt đầu nhanh {#quick-start}

Tạo một `PanicReport` có cấu trúc kèm `Location` và siêu dữ liệu luồng từ
`core.diagnostics` rồi kiểm tra ngữ cảnh `file:line:column` đã định dạng của nó:

```verum
mount core.diagnostics.{Location, PanicInfo, PanicReport};

fn main() {
    let info = PanicInfo {
        message: "index out of range",
        location: Maybe.Some(Location { file: "src/main.vr", line: 42, column: 9 }),
    };
    let report = PanicReport.from_info(info).with_thread_name("worker-1");
    let ctx = report.format_panic_context();
    assert(ctx.contains("src/main.vr:42:9"));
    assert(ctx.contains("worker-1"));
    print("tooling-diag ok");
}
```

## Cấu trúc báo cáo {#report-layout}

```
~/.verum/crashes/
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.log   ← dễ đọc cho con người
  verum-2026-04-19T05-08-22-d6b3-abcdef-0.json  ← có cấu trúc (lược đồ v1)
```

Tên tệp được sắp xếp theo thứ tự thời gian (ngày ISO-8601 dùng `-` thay cho
`:` để đảm bảo tính khả chuyển trên hệ thống tệp).

### Ví dụ `.log` {#log-example}

```
=== Verum crash report ===========================================
Report ID:   1538d-19da2a45011-0
Timestamp:   1776550170641 (unix-ms)
Kind:        fatal signal SIGSEGV (11)
Thread:      verum-main
Message:     received fatal signal SIGSEGV (11)

Build:       verum 0.1.0 (release, aarch64-apple-darwin, rustc 1.93.0, git abc1234 clean)
Host:        macos aarch64 (16 cores)
PID:         86925
Cwd:         /Users/me/projects/demo
Args:        verum build ./src/main.vr

Context:
  command:    build
  input:      ./src/main.vr

Breadcrumbs (most recent last):
  [  1611ms] compiler.run_native_compilation     ./src/main.vr   [thread=verum-main]
  [   313ms] compiler.phase.generate_native      ./src/main.vr   [thread=verum-main]
  [    12ms] compiler.codegen.vbc_to_llvm        project          [thread=verum-main]

Backtrace:
   …

Environment (filtered):
  HOME=/Users/me
  LANG=en_US.UTF-8
  TMPDIR=/Users/me/.tmp
  RUST_BACKTRACE=1
===================================================================
```

### Ví dụ `.json` {#json-example}

```json
{
  "schema_version": 1,
  "report_id": "1538d-19da2a45011-0",
  "timestamp_ms": 1776550170641,
  "kind": { "type": "signal", "name": "SIGSEGV", "signo": 11 },
  "message": "received fatal signal SIGSEGV (11)",
  "location": null,
  "backtrace": "…",
  "thread_name": "verum-main",
  "breadcrumbs": [
    { "phase": "compiler.run_native_compilation", "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 1611 },
    { "phase": "compiler.phase.generate_native",  "detail": "./src/main.vr", "thread": "verum-main", "age_ms": 313  }
  ],
  "context": { "command": "build", "input_file": "./src/main.vr" },
  "environment": {
    "verum_version": "0.1.0",
    "build_profile": "release",
    "build_target":  "aarch64-apple-darwin",
    "build_rustc":   "rustc 1.93.0",
    "build_git_sha": "abc1234",
    "build_git_dirty": "clean",
    "os": "macos",
    "arch": "aarch64",
    "cpu_cores": 16,
    "pid": 86925,
    "cwd": "/Users/me/projects/demo",
    "argv": ["verum", "build", "./src/main.vr"],
    "env": { "HOME": "/Users/me", "RUST_BACKTRACE": "1", … }
  }
}
```

## Dấu vết ngữ cảnh (Breadcrumbs) {#breadcrumbs}

Pipeline gắn các dấu vết ngữ cảnh RAII cho những pha chính của nó — chuỗi
tên pha và chi tiết theo từng pha dẫn tới sự cố.
Các pha tiêu biểu:

| Pha | Thời điểm |
|-------|------|
| `compiler.run_native_compilation` | Trình điều khiển dựng AOT |
| `compiler.phase.stdlib_loading` | thư viện chuẩn nhúng |
| `compiler.phase.project_modules` | các mô-đun anh em |
| `compiler.phase.load_source` / `.parse` | giao diện đầu vào (front-end) |
| `compiler.phase.type_check` | suy luận kiểu |
| `compiler.phase.verify` | kiểu tinh chỉnh / SMT |
| `compiler.phase.cbgr_analysis` | phân tích tầng CBGR |
| `compiler.phase.ffi_validation` | kiểm tra ranh giới FFI |
| `compiler.phase.rayon_fence` | đợi các worker rayon trước khi chuyển sang LLVM |
| `compiler.phase.generate_native` | sinh mã LLVM |
| `compiler.codegen.vbc_to_llvm` | hạ tầng VBC → LLVM bên trong |
| `compiler.phase.interpret` | Tầng 0 (trình thông dịch VBC) |

Mã nguồn bên thứ ba nhúng `verum_compiler` / `verum_vbc` có thể
đẩy dấu vết ngữ cảnh của riêng mình bằng cách lấy một guard theo phạm vi từ
`verum_error::breadcrumb::enter("mytool.stage", file_path)` (API crate Rust của trình biên dịch). Guard
tự động được giải phóng khi thoát phạm vi, nhờ đó dấu vết ngữ cảnh
không thể tồn tại lâu hơn tác vụ bao quanh nó.

Chuỗi dấu vết bị giới hạn (64 mục) và được phản chiếu sang một
bản chụp liên luồng để trình xử lý tín hiệu vẫn có thể đính kèm ngay cả
khi không thể truy cập TLS của luồng gây lỗi.

## Dữ liệu nhạy cảm {#sensitive-data}

Trình báo cáo thận trọng về những gì nó thu thập:

- `argv`, `cwd`, và chi tiết dấu vết ngữ cảnh được **giữ nguyên văn**
  trong báo cáo trên đĩa. Chúng dành cho nhà phát triển đã chạy
  bản dựng — báo cáo lưu cục bộ, không tự động tải lên.
- Biến môi trường được lọc. Chỉ `VERUM_*`, `RUST*`,
  `CARGO*`, và một danh sách cho phép được chọn lọc (`HOME`, `USER`, `LANG`,
  `TERM`, `TMPDIR`, `LLVM_*`, v.v.) được giữ lại. Bất kỳ biến nào có tên
  chứa `PASSWORD`, `SECRET`, `TOKEN`, `APIKEY`, `PRIVATE`,
  `SESSION`, `COOKIE`, `CREDENTIAL`, `AUTH`, hoặc `PASSPHRASE` đều bị
  thay thế bằng `<redacted>` ngay cả khi tên đó nằm trong danh sách cho phép.

Khi chia sẻ báo cáo ra bên ngoài, hãy dùng `--scrub-paths` để thay thế
`$HOME` bằng `~` và tên người dùng hiện tại bằng `<user>` trong đầu ra
được xuất. Bản gốc trên đĩa không bị sửa đổi.

## Lệnh `verum diagnose` {#the-verum-diagnose-command}

```bash
verum diagnose <subcommand> [options]
```

### `list` {#list}

Liệt kê các báo cáo gần đây trong `~/.verum/crashes/`, mới nhất trước, kèm
một dòng tóm tắt cho mỗi báo cáo (loại, thông điệp, bản dựng, pha cuối cùng được biết).

```bash
verum diagnose list                # 20 báo cáo gần nhất
verum diagnose list --limit 50     # mở rộng giới hạn
```

### `show` {#show}

In toàn bộ báo cáo ra stdout. Mặc định chọn báo cáo mới nhất.

```bash
verum diagnose show                                # tệp .log mới nhất
verum diagnose show path/to/report.log
verum diagnose show --json                         # dạng có cấu trúc
verum diagnose show --scrub-paths                  # bản hiển thị an toàn để chia sẻ
```

### `bundle` {#bundle}

Đóng gói các báo cáo gần đây (cả `.log` và `.json`) thành một tệp
`.tar.gz` duy nhất phù hợp để đính kèm vào issue. Một tệp README bên trong
gói lưu trữ giải thích nơi tải tệp lên.

```bash
verum diagnose bundle                              # 5 báo cáo gần nhất → ./verum-crash-bundle-<ts>.tar.gz
verum diagnose bundle --recent 3 -o report.tgz
verum diagnose bundle --scrub-paths                # làm sạch mọi tệp trong gói lưu trữ
```

`--scrub-paths` ghi lại từng tệp được đóng gói — bản gốc trong
`~/.verum/crashes` vẫn nguyên vẹn.

### `submit` {#submit}

Mở một GitHub issue mới thông qua CLI `gh`. Đường dẫn luôn được làm sạch
trước khi tải lên; đường dẫn `.tar.gz` được in ra để người dùng tự đính kèm
thủ công (CLI `gh` không hỗ trợ đính kèm tệp ngay lúc tạo issue).

```bash
verum diagnose submit                                # verum-lang/verum
verum diagnose submit --repo my/fork --recent 3
verum diagnose submit --dry-run                      # in câu lệnh gh sẽ gọi
```

Yêu cầu đã chạy `gh auth login`.

### `env` {#env}

In bản chụp môi trường bản dựng/máy chủ mà trình báo cáo đã thu thập
tại thời điểm cài đặt — hữu ích khi chẩn đoán câu hỏi "tôi đang chạy `verum` nào"
mà không cần phải có sự cố xảy ra.

```bash
verum diagnose env
verum diagnose env --json
```

### `clean` {#clean}

Xóa mọi báo cáo trong `~/.verum/crashes/`.

```bash
verum diagnose clean          # hỏi xác nhận
verum diagnose clean --yes    # không hỏi xác nhận
```

## Hồ sơ thông tin gỡ lỗi {#debug-info-profile}

Hồ sơ chính `[profile.release]` vẫn được strip để tối ưu kích thước tệp nhị phân và
độ ổn định khi chạy (giữ DWARF trong bản release sẽ làm tái phát lỗi tranh chấp
đăng ký pass LLVM trên macOS — xem lưu ý bên dưới). Một hồ sơ riêng biệt
giữ lại bảng dòng (line tables) để dấu vết ngăn xếp trong báo cáo sự cố phân giải được thành
`file:line`:

```bash
cargo build --profile release-debug-tables --bin verum
```

Lệnh này tạo ra `target/release-debug-tables/verum` cùng một gói ngoài
`.dSYM` (macOS) hoặc `.dwp` (Linux) nằm cạnh tệp nhị phân. Kích thước tệp nhị phân chính
không đổi; dữ liệu bổ sung nằm trong gói ngoài, và crate `backtrace`
sẽ tự động tra cứu gói này khi phân giải khung ngăn xếp.

Hãy cung cấp bản dựng `debug-tables` cho người dùng đang phân loại một lỗi
được báo cáo; giữ bản dựng `release` chính trên các luồng chạy chính thức. **Không**
gộp `debug = "line-tables-only"` vào `[profile.release]` — các pass phát sinh DWARF
bổ sung sẽ mở rộng bề mặt khởi tạo lười (lazy-init) vốn tranh chấp với
đường đánh thức worker rayon, làm tái phát tỷ lệ SIGSEGV ~70 % ở bước
sinh mã `phase_generate_native`.

## Nối chuỗi panic hook của riêng bạn {#chaining-your-own-panic-hook}

`crash.install` nối chuỗi vào bất kỳ hook nào đã được thiết lập trước đó. Nếu
bạn cần các chỉ số panic tùy chỉnh bên cạnh báo cáo sự cố, hãy
cài đặt hook của riêng bạn trước rồi mới gọi
`verum_error.crash.install(...)` — trình báo cáo sự cố sẽ chuyển tiếp
cho hook đã cài trước đó trước khi thực hiện công việc của riêng mình.

Bản thân CLI Verum theo mặc định **không** cài đặt `PanicLogger` chuẩn
từ `verum_error.panic_handler`. Đo chuẩn hiệu năng cho thấy
hook bổ sung làm mất ổn định đáng kể các bản dựng release trên
đường tranh chấp sinh mã; báo cáo có cấu trúc do trình báo cáo sự cố tạo ra
đã chứa mọi thứ mà `PanicLogger` ghi lại,
cộng thêm chuỗi dấu vết ngữ cảnh và bản chụp môi trường.

## Lưu ý về an toàn tín hiệu {#signal-safety-caveats}

Trình báo cáo chỉ đạt mức an toàn tín hiệu bất đồng bộ theo nỗ lực tốt nhất (best-effort async-signal-safe), không tuyệt đối nghiêm ngặt. Nó:

- cài đặt trên một ngăn xếp tín hiệu thay thế (`sigaltstack`) để lỗi tràn ngăn xếp
  vẫn đi tới được trình xử lý;
- tạo sẵn thư mục báo cáo tại thời điểm cài đặt;
- dùng crate `backtrace` để thu thập khung ngăn xếp ngay từ đường dẫn tín hiệu
  (lựa chọn thực dụng — không hoàn toàn sig-safe nhưng hoạt động ổn trong thực tế với
  các công cụ phát triển);
- phát lại tín hiệu gốc sau khi ghi báo cáo để hạt nhân hệ điều hành
  vẫn tạo core dump nếu `ulimit -c` cho phép.

Một lỗi phần cứng nghiêm trọng có thể khiến bộ cấp phát toàn cục bị nhiễm độc (poisoned); trong trường hợp đó
việc ghi JSON có thể thất bại và chỉ còn lại thông báo ngắn trên stderr.
Thông báo đó vẫn chứa mã báo cáo (`report ID`) để một lần chạy sau có thể
đối chiếu hai sự kiện.

## Cấu hình {#configuration}

Tất cả các hành vi trên được điều khiển bởi
`verum_error.crash.CrashReporterConfig`:

| Trường | Mặc định | Nội dung điều khiển |
|-------|---------|------------------|
| `app_name` | `"verum"` | Chuỗi thương hiệu nguyên văn xuất hiện ở năm vị trí: tiêu đề log `=== {Titlecased} crash report ===` (chữ cái đầu tự động viết hoa), dòng `Build: {app_name} {ver} (...)` của báo cáo cho người đọc, trường `app_name` trong khối `environment` của vỏ JSON, tiền tố stderr `{app_name}: internal compiler error...`, và gợi ý `` run `{app_name} diagnose bundle` `` hiển thị sau sự cố. Các trình nhúng ghi đè trường này để đổi thương hiệu mọi bề mặt ở một chỗ. |
| `app_version` | `env!("CARGO_PKG_VERSION")` | Phản chiếu vào `EnvSnapshot.verum_version` (giữ nguyên tên này để ổn định lược đồ) và hiển thị trên dòng Build của báo cáo cho người đọc. |
| `build` | `BuildIdentity::default()` | Hồ sơ, target, máy chủ dựng, phiên bản trình biên dịch, bản sửa đổi Git, trạng thái dirty và dấu thời gian của tệp thực thi nhúng. Các trường chưa chỉ định ghi `not supplied`; CLI truyền danh tính nhúng của chính nó. |
| `report_dir` | `None` | Nếu không đặt sẽ dùng `default_report_dir()`: `~/.verum/crashes/` khi phân giải được `HOME` (hoặc `USERPROFILE`), và `$TMPDIR/verum-crashes` khi không phân giải được — container CI không giao diện sẽ rơi vào trường hợp thứ hai. Được tạo tại thời điểm cài đặt để trình xử lý tín hiệu không cần tạo. |
| `retention` | `50` | Các báo cáo cũ hơn sẽ được xoay vòng xóa sau mỗi lần ghi thành công — bộ xoay vòng xóa báo cáo cũ nhất trước theo mtime. |
| `capture_backtrace` | `true` | Đồng thời ép đặt `RUST_BACKTRACE=1` để trình ký hiệu hóa thu thập khung ngăn xếp ngay cả khi người dùng chưa đặt biến môi trường này. |
| `install_signal_handlers` | `true` | Unix: `SIGSEGV` / `SIGBUS` / `SIGILL` / `SIGFPE` / `SIGABRT` trên ngăn xếp tín hiệu thay thế qua `sigaltstack`. Windows: `SetUnhandledExceptionFilter`. Đặt thành `false` nếu tiến trình chủ sở hữu trình xử lý riêng. |
| `redact_sensitive_env` | `true` | Khi là true, các biến môi trường có tên khớp `PASSWORD`/`SECRET`/`TOKEN`/`APIKEY`/`PRIVATE`/`SESSION`/`COOKIE`/`CREDENTIAL`/`AUTH`/`PASSPHRASE` (chuỗi con không phân biệt hoa thường) được hiển thị là `<redacted>` ngay cả khi vượt qua danh sách giữ lại. Chỉ đặt thành `false` trong môi trường phát triển khi bạn cần giá trị môi trường thô. |
| `issue_tracker_url` | `https://github.com/verum-lang/verum/issues/new` | Hiển thị nguyên văn dưới dòng "Please file an issue at:" khi gặp sự cố. Các trình nhúng trỏ URL này về trình theo dõi lỗi riêng của họ. |

Các công cụ hạ nguồn nhúng trình biên dịch nên cài đặt với một
`app_name` + `issue_tracker_url` phù hợp với chúng để các bề mặt báo sự cố
dẫn người dùng tới đúng trình theo dõi lỗi. Trường `app_name` đi qua
mọi bề mặt hiển thị hướng người dùng — tiêu đề log, dòng build,
vỏ JSON, thương hiệu stderr, gợi ý `diagnose bundle` — nên chỉ một
lần ghi đè là đổi thương hiệu toàn bộ trình báo cáo mà không cần chạm vào bất kỳ
mã kết xuất nào:

Trong thực tế, một trình nhúng khởi tạo `CrashReporterConfig`,
đặt `app_name` và `issue_tracker_url` thành định danh riêng của mình, cung cấp
`BuildIdentity` nhúng thông qua `build`, và gọi
`verum_error.crash.install(cfg)`. Thư viện xử lý lỗi không tự suy diễn
danh tính ứng dụng từ quá trình biên dịch của chính nó hay từ các biến môi trường
lúc chạy.

Tiêu đề viết hoa chữ cái đầu, nên `myapp` hiển thị thành
`Myapp`. `app_name` viết thường được dùng nguyên văn trong
tiền tố stderr và gợi ý `diagnose bundle`, phù hợp với
quy ước shell cho tên công cụ viết thường.

## Các tham số cấu hình kết xuất {#render-configuration-knobs}

Các trình nhúng điều khiển trực tiếp `verum_diagnostics::Renderer`
sẽ kiểm soát định dạng đầu ra thông qua `RenderConfig`. Mọi trường được tài liệu hóa
đều được bên tiêu thụ tuân thủ (không có tùy chọn hình thức):

| Trường | Mặc định | Nội dung kiểm soát |
|----------------------|---------|--------------------------------------------------------|
| `colors`             | `true`  | Mã thoát ANSI quanh mức độ nghiêm trọng / khoảng (spans). |
| `context_lines`      | `2`     | Số dòng hiển thị phía trên / phía dưới mỗi dòng được gắn nhãn. |
| `show_line_numbers`  | `true`  | Khi là `false`, lề trái đệm khoảng trắng có cùng độ rộng để căn lề dấu gạch đứng giữ nguyên tính nhất quán cho các bộ phân tích cú pháp hạ nguồn. |
| `max_line_width`     | `120`   | Giới hạn độ dài khi kết xuất dòng mã nguồn. Các dòng dài hơn mức trần được kết xuất kèm hậu tố dấu ba chấm (cắt theo số lượng ký tự an toàn UTF-8). Giá trị `0` tắt cắt ngắn. Giới hạn kích thước chẩn đoán trên các tác vụ mã nguồn rút gọn (minified). |
| `show_source`        | `true`  | Công tắc tổng cho khối trích đoạn tệp. |
| `show_suggestions`   | `true`  | Bật/tắt các gợi ý sửa lỗi trực tiếp. |
| `show_doc_urls`      | `true`  | Bật/tắt phần chân trang URL `verum-lang.org/errors/<code>`. |
| `unicode_output`     | `true`  | Ký tự vẽ khung + mũi tên so với bản dự phòng ASCII. |
| `terminal_width`     | `80`    | Bản sao chỉ đọc qua `Renderer::terminal_width()`. Bản thân trình kết xuất không tự ngắt dòng mềm (terminal làm sẵn việc đó); giá trị này được mở ra để các bộ ghép bên ngoài (máy chủ LSP đóng khung vào JSON-RPC, trình in đẹp của CI) có thể tham chiếu cấu hình hiện hành. |
| `relative_paths`     | `false` | Khi là `true`, tiêu đề trích đoạn tệp cắt tiền tố CWD khỏi các đường dẫn tuyệt đối. Quay về đường dẫn gốc khi gặp bất kỳ lỗi nào (lỗi tra cứu CWD, khác điểm gắn kết hệ thống tệp, đường dẫn không phải con của CWD). |

## Xem thêm {#see-also}

- **[Tham chiếu → Lệnh CLI — `verum diagnose`](/vi/docs/reference/cli-commands#verum-diagnose)** — tham chiếu đầy đủ các cờ.
- **[Hướng dẫn → Xử lý sự cố](/vi/docs/guides/troubleshooting)** — các công thức xử lý lỗi thường gặp.
- **[Cộng đồng → Đóng góp](/vi/docs/community/contributing)** — cách báo cáo lỗi trình biên dịch.
