---
sidebar_position: 5
title: "Các lệnh CLI"
description: "Tài liệu Verum: Các lệnh CLI."
locale: "vi"
canonicalId: "reference/cli-commands"
canonicalSha256: "ec921547928efe8c"
slug: "/vi/docs/reference/cli-commands"
---

# Các lệnh CLI {#cli-commands}

Tài liệu tham chiếu đầy đủ cho lệnh `verum`. Để xem tổng quan theo hướng sử dụng thực tế, hãy xem
**[Công cụ → CLI](/vi/docs/tooling/cli)**.

## Dự án {#project}

### `verum new <name>` {#verum-new}

Tạo một dự án Verum mới.

Các cờ:
- `-p, --profile <application|systems|research>` — hồ sơ ngôn ngữ quy định các tính năng khả dụng.
- `-t, --template <binary|library|web-api|cli-app>` — mẫu dự án cần khởi tạo (mặc định `binary`).
- `--lib` — tạo dự án thư viện (viết tắt của `--template library`).
- `--vcs <git|none>` — hệ thống quản lý phiên bản cần khởi tạo (mặc định `git`).
- `--path <DIR>` — tạo dự án tại một thư mục tùy chọn thay vì `./<name>`.

### `verum init --profile <PROFILE>` {#verum-init-profile}

Khởi tạo một dự án Verum trong thư mục hiện tại.

Các cờ:
- `-p, --profile <application|systems|research>` (bắt buộc) — hồ sơ ngôn ngữ quy định các tính năng khả dụng.
- `-t, --template <binary|library|web-api|cli-app>` — mẫu dự án cần khởi tạo (mặc định `binary`).
- `--lib` — tạo dự án thư viện (viết tắt của `--template library`).
- `--force` — ghi đè lên tệp `verum.toml` đã tồn tại.
- `--name <NAME>` — ghi đè tên dự án (mặc định: tên thư mục hiện tại).

### `verum deps add <name>` {#verum-deps-add}

Thêm một phần phụ thuộc. Các cờ:
- `--version <version>` — ghim phiên bản.
- `--dev` — phần phụ thuộc chỉ dành cho phát triển.
- `--build` — phần phụ thuộc chỉ dành cho biên dịch.

### `verum deps remove <name>` {#verum-deps-remove}

Gỡ bỏ một phần phụ thuộc.

Các cờ: `--dev`, `--build` — gỡ bỏ khỏi mục dev/build.

### `verum deps update [<package>]` {#verum-deps-update}

Cập nhật các phần phụ thuộc (tất cả hoặc một gói cụ thể).

### `verum deps list` {#verum-deps-list}

Các cờ:
- `--tree` — hiển thị dưới dạng cây.

## Biên dịch và chạy {#build-run}

### `verum build` {#verum-build}

`verum build [PATH]` biên dịch một dự án hoặc một tệp `.vr` riêng lẻ. Bỏ qua `PATH` để dựng dự án hiện tại.

Các cờ:
- `--profile <NAME>` — tên cấu hình biên dịch (build profile).
- `--refs <managed|checked|mixed>` — chế độ an toàn tham chiếu (`managed`, `checked`, hoặc `mixed`).
- `--release` — chọn cùng hồ sơ với `--profile release`. Dự án mặc định dùng `dev`.
- `--target <triple>` — biên dịch chéo (cross-compile).
- `--target-cpu <CPU>` — Chọn mẫu CPU đích. Với bo mạch AVR, hãy chọn đúng mẫu vi điều khiển trên bo mạch, ví dụ `atmega328p`.
- `--target-features <FEATURES>` — Phân tách các tính năng bằng dấu phẩy, không chèn khoảng trắng và thêm `+` hoặc `-` ở đầu để bật hoặc tắt. Dùng `=` nếu giá trị bắt đầu bằng dấu trừ. Hai tùy chọn này ghi đè `[llvm].target_cpu` và `[llvm].target_features` độc lập với nhau.
- `--features <list>` — bật các tính năng.
- `--all-features`, `--no-default-features`.
- `-j <N>` / `--jobs <N>` — số tác vụ song song.
- `--timings` — báo cáo thời gian theo từng pha.
- `--verify <strategy>` — ghi đè chiến lược kiểm chứng
  (`runtime | static | formal | fast | thorough | certified | synthesize`).
- `--smt-stats` — in dữ liệu đo từ xa (telemetry) về định tuyến kiểm chứng sau khi biên dịch.
- `--lto <thin|full>`, `--static-link`, `--strip`, `--strip-debug`.
- `--emit-obj` — Tạo tệp đối tượng có thể tái định vị (`.o`) mà không liên kết. Không dùng chung với `--emit-asm`, `--emit-llvm`, `--emit-bc` hoặc `--emit-vbc`.
- `--emit-asm` — Xuất mã hợp ngữ (`.s`) cho đích đã chọn mà không liên kết.
- `-o <FILE>` / `--output <FILE>` — Chỉ định tệp đầu ra khi dùng `--emit-obj` hoặc `--emit-asm`. Chọn đường dẫn khác với tệp đầu vào. Đường dẫn tương đối lấy thư mục chạy lệnh làm gốc.
- `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc`.
- `--windows-subsystem <console|gui>` — hệ thống con PE trên Windows (`console` mặc định hoặc `gui`; bị bỏ qua trên các mục tiêu không phải Windows).
- `--keep-temps` — giữ lại các sản phẩm trung gian.
- `--deny-warnings`, `--strict-intrinsics`, `--strict-codegen`, `--lenient`.
- `-D <lint>`, `-W <lint>`, `-A <lint>`, `-F <lint>`.

Để yêu cầu tài liệu cho API công khai và phát hiện nội dung không nhất quán trước khi sinh mã, hãy biên dịch dự án hoặc một tệp `.vr` với các tùy chọn sau.

```bash
verum build -D missing_docs -D missing_param_docs -D doc_integrity
```

| Mã | Quy tắc biên dịch | Mặc định | Cách sửa |
| --- | --- | --- | --- |
| `DOC001` | `missing_docs` | `-A` | Thêm mô tả bằng `///` ngay trên khai báo công khai. |
| `DOC002` | `doc_integrity` | `-W` | Liên kết như `[Type](#Type)` phải trỏ đến đúng một khai báo có thể truy cập trong cùng mô-đun. |
| `DOC003` | `doc_integrity` | `-W` | Sau `@param`, ghi tên tham số đúng như trong khai báo và phần mô tả trên cùng một dòng. Chỉ ghi mỗi tham số một lần. |
| `DOC004` | `missing_param_docs` | `-A` | Thêm `@param value mô tả` cho từng tham số có tên, dùng đúng tên trong chữ ký. |
| `DOC005` | `doc_integrity` | `-W` | Sửa cú pháp trong khối mã `verum,check`. Trình phân tích bỏ qua các ví dụ `verum` thông thường. |
| `DOC006` | `doc_integrity` | `-W` | Gán cho mỗi khai báo công khai một điểm neo riêng trong tài liệu. |

`-A` tắt quy tắc, `-W` đưa ra cảnh báo, còn `-D` và `-F` làm quá trình biên dịch thất bại khi có vi phạm. Mức nghiêm ngặt nhất được ưu tiên. `-D warnings` chuyển cảnh báo thành lỗi mà không kích hoạt các quy tắc đã tắt bằng `-A`.

### `verum run [FILE]` {#verum-run-file}

Chạy một tệp `.vr` đơn lẻ (mặc định dùng trình thông dịch), một thư mục dự án (theo
`[codegen].tier` đã cấu hình, mặc định là `aot`), hoặc `-` để thực thi một script từ
đầu vào chuẩn.

Các cờ:
- `-e, --eval <EXPR>` — đánh giá trực tiếp mã Verum nội tuyến hoặc một biểu thức
  trong bộ nhớ (biểu thức thuần tự động in kết quả; script nhiều câu lệnh chạy nguyên văn).
- `--interp` — chạy qua trình thông dịch VBC (mã byte Verum) Tầng 0 (ghi đè tầng của dự án).
- `--aot` — biên dịch sang mã máy gốc qua LLVM AOT và chạy; loại trừ lẫn nhau với `--interp`.
- `--tier <interpret|aot>` — bộ chọn tầng thực thi tường minh, ghi đè `[codegen].tier`.
- `-r, --release` — áp dụng thiết lập `release` và giữ nguyên tầng thực thi đã chọn. Giá trị `[profile].opt-level` được chỉ định rõ trong tập lệnh có ưu tiên cao hơn.
- `--timings` — ghi đường thực thi thực tế và thời gian đã dùng vào `stderr`, kể cả khi dùng bộ nhớ đệm. Với AOT, phép đo kết thúc trước khi chương trình mã máy bắt đầu.
  Chạy lại `verum run --interp --timings .` tại thư mục gốc của dự án. `ProjectCachedVbc` cho biết
  trình thông dịch đã dùng lại mã byte trong bộ nhớ đệm. `ProjectInterpreter` cho biết Verum đã
  biên dịch lại dự án.
  Khi chạy trên máy ảo, `stderr` còn hiển thị `Baseline JIT` kèm JSON, kể cả khi dùng lại mã byte trong bộ nhớ đệm. `policy` cho biết quyền thực thi, `code_bytes` đếm số byte đã sinh và `returned` đếm số lần trả quyền điều khiển về máy ảo theo luồng logic, kể cả khi thoát vòng lặp bình thường.
- `--allow <SCOPE>` (có thể lặp lại) — thêm một cấp phép cho script (`<kind>[=<targets>]`,
  ví dụ `fs:read=./data`, `net=api.example.com:443`, `env=APP_MODE`).
- `--allow-all` — cấp vô điều kiện mọi loại quyền cho script; loại trừ lẫn nhau với `--deny-all`.
- `--deny-all` — thu hồi mọi quyền của script, bao gồm cả các quyền khai báo trong frontmatter; loại trừ lẫn nhau với `--allow-all`.
- `--stdin-filepath PATH` — phân giải đầu vào chuẩn được thông dịch (`-`) như tệp dự án này
  mà không ghi ra đĩa, bao gồm các lệnh nhập (import) trong dự án của nó.
- `--stdin-mode source|script` — chính sách phân tích cú pháp cho đầu vào chuẩn đó. `source`
  giữ nguyên khai báo mô-đun và phần đầu script; `script` cũng cho phép các câu lệnh trần
  ở cấp cao nhất. Yêu cầu `--stdin-filepath`; khi bỏ qua chế độ này, mặc định script stdin
  của CLI được giữ nguyên. Các tệp được nhập giữ nguyên chế độ đã khai báo trong mã nguồn.
- Các đối số sau `--` được chuyển tiếp tới chương trình.
- `--runtime-report FILE` — ghi lại các lỗi CBGR (tham chiếu thế hệ dựa trên quyền năng) có giới hạn,
  các phép đo điều phối phương thức VBC, và kết quả tác vụ bất đồng bộ; yêu cầu `--interp` và một tệp mã nguồn,
  đầu vào chuẩn (`-`) hoặc biểu thức (`-e`), không áp dụng cho lần chạy dự án.
  Đầu ra phải là một tệp mới; các tệp đã tồn tại và liên kết tượng trưng (symlink) đều bị từ chối.
- `--runtime-run-id ID` — định danh lần chạy tùy chọn cho `--runtime-report`;
  nếu không chỉ định, một UUID sẽ được tạo. Chấp nhận 1–128 ký tự chữ cái ASCII, chữ số, `-`, `_` hoặc `.`.

Báo cáo thời gian chạy nhận diện riêng biệt các byte mã nguồn được gửi và mã nguồn đã chuẩn bị
của CLI. Với `-e`, mã nguồn được gửi là câu lệnh `print` được sinh ra.
Việc trình biên dịch từ chối khiến các quan sát không khả dụng; việc chấm dứt tiến trình có thể
để lại một báo cáo chưa hoàn chỉnh. Bên tiêu thụ phải kiểm tra schema, định danh lần chạy và mã băm nguồn
trước khi sử dụng. Xem [quan sát thời gian chạy trong Studio](../tooling/studio.md#inspect-runtime-diagnostics)
để biết giới hạn thu thập và điều hướng mã nguồn. Các quan sát thời gian chạy không chứng minh
tính an toàn bộ nhớ cho các nhánh chưa được thực thi.

### `verum check [PATH]` {#verum-check-path}

Chỉ kiểm tra kiểu.

Các cờ:
- `--workspace` — kiểm tra mọi thành viên trong không gian làm việc.
- `--parse-only` — dừng tường minh sau khi kiểm tra cú pháp.
- `--script` — cho phép các câu lệnh ở cấp cao nhất trong tệp đầu vào đã chọn; không thể
  dùng cho cả dự án hoặc cùng với `--workspace`.

Kiểm tra thông thường thực hiện phân tích kiểu. Các chú thích của trình chạy kiểm thử như `@skip`,
`@test: parser` hoặc `@expect` không làm thay đổi bước kiểm tra của trình biên dịch.

Các lần kiểm tra dự án sạch (`0` lỗi) được lưu đệm trên đĩa tại
`target/.verum-check-cache/v1.bin` (`CheckCache`), đánh khóa theo dấu vân tay dự án BLAKE3
bao gồm định danh tệp nhị phân trình biên dịch, định danh thư viện chuẩn được phân giải và
các ghi đè, các tùy chọn target/cfg/verify/language, các byte manifest, và mọi bộ
`(module_path, physical_path, content_blake3)` đã sắp xếp trên toàn dự án và các cog
phụ thuộc đường dẫn cục bộ. Các lần chạy thất bại không bao giờ được lưu đệm; các lần chạy sạch có cảnh báo
sẽ phát lại chính xác các chẩn đoán đã tuần tự hóa khi trúng bộ nhớ đệm. Đặt `VERUM_NO_CHECK_CACHE=1` để bỏ qua bộ nhớ đệm.

### `verum test` {#verum-test}

Phát hiện các hàm `@test`, `@property`, và `@test_case` trong `tests/` và `core-tests/`
và chạy chúng dựa trên kho lưu trữ thư viện chuẩn biên dịch sẵn được nhúng trong tệp nhị phân
(`runtime.vbca` và `runtime.core_metadata`), không cần thư mục mã nguồn `core/`
liền kề. Tầng thực thi được điều khiển bởi `--interp` / `--aot` (mặc định:
AOT; các kiểm thử thuộc tính luôn đi qua trình thông dịch bất kể cờ nào
— xem **[Công cụ → Kiểm thử thuộc tính](/vi/docs/tooling/property-testing)**).

Chỉ khi gói có tên `core` và nằm trong thư mục `core/` chứa `mod.vr` thì Verum mới tìm thêm trong `../core-tests/`.

Lọc:
- `--filter <STR>` — khớp chuỗi con trên tên kiểm thử.
- `--exact` — yêu cầu khớp toàn bộ thay vì chuỗi con.
- `--skip <PATTERN>` — loại trừ các kiểm thử có tên chứa `PATTERN`; có thể lặp lại.
- `--include-ignored` — chạy tất cả kiểm thử, bao gồm cả các kiểm thử đánh dấu `@ignore`.
- `--ignored` — CHỈ chạy các kiểm thử đánh dấu `@ignore`.
- `--list` — in danh sách kiểm thử phát hiện được rồi thoát mà không chạy.

Tầng:
- `--interp` — trình thông dịch Tầng 0. Khi chọn nhiều tệp kiểm thử, Verum thường khởi chạy một tiến trình riêng cho mỗi tệp.
- `--aot` — tệp nhị phân gốc Tầng 1 cho từng kiểm thử (mặc định).
- `--tier interpret|aot` — tương tự, dạng đầy đủ.

Thời gian chạy:
- `--release`.
- `--nocapture` — không chặn stdout/stderr.
- `--test-threads <N>` — Các lần chạy `--interp` và `--aot` dùng cùng thư mục trạng thái chia sẻ hai vị trí xử lý. Dùng `--test-threads 1` để chạy tuần tự bộ kiểm thử.
- `--coverage` — bật ghi đo độ phủ bộ đếm đầu hàm trên các tệp nhị phân kiểm thử AOT (không xuất profile ra ngoài).

Đầu ra:
- `--format pretty|terse|json|junit|tap|sarif` (mặc định `pretty`).
  `json` là NDJSON (một sự kiện mỗi kiểm thử cộng thêm một bản tóm tắt). `junit`, `tap`,
  và `sarif` lược bỏ phần mở đầu và xuất một tài liệu duy nhất có thể phân tích cú pháp
  để CI tiếp nhận.

### `verum bench` {#verum-bench}

Phát hiện các hàm `@bench` và đo thời gian từng hàm bằng cách
lấy mẫu theo ngân sách thời gian (quy ước Criterion).

Lọc:
- `--filter <STR>`.

Tầng:
- `--interp` / `--aot` / `--tier interpret|aot` — mặc định AOT.
  Trình thông dịch chạy trong cùng tiến trình (không cần `fn main()`); AOT tổng hợp
  một tệp nhị phân điều khiển cho mỗi hàm `@bench`.

Lấy mẫu:
- `--warm-up-time <SECS>` (mặc định `3.0`).
- `--measurement-time <SECS>` (mặc định `5.0`).
- `--min-samples <N>` (mặc định `10`).
- `--max-samples <N>` (mặc định `100`).
- `--sample-size <N>` — số lần lặp cố định (ghi đè ngân sách thời gian).

Đầu ra:
- `--format table|json|csv|markdown` (mặc định `table`).
  Các thống kê được báo cáo: trung vị (median), trung bình (mean), độ lệch chuẩn (stddev), MAD, khoảng tin cậy bootstrap 95 %,
  số điểm ngoại lai Tukey 1.5×IQR.

Đường cơ sở:
- `--save-baseline <NAME>` → `target/bench/<NAME>.json`.
- `--baseline <NAME>` — so sánh chênh lệch lần chạy hiện tại với đường cơ sở đã lưu.
- `--noise-threshold <PCT>` (mặc định `2.0`) — ngưỡng phần trăm mà dưới mức đó
  sự suy giảm hiệu năng được phân loại là nhiễu.

### `verum fmt` {#verum-fmt}

Các cờ:
- `--check` — báo lỗi nếu chưa được định dạng chuẩn (chế độ CI).
- `--stdin` — đọc mã nguồn từ đầu vào chuẩn và ghi kết quả đã định dạng ra stdout.
- `--stdin-filename <PATH>` — tên tệp dùng cho chẩn đoán khi đọc từ `--stdin`.
- `--threads <N>` — số lượng luồng worker khi định dạng nhiều tệp.
- `--on-parse-error <MODE>` — hành vi khi một tệp không thể phân tích cú pháp (`fallback`, `skip` hoặc `error`; mặc định `fallback`).
- `--verbose`.

### `verum lint` {#verum-lint}

Bộ phân tích tĩnh của Verum. Có thể cấu hình qua khối `[lint]`
trong `verum.toml`; xem **[Tham chiếu → Cấu hình lint](/vi/docs/reference/lint-configuration)**
để biết đầy đủ lược đồ (mức độ nghiêm trọng theo quy tắc, hồ sơ cấu hình, ghi đè theo từng tệp,
phân tầng kiến trúc, quy ước đặt tên, cùng các khối chính sách kiểu tinh chỉnh /
năng lực / ngữ cảnh / tầng CBGR / kiểm chứng đặc thù của Verum).

Các cờ (mở rộng từ `--fix` / `--deny-warnings` hiện có):

- `--fix` — áp dụng tự động sửa lỗi khi khả dụng.
- `--deny-warnings` — mọi cảnh báo đều trở thành lỗi (cổng kiểm soát CI).
- `--profile <NAME>` — áp dụng `[lint.profiles.<NAME>]`. Cũng có thể chọn
  qua biến môi trường `VERUM_LINT_PROFILE`.
- `--explain <RULE>` — in tài liệu của quy tắc, ví dụ về
  các vi phạm, và cách sửa được khuyến nghị.
- `--open` — mở trang tài liệu trực tuyến của quy tắc trong trình duyệt
  hệ thống (yêu cầu `--explain <RULE>`).
- `--inspect` — kiểm tra mã nguồn không gian làm việc đã lưu và xuất báo cáo
  JSON gắn với phiên bản cùng các chỉnh sửa đã duyệt (loại trừ lẫn nhau với các cờ lint chuẩn).
- `--list-rules` — mọi quy tắc đã biết + danh mục và mức độ nghiêm trọng
  mặc định của nó.
- `--validate-config` — chỉ chạy trình xác thực của bộ nạp cấu hình;
  thoát với mã 0 / khác 0. Dùng trong các hook pre-commit.
- `--since <GIT_REF>` — chỉ lint các tệp đã thay đổi kể từ ref đó
  (`HEAD~1`, `origin/main`, `abc123`, …).
- `--severity <LEVEL>` — báo cáo từ mức này trở lên
  (`error | warn | info | hint`).
- `--format <FMT>` — `pretty` (mặc định) | `human` | `json` | `sarif` |
  `github-actions` (`gha`) | `tap`.
- `--watch` — tự động lint lại khi tệp thay đổi. Quét ban đầu chạy trước, sau đó
  bộ theo dõi chống dội sự kiện hệ thống tệp (300 ms) và chạy lại
  quy trình. Các dòng biểu ngữ (`Watching for changes`, `change detected`)
  được ghi ra stderr.
- `--watch-clear` — tương tự `--watch` nhưng xóa màn hình trước
  mỗi lần chạy lại (ANSI `2J` + đưa con trỏ về đầu).
- `--threads <N>` — số luồng worker rayon cho pha xử lý từng tệp.
  `0` = tuần tự (hỗ trợ gỡ lỗi). Mặc định bằng số CPU logic.
- `--no-cache` — bỏ qua bộ nhớ đệm băm theo từng tệp cho lần chạy này
  (cũng có thể dùng `VERUM_LINT_NO_CACHE=1`).
- `--clean-cache` — xóa sạch `target/lint-cache/` và thoát. Có tính lũy đẳng.
- `--baseline <FILE>` — đọc một tập triệt tiêu đã ghi sẵn; các vấn đề hiện tại
  khớp với một mục sẽ bị ẩn (kèm một dòng đếm số lượng).
- `--write-baseline` — chụp nhanh tập vấn đề của lần chạy hiện tại vào
  `.verum/lint-baseline.json` (hoặc đường dẫn truyền qua `--baseline`)
  và thoát với mã 0 bất kể số lượng vấn đề.
- `--no-baseline` — tắt đường dẫn đọc đường cơ sở ngay cả khi tệp tại đường dẫn mặc định
  tồn tại.
- `--max-warnings <N>` — đánh dấu lần chạy thất bại nếu số cảnh báo vượt quá `N`
  (ghi đè `--deny-warnings` khi cả hai được đặt; `N=0` tương đương hoàn toàn với `--deny-warnings`).
- `--new-only-since <GIT_REF>` — tương tự `--since`, nhưng lọc bỏ thêm
  các vấn đề đã có mặt tại `<GIT_REF>` —
  chỉ hiển thị các vấn đề mới phát sinh bởi nhánh hiện tại (loại trừ lẫn
  nhau với `--since`).
- `--list-groups` — liệt kê mọi nhóm lint (`verum::correctness`,
  `verum::strict`, `verum::pedantic`, `verum::nursery`,
  `verum::deprecated`) và các quy tắc mà mỗi nhóm chứa.

Ghi đè mức độ nghiêm trọng theo từng quy tắc cho `verum lint` được cấu hình
trong `[lint.severity]` của `verum.toml` hoặc bằng các thuộc tính `@allow` /
`@warn` / `@deny` trong mã nguồn; các cờ `-D` / `-W` / `-A` / `-F` áp dụng
cho các lint trình biên dịch của `verum build` chứ không áp dụng cho `verum lint`.

#### Thứ tự xuất kết quả với `--format json` {#output-ordering-with-format-json}

Khi `--format json` có hiệu lực VÀ không đặt `--baseline` /
`--write-baseline` / `--fix`, `verum lint` chạy ở
**chế độ luồng (streaming mode)**: chẩn đoán của từng tệp được đẩy ra stdout ngay
khi pha xử lý từng tệp của tệp đó hoàn tất. Thứ tự là
không xác định (theo thứ tự hoàn thành của luồng worker). Định danh ổn định theo lược đồ
là `(rule, file, line, column)`; bên tiêu thụ cần danh sách đã sắp xếp
có thể sắp xếp hậu kỳ theo các khóa đó. Các định dạng khác (pretty /
human / sarif / tap / gha) và các nhánh baseline / fix được đệm
thành một khối duy nhất theo thứ tự đã sắp xếp hiện có.

### `verum doc` {#verum-doc}

Chạy lệnh từ thư mục gốc của dự án. Trình tạo tài liệu đọc phần tổng quan mô-đun từ `//!` và mô tả từ `///` hoặc `@doc` trong `src/**/*.vr`. Các tệp `.md` riêng lẻ không được xử lý.

- `--format <html|markdown|md|json>` — Mục lục API công khai và các trang mô-đun được ghi vào `target/doc`. Tệp mục lục mặc định là `index.html`, cả hai cách viết Markdown đều tạo `index.md`, còn JSON tạo `index.json`.
- `--document-private-items` — Bao gồm khai báo riêng tư và lưu kết quả riêng trong `target/doc-private`. Chỉ xuất bản thư mục API công khai.
- `--open` — Mở mục lục sau khi tạo tài liệu thành công.
- `--no-deps` — Chỉ xuất tài liệu của dự án hiện tại. Đây cũng là hành vi mặc định.

Các vấn đề trong tài liệu sẽ có thông báo chẩn đoán. Nếu phân tích cú pháp mã nguồn thất bại, lệnh giữ lại các trang chưa đầy đủ (`"partial": true` trong JSON) và trả về mã thoát khác 0. Trình tạo tài liệu không kiểm tra kiểu hay chạy ví dụ. Chú thích xác minh ghi lại yêu cầu kiểm tra. Hãy xem kết quả chứng minh riêng.

### `verum doc-render` {#verum-doc-render}

Trình sinh tài liệu bài báo tự động — kết xuất một tập hợp
các tài liệu `.vr` có tham chiếu chéo (định lý, trích dẫn) thành một sản phẩm duy nhất
có thể xuất bản. Các lệnh con:

- `render` — kết xuất tập tài liệu thành một tài liệu duy nhất.
- `graph` — xuất đồ thị trích dẫn (bên trích dẫn → bên được trích dẫn).
- `check-refs` — kiểm tra các tham chiếu chéo bị hỏng và **thoát khác 0** khi
  có bất kỳ trích dẫn treo nào (thân thiện với CI).

Các cờ chung: `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum clean` {#verum-clean}

Các cờ:
- `--all` — xóa cả các bộ nhớ đệm, không chỉ `target/`.

### `verum watch [COMMAND]` {#verum-watch-command}

Theo dõi các thay đổi mã nguồn và biên dịch lại dự án (`build`, `test`, `run`) hoặc
chạy lại một script `.vr` độc lập. `COMMAND` mặc định là `build`. Các đối số
sau `--` được chuyển tiếp tới script đang theo dõi.

Các cờ:
- `--clear` — xóa màn hình terminal trước mỗi lần chạy.
- `--aot` — biên dịch và chạy script đang theo dõi bằng Tầng 1 AOT thay vì trình thông dịch.

## Kiểm chứng {#verification}

### `verum verify [FILE]` {#verum-verify-file}

Chạy quy trình kiểm chứng hình thức trên tệp được chỉ định (hoặc toàn bộ
dự án khi bỏ qua `FILE`). Xem thêm
**[Kiểm chứng → Quy trình CLI](/vi/docs/verification/cli-workflow)**.

**Chiến lược**:
- `--mode <strategy>` / `-m <strategy>` — `runtime | proof | thorough |
  certified | compare | cubical | dependent`. **Mặc định `proof`**.
  (`runtime` chỉ chạy các kiểm tra khi chạy; `thorough` cưỡng chế bất biến vòng lặp và
  thước đo dừng; `certified` kiểm tra lại cấu thành của nhân chứng minh trước SMT;
  `compare` đối chiếu chi phí khi chạy với chi phí chứng minh; `cubical` và `dependent`
  bật các đường ống chiến thuật chuyên biệt.)
- `--solver <auto|portfolio|capability>` — mặc định `auto`.
  Chọn chế độ điều phối kiểm chứng (`auto`, `portfolio` song song, hoặc
  định tuyến theo năng lực `capability`). Giá trị không xác định sẽ báo lỗi kèm danh sách giá trị được chấp nhận.
- `--timeout <SECONDS>` — thời gian chờ cơ sở của bộ giải (mặc định `120`).
  Áp dụng hệ số nhân theo từng chiến lược: `fast 0.3×`, `thorough 2×`,
  `certified 3×`, `synthesize 5×`.
- `--smt-proof-preference <FORMAT>` — định dạng chứng chỉ chứng minh ưu tiên khi
  chiến lược `Certified` xuất vết chứng minh (`verum-native | canonical |
  alethe`). Mặc định `verum-native`. Chỉ ảnh hưởng đến việc xuất chứng chỉ; không
  thay đổi engine nội bộ nào giải phóng một nghĩa vụ chứng minh.

**Phạm vi**:
- `--function <NAME>` — chỉ kiểm chứng một hàm duy nhất.
- `--diff <GIT_REF>` — chỉ kiểm chứng các hàm có mã nguồn thay đổi
  kể từ ref được chỉ định (`HEAD~1`, `main`, `origin/main`, `abc123`, …).
  Lý tưởng cho CI: `verum verify --diff origin/main`.
- `--verify-profile <NAME>` — áp dụng một hồ sơ có tên `[verify.profiles.<NAME>]`
  từ `verum.toml`. Các cờ CLI vẫn thắng hồ sơ; hồ sơ
  thắng khối `[verify]` ở cấp cao nhất.

**Ngân sách và bộ nhớ đệm**:
- `--budget <DURATION>` — đặt ngân sách thời gian cho dự án (`120s`, `2m`, `1h` hoặc một số giây). Với `FILE`, CLI cảnh báo và bỏ qua ngân sách.
- `--cache` — ghi và đọc bộ nhớ đệm chứng minh trên đĩa (mặc định tại
  `.verum/verify-cache`).
- `--closure-cache` — bật bộ nhớ đệm kiểm chứng gia tăng theo băm bao đóng cho từng định lý
  (thư mục gốc mặc định `target/.verum_cache/closure-hashes/`).
- `--closure-cache-root <PATH>` — ghi đè thư mục gốc của bộ nhớ đệm bao đóng
  (ngầm bật `--closure-cache`).
- `--distributed-cache <URL>` — khai báo một bộ nhớ đệm dùng chung, ví dụ
  `s3://bucket/path` hoặc `redis://host/`. Được truyền xuyên suốt để tái sử dụng chứng minh trên CI
  qua các lần chạy.
- `--ladder` — định tuyến các nghĩa vụ `@verify(strategy)` qua bộ điều phối
  thang kiểm chứng có kiểu và xuất phán quyết cho từng định lý (`Closed`,
  `Open`, `DispatchPending`, `Timeout`).
  Mỗi định lý đang chờ chỉ được tính một lần vào `pending_strict` nếu có ít nhất một chiến lược đã khai báo là `thorough` hoặc `certified`. Trong `totals`, `dispatch_pending` bao gồm `pending_strict`. Nếu `hard_failures` dương, mã thoát là `105`. `hard_failures = open + timeout + pending_strict`.
- `--ladder-format <plain|json>` — định dạng đầu ra cho `--ladder` (mặc định `plain`).

**Phân tích hiệu năng**:
- `--profile` — hiển thị thời gian dành cho phân tích, chuẩn bị chứng minh và kiểm chứng.
- `--profile-obligation` — bật `--profile` và liệt kê tối đa mười phép kiểm tra chậm nhất, bao gồm cả các lần thử thất bại.
- `--export <PATH>` — bật `--profile` và lưu báo cáo JSON. Với một tệp đơn lẻ, dùng `verum verify src/main.vr --export report.json`.
  Báo cáo dự án ghi kết quả của từng tệp trong `files[].status`. Chiến lược chứng minh nằm trong `mode`. Nếu `mode` là `compare`, chiến lược nằm trong `comparison_strategy`. Khi kiểm tra dự án bằng `--mode runtime` mà không so sánh, CLI xuất văn bản thuần và bỏ qua `--budget` và `--export`.
  Với một định lý, hãy đọc `status` trước khi dùng `counterexample`. `timeout` nghĩa là đã hết ngân sách thời gian, `interrupted` nghĩa là bộ giải bị dừng, và `inconclusive` nghĩa là phép kiểm tra không thể quyết định mục tiêu. Nếu `failed` không có phản ví dụ, hãy đọc `diagnostic` để xem vì sao chứng minh vẫn mở. Chỉ một mô hình được báo cáo mới cung cấp các đầu vào để kiểm tra.

**Gỡ lỗi**:
- `--dump-smt <DIR>` — xuất mọi truy vấn SMT-LIB được sinh ra, mỗi tệp cho một
  nghĩa vụ (`<function>-<idx>.smt2`). Trình kiểm chứng vẫn chạy; việc xuất chỉ là một
  tác dụng phụ. Phát lại một truy vấn đã xuất bằng `--check-smt-formula`.
- `--check-smt-formula <SMT_FILE>` — bỏ qua trình kiểm chứng, gửi trực tiếp một
  tệp SMT-LIB 2 thô tới bộ giải đã cấu hình và in
  `sat | unsat | unknown`. Không tương thích với tham số vị trí `FILE`.
- `--solver-protocol` — ghi nhật ký mọi gói gửi/nhận của bộ giải ra stderr (tiền tố
  `[→]` / `[←]`). Hữu ích để chẩn đoán các hành vi đặc thù giữa các bộ giải.
- `--show-cost` — in mô hình chi phí của nghĩa vụ SMT.
- Đối với một dự án, `--compare-modes` so sánh việc kiểm chứng chứng minh với việc chỉ kiểm tra.

**Tương tác / tích hợp**:
- `--interactive` — đi qua từng nghĩa vụ một.
- `--interactive-tactic` — REPL chiến thuật kiểu Ltac2, in mục tiêu +
  chấp nhận từng dòng chiến thuật một.
- `--lsp-mode` — xuất chẩn đoán dưới dạng JSON LSP `Diagnostic` phân tách bằng dòng mới
  trên stdout (ẩn báo cáo cho người đọc). Dành cho tích hợp IDE
  truyền `verum verify` qua JSON-RPC.

### `verum analyze` {#verum-analyze}

Chạy bộ phân tích tĩnh.

Các cờ:
- `--escape` — phân tích thoát (escape analysis) CBGR.
- `--context` — phân tích ngữ cảnh năng lực.
- `--refinement` — phân tích kiểu tinh chỉnh.
- `--all` — chạy tất cả các phân tích trên.

### `verum audit` {#verum-audit}

Trình kiểm toán ranh giới tin cậy đa phương thức — một lệnh, nhiều phép kiểm toán
trực giao được bật bằng các cờ tường minh. Chế độ mặc định (không cờ) chạy
**cảnh báo phụ thuộc** + **kiểm toán tọa độ cho từng định lý**.

Các cờ (chế độ kiểm toán cụ thể; chọn một):
- `--framework-axioms` — liệt kê mọi dấu hiệu `@framework(name, "citation")`
  được nhóm theo framework. Thoát khác 0 khi có dấu hiệu sai định dạng.
- `--kernel-rules` — in 38 quy tắc suy diễn của nhân được hiện thực hóa
  bởi `verum_kernel` (liệt kê TCB dành cho kiểm toán viên: 9 Cấu trúc,
  6 Lập phương, 4 Tinh chỉnh, 3 Thương, 3 Quy nạp, 2 SMT/Tiên đề,
  11 Diakrisis).
- `--kernel-recheck` / `--kernel-soundness` / `--trust-extension-report` —
  kiểm tra lại các sản phẩm chứng minh, xem xét độ phủ tính đúng đắn của nhân, và báo cáo
  các phần mở rộng tin cậy đã đăng ký.
- `--external-prover-replay [--backend <BACKEND>] [--strict]` — phát lại
  các sản phẩm đã xuất trên các bộ chứng minh bên ngoài đã cấu hình.
- `--differential-lean-checker` / `--differential-kernel` / `--differential-kernel-fuzz` —
  so sánh phán quyết chứng chỉ giữa các bản hiện thực hóa trình kiểm tra độc lập.
- `--codegen-attestation` / `--reflection-tower` / `--arch-discharges` / `--bridge-discharge` / `--bundle` —
  kiểm tra chứng thực pha sinh mã, tháp phản chiếu, các phép giải phóng kiến trúc ATS-V,
  các phép giải phóng cầu nối liên framework, hoặc xuất gói kiểm toán tổng hợp.
- `--dependent-theorems <AXIOM>` — liệt kê mọi định lý mà chứng minh bắc cầu của nó
  phụ thuộc vào `<AXIOM>`.
- `--epsilon` — mọi dấu hiệu `@enact(epsilon = …)` được nhóm theo
  phép nguyên thủy ε (đối ngẫu với `--framework-axioms`).
- `--coord` — tọa độ MSFS `(Framework, ν, τ)` cho từng định lý
  (bật mặc định; `--no-coord` tắt lượt chạy coord mặc định của `audit` trần).
- `--accessibility` — các dấu hiệu `@enact` / `EpsilonOf` thiếu
  chú thích `@accessibility(λ)` (kiểm tra bao đóng Diakrisis Axi-4).
- `--hygiene` — kiểm tra tư vấn hiển thị mọi dạng bề mặt tự tham chiếu
  được nhận diện.
- `--hygiene-strict` — thực thi nghiêm ngặt duyệt qua mọi thân hàm tự do
  cấp cao nhất để tìm `self` trần; các hàm không phải phương thức không thể hợp lệ
  ràng buộc `self`. Thoát khác 0 khi có vi phạm `E_HYGIENE_UNFACTORED_SELF`.
- `--owl2-classify` — kiểm toán phân loại OWL 2 (bao đóng lớp con +
  vi phạm chu trình / rời nhau).
- `--framework-conflicts` — các cặp framework đã biết xung đột lẫn nhau
  (uip ⊥ univalence v.v.) — thoát khác 0 khi có bất kỳ xung đột nào.
- `--round-trip` — trạng thái khứ hồi 108.T cho từng định lý
  (Decidable / SemiDecidable / Undecidable).
- `--coherent` — trạng thái tương ứng α-cert ⟺ ε-cert của `@verify(coherent*)`
  cho từng định lý.
- `--proof-honesty` — [kiểm kê thân chứng minh](../verification/proof-honesty.md).
  Báo cáo hình dạng khai báo, các mục tiêu đơn ứng dụng và chẩn đoán tệp.
  Dùng `--format json` cho báo cáo đọc bằng máy. Lệnh thoát
  với lỗi nếu việc phân tích cú pháp hoặc kiểm tra mã nguồn từ chối một tệp.
- `--framework-soundness` — phân loại K-FwAx cho từng tiên đề
  (`sound` / `trivial-placeholder`). Phản chiếu cổng phía nhân
  `SubsingletonRegime.ClosedPropositionOnly` tại thời điểm kiểm toán.
- `--coord-consistency` — bất biến cận trên (Fw, ν, τ) cho từng định lý
  (`consistent` / `verify-lift` / `missing-framework`).
  Phản chiếu phép kiểm tra `check_coord_cite` phía nhân tại thời điểm kiểm toán và thoát
  khác 0 khi có bất kỳ vi phạm `missing-framework` nào.

Các cờ chung:
- `--details` — chi tiết đầy đủ cho từng cảnh báo.
- `--direct-only` — bỏ qua các phần phụ thuộc bắc cầu.
- `--no-coord` — tắt kiểm toán tọa độ từng định lý vốn bật mặc định.
- `--format <plain|json>` — mặc định `plain`. `json` là đầu ra có lược đồ ổn định
  để thực thi trên CI (ví dụ: làm thất bại bản build nếu một PR thêm một phụ thuộc
  framework-axiom mới).

Mỗi chế độ kiểm toán xuất một trong các tệp:
`audit-reports/{coord,accessibility,framework-footprint,coherent,round-trip,framework-soundness,coord-consistency,proof-honesty}.json`
khi được gọi với `--format json`.

Để biết chi tiết về từng phép kiểm toán riêng lẻ:
- [Kiểm toán tính trung thực chứng minh](/vi/docs/verification/proof-honesty)
- [Tính nhất quán tọa độ + tính đúng đắn framework](/vi/docs/verification/coord-consistency-audit)
- [Tọa độ MSFS](/vi/docs/verification/msfs-coord)

### `verum smt-info` {#verum-smt-info}

Chẩn đoán chuỗi công cụ kiểm chứng — các backend được liên kết, ma trận
năng lực nâng cao (nội suy, tổng hợp, suy diễn ngược), và các gợi ý
kích hoạt tính năng. Không chạm vào mã người dùng.

Các cờ: `--json`.

### `verum smt-stats` {#verum-smt-stats}

Đọc thống kê định tuyến từ phiên kiểm chứng gần nhất.

Các cờ:
- `--json`.
- `--reset` — xóa thống kê sau khi in.

## Công cụ chứng minh {#proof-tooling}

Các lệnh thuộc làn chứng minh thao tác trên các chứng chỉ có thể kiểm tra bằng nhân
(`.vproof`), các script chiến thuật, và bộ nhớ đệm kiểm chứng. Tất cả chúng đều
chấp nhận các cờ toàn cục `--verbose` / `--quiet` / `--color <auto|always|never>`,
được lược bỏ khỏi danh sách theo từng lệnh bên dưới.

### `verum elaborate-proof <FILE>` {#verum-elaborate-proof}

Diễn giải (elaborate) các định lý từ một tệp mã nguồn `.vr` thành các chứng chỉ
`.vproof` có thể kiểm tra bởi nhân.

Các cờ:
- `--output-dir <DIR>` — thư mục đầu ra cho các tệp `.vproof` được xuất
  (mặc định: `<source-dir>/elaborated/`).
- `--allow-empty` — thoát với mã 0 ngay cả khi không có chứng chỉ nào được tạo ra
  (mọi định lý đều bị bỏ qua). Nếu không có cờ này, một lần chạy bỏ qua toàn bộ sẽ là một
  lỗi: một kết quả thành công rỗng không thể phân biệt được với một cổng chưa nối dây,
  và trong CI lại trông như đạt.

### `verum check-proof <FILE>` {#verum-check-proof}

Kiểm chứng lại một chứng chỉ chứng minh `.vproof` qua nhân chứng minh.

Các cờ:
- `--meta-mode` — kiểm tra lại nâng cấp vũ trụ (universe-lift): chạy lại nhân với mỗi
  `Universe(n)` được diễn giải thành `Universe(n + 1)`, tức là chứng minh được
  phát lại ở một vũ trụ mạnh hơn nghiêm ngặt. Một chứng chỉ đóng phải
  được chấp nhận ở mức nâng 0 khi và chỉ khi nó được chấp nhận ở bất kỳ mức nâng cao hơn nào
  (tính tích lũy vũ trụ); sự bất đồng cho thấy hoặc là một
  lỗi hiện thực hóa phép dịch hoặc một sự phụ thuộc định danh vũ trụ không đúng đắn
  trong cấu trúc chứng minh. Hữu ích như một phép kiểm tra hợp lệ trước khi xuất bản.
- `--meta-lift <LIFT>` — mức nâng tường minh (`--meta-mode` là
  `--meta-lift 1`; `--meta-lift 0` giống hệt lần chạy mặc định).

### `verum proof-draft --theorem <THEOREM> --goal <GOAL>` {#verum-proof-draft-theorem-goal}

Soạn thảo các gợi ý nghĩa vụ chứng minh cho một mục tiêu đang tập trung.

Các cờ:
- `--theorem <THEOREM>` — tên định lý (dùng để gắn nhãn chẩn đoán
  và quy kết lịch sử).
- `--goal <GOAL>` — biểu diễn mệnh đề của mục tiêu đang tập trung; truyền qua
  stdin bằng `--goal -` cho các mục tiêu nhiều dòng.
- `--lemma <NAME:::SIGNATURE>` — một bổ đề trong phạm vi (có thể lặp lại).
- `--max <MAX>` — số lượng gợi ý tối đa (mặc định 5).
- `--format <plain|json>`.

### `verum proof-repair --kind <KIND>` {#verum-proof-repair-kind}

Gợi ý cách sửa cho một chứng minh bị lỗi, phân khóa theo loại lỗi.

Các cờ:
- `--kind <KIND>` — thẻ loại lỗi.
- `--field <KEY=VALUE>` — các trường có cấu trúc theo từng loại (có thể lặp lại);
  các khóa bắt buộc khác nhau theo từng loại, và việc thiếu một khóa bắt buộc sẽ báo
  lỗi `InvalidArgument` nêu rõ tên khóa.
- `--max <MAX>` (mặc định 5), `--format <plain|json>`.

### `verum proof-repl <COMMAND>` {#verum-proof-repl}

REPL chứng minh trực tiếp với phản hồi chiến thuật từng bước. Các lệnh con:

- `batch` — chạy các lệnh REPL không tương tác, từ một tệp
  (`--commands`) và/hoặc các cờ `--cmd` lặp lại, nối tiếp nhau theo thứ tự
  trên CLI.
- `tree` — áp dụng một chuỗi chiến thuật và xuất cây chứng minh kết quả
  dưới dạng Graphviz DOT (phù hợp cho `dot -Tsvg`); thoát khác 0 khi
  có bất kỳ từ chối nào từ nhân.

### `verum tactic <COMMAND>` {#verum-tactic}

Giao diện danh mục các bộ tổ hợp chiến thuật. Các lệnh con:

- `list` — mọi bộ tổ hợp trong danh mục chuẩn kèm một dòng
  tóm tắt ngữ nghĩa.
- `explain` — tài liệu có cấu trúc đầy đủ cho một bộ tổ hợp đơn lẻ.
- `laws` — bảng kiểm kê các định luật đại số chuẩn.

### `verum llm-tactic <COMMAND>` {#verum-llm-tactic}

Bộ đề xuất chiến thuật LLM kiểu LCF đóng khi lỗi (fail-closed) — các đề xuất chỉ
được chấp nhận thông qua việc kiểm tra của nhân chứng minh, không bao giờ được tin cậy trực tiếp. Các lệnh con:
`propose`, `audit-trail`, `models`.

### `verum cert-replay <COMMAND>` {#verum-cert-replay}

Kiểm tra chứng chỉ SMT và báo cáo bộ chuyển đổi. Kiểm tra cấu trúc không phải là
phát lại chứng minh logic; xem [hành vi được hỗ trợ](/vi/docs/tooling/cert-replay).
Các lệnh con: `replay`, `cross-check`, `formats`, `backends`.

### `verum cache-closure <COMMAND>` {#verum-cache-closure}

Bộ nhớ đệm kiểm chứng gia tăng theo băm bao đóng. Các lệnh con:

- `stat` — thống kê tóm tắt: số mục, kích thước, tỷ lệ trúng.
- `list` — tên mọi định lý đã lưu đệm.
- `get` — một bản ghi đơn lẻ (dấu vân tay + phán quyết).
- `clear` — xóa mọi mục trong bộ nhớ đệm (lũy đẳng).
- `decide` — thăm dò bộ nhớ đệm: báo cáo Skip / Recheck cho dấu vân tay
  được cung cấp.

### `verum cubical <COMMAND>` {#verum-cubical}

Danh mục phép nguyên thủy Cubical / HoTT. Các lệnh con:

- `primitives` — mọi phép nguyên thủy kèm tóm tắt ngữ nghĩa một dòng;
  `--category` lọc theo một trong các mục `identity` / `path_ops` / `induction`
  / `transport` / `composition` / `glue` / `universe`.
- `explain` — tài liệu có cấu trúc đầy đủ cho một phép nguyên thủy đơn lẻ.
- `rules` — mọi quy tắc tính toán / rút gọn.
- `face` — phân tích cú pháp + xác thực một công thức mặt (ví dụ `i = 0 ∧ j = 1`).

## Phân tích hiệu năng {#profiling}

### `verum profile [FILE]` {#verum-profile-file}

Kiểm tra một tệp mã nguồn hoặc cog hiện tại và báo cáo khối lượng công việc do trình biên dịch thực hiện.
Khi không có cờ phân mục nào, lệnh sẽ bao gồm tất cả các phân mục khả dụng.

| Tùy chọn | Bằng chứng trong báo cáo |
| --- | --- |
| `--cpu`, `--compilation` | Thời gian thực tế (wall-clock) đã trôi qua cho phép kiểm tra và từng pha biên dịch riêng lẻ có ghi nhận thời gian. |
| `--memory` | Các tầng tham chiếu được trình biên dịch ghi nhận và ước tính chi phí CBGR theo từng hàm từ mã nguồn. Báo cáo JSON bao gồm các giả định của mô hình. |
| `--cache` | Số mục được giữ lại trong bộ nhớ đệm phân tích CBGR của trình biên dịch. |
| `--all` | Cả ba phân mục từ một lần kiểm tra. |
| `--functions a,b` | Lọc ước tính hàm theo tên trần hoặc tên đầy đủ khớp chính xác. Thời gian trình biên dịch và số đếm tầng bao phủ toàn bộ phép kiểm tra. |
| `--hot-threshold PCT`, `--suggest` | Đánh dấu các hàm có chi phí phụ trội CBGR được mô hình hóa đạt đến ngưỡng. Mặc định là năm phần trăm. |
| `--precision us`, `--precision ns` | Hiển thị thời gian đã trôi qua theo micro giây hoặc nano giây. |
| `--json`, `-o PATH` | Xuất một tài liệu JSON ra stdout hoặc ghi báo cáo vào tệp được chỉ định. Có thể kết hợp các tùy chọn này. |

Chế độ dự án kiểm tra các lệnh nhập và phần phụ thuộc đã cài đặt như một phần của phép kiểm tra dự án thông thường. Một lỗi kiểm tra sẽ kết thúc với mã lỗi thất bại. Hãy dùng benchmark để đo thời gian thực thi của chương trình.

## Tài liệu và chẩn đoán {#documentation-diagnostics}

### `verum explain <code>` {#verum-explain}

In phần giải thích mở rộng cho một mã lỗi (ví dụ `E0312`, hoặc
`0312` không có tiền tố).

Các cờ: `--no-color`.

### `verum info` {#verum-info}

Thông tin trình biên dịch.

Các cờ:
- `--features` — các tính năng biên dịch đã bật.
- `--llvm` — phiên bản / tính năng LLVM.
- `--all`.

### `verum diagnose` {#verum-diagnose}

Kiểm tra và xuất các báo cáo sự cố do trình báo cáo sự cố `verum` thu thập
(panic + tín hiệu nghiêm trọng, được lưu bền vững dưới
`~/.verum/crashes/`). Xem
**[Công cụ → Chẩn đoán sự cố](/vi/docs/tooling/diagnostics)** để biết
định dạng đầy đủ, chính sách ẩn thông tin nhạy cảm, và quy tắc lưu giữ.

Mọi lệnh con đều đọc từ `~/.verum/crashes/` trừ khi
`VERUM_HOME` ghi đè đường dẫn này.

#### `verum diagnose list` {#verum-diagnose-list}

Liệt kê các báo cáo gần đây, mới nhất trước.

Các cờ:
- `--limit <N>` (mặc định 20) — giới hạn số mục hiển thị.

#### `verum diagnose show [REPORT]` {#verum-diagnose-show-report}

In một báo cáo đơn lẻ ra stdout. Mặc định là báo cáo gần nhất.

Các cờ:
- `REPORT` — đường dẫn tới tệp `.log` hoặc `.json`.
- `--json` — in dạng có cấu trúc thay cho nhật ký đọc cho người.
- `--scrub-paths` — thay thế `$HOME` bằng `~` và tên người dùng hiện tại
  bằng `<user>` trong đầu ra được in. Báo cáo trên đĩa
  không bị sửa đổi.

#### `verum diagnose bundle` {#verum-diagnose-bundle}

Đóng gói các báo cáo gần đây (cặp `.log` + `.json`) thành một tệp
`.tar.gz` duy nhất phù hợp để đính kèm vào issue.

Các cờ:
- `-o, --output <path>` (mặc định `./verum-crash-bundle-<ts>.tar.gz`).
- `--recent <N>` (mặc định 5).
- `--scrub-paths` — làm sạch mọi tệp được đưa vào gói lưu trữ.
  Các bản gốc trong `~/.verum/crashes/` được giữ nguyên.

#### `verum diagnose submit` {#verum-diagnose-submit}

Mở một GitHub issue mới kèm các báo cáo gần đây qua `gh`
CLI. Đường dẫn luôn được làm sạch trước khi tải lên; đường dẫn gói lưu trữ được
in ra để người dùng có thể đính kèm thủ công (`gh` CLI không
chấp nhận tệp đính kèm tại thời điểm tạo issue).

Các cờ:
- `--repo <owner/name>` (mặc định `verum-lang/verum`).
- `--recent <N>` (mặc định 3).
- `--dry-run` — in lệnh `gh` mà không chạy.

Yêu cầu `gh auth login`. Thoát với thông báo lỗi rõ ràng nếu `gh` chưa được
cài đặt.

#### `verum diagnose env` {#verum-diagnose-env}

In ảnh chụp nhanh môi trường build/máy chủ mà trình báo cáo đã ghi nhận tại
thời điểm cài đặt — phiên bản `verum`, git SHA, cấu hình build, target
triple, `rustc --version`, hệ điều hành, kiến trúc, số lõi CPU.

Các cờ: `--json`.

#### `verum diagnose clean` {#verum-diagnose-clean}

Xóa mọi báo cáo trong thư mục sự cố.

Các cờ:
- `--yes` — bỏ qua xác nhận.

## Dịch vụ {#services}

### `verum lsp` {#verum-lsp}

Máy chủ ngôn ngữ (Language server).

Các cờ:
- `--transport <stdio|socket>` (mặc định `stdio`).
- `--port <N>` (bắt buộc cho `socket`).
- Các ghi đè tính năng ngôn ngữ.

Máy khách có thể đặt `initializationOptions.verumStdlibSource` thành `true`. Nếu SDK chứa mã nguồn tương ứng và máy chủ thông báo hỗ trợ `capabilities.experimental.verumStdlibSource`, chức năng đi đến định nghĩa và xem trước Peek có thể mở tài liệu `verum-stdlib://<id>/core/…` chỉ đọc. Để lấy nội dung qua `verum/stdlibSource`, hãy dùng chính xác URI do máy chủ trả về.

### `verum dap` {#verum-dap}

Bộ chuyển đổi gỡ lỗi (Debug adapter).

Các cờ: cùng dạng với `lsp`.

## Tương tác {#interactive}

### `verum repl` {#verum-repl}

Các cờ:
- `--preload <file>`.
- `--skip-verify`.

### `verum studio [WORKSPACE]` (bí danh `verum playground`) {#verum-studio-workspace-alias-verum-playground}

Mở không gian làm việc đồ họa cục bộ hoặc trên một node phát triển, build, hoặc GPU
từ xa. `WORKSPACE` mặc định là thư mục hiện tại (`.`).

Các cờ:
- `--host <IP_OR_HOST>` — IP giao diện mạng hoặc tên máy chủ để gắn kết (mặc định `127.0.0.1`;
  cũng nhận `VERUM_STUDIO_HOST`). Dùng `0.0.0.0`, `::`, hoặc một IP LAN / WireGuard
  / Tailscale cụ thể để lưu trữ trên node từ xa.
- `--port <PORT>` — cổng lắng nghe TCP (`0` chọn một cổng tạm khả dụng).
- `--public-origin <ORIGIN>` (có thể lặp lại) — các origin công khai tường minh cho
  việc lưu trữ qua reverse-proxy (ví dụ `https://studio.node1.example.com`; cũng nhận
  `VERUM_STUDIO_PUBLIC_ORIGIN` phân tách bằng dấu phẩy). Ghim các header `Host` và
  `Origin` được phép.
- `--token <TOKEN>` — mã thông báo phiên Bearer chia sẻ trước tùy chọn (`>= 24`
  ký tự in được không phải khoảng trắng; cũng nhận `VERUM_STUDIO_TOKEN`). Khi bỏ qua,
  Studio sẽ tạo một mã thông báo CSPRNG 256-bit mới khi khởi động.
- `--codex <PATH>` / `--agy <PATH>` — chọn tệp thực thi CLI cục bộ của Codex hoặc Antigravity.
- `--proof <PATH>` — chọn worker chứng minh mã nguồn `verum-source-replay`.

Khi gắn kết với địa chỉ đại diện (`0.0.0.0` hoặc `::`) mà không có `--public-origin`,
Studio yêu cầu host và cổng `Origin` của trình duyệt phải khớp với `Host`. Studio
phục vụ HTTP thuần trên bộ lắng nghe đã gắn kết của nó; hãy chấm dứt TLS thông qua reverse
proxy HTTPS, WireGuard/Tailscale, hoặc chuyển tiếp cổng SSH khi đưa Studio ra ngoài
mạng loopback.

Xem **[Verum Studio](/vi/studio)** và **[Sổ tay tham chiếu Studio](../tooling/studio.md#local-and-remote-node-hosting)**.

### `verum cache <COMMAND>` {#verum-cache}

Xem và quản lý bộ nhớ đệm VBC lưu trên đĩa. Tập lệnh và dự án cục bộ có các mục riêng trong cùng
một thư mục, mặc định là `$HOME/.verum/script-cache`. Mọi lệnh con đều cho phép chọn thư mục khác
bằng `--root <DIR>`.

Với dự án cục bộ không có phụ thuộc bên ngoài và không có thiết lập nào bị biến môi trường ghi đè,
trình thông dịch có thể dùng lại mã byte nếu lần kiểm tra trước không có lỗi hay cảnh báo. Trước
khi dùng lại, Verum xác nhận rằng tệp kê khai, danh sách tệp mã nguồn và nội dung các tệp này không
thay đổi.

Các lệnh con:
- `path` — in thư mục gốc bộ nhớ đệm đã phân giải.
- `list [--sort accessed|created|size|key] [--limit N] [--json]` — hiển thị các mục đã lưu đệm (`--limit 0` để không giới hạn; `--json` xuất NDJSON).
- `clear [-y|--yes]` — xóa mọi mục trong bộ nhớ đệm (`--yes` bỏ qua xác nhận).
- `gc [--max-size BYTES] [--dry-run]` — loại bỏ các mục ít được truy cập gần đây nhất cho đến khi tổng kích thước không vượt quá `--max-size` (hỗ trợ các hậu tố nhị phân `K`/`M`/`G`; mặc định `256M`).
- `show <KEY>` — hiển thị siêu dữ liệu cho một mục theo khóa hex BLAKE3 64 ký tự hoặc bất kỳ tiền tố duy nhất nào (ít nhất 4 ký tự hex).

### `verum serve --agent` {#verum-serve-agent}

Phục vụ Giao thức Tác tử (Agent Protocol) hướng máy qua stdio bằng JSON-RPC với
đóng khung `Content-Length` (`stdout` chỉ xuất các khung giao thức).

### `verum hooks <COMMAND>` {#verum-hooks}

Quản lý các git hook thuộc sở hữu của Verum cho kho lưu trữ hiện tại.

Các lệnh con:
- `install` — cài đặt `.git/hooks/pre-commit` chạy `verum lint --since HEAD --severity error` và `verum fmt --check`.
- `uninstall` — gỡ bỏ pre-commit hook do Verum quản lý (từ chối xóa các hook không được quản lý).
- `status` — báo cáo xem có hook nào được cài đặt và quản lý bởi Verum hay không.

## Chẩn đoán, tương đương tầng và kiến trúc {#diagnostics-parity-and-architecture}

### `verum doctor` {#verum-doctor}

Chạy kiểm tra tình trạng cài đặt chuỗi công cụ.

Các cờ:
- `--json` — xuất một đối tượng NDJSON cho mỗi phép kiểm tra thay vì đầu ra cho người đọc.
- `--strict` — thoát khác 0 cả khi có cảnh báo lẫn khi thất bại.

### `verum diff-tiers <FILE>` {#verum-diff-tiers}

Chạy tệp `.vr` bằng trình thông dịch VBC rồi bằng LLVM AOT. Mã `3` cho biết có lần chạy thất bại, đường thực thi chưa được xác nhận hoặc các byte trong `stdout` khác nhau.

Các cờ:
- `--json` — xuất báo cáo tương đương đọc bằng máy.

### `verum inspect <BINARY>` {#verum-inspect}

Đọc bản kê `Shape` ATS-V được nhúng trong một tệp nhị phân Verum AOT đã biên dịch mà không
cần tệp mã nguồn.

Các cờ:
- `--json` — in JSON bản kê thô.

### `verum arch <COMMAND>` {#verum-arch}

Các thao tác của Hệ thống Kiểu Kiến trúc ATS-V.

Các lệnh con:
- `query` — kiểm tra bề mặt năng lực bắc cầu được suy diễn, ghim `@arch_module`, và phán quyết hai chiều (`--json` xuất hợp đồng máy).
- `explain` — xuất dữ liệu `Shape` có cấu trúc, các phát hiện phản mẫu, và gợi ý cho một cog.
- `catalog` — liệt kê các mã phản mẫu chuẩn (`ATS-V-AP-NNN`).
- `check` — phân tích cú pháp một tệp `.vr`, trích xuất các thuộc tính `@arch_module(...)`, chạy danh mục phản mẫu, và báo cáo vi phạm.

### `verum benchmark <COMMAND>` {#verum-benchmark}

Chạy và so sánh các bộ kiểm chuẩn kiểm chứng hình thức qua các hệ thống chứng minh.

Các lệnh con:
- `run` — thực thi bộ kiểm chuẩn trên một hệ thống đơn lẻ và xuất kết quả thô.
- `compare` — chạy trên nhiều hệ thống (`--system` lọc các mục tiêu) và xuất ma trận so sánh.
- `metrics` — liệt kê các chỉ số được hỗ trợ và chiều `higher_is_better` của chúng.

## Đóng gói {#packaging}

### `verum package publish` {#verum-package-publish}

Xuất bản lên kho lưu trữ gói (registry).

Các cờ:
- `--dry-run`.
- `--allow-dirty` — xuất bản ngay cả khi có thay đổi chưa commit.

### `verum package search <query>` {#verum-package-search}

Các cờ: `--limit <N>` (mặc định 10).

### `verum package install <name>` {#verum-package-install}

Các cờ: `--version <version>`.

### `verum cog precompile` {#verum-cog-precompile}

Biên dịch sẵn một cog cục bộ thành gói lưu trữ `.vbca` — cùng một
quy trình đăng ký toàn cục dùng để đóng gói chính thư viện chuẩn, được áp dụng
cho cog của bạn. Đọc `Verum.toml` để lấy tên + phiên bản cog, duyệt
cây mã nguồn, và ghi gói lưu trữ vào đường dẫn kho lưu trữ chuẩn
`target/cog-vbca/<name>-<version>-verum-<compiler>.vbca`. Việc phân phối một
cog biên dịch sẵn cho phép bên tiêu thụ bỏ qua việc biên dịch lại mã nguồn của nó khi định dạng
và siêu dữ liệu khai báo tương thích với chuỗi công cụ tiêu thụ.

Nếu trình biên dịch báo cáo khả năng hiển thị trường đã lưu trữ không xác định, định danh chuỗi mơ hồ
hoặc thiếu thẩm quyền khai báo khả gọi, hãy biên dịch lại cog khai báo đó
bằng `verum cog precompile --cog-dir <DIR>` sử dụng chuỗi công cụ hiện tại. Thư mục
mã nguồn phải chứa `Verum.toml`. Việc biên dịch lại cũng tái tạo
các bộ nhớ đệm siêu dữ liệu trình biên dịch cho lược đồ hiện tại. Chỉnh sửa phần đầu phiên bản
không thể khôi phục chính sách trường bị thiếu, phương trình kiểu nguồn hoặc quyền sở hữu
bắt giữ. Xem [tính tương thích gói lưu trữ](/vi/docs/architecture/vbc-bytecode#archive-compatibility-and-field-visibility).

Các cờ:
- `--cog-dir <DIR>` — thư mục cog chứa `Verum.toml` (mặc định:
  thư mục hiện tại).
- `--out <FILE>` — ghi đè đường dẫn `.vbca` đầu ra.
- `--target <TRIPLE>` — target triple để biên dịch (mặc định: máy chủ).
- `--verbose` / `--quiet`, `--color <auto|always|never>`.

### `verum cog reproduce [<name>@<version>]` {#verum-cog-reproduce}

Xác minh một `.vbca` được phân phối từ kho lưu trữ **giống hệt từng byte** với một lần
biên dịch sẵn cục bộ mới từ mã nguồn của nó — phép kiểm tra khả năng tái lập / chống giả mạo. Ba
chế độ:

- **Cục bộ:** `--source-dir <DIR> --reference-vbca <FILE>`.
- **Tarball:** `--source-tar <PATH> --reference-vbca <FILE>`.
- **Từ xa:** `<name>@<version> [--registry <URL>]` — tải cả
  tarball mã nguồn và gói lưu trữ tham chiếu từ kho lưu trữ, biên dịch sẵn
  cục bộ, và so sánh từng byte.

### `verum cog-registry <COMMAND>` {#verum-cog-registry}

Các thao tác kho lưu trữ phân phối cog.

Các lệnh con: `publish`, `lookup`, `search`, `verify`, `consensus`, `seed-demo`.

### `verum stdlib <COMMAND>` {#verum-stdlib}

Quản lý gói lưu trữ `.vbca` thư viện chuẩn và mã nguồn SDK cục bộ. Các lệnh
`verum build`, `verum run`, và `verum test` thông thường sử dụng trực tiếp gói lưu trữ
biên dịch sẵn được nhúng trong tệp nhị phân mà không cần cây mã nguồn `core/` liền kề;
cây mã nguồn SDK cục bộ chỉ cần cho các công cụ duyệt mã nguồn (`verum audit`,
đi tới định nghĩa trong LSP, chạy từng bước trong trình gỡ lỗi).

Các lệnh con:
- `check` — kiểm tra kiểu các mô-đun thư viện chuẩn được chỉ định theo khai báo của mục tiêu đã chọn.
- `precompile` — biên dịch sẵn `core/` thành gói lưu trữ `.vbca` (mặc định `target/precompiled-stdlib/runtime.vbca`; ghi đè nguồn bằng `--stdlib-path`).
- `install` — cài đặt cây mã nguồn SDK thư viện chuẩn tương ứng vào `~/.verum/sdk-<blake3-prefix>/core/` cho các công cụ duyệt mã nguồn (`verum audit`, LSP, trình gỡ lỗi).
- `verify` — tính lại mã băm blake3 của SDK trên đĩa đối chiếu với tiền tố gói lưu trữ nhúng trong trình biên dịch đang chạy và thoát khác 0 nếu không khớp.
- `list` — liệt kê các cây SDK Verum đã cài đặt dưới `~/.verum/`, đánh dấu cây khớp với tệp nhị phân đang chạy.

### `verum vbc-version <ARCHIVE>` {#verum-vbc-version}

Kiểm tra phần đầu hoặc tải trọng mã byte của gói lưu trữ `.vbc` / `.vbca`.

Các cờ:
- `--raw` — xuất đầu ra một dòng dạng `key=value` cho việc viết script.
- `--dump-fn <SUBSTRING>` — xuất mã byte cho mọi hàm có tên chứa `<SUBSTRING>`.
- `--string <ID>` — phân giải một định danh trong bảng chuỗi (chẳng hạn bộ chọn phương thức `CallM`) thành tên của nó.

### `verum tree` {#verum-tree}

Cây phụ thuộc.

Các cờ:
- `--duplicates`.
- `--depth <N>`.

## Không gian làm việc {#workspace}

### `verum workspace list` {#verum-workspace-list}

### `verum workspace add <path>` {#verum-workspace-add}

### `verum workspace remove <name>` {#verum-workspace-remove}

### `verum workspace exec -- <command>` {#verum-workspace-exec}

Chạy một lệnh trong mọi thành viên của không gian làm việc.

## Cấu hình {#configuration}

### `verum config show` {#verum-config-show}

`verum config show` kiểm tra `verum.toml` sau khi áp dụng các tùy chọn dòng lệnh. Lệnh hiển thị giá trị `debug_info` đã chỉ định sau khi tính đến thay đổi qua `-Z codegen.debug_info=<MODE>`. Nếu chưa chỉ định giá trị, lệnh dùng `[profile.dev].debug` và hiển thị `line` khi giá trị là `true` và `none` khi giá trị là `false`. Trường JSON là `features.codegen.debug_info`.

Các cờ:
- `--json` — đầu ra đọc bằng máy (lược đồ ổn định qua các bản phát hành).
- `-Z key=val` — ghi đè một thiết lập tính năng ngôn ngữ được hỗ trợ.
- `--tier interpret|aot` — xem trước tác dụng của việc ghi đè tầng thực thi.
- Mọi ghi đè tính năng ngôn ngữ khác (`--cbgr MODE`, `--scheduler`,
  `--no-cubical`, `--no-refinement`, …) đều được tôn trọng.

### `verum config validate` {#verum-config-validate}

Xác thực `verum.toml` mà không biên dịch. Thoát 0 khi thành công, khác 0
kèm chẩn đoán khi có giá trị không hợp lệ (bao gồm gợi ý "có phải bạn muốn nói"
cho các lỗi gõ nhầm enum).

Các cờ:
- `-Z key=val` và các ghi đè tính năng ngôn ngữ — việc xác thực chạy
  trên cấu hình hiệu lực đã hợp nhất, nên các tổ hợp không được hỗ trợ
  từ các cờ CLI cũng bị phát hiện.

## Xuất chứng minh {#proof-export}

### `verum export --to <FORMAT>` / `verum export-proofs --to <FORMAT>` {#verum-export-to-verum-export-proofs-to}

Xuất IR có kiểu đã đánh phiên bản (`typed-ir`) cho một tệp mã nguồn đơn lẻ hoặc một bản thể học
cú pháp hàm OWL 2 (`owl2-fs`) cho một dự án. Các mục tiêu trình hỗ trợ chứng minh bên ngoài
(`dedukti`, `coq`, `lean`, `agda`, `metamath`) được nhận diện và
từ chối trước khi tạo hoặc thay thế tệp đầu ra, vì phép dịch chứng minh
bảo toàn phát biểu chính xác hiện chưa khả dụng.

`verum export-proofs` là bí danh cho `verum export` với cùng các giới hạn
định dạng và từ chối mục tiêu chứng minh — xem
[Xuất chứng minh](../verification/proof-export.md) và
[Quy trình CLI kiểm chứng](../verification/cli-workflow.md).

Các cờ:
- `--to <FORMAT>` — `typed-ir` (AST có kiểu đã đánh phiên bản) hoặc `owl2-fs` (bản thể học).
- `[FILE]` — tệp mã nguồn bắt buộc cho `typed-ir`; không dùng bởi `owl2-fs`.
- `-o <PATH>` / `--output <PATH>` — đường dẫn tệp đầu ra (mặc định: `<source>.vtir`
  cho `typed-ir`, `certificates/owl2-fs/export.ofn` cho `owl2-fs`).
- `--with-provenance` — xuất một tệp phụ nguồn gốc bản thể học tại
  `<output>.provenance.json` (ghi nhận quy kết nguồn, không phải một định lý
  được kiểm tra; không dùng bởi `typed-ir`).

### `verum foreign-import --from <SYSTEM> <FILE>` {#verum-foreign-import-from}

Lệnh đối ứng chiều vào cho `verum export` — kéo các phát biểu định lý
*từ* một hệ thống chứng minh khác vào Verum. Phân tích cú pháp một tệp nguồn từ
`coq` / `rocq`, `lean4` / `lean` / `mathlib`, `mizar`, `isabelle`, hoặc
`hol`, và kết xuất các khai báo tìm được.

Các cờ:
- `--from <SYSTEM>` — hệ thống nguồn (xem danh sách trên).
- `--out <PATH>` — ghi đầu ra đã kết xuất vào một tệp thay vì stdout.
- `--format <FORMAT>` — `skeleton` (mặc định — xuất mã nguồn `.vr`),
  `json` (tải trọng có cấu trúc cho công cụ), hoặc `summary` (danh sách
  đọc cho người).

### `verum import --from <FORMAT> <INPUT>` {#verum-import-from}

Nhập một định dạng cơ sở tri thức thành các kiểu Verum. Định dạng nguồn
được hỗ trợ là cú pháp hàm **OWL 2** (`--from owl2-fs`, cũng được viết là
`ofn`); trình nhập xuất ra một tệp `.vr` (mặc định `<input>.vr`, ghi đè
bằng `-o/--output`) mô hình hóa các lớp và quan hệ của bản thể học dưới dạng
các khai báo Verum.

### `verum extract [FILE] [--output DIR]` {#verum-extract-file-output-dir}

Duyệt các dấu hiệu `@extract` / `@extract_witness` / `@extract_contract`
trên toàn dự án và xuất các tệp chương trình theo từng mục tiêu (Verum, OCaml,
Lean, hoặc Coq) tại `<DIR>/<decl>.<ext>` (mặc định `extracted/`).

Đây là trích xuất *chương trình* (nội dung tính toán Curry-Howard),
khác với `verum export` vốn xuất *chứng chỉ chứng minh* cho các bộ chứng minh bên ngoài.

Các cờ:
- `[FILE]` — tệp đầu vào `.vr` tường minh tùy chọn. Khi bỏ qua, mọi tệp `.vr`
  dưới thư mục manifest đều được quét.
- `--output <DIR>` — thư mục đầu ra (mặc định `extracted/`).

Hành vi:
- Mỗi dấu hiệu xuất một tệp cho mỗi mục tiêu. Một khai báo mang
  nhiều thuộc tính `@extract(<target>)` sẽ sinh một tệp cho mỗi
  mục tiêu.
- Từ khóa `realize="<fn_name>"` trên bất kỳ thuộc tính `@extract*` nào
  sẽ đi tắt qua bước tổng hợp thân hàm và xuất một hàm bao mỏng
  ủy quyền cho hàm gốc có tên đó — hữu ích để gắn kết một
  bề mặt đã kiểm chứng với một hàm nội tại thời gian chạy (runtime intrinsic).

Xem **[Kiểm chứng → Trích xuất chương trình](/vi/docs/verification/program-extraction)**
để đọc hướng dẫn đầy đủ.

### `verum completions <SHELL>` {#verum-completions}

Sinh các script tự động hoàn thành cho shell.

```bash
verum completions bash  > ~/.bash_completion.d/verum
verum completions zsh   > ~/.zfunc/_verum
verum completions fish  > ~/.config/fish/completions/verum.fish
```

Các shell: `bash`, `zsh`, `fish`, `powershell`, `elvish`.

## Phiên bản {#version}

### `verum version` {#verum-version}

Các cờ: `--verbose`.

Đầu ra chi tiết bao gồm bản sửa đổi Git được nhúng và trạng thái dirty, dấu thời gian
biên dịch theo giây Unix, phiên bản trình biên dịch Rust thực tế và target triple.
Đây chính là các giá trị thuộc sở hữu của ứng dụng được dùng trong các báo cáo sự cố. Các bản build
từ mã nguồn không có Git báo cáo `unknown` cho bản sửa đổi và trạng thái dirty.

## Ghi đè tính năng ngôn ngữ {#language-feature-overrides}

Tất cả các lệnh biên dịch hoặc kiểm tra mã (`build`, `run`, `check`,
`test`, `bench`, `fmt`, `lint`, `doc`, `repl`, `dap`, `lsp`,
`config show`, `config validate`) đều chấp nhận cùng một tập các
ghi đè tính năng ngôn ngữ:

:::caution{title="verum verify không nằm trong số này"}
`verum verify` không chấp nhận các cờ ghi đè tính năng biên dịch —
`verum verify --tier interpret file.vr` thoát với `error: unexpected
argument '--tier' found`. Thay vào đó, nó mang trục kiểm chứng riêng (`--mode`,
`--solver`, `--timeout`, `--budget`); xem
[Kiểm chứng → Quy trình CLI](../verification/cli-workflow.md).
:::

**Các cờ cấp cao:**

| Cờ | Tương đương trong verum.toml |
|------|----------------------|
| `--tier <interpret\|aot\|check>` | `[codegen] tier` |
| `--gpu` / `--no-gpu` | `[codegen] mlir_gpu` |
| `--gpu-backend <metal\|cuda\|…>` | `[codegen] gpu_backend` |
| `--cbgr <managed\|checked\|mixed\|unsafe>` | `[runtime] cbgr_mode` |
| `--scheduler <…>` | `[runtime] async_scheduler` |
| `--no-refinement` | `[types] refinement = false` |
| `--no-cubical` | `[types] cubical = false` |
| `--no-dependent` | `[types] dependent = false` |
| `--universe-poly` | `[types] universe_polymorphism = true` |
| `--no-unsafe` | `[safety] unsafe_allowed = false` |
| `--capabilities` | `[safety] capability_required = true` |
| `--mls <public\|secret\|top_secret>` | `[safety] mls_level` |
| `--no-compile-time` | `[meta] compile_time_functions = false` |
| `--no-derive` | `[meta] derive = false` |
| `--dap` / `--no-dap` | `[debug] dap_enabled` |
| `--dap-port <N>` | `[debug] port` |

**Lối thoát tổng quát:**

```
-Z <section>.<field>=<value>
```

Bất kỳ đường dẫn phân tách bằng dấu chấm nào vào trong manifest (ví dụ: `-Z types.cubical=false`,
`-Z test.timeout_secs=120`, `-Z safety.mls_level=secret`).

**Thứ tự ưu tiên** (thấp → cao): mặc định < `verum.toml` < các cờ
cấp cao < ghi đè `-Z`.

Các khóa `-Z` không hợp lệ sẽ tạo ra một thông báo lỗi mô tả liệt kê mọi tiền tố
hợp lệ. Lỗi gõ nhầm kích hoạt gợi ý "có phải bạn muốn nói".

## Biến môi trường {#environment-variables}

```
VERUM_HOME                  # toolchain root (default ~/.verum)
VERUM_LOG                   # log level (trace|debug|info|warn|error)
VERUM_REGISTRY_TOKEN        # bearer token for package publish
VERUM_NO_CHECK_CACHE        # set to 1 to bypass verum check persistent CheckCache
VERUM_STUDIO_HOST           # default --host for verum studio / verum-studio
VERUM_STUDIO_PUBLIC_ORIGIN  # comma-separated --public-origin list for Studio reverse proxies
VERUM_STUDIO_TOKEN          # pre-shared Studio session token (>= 24 chars)
```

Đo lường định tuyến SMT được cấu hình qua `verum build --smt-stats` hoặc
`[verify].enable_telemetry` / `[verify].persist_stats` trong `verum.toml`
thay vì qua biến môi trường.

`verum package publish` đọc `VERUM_REGISTRY_TOKEN` trước tệp thông tin xác thực
của nó. Xem [Các gói Cog](/vi/docs/tooling/cog-packages#publishing) để biết các yêu cầu
xác thực và xuất bản.

## Xem thêm {#see-also}

- **[Công cụ → CLI](/vi/docs/tooling/cli)** — tổng quan theo hướng sử dụng.
- **[Kiểm chứng → kiểm chứng dần dần](/vi/docs/verification/gradual-verification)** — các chiến lược `--mode` của verify.
- **[Kiến trúc → tích hợp SMT](/vi/docs/architecture/smt-integration)** — cơ chế bên trong của `smt-info` / `smt-stats`.
