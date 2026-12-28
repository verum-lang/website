---
sidebar_position: 6
title: Cấu trúc dự án
description: Giải phẫu một dự án Verum — các tệp, mô-đun, phạm vi hiển thị và không gian làm việc.
locale: "vi"
canonicalId: "getting-started/project-structure"
canonicalSha256: "ac9ca3dfc4318729"
slug: "/vi/docs/getting-started/project-structure"
---

# Cấu trúc dự án {#project-structure}

Một dự án Verum được gọi là một **cog**. Trang này trình bày bố cục thư mục, tệp kê khai, hệ thống mô-đun và cách tất cả các thành phần đó phối hợp với nhau.

## Giải phẫu một cog {#anatomy-of-a-cog}

Sau khi chạy `verum new my-project --profile application`:

```
my-project/
├── verum.toml            # tệp kê khai gói (cũng chấp nhận Verum.toml)
├── README.md             # được tạo sẵn
├── .gitignore            # được tạo sẵn
├── src/
│   └── main.vr           # điểm vào chương trình
├── tests/
│   └── main_test.vr      # kiểm thử tích hợp
├── benches/              # kiểm chuẩn tích hợp sẵn (verum bench)
└── examples/             # ví dụ thực thi được
```

Khi dự án lớn dần, bạn tổ chức `src/` thành các mô-đun — các tệp `.vr` và các thư mục chứa `mod.vr`:

```
my-project/src/
├── main.vr
├── lib.vr                # gốc thư viện tùy chọn
├── config.vr             # mô-đun: my_project.config
├── handlers/             # mô-đun thư mục: my_project.handlers
│   ├── mod.vr            #   gốc của mô-đun
│   ├── user.vr           #   mô-đun con: my_project.handlers.user
│   └── order.vr          #   mô-đun con: my_project.handlers.order
└── protocols.vr          # mô-đun: my_project.protocols
```

Các cây thư mục con tùy chọn ở cấp dự án được hệ thống biên dịch tự động nhận diện:

| Thư mục | Mục đích |
|---------|----------|
| `tests/` | Kiểm thử tích hợp — mỗi tệp là một tệp nhị phân |
| `benches/` | Kiểm chuẩn thống kê tích hợp sẵn chạy bằng `verum bench` |
| `examples/` | Các ví dụ thực thi được chạy bằng `verum run examples/<name>.vr` |
| `proofs/` | Thư mục tùy chọn cho chứng chỉ định lý (`verum elaborate-proof` mặc định xuất vào `<source-dir>/elaborated/*.vproof`; ghi đè bằng `--output-dir`; hiện chưa hỗ trợ xuất chứng minh cho dự án ngoại lai tổng quát) |
| `target/` | Các tạo phẩm biên dịch (được bỏ qua trong git): `debug/`, `release/`, `doc/`, cùng `target/.verum_cache/closure-hashes/` khi dùng `--closure-cache`. Bộ nhớ đệm kiểm chứng mặc định nằm tại `.verum/verify-cache` (cấu hình qua `[verify].cache_dir`). |
| `verum.lock` | Tệp khóa phụ thuộc (tên viết hoa `Verum.lock` cũng được nhận diện) |

Chỉ cần ba thứ bắt buộc: `verum.toml`, `src/`, và `main.vr` hoặc `lib.vr` bên trong `src/`.

## `verum.toml` — tệp kê khai {#verum-toml-the-manifest}

Tệp kê khai mô tả danh tính và các phụ thuộc của cog. CLI sẽ dò `Verum.toml` trước rồi mới lùi về `verum.toml` (tệp mà `verum new` hiện đang tạo sẵn). Hãy giữ một tệp kê khai duy nhất cho mỗi dự án.

:::info{title="Thư viện chuẩn Core so với các phụ thuộc bên ngoài"}
`core` (thư viện chuẩn của Verum) được biên dịch sẵn và đóng gói bên trong bộ công cụ `verum` — bạn có thể dùng `mount core.*` mà không cần tải xuống các gói bên ngoài. Các mẫu dự án như `verum new` vẫn có thể ghi `stdlib = "0.1"` trong `[dependencies]` như một đánh dấu tương thích, trong khi các cog bên thứ ba được phân giải qua phiên bản từ registry, mục `path` cục bộ hoặc tọa độ `git`.
:::

```toml
[cog]
name        = "my-project"
version     = "0.1.0"
description = "Verum URL shortener"
license     = "Apache-2.0 OR MIT"
authors     = ["Alice Smith <alice@example.com>"]
keywords    = []
categories  = []

[language]
profile     = "application"     # application | systems | research

[dependencies]
stdlib       = "0.1"
serde        = "1.4"
http         = { version = "0.8", features = ["tls"] }
my-utils     = { path = "../utils" }
security     = { git = "https://github.com/verum-lang/security-ext", tag = "v0.3" }
optional-dep = { version = "2.0", optional = true }

[dev_dependencies]
test-helpers = { path = "../test-helpers" }
proptest     = "1.0"

[features]
default      = ["tls"]
tls          = []
metrics      = ["dep:optional-dep"]

[verify]
default_strategy       = "formal"   # runtime | static | formal | proof | fast | thorough | reliable | certified | synthesize
solver_timeout_ms      = 10000
enable_telemetry       = true
persist_stats          = true
fail_on_divergence     = true
profile_slow_functions = true

[build]
# `strict_codegen` và `windows_subsystem` đang hoạt động trong pha sinh mã;
# `target`, `opt_level`, `incremental`, `lto`, `codegen_units`, và `panic`
# là các khóa hướng tới tương lai (các điều khiển đang hoạt động: [llvm].target_triple / --target,
# [profile.*], và [linker].lto).
target       = "native"        # "native" = host
opt_level    = 2               # 0..3
incremental  = false
lto          = false
panic        = "unwind"        # unwind | abort

[profile.release]
tier            = "1"
verification    = "runtime"
opt_level       = 3
debug           = false
overflow_checks = false
lto             = true

[runtime]
cbgr_mode            = "mixed"   # managed | checked | mixed | unsafe
async_scheduler      = "work_stealing"
async_worker_threads = 0         # 0 = CPU count
futures              = true
nurseries            = true

[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

Ví dụ này phản ánh một tệp `verum.toml` tiêu biểu sau khi chạy `verum new --profile application`, được rút gọn để dễ đọc. Lược đồ đầy đủ bao gồm thêm các mục cho `[codegen]`, `[meta]`, `[protocols]`, `[context]`, `[safety]`, `[test]`, `[debug]`, `[lsp]`, `[registry]` và `[verify.modules]`.

`[verify].default_strategy` chấp nhận chín giá trị `runtime`, `static`,
`formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`, và
`synthesize` (mọi giá trị khác đều làm thất bại bước xác thực tệp kê khai).
`[profile.*].verification` chấp nhận `none`, chín chiến lược tương tự đó,
và các cách viết chữ thường không có dấu gạch dưới `complexitytyped`,
`coherentstatic`, `coherentruntime`, và `coherent` (không có mức hồ sơ
`assume`). Tất cả mười ba chiến lược — bao gồm các cách viết có dấu gạch dưới
`complexity_typed`, `coherent_static`, `coherent_runtime`, và `coherent` —
cùng với lối thoát có kiểm toán `assume` đều khả dụng trên các thuộc tính
cấp mã nguồn `@verify(...)` / `@assume(...)`. (Đối với chính sách CBGR,
`[runtime].cbgr_mode` chấp nhận `managed`, `checked`, `mixed`, hoặc `unsafe`,
trong khi `[profile.*].cbgr_checks` chấp nhận `all`, `optimized`, `proven`,
hoặc `audit-points`.) Xem
[kiểm chứng tăng tiến](/vi/docs/verification/gradual-verification) để biết chức năng của từng chiến lược.

Xem [reference/verum-toml](/vi/docs/reference/verum-toml) để biết toàn bộ lược đồ và mọi trường có thể cấu hình.

### Các hồ sơ {#profiles}

`[language].profile` chọn năng lực ngôn ngữ mặc định và thiết lập kiểm chứng cho dự án:

| Hồ sơ | Khối `unsafe` | Kiểm chứng mặc định (`dev` / `release`) | Mục đích sử dụng điển hình |
|-------|---------------|----------------------------------------|----------------------------|
| `application` (mặc định) | Không cho phép | `runtime` / `runtime` | Dịch vụ, CLI, API web (mặc định an toàn). |
| `systems` | Cho phép | `runtime` / `runtime` | Bộ cấp phát, trình điều khiển, FFI, mã hệ điều hành và cấp thấp. |
| `research` | Không cho phép | `formal` / `certified` | Kiểu phụ thuộc, chứng minh hình thức, tác vụ dùng nhiều SMT. |

Bạn có thể ghi đè bất kỳ thiết lập riêng lẻ nào trong `[verify]`, `[safety]`, `[llvm]`, `[linker]` hoặc `[profile.*]`.

## Hệ thống mô-đun {#the-module-system}

### Tệp mô-đun {#module-files}

Tên cog trong tệp kê khai quyết định phần đầu của mỗi đường dẫn mô-đun.
Với một cog có tên `my-project`, trình biên dịch đăng ký `src/main.vr` là `my_project.main` và `src/model.vr` là `my_project.model`. Việc đổi tên thư mục chứa mã nguồn không làm thay đổi hai đường dẫn này. Một tệp nằm lồng bên trong sẽ thêm một phân đoạn cho mỗi thư mục. Ví dụ, `src/handlers/mod.vr` sở hữu đường dẫn `my_project.handlers`.

Một cog lồng bên trong có cây mã nguồn riêng. Khi bạn biên dịch hoặc chạy một dự án, trình biên dịch bắt đầu từ tệp điểm vào đã phân giải và dừng thu thập các mô-đun cùng cấp khi gặp một thư mục có `verum.toml` hoặc `Verum.toml` riêng. Bạn có thể giữ một dự án thứ hai ở đó mà không đưa các hàm hay hàm `main` của nó vào cog cha.

### Gắn kết mô-đun (`mount`) {#mounting-modules}

Bắt đầu với tệp kê khai này trong một thư mục trống.

```toml
[cog]
name = "my-project"
version = "0.1.0"
```

Trong `src/model.vr`, cho phép các mô-đun khác trong cog này truy cập giá trị của kết quả đọc.

```verum
module my_project.model;

public type Reading is {
    public(cog) value: Int,
};

public fn read() -> Result<Reading, Text> {
    Result.Ok(Reading { value: 40 })
}
```

Trong `src/main.vr`, gắn kết hàm đó bằng `mount`. Kiểu của `reading` đến từ chữ ký trả về của hàm, nên bên gọi có thể dùng trường đó mà không cần `mount` riêng `Reading`.

```verum
module my_project.main;
mount my_project.model.{read};

fn main() {
    let reading = read().unwrap();
    print(reading.value + 2);
}
```

Từ thư mục chứa tệp kê khai, chạy `verum check`, rồi chạy `verum run --tier interpret`. Chương trình in ra `42`. Hãy xóa `public(cog)` khỏi khai báo trường và kiểm tra lại. Trình biên dịch báo lỗi `E202` tại vị trí truy cập trường vì `value` lúc này là riêng tư trong `my_project.model`.

### Đường dẫn {#paths}

| Gốc | Ý nghĩa |
|-----|---------|
| `cog` | Mô-đun gốc của cog hiện tại |
| `self` | Mô-đun hiện tại |
| `super` | Mô-đun cha |

:::note{title="crate hiện cũng được phân tích cú pháp"}
`crate` được tách từ vựng thành cùng token với `cog`, nên `crate.types.User` và `public(crate)` vẫn được chấp nhận. `cog` là tên chuẩn mực: đó là tên gọi chính thức của đơn vị này, là thứ thông báo chẩn đoán in ra và là quy định trong văn phạm. Hãy viết `cog`.
:::

### Phạm vi hiển thị {#visibility}

Phạm vi hiển thị thuộc về từng khai báo. `public` là từ khóa chuẩn mực (`pub` được chấp nhận như từ đồng nghĩa); khai báo không đánh dấu mặc định là riêng tư.

Bộ kiểm tra truy cập mô-đun áp dụng các quy tắc sau khi một mục đi tới nó:

| Bổ từ | Có thể truy cập từ |
|-------|--------------------|
| `public` | Bất kỳ mô-đun nào. |
| `public(cog)` | Các mô-đun trong cùng một cog. |
| `public(super)` | Chỉ mô-đun cha trực tiếp. |
| `public(in net)` | Mô-đun được chỉ định và cây con của nó. |
| `private` hoặc không có bổ từ | Chỉ mô-đun định nghĩa nó. |
| `internal` hoặc `protected` | Chỉ mô-đun định nghĩa nó trong bộ kiểm tra hiện tại. |

`internal` khác với `public(cog)`. `protected` không cấp quyền truy cập cho các kiểu cài đặt hay mô-đun con thông qua bước kiểm tra này. Quá trình trích xuất xuất khẩu mã nguồn có thể từ chối các khai báo bị hạn chế trước khi kiểm tra tầm vực của chúng; việc tải dự án và truy cập định danh đầy đủ cũng có những giới hạn. Xem [Mô-đun → phạm vi hiển thị](/vi/docs/language/modules#visibility) trước khi dựa vào một bổ từ để thiết lập ranh giới nhập khẩu.

## Điểm vào chương trình {#entry-points}

Khi bạn truyền một tệp nguồn cho `verum run --tier interpret`, trình thông dịch sẽ tìm kiếm `main` trong mô-đun của tệp đó. Một tệp cùng cấp có thể cung cấp các khai báo cho chương trình mà không chiếm quyền làm điểm vào chính. Đối với một mô-đun thông thường không có `main`, lệnh sẽ báo lỗi. Các tập lệnh thực thi được vẫn có thể dùng câu lệnh cấp cao nhất.

- **Tệp nhị phân thực thi** (`verum new my-app`, mặc định `--template binary`):
  biên dịch `src/main.vr` thành tệp thực thi. Điểm vào là `fn main()`, có thể có từ khóa `async`.
- **Thư viện** (`verum new my-lib --lib` hoặc `--template library`):
  biên dịch `src/lib.vr` thành một cog có thể tái sử dụng.
- **Cả hai**: một cog có thể chứa đồng thời cả `src/main.vr` lẫn `src/lib.vr`.
- **Hồ sơ ngôn ngữ** (`[language].profile`: `application`, `systems`, hoặc `research`) độc lập với bố cục tệp nhị phân hay thư viện.

Một `main.vr` tối thiểu:

```verum
fn main() {
    print("Hello, World!");
}
```

Một `lib.vr` tối thiểu:

```verum
public type UserId is (Int) { self > 0 };

public fn create_user(name: Text) -> User { ... }
```

## Kiểm thử {#tests}

Các bài kiểm thử nằm trong `tests/`. Có ba phong cách, tất cả đều được tự động phát hiện:

```verum
// tests/arith.vr

// Kiểm thử đơn vị thông thường — đạt nếu và chỉ nếu không panic.
@test
fn addition_commutes() {
    assert(1 + 2 == 2 + 1);
}

// Kiểm thử dựa trên thuộc tính — bộ chạy mặc định sinh ngẫu nhiên 256 đầu vào List<Int>
// và thu gọn mọi lỗi thành phản ví dụ tối tiểu.
@property
fn sort_is_idempotent(xs: List<Int>) {
    assert_eq(xs.sorted().sorted(), xs.sorted());
}

// Kiểm thử tham số hóa dạng bảng — mở rộng thành add[0]..add[2].
@test
@test_case(0, 0, 0)
@test_case(1, 2, 3)
@test_case(-5, 5, 0)
fn add(a: Int, b: Int, expected: Int) {
    assert_eq(a + b, expected);
}
```

Mỗi tệp được biên dịch như một chương trình cấp cao nhất riêng biệt; chúng dùng chung các phụ thuộc của dự án nhưng chạy độc lập. Một tệp có `fn main()` và không có thuộc tính nào được xem như một bài kiểm thử toàn tệp duy nhất (mã thoát 0 nghĩa là đạt).

Xem **[Công cụ → Kiểm thử](/vi/docs/tooling/testing)** để đọc hướng dẫn đầy đủ,
hoặc **[Công cụ → Kiểm thử theo thuộc tính](/vi/docs/tooling/property-testing)**
để tìm hiểu sâu về bộ chạy `@property`.

Chạy kiểm thử:

```bash
verum test
verum test --filter "addition"             # khớp chuỗi con theo tên
verum test --interp                        # Trình thông dịch Tầng 0 (--tier interpret)
verum test --aot                           # Biên dịch gốc AOT Tầng 1 (--tier aot, mặc định)
```

## Kiểm chuẩn {#benchmarks}

Verum tích hợp sẵn một bộ khung kiểm chuẩn thống kê (`verum bench`) với ngân sách làm nóng (warm-up), lấy mẫu thích ứng, báo cáo giá trị ngoại lai và lưu đường cơ sở (baseline). Các bài kiểm chuẩn nằm trong `benches/`:

```verum
@bench
fn sort_1000_random() {
    let mut xs = random_ints(1000);
    xs.sort();
}
```

`verum bench` tự động phát hiện các hàm `@bench` không có tham số và đo thời gian
trực tiếp cho chúng (trong tiến trình ở Tầng 0 với `--interp`, hoặc mặc định thông
qua một tệp nhị phân điều khiển được tổng hợp ở Tầng 1 AOT).

Chạy:

```bash
verum bench
verum bench --filter "sort"
verum bench --save-baseline main
verum bench --baseline main
verum bench --interp                       # Tầng 0 trong tiến trình (--tier interpret)
```

## Ví dụ {#examples}

Các ví dụ có thể chạy được nằm trong `examples/`:

```
examples/
├── quickstart.vr       # verum run examples/quickstart.vr
└── http_server.vr      # verum run examples/http_server.vr
```

Mỗi ví dụ là một chương trình Verum hoàn chỉnh (có hàm `fn main` riêng).

## Không gian làm việc (Workspaces) {#workspaces}

Không gian làm việc gồm nhiều cog dùng chung một tệp khóa và một thư mục đích biên dịch:

```
my-workspace/
├── verum.toml                 # gốc không gian làm việc
├── verum.lock                 # tệp khóa dùng chung (Verum.lock cũng được nhận diện)
├── target/                    # thư mục đích biên dịch dùng chung
├── core/
│   ├── verum.toml
│   └── src/lib.vr
├── api/
│   ├── verum.toml
│   └── src/main.vr
└── cli/
    ├── verum.toml
    └── src/main.vr
```

Tệp kê khai không gian làm việc:

```toml
# my-workspace/verum.toml
[workspace]
members = ["core", "api", "cli", "tools/*"]
exclude = ["experiments/*"]
```

Tệp kê khai của từng thành viên tham chiếu các cog anh em cục bộ thông qua `path` và khai báo tường minh các phiên bản bên ngoài:

```toml
# api/verum.toml
[cog]
name    = "api"
version = "0.1.0"

[language]
profile = "application"

[dependencies]
core  = { path = "../core" }
serde = "1.4"
http  = "0.8"
```

Xem [tooling/build-system](/vi/docs/tooling/build-system) để biết ngữ nghĩa dựng không gian làm việc và [tooling/cog-packages](/vi/docs/tooling/cog-packages) để biết cách xuất bản.

## Công việc tại thời điểm biên dịch — không có tập lệnh build {#compile-time-work-there-is-no-build-script}

Verum **không có `build.vr`**, và hai tác vụ mà một tập lệnh build thường làm được xử lý ngay trong mã nguồn thông thường. Đây là điểm khác biệt có chủ ý so với Cargo: một tập lệnh build là một chương trình thứ hai, viết bằng một ngôn ngữ quy ước thứ hai, mà bộ kiểm tra kiểu không thể nhìn thấy đầu ra của nó. Cả hai cơ chế thay thế dưới đây đều được kiểm tra bởi chính trình biên dịch kiểm tra phần còn lại của cog.

**Liên kết một thư viện gốc** mang tính khai báo — `@ffi` đặt tên thư viện, `extern` khai báo các ký hiệu của nó, và dòng lệnh trình liên kết được suy ra từ những gì mô-đun thực sự sử dụng:

```verum
@ffi("sqlite3")
extern {
    fn sqlite3_libversion_number() -> Int32;
}
```

**Đọc một tài nguyên tại thời điểm biên dịch** là một hàm `meta`. Nó chạy trong quá trình biên dịch với ngữ cảnh `BuildAssets`, một ngữ cảnh chỉ đọc — `load`, `load_text`, `exists`, `list_dir`, `metadata`, `project_root`, `asset_dirs` — và báo lỗi thông qua `CompileDiag`, vì vậy một tài nguyên bị thiếu là một lỗi biên dịch tại đúng vị trí mã nguồn (span) thay vì một dòng thông báo trên stderr:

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

`BuildAssets` không thể ghi, và không thể đọc bên ngoài ranh giới dự án: các đường dẫn chứa `..` đều bị từ chối. Một hàm `meta` cần sinh mã sẽ trả về một `TokenStream` — xem [meta/overview](/vi/docs/language/meta/overview).

## Thư mục `target/` {#the-target-directory}

`target/` lưu giữ toàn bộ các tạo phẩm biên dịch. Bố cục như sau:

```
target/
├── debug/                      # đầu ra của `verum build`
│   ├── my-project              # tệp nhị phân đã biên dịch (`target/<debug|release>/<cog.name>`)
│   └── deps/                   # tệp đối tượng theo từng cog
├── release/                    # đầu ra của `verum build --release`
├── cog-vbca/                   # các tệp lưu trữ `verum cog precompile` (`.vbca`)
├── doc/                        # đầu ra của `verum doc` (tài liệu HTML)
└── .verum_cache/
    └── closure-hashes/         # bộ nhớ đệm gia tăng `verum verify --closure-cache`
```

Thư mục `target/` an toàn để xóa; nó sẽ được tạo lại từ đầu. Bộ nhớ đệm
kiểm chứng mặc định trên đĩa nằm bên ngoài `target/` tại `.verum/verify-cache`
(cấu hình qua `[verify].cache_dir`) — giữ lại nó giúp tăng tốc những lần
kiểm chứng tiếp theo.

## Các mẫu bỏ qua (Ignore patterns) {#ignore-patterns}

Một tệp `.gitignore` tối thiểu:

```
target/
verum.lock              # ứng dụng: commit  |  thư viện: không commit
```

Hãy commit `verum.lock` (hoặc `Verum.lock`) đối với các ứng dụng để đảm bảo bản dựng có thể tái lập; bỏ qua tệp này đối với các thư viện để người dùng tự phân giải phiên bản phụ thuộc của họ. CLI dò `Verum.lock` trước rồi mới lùi về `verum.lock`.

## Tệp `verum.toml` tối thiểu {#verum-toml-minimum}

Tệp kê khai dự án tối thiểu khai báo danh tính của cog và hồ sơ ngôn ngữ:

```toml
[cog]
name = "hello"
version = "0.1.0"

[language]
profile = "application"
```

Chưa có `src/main.vr`? Lệnh `verum new hello` sẽ tạo cả hai.

## Tiếp theo {#next}

- **[Hello, World](/vi/docs/getting-started/hello-world)** — biên dịch một chương trình có thể chạy.
- **[Chuyến tham quan ngôn ngữ](/vi/docs/getting-started/tour)** — điểm qua các tính năng ngôn ngữ trong 10 phút.
- **[tooling/build-system](/vi/docs/tooling/build-system)** — cách `verum build` hoạt động, các hồ sơ, nền tảng đích.
- **[tooling/cog-packages](/vi/docs/tooling/cog-packages)** — xuất bản và sử dụng các cog.
- **[reference/verum-toml](/vi/docs/reference/verum-toml)** — mọi trường trong tệp kê khai.
- **[language/modules](/vi/docs/language/modules)** — toàn bộ câu chuyện về mô-đun và phạm vi hiển thị.
