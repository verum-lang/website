---
sidebar_position: 11
title: "Cấu hình lint"
description: "Tài liệu Verum: Cấu hình lint."
locale: "vi"
canonicalId: "reference/lint-configuration"
canonicalSha256: "4485597efed66d56"
slug: "/vi/docs/reference/lint-configuration"
---

# Cấu hình `[lint]` {#lint-configuration}

`verum lint` đọc chính sách của nó từ khối `[lint]` trong `verum.toml`,
hoặc — khi bạn muốn giữ tệp kê khai gọn gàng — từ tệp riêng
`.verum/lint.toml`. Lược đồ phản chiếu phần còn lại của tệp kê khai
(`[verify]`, `[linker]`, `[codegen]`), nên việc làm quen sẽ rất tự nhiên
ngay khi bạn đã từng cấu hình bất kỳ phần nào khác trong Verum.

Điều làm nên sự khác biệt so với các trình lint bạn từng dùng trước đây
là các quy tắc có **nhận thức sâu về ngôn ngữ** theo những cách mà một
bộ duyệt AST thông thường không thể làm được:

- **Nhận thức kiểu tinh chỉnh (Refinement-aware)** — quy tắc có thể đọc
  hình dạng vị từ (`Int{ x > 0 }`) và phản hồi trước các ràng buộc dư
  thừa hoặc bị thiếu.
- **Nhận thức quyền năng (Capability-aware)** — các quy tắc `[lint.capability_policy]`
  được cấu hình cho các chú thích quyền năng tường minh (lưu ý: `@cap(...)`
  hiện chưa được đăng ký trong bộ xác thực thuộc tính và phát ra `W0400`;
  xem [bộ đăng ký thuộc tính](/vi/docs/reference/attribute-registry)).
- **Nhận thức ngữ cảnh (Context-aware)** — mệnh đề `using [Database, Logger]`
  là đầu vào hạng nhất của quy tắc.
- **Nhận thức tầng CBGR (CBGR-tier-aware)** — tham chiếu được quản lý
  `&` (~15 ns) so với `&checked` (0 ns) so với `&unsafe` hiển thị rõ
  trong thông báo chẩn đoán, kèm các quy tắc ngân sách áp đặt mức trần
  chi phí cho từng mô-đun.

Tài liệu tham chiếu dưới đây mô tả đầy đủ lược đồ cấu hình của `verum lint`.

## Bắt đầu nhanh {#quick-start}

Các giá trị mặc định đã rất hợp lý — một dự án không có khối `[lint]` sẽ
dùng bộ thiết lập sẵn `recommended`. Để tùy chỉnh:

```toml
# verum.toml
[lint]
extends = "recommended"           # hoặc "minimal" | "strict" | "relaxed"

# tinh chỉnh mức độ nghiêm trọng cho từng quy tắc
[lint.severity]
todo-in-code        = "off"
deprecated-syntax   = "error"

# tham số riêng cho từng quy tắc
[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash"]

# ghi đè theo từng tệp
[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }
```

Chỉ cần vậy thôi. Các phần còn lại trình bày mọi tùy chọn hiện có.

### Ví dụ chạy được và sạch lint {#runnable-lint-clean-example}

Lưu tệp sau và chạy `verum lint` cùng với `verum run` để xác nhận rằng các kiểu tinh chỉnh, tham số mượn và các khẳng định tường minh vượt qua các bộ thiết lập sẵn `recommended` và `strict` một cách sạch sẽ:

```verum
/// Clean refined code that passes the `recommended` and `strict` `[lint]` profiles
/// without redundant refinements, unused bindings, or unchecked borrows.
type NonEmptyPort is Int{>= 1 && <= 65535};

fn format_bind(host: &Text, port: NonEmptyPort) -> Text {
    f"{host}:{port}"
}

fn main() {
    let host = "127.0.0.1";
    let endpoint = format_bind(&host, 8080);
    assert_eq(endpoint, "127.0.0.1:8080");
    print(f"lint-clean endpoint: {endpoint}");
}
```

## `[lint]` cấp cao nhất {#top-level-lint}

```toml
[lint]
extends  = "recommended"          # bộ thiết lập sẵn cơ sở (§ Bộ thiết lập sẵn)
disabled = []                     # các quy tắc cần tắt (đồng nghĩa: severity = "off")
denied   = ["deprecated-syntax"]  # các quy tắc bị ép thành mức error
allowed  = []                     # các quy tắc được bỏ qua (nhóm động từ "allow" của lint)
warned   = []                     # các quy tắc bị ép thành mức warn

include  = ["src/**/*.vr", "tests/**/*.vr"]
exclude  = ["target/**", "vendor/**", "**/*.generated.vr"]
```

| Khóa | Kiểu | Mặc định | Ý nghĩa |
|---|---|---|---|
| `extends` | chuỗi | `"recommended"` | Bộ thiết lập sẵn tích hợp để kế thừa. Xem [§ Bộ thiết lập sẵn](#presets). |
| `disabled` | danh sách chuỗi | `[]` | Các quy tắc cần tắt hoàn toàn. Tác dụng tương đương `severity.<rule> = "off"`. |
| `denied` | danh sách chuỗi | `[]` | Ép mức độ nghiêm trọng thành `error`. |
| `warned` | danh sách chuỗi | `[]` | Ép mức độ nghiêm trọng thành `warn`. |
| `allowed` | danh sách chuỗi | `[]` | Bỏ qua (đồng nghĩa với `disabled`; theo quy ước của libtest). |
| `include` | danh sách glob | `["src/**/*.vr", "tests/**/*.vr", "benches/**/*.vr"]` | Các tệp mà trình lint duyệt qua. |
| `exclude` | danh sách glob | `["target/**", "vendor/**"]` | Các tệp bị loại trừ khỏi `include`. |

## Mức độ nghiêm trọng theo từng quy tắc {#per-rule-severity}

Ghi đè mức mặc định của một quy tắc mà không cần tắt hẳn nó:

```toml
[lint.severity]
unused-import      = "warn"
deprecated-syntax  = "error"
cbgr-hotspot       = "info"
todo-in-code       = "off"        # tương đương disabled = ["todo-in-code"]
```

Các giá trị được chấp nhận: `error | warn | info | hint | off`.

Danh sách tên quy tắc được xác thực ngay khi nạp cấu hình — lỗi gõ nhầm
sẽ báo ngay `error: unknown lint rule 'unbounded-cahnnel' — did you mean 'unbounded-channel'?`.

## Cấu hình theo từng quy tắc {#per-rule-configuration}

Các quy tắc có tham số nằm dưới `[lint.rules.<rule_name>]`:

```toml
[lint.rules.cbgr-hotspot]
loop-iteration-threshold = 1000
hot-deref-threshold      = 50
exempt-fn-attribute      = "@hot"

[lint.rules.large-copy]
size-threshold-bytes = 256
exempt-types         = ["UserId", "Hash", "Span"]

[lint.rules.max-fn-lines]
soft-limit          = 80
hard-limit          = 200
exempt-fn-attribute = "@long_fn_ok"

[lint.rules.max-cognitive-complexity]
threshold           = 15
exempt-fn-attribute = "@complex_ok"

[lint.rules.todo-in-code]
exempt-tags         = ["TODO(release)"]
require-issue-link  = true              # yêu cầu định dạng TODO có liên kết issue

[lint.rules.unbounded-channel]
exempt-modules      = ["test.fixtures", "core.runtime.*"]

[lint.rules.shadow-binding]
allow-shadow-of-loop-var = true
allow-mut-shadow         = false

[lint.rules.unused-import]
report-glob-imports      = true         # `mount foo.*` không khớp gì

[lint.rules.missing-error-context]
required-fns        = ["?", "Result.context"]

[lint.rules.public-must-have-doc]
require-since-tag    = false
require-example-block = false
```

Mỗi quy tắc đều có tài liệu về tùy chọn của mình trong `verum lint --explain <rule>`.
Các khóa không xác định bên trong mục của một quy tắc đã biết sẽ bị báo lỗi.

## Ghi đè theo từng tệp {#per-file-overrides}

Khớp glob (hoặc chuỗi con) theo đường dẫn tương đối:

```toml
[lint.per_file_overrides]
"tests/**"          = { allow = ["unused-result", "todo-in-code"] }
"core/intrinsics/*" = { allow = ["deprecated-syntax"], deny = ["unsafe-ref-in-public"] }
"benches/**"        = { allow = ["redundant-clone"] }
```

Mỗi mục ghi đè chấp nhận cùng các khóa như cấp cao nhất: `allow`,
`deny`, `warn`, `disable`, `include` (thay thế cấu hình cha), `exclude`.

## Hồ sơ cấu hình (Profiles) {#profiles}

Các hồ sơ đặt tên được chọn qua `verum lint --profile <name>` (hoặc biến
môi trường `VERUM_LINT_PROFILE`). Mặc định các hồ sơ kế thừa cấu hình gốc
và có thể ghi đè bất kỳ khóa cấp cao nhất nào:

```toml
[lint.profiles.ci]
extends                  = "strict"
auto_fix                 = "off"
treat_warnings_as_errors = true
output.format            = "sarif"

[lint.profiles.dev]
extends                  = "recommended"
auto_fix                 = "safe-only"

[lint.profiles.legacy]
extends                  = "relaxed"
include                  = ["src/legacy/**/*.vr"]
public_must_have_doc     = false
```

Cấu trúc này phản chiếu `[verify.profiles.<name>]`.

## Kiến trúc / phân lớp {#architecture-layering}

Phân lớp và danh sách cấm biến các ràng buộc nhập mô-đun thành những
quy tắc được cưỡng chế một cách cơ học:

```toml
[lint.architecture]
strict_layering = true                 # báo lỗi khi có bất kỳ lệnh import bị cấm nào
report_metrics  = true                 # hiển thị gợi ý về fan-in / fan-out

[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }
ui      = { allow_imports = ["core", "domain", "adapter", "ui"] }

[lint.architecture.bans]
# có phân biệt chiều: "X không thể import từ Y"
"app.ui"      = ["app.persistence", "app.network"]
"core.crypto" = ["core.testing"]
```

Cơ chế phân giải: mọi lệnh `mount X.Y.Z` được đối chiếu với các quy tắc
thuộc lớp của tệp đang nhập cùng bất kỳ lệnh cấm tường minh nào. Vi phạm
sẽ xuất hiện dưới dạng cảnh báo lint `architecture-violation`.

## Quy ước đặt tên {#naming-conventions}

```toml
[lint.naming]
fn        = "snake_case"
type      = "PascalCase"
const     = "SCREAMING_SNAKE_CASE"
variant   = "PascalCase"
field     = "snake_case"
module    = "snake_case"
generic   = "PascalCase"

[lint.naming.exempt]
fn   = ["__init", "drop_impl"]
type = ["I32", "F64"]                  # kiểu FFI khớp với quy ước ngoại lai
```

Các giá trị được công nhận: `snake_case`, `kebab-case`, `PascalCase`,
`camelCase`, `SCREAMING_SNAKE_CASE`, `lowercase`, `UPPERCASE`.
Các giá trị không được công nhận sẽ gây lỗi khi nạp cấu hình.

## Các khối chính sách đặc trưng của Verum {#verum-unique-policy-blocks}

Các khối này là tính năng vượt trội của trình lint — không ngôn ngữ nào
khác sở hữu chúng bởi không ngôn ngữ nào khác phơi bày kiểu tinh chỉnh,
hệ thống ngữ cảnh, quyền năng và mô hình bộ nhớ phân tầng ngay ở cấp độ kiểu.

### `[lint.refinement_policy]` {#lint-refinementpolicy}

```toml
[lint.refinement_policy]
public_api_must_refine_int        = true   # hàm công khai: Int → Int{ … }
public_api_must_refine_text       = false
require_verify_on_refined_fn      = true   # tham số có tinh chỉnh kéo theo yêu cầu @verify
disallow_redundant_refinements    = true   # `Int{ true }` v.v.
disallow_post_hoc_refinement      = false
```

### `[lint.capability_policy]` {#lint-capabilitypolicy}

:::note{title="Trạng thái dự kiến của thuộc tính @cap(...)"}
Các khóa lược đồ `[lint.capability_policy]` bên dưới được phân tích cú pháp trong `verum.toml`,
nhưng `@cap(...)` chưa được đăng ký trong bộ xác thực thuộc tính của trình biên dịch
(việc sử dụng `@cap(...)` hiện phát ra `W0400`; xem
[Tham chiếu → Bộ đăng ký thuộc tính](/vi/docs/reference/attribute-registry)).
:::

```toml
[lint.capability_policy]
require_cap_for_unsafe   = true            # `unsafe { … }` ⇒ cần khai báo @cap
require_cap_for_ffi      = true
require_cap_for_io       = false
unauthorised_cap_use     = "error"
allowed_caps             = ["fs.read", "fs.write", "net.outbound"]
```

### `[lint.context_policy]` {#lint-contextpolicy}

```toml
[lint.context_policy]
allow_io_in_pure_modules = false

[lint.context_policy.modules]
"core.*"        = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*"   = { forbid_all = true }
"app.handlers"  = { allow = ["Database", "Logger", "Tracing", "Auth"] }
```

Các khóa `forbid`, `allow`, `forbid_all` mô phỏng danh sách tường minh
kiểu VPN. Việc phân giải tuân theo thứ tự ưu tiên glob của phần kê khai
(đường dẫn cụ thể hơn sẽ thắng).

### `[lint.cbgr_budgets]` {#lint-cbgrbudgets}

```toml
[lint.cbgr_budgets]
default_check_ns = 15
measurements     = "target/cbgr-profile.json"

[lint.cbgr_budgets.modules]
"app.handlers.*" = { max_check_ns = 30 }
"core.runtime.*" = { max_check_ns = 0 }    # 0 ⇒ bắt buộc &checked / &unsafe
```

Được đọc bởi `cbgr-budget-exceeded`. Khi một tệp hồ sơ hợp lệ được cấu hình qua `measurements`, quy tắc lint sẽ so sánh giá trị `deref_ns_p99` được ghi nhận với ngân sách; nếu không sẽ quay về dùng ước lượng tĩnh 15 ns cho mỗi lần giải tham chiếu.

### `[lint.verification_policy]` {#lint-verificationpolicy}

```toml
[lint.verification_policy]
public_must_have_verify       = true       # hàm công khai ⇒ bắt buộc @verify(...)
default_strategy_for_lint     = "fast"     # chế độ mà tính năng tự động gợi ý sử dụng
```

## Chính sách tài liệu {#documentation-policy}

```toml
[lint.documentation]
public_must_have_doc      = true
public_must_have_example  = false          # đòi hỏi công sức lớn — chỉ bật khi chủ động chọn
example_must_compile      = true           # các khối /// @example phải vượt qua `verum check`
```

## Chính sách phong cách ngoài quy ước đặt tên {#style-policy-beyond-naming}

```toml
[lint.style]
max_line_length             = 100
max_fn_lines                = 80
max_fn_params               = 5
max_match_arms              = 12
max_cognitive_complexity    = 15
trailing_whitespace         = "error"
```

## Chính sách mức độ / đầu ra / tự động sửa {#severity-output-fix-policy}

```toml
[lint.policy]
auto_fix                  = "safe-only"    # off | safe-only | all | manual
max_issues_per_file       = 50
treat_warnings_as_errors  = false
sort_issues_by            = "severity"     # severity | path | rule
group_by                  = "rule"         # rule | file | layer
emit_disabled_summary     = true
error_on_unknown_rule     = true           # chốt chặn lỗi gõ nhầm

[lint.output]
format     = "pretty"        # pretty | human | json | sarif | github-actions | tap
colour     = "auto"
file       = ""              # "" = stdout
```

Các mức của `auto_fix`:

- `off` — không bao giờ tự áp dụng, chỉ gợi ý trong đầu ra.
- `safe-only` (mặc định) — áp dụng các quy tắc đã được chứng minh hình
  thức là không làm thay đổi ngữ nghĩa (khoảng trắng thừa, clone dư thừa,
  chuyển import glob sang import tường minh).
- `all` — áp dụng mọi quy tắc có trường `suggestion`. Có thể định dạng lại
  để dễ đọc hơn; hãy xem lại bản diff.
- `manual` — xuất bản unified diff ra `target/lint/fixes.diff` để người
  dùng tự áp dụng.

## Lược đồ đầu ra {#output-schemas}

Mỗi giá trị `--format` tạo ra một luồng đầu ra ổn định, có tài liệu rõ
ràng — các script CI và bảng điều khiển có thể tin cậy vào cấu trúc không
đổi qua các bản phát hành vá lỗi.

### `--format human` — chẩn đoán gạch chân theo phạm vi {#format-human-span-underlined-diagnostics}

Định dạng quen thuộc với mọi lập trình viên Rust / Python / JS: mã quy
tắc trong ngoặc vuông, đường dẫn tệp với `--> `, dòng mã nguồn vi phạm,
dấu mũ gạch chân tại cột nơi vấn đề phát sinh, và dòng trợ giúp khi quy
tắc có cung cấp gợi ý. Với `Box::new(5)`, chẩn đoán cấp phát xuất hiện ở
cột 13. Một chẩn đoán thứ hai trỏ vào dấu phân cách `::` ở cột 16.

```text
error[deprecated-syntax]: Use 'Heap.new(x)' instead of 'Box::new(x)'
  --> src/main.vr:2:13
     |
 2 |     let x = Box::new(5);
     |             ^^^
   = help: Use 'Heap.new(x)' instead of 'Box::new(x)'
```

Độ dài dấu mũ chạy hết token dạng định danh bắt đầu tại cột đó, bị giới
hạn ở 80 ký tự để một dòng quá dài không choán hết màn hình. Màu ANSI
được thêm qua đường dẫn hỗ trợ `--color` hiện có; đặt `NO_COLOR=1` sẽ cho
ra cùng thông báo chẩn đoán đơn sắc — hữu ích cho nhật ký CI có lọc bỏ ANSI.

Định dạng này là lựa chọn mặc định được khuyến nghị cho người đọc. Định
dạng `pretty` vẫn được giữ lại (và đang là mặc định) để tương thích với
các script hiện có đang phân tích đầu ra của nó.

### `--format json` — JSON phân tách theo dòng mới {#format-json-newline-delimited-json}

Mỗi dòng một vấn đề. Mọi dòng đều mang `schema_version` để bên tiêu thụ
có thể khẳng định mình hiểu cấu trúc trước khi phân tích các trường. Việc
thêm trường mới không phá vỡ tương thích; đổi tên hoặc xóa trường sẽ tăng
số phiên bản. Chẩn đoán cấp phát dưới đây được trình bày mở rộng cho dễ đọc.

```json
{
  "event": "lint",
  "schema_version": 1,
  "rule": "deprecated-syntax",
  "level": "error",
  "file": "src/main.vr",
  "line": 2,
  "column": 13,
  "message": "Use 'Heap.new(x)' instead of 'Box::new(x)'",
  "fixable": false,
  "suggestion": "Use 'Heap.new(x)' instead of 'Box::new(x)'"
}
```

| Trường | Kiểu | Ghi chú |
|---|---|---|
| `event` | chuỗi | Luôn là `"lint"` cho các dòng chẩn đoán |
| `schema_version` | số nguyên | `1` |
| `rule` | chuỗi | Tên quy tắc dạng kebab-case |
| `level` | chuỗi | `error` \| `warning` \| `info` \| `hint` \| `off` |
| `file` | chuỗi | Đường dẫn tương đối so với thư mục thực thi lệnh |
| `line` | số nguyên | Đánh số từ 1 |
| `column` | số nguyên | Đánh số từ 1 |
| `message` | chuỗi | Tóm tắt dễ đọc cho con người |
| `fixable` | logic | `true` khi `--fix` biết cách sửa vấn đề này |
| `suggestion` | chuỗi | Văn bản thay thế / gợi ý. Có mặt khi `fixable` là `true`; cũng có thể xuất hiện ở các vấn đề không thể tự sửa như một gợi ý thao tác thủ công |
| `fix.edits` | mảng | Các chỉnh sửa có cấu trúc theo kiểu LSP khi có bản sửa tự động. Chỉ có mặt ở các vấn đề `fixable` có phần thay thế chính xác. Mỗi phần tử: `{start_line, start_column, end_line, end_column, new_text}`, tất cả đánh số từ 1. Việc thêm trường này không phá vỡ tương thích — `schema_version` giữ nguyên là 1; các bên tiêu thụ không hiểu `fix` sẽ bỏ qua nó |

#### Phát trực tuyến (Streaming) + thứ tự {#streaming-ordering}

`--format json` chạy ở **chế độ phát trực tuyến (streaming)** khi lượt chạy
không dùng `--baseline` (đọc hoặc `--write-baseline`) lẫn `--fix`. Các
chẩn đoán được đẩy ra stdout ngay khi pha xử lý từng tệp của mỗi tệp hoàn
tất, còn các phát hiện xuyên tệp được phát ra ở cuối pha xuyên tệp. Thời
gian nhận byte đầu tiên giảm từ "độ trễ toàn bộ tập mã" xuống còn "độ trễ
một tệp" — hữu ích cho các bên tiêu thụ IDE / CI muốn hiển thị những vấn đề
đầu tiên trong khi các tệp sau vẫn đang được phân tích.

Hệ quả: **thứ tự không được sắp xếp theo tệp**. Thứ tự phát trực tuyến
tuân theo thời điểm hoàn thành của luồng công nhân (worker thread), vốn
không tất định dưới cơ chế song song rayon. Danh tính ổn định theo lược đồ
của một chẩn đoán là `(rule, file, line, column)` — các bên tiêu thụ cần
danh sách đã sắp xếp nên tự sắp xếp lại hậu kỳ theo các khóa đó.

Khi bất kỳ cờ nào trong `--baseline` / `--write-baseline` / `--fix` có hiệu
lực, trình chạy quay về luồng không phát trực tuyến: mọi chẩn đoán được đệm
lại, sắp xếp, lọc và phát ra thành một khối duy nhất. Lược đồ và tập trường
hoàn toàn giống hệt nhau; chỉ có thứ tự thay đổi.

### `--format sarif` — SARIF 2.1.0 {#format-sarif-sarif-2-1-0}

Một tài liệu JSON cho mỗi lượt chạy, tuân thủ lược đồ OASIS SARIF 2.1.0.
Được sử dụng bởi GitHub Code Scanning, Azure DevOps và hầu hết các trình
tổng hợp phân tích tĩnh. Bảng từ vựng mức độ được ánh xạ như sau:

| Mức Verum | Mức SARIF |
|---|---|
| error | error |
| warning | warning |
| info, hint | note |
| off | (bị lược bỏ) |

### `--format tap` — TAP v13 {#format-tap-tap-v13}

`TAP version 13` theo sau bởi kế hoạch `1..N` và một dòng `ok` / `not ok`
cho mỗi vấn đề. Lỗi và cảnh báo phát ra `not ok`; mức info và hint phát ra
`ok ... # SKIP info` để các trình đọc TAP nghiêm ngặt không báo thất bại
trên các vấn đề không chặn. Mỗi `not ok` mang theo một khối chẩn đoán YAML
chứa quy tắc, mức độ, tệp, dòng và cột.

### `--format github-actions` {#format-github-actions}

Một dòng chú thích quy trình công việc cho mỗi vấn đề:
`::error file=path,line=N,col=M,title=<rule><message>`. Ký tự xuống dòng
trong thông báo được mã hóa thành `%0A` để thông báo nhiều dòng vượt qua
trình phân tích chú thích theo dòng của GitHub một cách nguyên vẹn.

## Thuộc tính nội mã nguồn {#in-source-attributes}

Ghi đè cho một mục duy nhất mà không cần đụng tới `verum.toml`. Tên quy tắc dạng kebab-case phải được đặt trong dấu ngoặc kép như hằng chuỗi (nếu không có ngoặc kép, `unused-import` sẽ được phân tích cú pháp thành phép trừ `unused - import`):

```verum
@allow("unused-import", reason = "needed by derive macro")
mount core.base.protocols.*;

@deny("todo-in-code")
public fn ship_critical() { /* ... */ }

@warn("deprecated-syntax")
fn experiment() { /* ... */ }
```

`reason = "..."` là bắt buộc khi `require_allow_reason = true` (mặc định
trong bộ thiết lập sẵn `strict`). Lý do này sẽ đi vào đầu ra `--format json`
để người duyệt mã thấy *tại sao* một cảnh báo lint bị tắt.

Phạm vi của thuộc tính:

- trên một `fn` → bao phủ phạm vi mã nguồn của hàm đó
- trên một `type` → bao phủ phạm vi mã nguồn của khai báo kiểu đó
- trên một `theorem`, `lemma`, `corollary`, hoặc `axiom` → bao phủ phạm vi mã nguồn của khai báo đó
- ở cấp mô-đun (tệp) → bao phủ mọi dòng trong tệp đó


## Ngừng hỗ trợ & chuyển đổi quy tắc {#rule-deprecations-migration}

Khi một quy tắc được đổi tên (hoặc dự kiến loại bỏ), nó không biến mất
ngay lập tức — làm vậy sẽ phá vỡ mọi cấu hình đang tham chiếu đến nó.
Thay vào đó, quy tắc chuyển sang trạng thái *Ngừng hỗ trợ (Deprecated)*:
nó không còn phát ra chẩn đoán của riêng mình nữa, nhưng các tham chiếu tới
nó (`[lint.severity]`, `@allow / @deny / @warn`, cờ CLI) vẫn tiếp tục
hoạt động trong một bản phát hành phụ (minor release) và phát ra một gợi ý
trỏ tới quy tắc thay thế.

Chu trình ngừng hỗ trợ:

1. **Đánh dấu ngừng hỗ trợ.** Quy tắc được chuyển vào bảng ánh xạ phụ
   `DEPRECATED_RULES` với `since: "<version>"` và `replacement: Some(...)`.
   `--list-rules` chú thích cho nó: `[DEPRECATED — use new-name]`.
2. **Thời gian ân hạn một bản phát hành.** Trong khoảng thời gian này cả hai
   tên đều hoạt động; các lệnh tắt cảnh báo cho tên cũ vẫn áp dụng lên các
   lần kích hoạt của tên mới.
3. **Loại bỏ.** Bản phát hành phụ tiếp theo xóa mục này khỏi cả danh mục
   lẫn bảng ánh xạ ngừng hỗ trợ. Các cấu hình vẫn tham chiếu đến tên cũ sẽ
   thất bại ở bước `--validate-config`.

Danh sách quy tắc ngừng hỗ trợ sẽ trống cho đến khi có các quy tắc được
đổi tên hoặc cho nghỉ hưu thông qua quy trình ngừng hỗ trợ này.

## Nhóm lint {#lint-groups}

`extends` chấp nhận bốn bộ thiết lập sẵn tích hợp *cùng với* các định danh
`verum::<group>` cho các họ quy tắc bật theo nhu cầu. Hãy dùng một nhóm khi
bạn muốn bật cả một gói quy tắc có tên mà không cần liệt kê từng tên trong
`[lint.severity]`.

```toml
[lint]
extends = "verum::strict"
```

Các nhóm hiện có:

| Nhóm | Thành viên |
|---|---|
| `verum::correctness` | mọi quy tắc ở mức error. Cổng kiểm tra tối thiểu giúp bắt các lỗi thực sự. |
| `verum::strict` | mọi quy tắc an toàn + kiểm chứng, cộng với mọi quy tắc ở mức error. Đạt chuẩn CI. |
| `verum::pedantic` | mọi quy tắc ở mức hint. Chế độ tái cấu trúc toàn bộ mã nguồn. |
| `verum::nursery` | các quy tắc thử nghiệm (`inconsistent-public-doc`, `unused-public`, `mount-cycle-via-stdlib`). Tắt theo mặc định trong mọi bộ thiết lập sẵn khác. |
| `verum::deprecated` | các quy tắc dự kiến bị loại bỏ; trống khi không có quy tắc nào bị ngừng hỗ trợ. |

Chạy `verum lint --list-groups` để in ra mọi nhóm kèm các quy tắc thành viên
hiện tại — sổ đăng ký là nguồn chân lý duy nhất, nên lệnh này luôn khớp
với những gì tệp nhị phân thực sự áp dụng.

## Quy tắc tùy chỉnh {#custom-rules}

Có hai biến thể: quy tắc **regex** (quét văn bản — nhanh, linh hoạt, hữu ích
để bắt các quy ước chuỗi như định dạng TODO) và quy tắc **mẫu AST** (nhận
thức AST, chính xác hơn hẳn — chúng duyệt qua mô-đun đã phân tích cú pháp
nên không thể kích hoạt nhầm trên chuỗi con bên trong hằng chuỗi hay chú
thích). Một quy tắc cung cấp chính xác một trong hai trường `pattern` hoặc
`[lint.custom.ast_match]`.

### Quy tắc regex {#regex-rules}

```toml
[[lint.custom]]
name        = "no-todo-without-issue"
pattern     = "\\bTODO(?!\\(#\\d+\\))"
message     = "TODO must reference an issue: TODO"
level       = "error"
paths       = ["src/**"]
exclude     = ["src/legacy/**"]
suggestion  = "TODO(#XXXX)"   # phần thay thế cho tự động sửa (tùy chọn)
```

### Quy tắc mẫu AST {#ast-pattern-rules}

```toml
# 1. Khớp lời gọi phương thức: bất kỳ lệnh gọi `.method(...)` nào.
[[lint.custom]]
name        = "no-unwrap-in-prod"
description = "use `?` or `expect(\"why\")` instead of unwrap()"
severity    = "error"
paths       = ["src/**"]
[lint.custom.ast_match]
kind   = "method_call"
method = "unwrap"

# 2. Khớp lời gọi hàm tự do: hàm được gọi theo đường dẫn phân tách bằng dấu chấm.
[[lint.custom]]
name        = "no-direct-panic"
description = "panics belong behind a refinement-checked precondition"
severity    = "warn"
[lint.custom.ast_match]
kind = "call"
path = "panic"

# 3. Khớp thuộc tính: bất kỳ mục nào có @attribute này.
[[lint.custom]]
name        = "no-deprecated"
description = "@deprecated items must be removed before release"
severity    = "warn"
[lint.custom.ast_match]
kind = "attribute"
name = "deprecated"

# 4. Khớp khối unsafe: bất kỳ khối `unsafe { ... }` nào.
[[lint.custom]]
name        = "no-unsafe-blocks-in-app"
description = "unsafe is reserved for the runtime / FFI bridges"
severity    = "error"
paths       = ["src/app/**"]
[lint.custom.ast_match]
kind = "unsafe_block"
```

Bốn giá trị `kind` bao quát đầy đủ các hình dạng AST mà hầu hết các nhóm cần
— lời gọi phương thức, lời gọi hàm tự do, kiểm tra thuộc tính và các khối
`unsafe`. Mỗi quy tắc duyệt qua mô-đun đã phân tích thông qua
`verum_ast.Visitor` và phát ra chẩn đoán dưới tên `name` của nó, vì vậy
cùng một `[lint.severity]`, ghi đè theo từng tệp, thuộc tính `@allow(...)`
và bộ lọc `--severity` mà các quy tắc tích hợp sử dụng cũng áp dụng đồng
nhất cho quy tắc người dùng.

| Trường | Bắt buộc | Ý nghĩa |
|---|---|---|
| `name` | có | tên quy tắc (dạng kebab-case, không trùng với quy tắc tích hợp sẵn) |
| `pattern` | một trong hai pattern / ast_match | biểu thức chính quy kiểu PCRE |
| `ast_match.kind` | một trong hai pattern / ast_match | `method_call \| call \| attribute \| unsafe_block` |
| `ast_match.method` | cho `method_call` | tên phương thức (ví dụ `"unwrap"`); để trống khớp mọi phương thức |
| `ast_match.path` | cho `call` | đường dẫn hàm gọi phân tách bằng dấu chấm (ví dụ `"core.unsafe.from_raw"`); để trống khớp mọi lời gọi tự do |
| `ast_match.name` | cho `attribute` | tên thuộc tính không có `@` (ví dụ `"deprecated"`) |
| `message` / `description` | có | nội dung cần hiển thị |
| `level` / `severity` | không | `error \| warn \| info \| hint`; mặc định `warn` |
| `paths` | không | mẫu glob bao gồm |
| `exclude` | không | mẫu glob loại trừ |
| `suggestion` | không | văn bản thay thế cho `--fix` (chỉ áp dụng cho quy tắc regex) |

## Bộ thiết lập sẵn (Presets) {#presets}

Các giá trị `extends` tích hợp sẵn. Mỗi bộ thiết lập sẵn điền ánh xạ mức
độ nghiêm trọng từ bảng dưới đây; các mục `[lint.severity]` tường minh luôn
thắng lựa chọn của bộ thiết lập sẵn, vì vậy `extends = "strict"` cùng với
`severity.deprecated-syntax = "warn"` vẫn giữ chế độ nghiêm ngặt ở mọi nơi
ngoại trừ quy tắc duy nhất đó.

| Bộ thiết lập sẵn | Hành vi |
|---|---|
| `minimal` | Chỉ các quy tắc mức `Error` được giữ lại ở mức error; mọi thứ khác đều là `Off`. Hữu ích khi chuyển mã nguồn cũ sang Verum mà không bị ngập trong cảnh báo. |
| `recommended` *(mặc định)* | Mỗi quy tắc giữ nguyên mức tích hợp sẵn của nó. Hành vi mặc nhiên khi không đặt bộ thiết lập sẵn nào. |
| `strict` | Mọi error giữ nguyên là error; các cảnh báo thuộc nhóm **An toàn (Safety)** và **Kiểm chứng (Verification)** được *nâng cấp thành error*; mọi thứ khác giữ nguyên mức. Đạt chuẩn CI. |
| `relaxed` | Các error giữ nguyên là error; warning → info; info → hint. Hữu ích làm "chế độ gợi ý" chỉ dùng trong IDE mà không làm hỏng bản build. |

Bảng dưới đây cho thấy các bộ thiết lập sẵn ảnh hưởng thế nào đến các quy
tắc phổ biến. Dùng `verum lint --list-rules` để xem danh mục đầy đủ.

| Quy tắc | nhóm | mặc định | minimal | recommended | strict | relaxed |
|---|---|---|---|---|---|---|
| `missing-context-decl` | safety | error | error | error | error | error |
| `deprecated-syntax` | style | error | error | error | error | error |
| `mutable-capture-in-spawn` | safety | error | error | error | error | error |
| `empty-refinement-bound` | verification | error | error | error | error | error |
| `unchecked-refinement` | verification | warn | off | warn | error | info |
| `unused-import` | style | warn | off | warn | warn | info |
| `missing-error-context` | safety | warn | off | warn | error | info |
| `large-copy` | performance | warn | off | warn | warn | info |
| `unused-result` | safety | warn | off | warn | error | info |
| `missing-cleanup` | safety | warn | off | warn | error | info |
| `unbounded-channel` | performance | warn | off | warn | warn | info |
| `missing-timeout` | safety | warn | off | warn | error | info |
| `redundant-clone` | performance | warn | off | warn | warn | info |
| `empty-match-arm` | style | warn | off | warn | warn | info |
| `todo-in-code` | style | warn | off | warn | warn | info |
| `unsafe-ref-in-public` | safety | warn | off | warn | error | info |
| `cbgr-hotspot` | performance | info | off | info | info | hint |
| `single-variant-match` | style | hint | off | hint | hint | hint |
| `missing-type-annotation` | style | hint | off | hint | hint | hint |
| `redundant-refinement` | verification | hint | off | hint | hint | hint |
| `shadow-binding` | style | info | off | info | info | hint |

Cài đặt: xem `LintPreset.level_for` trong mô-đun `lint`.

## Ngăn xếp thứ tự ưu tiên {#precedence-stack}

Khi `verum lint` phân giải mức độ nghiêm trọng hiệu lực cho `(rule, file, item)`,
nó áp dụng các quy tắc theo thứ tự này — ưu tiên cao nhất đứng trước:

1. **Thuộc tính nội mã nguồn** — `@allow("rule")`, `@deny("rule")`,
   `@warn("rule")` trên mục đó hoặc tệp bao bọc (phạm vi dòng khớp nhỏ nhất
   sẽ thắng). `@allow` loại bỏ các chẩn đoán khớp trước khi bước tra cứu
   mức độ nghiêm trọng trong cấu hình chạy; `@deny` và `@warn` đặt mức chẩn
   đoán của mục đó trừ khi bị ghi đè bởi một mục cấu hình tệp hoặc quy tắc.
2. **Hồ sơ đang kích hoạt** — được chọn qua `--profile <name>` hoặc
   `$VERUM_LINT_PROFILE` (`[lint.profiles.<name>]`), hợp nhất đè lên cấu hình cơ sở.
3. **Ghi đè theo từng tệp** — `[lint.per_file_overrides]` (mẫu glob khớp dài nhất sẽ thắng).
4. **Mức độ nghiêm trọng theo từng quy tắc** — `[lint.severity]`.
5. **Danh sách allow / deny / warn / disable** — `[lint]` cấp cao nhất
   (`disabled`, `allowed`, `denied`, `warned`).
6. **Bộ thiết lập sẵn hoặc nhóm kế thừa (`extends`)** — `recommended` / `strict` / `minimal` / `relaxed` hoặc `verum::<group>`.
7. **Mức mặc định tích hợp sẵn** — mức độ vốn có của quy tắc.

Các mục trống hoặc chưa đặt sẽ chuyển xuống tầng tiếp theo. Giá trị `off`
(hoặc `allow` / `disable`) tường minh sẽ tắt quy tắc tại tầng đó. Sau khi
mức độ nghiêm trọng theo từng quy tắc được phân giải, các tùy chọn thời điểm
chạy CLI sẽ áp dụng: `--severity <level>` lọc đầu ra ở ngưỡng đó trở lên,
`--baseline` tắt tiếng các vấn đề thuộc đường cơ sở, và `--deny-warnings` /
`--max-warnings <N>` kiểm soát mã thoát.

## Giao diện CLI {#cli-surface}

Ngoài `--fix` và `--deny-warnings`:

```bash
verum lint --profile ci                  # hồ sơ đang kích hoạt
verum lint --explain unused-import       # tài liệu + ví dụ cho một quy tắc
verum lint --list-rules                  # mọi quy tắc đã biết + nhóm
verum lint --list-groups                 # mọi nhóm lint + các quy tắc thành viên
verum lint --validate-config             # chỉ xác thực cấu hình, thoát với mã 0/khác 0
verum lint --since origin/main           # chỉ các tệp thay đổi so với ref
verum lint --new-only-since origin/main  # chỉ các vấn đề mới phát sinh so với ref
verum lint --severity error              # chỉ báo cáo từ mức này trở lên
verum lint --format human                # đầu ra cho người đọc gạch chân theo phạm vi
verum lint --format sarif > x.sarif      # định dạng máy đọc được
verum lint --format github-actions       # chú thích ::warning file=…::msg
verum lint --max-warnings 50             # thất bại nếu số cảnh báo vượt quá ngân sách
verum lint --no-cache                    # bỏ qua bộ nhớ đệm hàm băm theo từng tệp
verum lint --clean-cache                 # xóa sạch target/lint-cache/ và thoát
verum lint --watch                       # theo dõi thay đổi, tự động lint lại khi lưu
verum lint --threads 4                   # số luồng xử lý (0 = tuần tự)
```

`verum lint` **không** chấp nhận các cờ `-D`, `-W`, `-A`, hoặc `-F` — những cờ đó
thuộc về `verum build` cho các quy tắc lint dựng trình biên dịch (chẳng hạn như
`missing_intrinsic`, `missing_docs`, `missing_param_docs`, và `doc_integrity`).
Để điều chỉnh từng quy tắc `verum lint` riêng lẻ, hãy dùng `[lint.severity]`,
`[lint.per_file_overrides]`, `[lint.profiles.*]`, hoặc các thuộc tính nội mã
nguồn `@allow` / `@deny` / `@warn`.

### Ngân sách `--max-warnings N` — `verum lint` {#--max-warnings-n-budget}

Làm lượt chạy thất bại khi có nhiều hơn N cảnh báo được phát ra (sau tất
cả các bộ lọc — `severity_map`, ghi đè theo từng tệp, `--severity`,
`baseline`, `@allow`). Lỗi (`error`) luôn làm lượt chạy thất bại bất kể giá
trị N — ngân sách chỉ áp dụng riêng cho nhóm cảnh báo.

| Lệnh gọi | Tác dụng |
|---|---|
| `--max-warnings 0` | Bất kỳ cảnh báo nào cũng làm thất bại. Tương đương `--deny-warnings`. |
| `--max-warnings 50` | Đạt khi số cảnh báo ≤ 50, thất bại khi > 50. |
| (bỏ qua) | Không giới hạn trần. Áp dụng ngữ nghĩa của `--deny-warnings` khi được bật. |

Một cổng kiểm tra CI điển hình trong quá trình dọn dẹp dần dần:

```bash
verum lint --severity warn --max-warnings 50
```

Khi nhóm sửa dần các cảnh báo, hãy hạ ngân sách xuống. Bản build sẽ thất bại
ngay khoảnh khắc có ai đó thêm cảnh báo thứ 51, nhờ vậy ranh giới chất lượng
không bao giờ bị lùi bước.

## Xác thực cấu hình {#validation}

Thông báo lỗi cấu hình phải rõ ràng và hữu ích. Trình nạp xác thực theo
thứ tự:

1. **Lược đồ** — mọi khóa đều phải được nhận diện; khóa lạ phát ra lỗi
   `error: unknown lint config key 'auto_ix' — did you mean 'auto_fix'?`.
2. **Tên quy tắc** — mọi quy tắc được tham chiếu phải là một quy tắc đã biết.
   Lỗi gõ nhầm sẽ kèm theo gợi ý.
3. **Miền giá trị ngưỡng** — các giá trị âm hoặc vượt ngoài miền hợp lệ bị
   từ chối.
4. **Chu trình hồ sơ** — chu trình `extends` giữa các hồ sơ bị phát hiện kèm
   dấu vết chu trình.
5. **Tham chiếu lớp kiến trúc** — các lệnh cấm tham chiếu đến lớp chưa khai
   báo sẽ phát ra cảnh báo.

`verum lint --validate-config` chỉ chạy bộ xác thực. Mã thoát là 0 / khác 0 —
dùng được trong pre-commit hook và CI.

## Cấu hình mẫu {#sample-configs}

### Thư viện nhỏ — tối giản thủ tục {#a-small-library-minimum-ceremony}

```toml
[lint]
extends = "recommended"

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result"] }
```

### Ứng dụng sản xuất — nghiêm ngặt {#a-production-application-strict}

```toml
[lint]
extends = "strict"

[lint.severity]
cbgr-hotspot = "error"           # đường dẫn nóng bắt buộc phải được nâng cấp tầng

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.capability_policy]
require_cap_for_unsafe = true
require_cap_for_ffi    = true

[lint.context_policy.modules]
"core.*"      = { forbid = ["Database", "Logger", "Clock"] }
"core.math.*" = { forbid_all = true }

[lint.architecture]
strict_layering = true
[lint.architecture.layers]
core    = { allow_imports = ["core"] }
domain  = { allow_imports = ["core", "domain"] }
adapter = { allow_imports = ["core", "domain", "adapter"] }

[lint.documentation]
public_must_have_doc     = true
public_must_have_example = false

[lint.profiles.ci]
treat_warnings_as_errors = true
output.format            = "sarif"
auto_fix                 = "off"
```

### Mã nguồn nghiên cứu — chỉ gợi ý trong IDE {#a-research-codebase-ide-only-suggestions}

```toml
[lint]
extends = "relaxed"

[lint.severity]
todo-in-code = "off"

[lint.per_file_overrides]
"experiments/**" = { allow = ["redundant-clone", "shadow-binding"] }
```

## Xem thêm {#see-also}

- **[Tham chiếu → Lệnh CLI → verum lint](/vi/docs/reference/cli-commands#verum-lint)** — đầy đủ mọi cờ lệnh.
- **[Tham chiếu → verum.toml](/vi/docs/reference/verum-toml)** — lược đồ tệp kê khai đầy đủ.
- **[Tham chiếu → Sổ đăng ký thuộc tính](/vi/docs/reference/attribute-registry)** — `@allow` / `@deny` / `@warn`.
- **[Công cụ → CLI](/vi/docs/tooling/cli)** — bảng tra cứu nhanh.
