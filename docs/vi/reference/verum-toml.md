---
sidebar_position: 6
title: Verum.toml
description: "Tài liệu Verum: Verum.toml."
locale: "vi"
canonicalId: "reference/verum-toml"
canonicalSha256: "60ae6bf3123cb333"
slug: "/vi/docs/reference/verum-toml"
---

# `Verum.toml` — Tham chiếu tệp kê khai {#verum-toml-manifest-reference}

Tệp kê khai dự án chính thức là `Verum.toml`. CLI cũng đọc cách viết cũ
`verum.toml`, ưu tiên tệp chính thức khi cả hai cùng tồn tại. Trình tạo khung
dự án vẫn ghi theo tên chữ thường. Hãy giữ duy nhất một tệp kê khai cho mỗi dự án.

Trang này mô tả lược đồ (schema) của host CLI. Ở phía Verum,
[API `core.cog.manifest`](/vi/docs/stdlib/cog#manifest) có một lược đồ riêng và
không phải là bộ phân tích cú pháp được host CLI sử dụng.

## Bắt đầu nhanh {#quick-start}

Mô hình hóa cấu hình hồ sơ dev và release bằng mã Verum song song với tệp kê khai
`Verum.toml` của dự án:

```verum
type BuildProfile is Dev | Release;

fn opt_level(profile: BuildProfile) -> Int {
    match profile {
        BuildProfile.Dev => 0,
        BuildProfile.Release => 3,
    }
}

fn main() {
    assert_eq(opt_level(BuildProfile.Dev), 0);
    assert_eq(opt_level(BuildProfile.Release), 3);
    print(f"verum-toml ok: release O{opt_level(BuildProfile.Release)}");
}
```

## Ví dụ tối thiểu {#minimal-example}

```toml
[cog]
name    = "my-project"
version = "0.1.0"

[language]
profile = "application"
```

## `[cog]` — định danh gói {#cog-package-identity}

```toml
[cog]
name        = "my-project"           # bắt buộc
version     = "0.1.0"                # bắt buộc
authors     = ["Alice <a@example.com>"]
description = "A short description"
license     = "MIT OR Apache-2.0"
homepage    = "https://example.com"
repository  = "https://github.com/me/my-project"
keywords    = ["web", "async"]
categories  = ["network"]
```

Phần `[cog]` chỉ dùng cho siêu dữ liệu. `edition`, `profile`,
`rust-min`, `readme`, `documentation` và `verification` **không** phải là các
trường được công nhận — các khái niệm tương ứng nằm trong các phần bên dưới.

## `[language]` — hồ sơ ngôn ngữ {#language-language-profile}

```toml
[language]
profile = "application"          # application | systems | research
```

| Hồ sơ | Unsafe | Kiểu phụ thuộc (Dependent types) | Đối tượng mục tiêu |
|-------|--------|----------------------------------|--------------------|
| `application` (mặc định) | ✗ | tùy chọn bật (opt-in) | ~80 % người dùng — không có `unsafe`, kiểu tinh chỉnh + kiểm tra lúc chạy |
| `systems`                | ✓ | ✓ | bộ cấp phát, trình điều khiển, mã hệ điều hành |
| `research`               | ✗ | ✓ + bắt buộc kiểm chứng | mã nặng về chứng minh (chứng minh hình thức, không có `unsafe`) |

## `[dependencies]`, `[dev_dependencies]`, `[build_dependencies]` {#dependencies-devdependencies-builddependencies}

```toml
[dependencies]
serde  = "1.4"
tokio  = { version = "2.0", features = ["rt"] }
mylib  = { path = "../mylib" }
data   = { git = "https://github.com/me/data", rev = "abc123" }

[dev_dependencies]
criterion = "0.5"

[build_dependencies]
codegen = "0.2"
```

Lưu ý cách viết dùng **dấu gạch dưới**: `dev_dependencies`, không phải
`dev-dependencies`.

Các trường phụ thuộc chi tiết: `version`, `path`, `git`, `branch`, `tag`,
`rev`, `features`, `optional` và `default-features` (bí danh `default_features`).
Các trường không xác định sẽ bị từ chối, bao gồm `ipfs`, `registry`, `package` và
`workspace`.

Để xuất bản mã nguồn, mọi mục trong `[dependencies]` cần một yêu cầu phiên bản
hợp lệ tường minh. Các mục chi tiết vẫn giữ nguyên danh sách tính năng và cả hai
tùy chọn Boolean. Các trường nguồn (`path`, `git`, `branch`, `tag`, `rev`) bị từ
chối ngay cả khi có phiên bản đi kèm; quá trình xuất bản không viết lại chúng.
Giá trị `"*"` tường minh được chấp nhận, trong khi việc thiếu phiên bản là một lỗi.
Xem [Các gói Cog](/vi/docs/tooling/cog-packages#dependencies).

### Yêu cầu phiên bản {#version-requirements}

Quá trình xuất bản chấp nhận các yêu cầu phiên bản tương thích với Cargo.

- `"1.4"` — `^1.4` (`>= 1.4.0, < 2.0.0`).
- `"=1.4.2"` — chính xác 1.4.2.
- `"~1.4.2"` — `>= 1.4.2, < 1.5.0`.
- `">=1.4, <2.0"` — khoảng tường minh.
- `0` và `^0` chấp nhận các phiên bản `0.x` ổn định. `^0.0` chấp nhận các phiên bản `0.0.x` ổn định.

Chỉ định một ký tự đại diện duy nhất (`*`, `x` hoặc `X`) hoặc tối đa 32 phép so
sánh phân tách bằng dấu phẩy. Tất cả các phép so sánh phải được thỏa mãn. Khoảng
trắng ASCII được phép xung quanh toán tử và dấu phẩy. Chuỗi rỗng, `||` và
`>=1.4 <2.0` đều không hợp lệ. Xem
[so khớp bản phát hành trước (prerelease)](/vi/docs/stdlib/base#version-requirements).

## `[features]` {#features}

```toml
[features]
default = ["std", "tls"]
std     = []
tls     = ["openssl"]
gpu     = ["opencl"]
```

CLI chấp nhận `verum build --features gpu` và `--all-features`. Quá trình xuất
bản giữ nguyên các khai báo tính năng và tùy chọn phụ thuộc. Việc kích hoạt từ
phía bên tiêu thụ đối với các phụ thuộc tùy chọn, tính năng mặc định và hợp nhất
tính năng bắc cầu chưa được tích hợp đầy đủ; việc khai báo các trường này không
đảm bảo mọi cạnh phụ thuộc đều sẽ được chọn chính xác.

## `[build]` — thiết lập biên dịch cơ bản {#build-basic-build-settings}

```toml
[build]
# Thiết lập đang hoạt động
windows_subsystem = "console"        # console | gui (chỉ Windows PE; CLI --windows-subsystem ghi đè)
strict_codegen    = false            # nâng các lần bỏ qua nới lỏng thuộc lớp lỗi thành lỗi nghiêm trọng (--strict-codegen ghi đè)

# Thiết lập hướng tới tương lai (được phân tích & xác thực, chưa nối vào đường ống biên dịch)
target            = "native"         # điều khiển đang hoạt động: [llvm].target_triple hoặc CLI --target
opt_level         = 2                # điều khiển đang hoạt động: [profile.<dev|release>].opt_level
incremental       = true             # hướng tới tương lai
lto               = false            # điều khiển đang hoạt động: [linker].lto hoặc CLI --lto
codegen_units     = 16               # hướng tới tương lai
panic             = "unwind"         # hướng tới tương lai (unwind | abort)
```

:::note{title="Các trường [build] đang hoạt động so với hướng tới tương lai"}
Chỉ `windows_subsystem` và `strict_codegen` dưới `[build]` được nối
vào đường ống biên dịch. Các trường còn lại (`target`, `opt_level`,
`incremental`, `lto`, `codegen_units`, và `panic`) được trình nạp tệp
kê khai phân tích và kiểm tra hợp lệ, phát ra một thông báo chẩn đoán
gỡ lỗi khi chúng được đặt khác giá trị mặc định, nhưng chúng hiện chưa
ảnh hưởng tới quá trình sinh mã. Hãy dùng `[llvm].target_triple` /
`--target`, `[profile.<dev|release>].opt_level`, và
`[linker].lto` / `--lto` để điều khiển trực tiếp.
:::

`windows_subsystem` kiểm soát việc tệp thực thi Windows PE có cấp phát cửa sổ
console khi khởi động hay không (`/SUBSYSTEM:CONSOLE` so với `/SUBSYSTEM:WINDOWS`)
và bị bỏ qua trên các đích không phải Windows. Thứ tự ưu tiên là
`--windows-subsystem`, sau đó đến `[build].windows_subsystem`, rồi thuộc tính
cấp mã nguồn `@gui` / `@console` trên `fn main`, và cuối cùng là `console`.

`strict_codegen = true` nâng các lần bỏ qua nới lỏng thuộc lớp lỗi trong quá
trình hạ bậc (lowering) VBC thành lỗi biên dịch nghiêm trọng trong khi vẫn dung
thứ các lần bỏ qua không thể rút gọn. Thứ tự ưu tiên là `VERUM_STRICT_CODEGEN=1`,
sau đó đến `--strict-codegen`, rồi `[build].strict_codegen`, và cuối cùng là `false`.

## `[profile.dev]`, `[profile.release]`, `[profile.test]`, `[profile.bench]` {#profile-dev-profile-release-profile-test-profile-bench}

Ghi đè theo từng hồ sơ. Có bốn bảng con — `[profile.dev]`, `[profile.release]`,
`[profile.test]` và `[profile.bench]` — mỗi bảng chứa cùng mười khóa tùy chọn:

```toml
[profile.release]
tier             = "1"               # "0" trình thông dịch | "1" aot (chấp nhận các bí danh)
verification     = "certified"       # xem bảng "mức độ kiểm chứng" bên dưới
opt_level        = 3                 # 0..3
debug            = false
debug_assertions = false
overflow_checks  = false
lto              = true
incremental      = false
codegen_units    = 1                 # bỏ qua để dùng lựa chọn của trình biên dịch
cbgr_checks      = "optimized"       # all | optimized | proven | audit-points
```

`tier` chấp nhận các chuỗi `"0"`, `"interpreter"`, `"interp"` cho chế độ trình
thông dịch và `"1"`, `"aot"`, `"release"`, `"native"` cho AOT. `cbgr_checks`
dùng kiểu kebab-case, khớp với [mô hình tham chiếu ba tầng](/vi/docs/language/cbgr):
`optimized` cho phép phân tích thoát (escape analysis) lược bỏ các kiểm tra mà
nó có thể chứng minh là an toàn, `proven` chỉ kiểm tra những gì chưa thể chứng
minh, và `audit-points` giới hạn kiểm tra tại các điểm ranh giới. Mọi khóa và
mọi bảng con đều là tùy chọn; khi thiếu `[profile.release]`, hệ thống sẽ quay về
các giá trị mặc định cho bản phát hành của trình biên dịch.

### Các mức độ kiểm chứng — thang mười ba chiến lược {#verification-levels-fourteen-strategy-ladder}

Trường `verification` của mọi bảng con `[profile.*]` chấp nhận một trong
mười bốn chuỗi viết thường: mười ba chiến lược kiểm chứng được văn phạm
chấp nhận cộng với giá trị canh gác `none` chỉ dành cho phía công cụ. Các
chiến lược được sắp xếp trên một thang thứ tự ν (ν-ordinal) đơn điệu
nghiêm ngặt sao cho việc thăng cấp luôn được kiểm tra theo một chiều
(nới lỏng → nghiêm ngặt).

Vì `VerificationLevel` giải tuần tự hóa theo tên biến thể viết thường
(không có dấu gạch dưới), `[profile.*].verification` viết ba chiến lược
nhiều từ mà không có dấu gạch dưới (`complexitytyped`, `coherentstatic`,
`coherentruntime`), trong khi thuộc tính cấp mã nguồn `@verify(...)`
dùng cách viết có dấu gạch dưới theo văn phạm (`complexity_typed`,
`coherent_static`, `coherent_runtime`). `[verify].default_strategy` kiểm tra
hợp lệ theo chín chiến lược bộ giải/kiểm chứng (`runtime`, `static`,
`formal`, `proof`, `fast`, `thorough`, `reliable`, `certified`,
`synthesize`) và từ chối `complexity_typed`, `coherent_static`,
`coherent_runtime`, và `coherent`.

| `[profile.*].verification` | Cách viết `@verify(...)` | Thứ tự ν | Chiến lược | Khi nào nên chọn |
|----------------------------|--------------------------|:--------:|------------|------------------|
| `none` | *(chỉ dành cho công cụ)* | — | Không kiểm tra (giá trị canh gác chỉ dành cho công cụ — không tương ứng với thuộc tính `@verify(...)`) | Không bao giờ được tự động chọn; chỉ dùng khi ghi đè tường minh. |
| `runtime` | `runtime` | 0 | Khẳng định lúc chạy (runtime assertions); không có chứng minh hình thức | Mặc định cho hồ sơ `application`. |
| `static` | `static` | 1 | Luồng dữ liệu (dataflow) + CBGR | Các kiểu tinh chỉnh dễ dàng quyết định được mà không cần SMT. |
| `fast` | `fast` | 2 | Bộ định tuyến năng lực (capability router) với thời gian chờ rút ngắn (≤ 100 ms / mục tiêu) | Chấp nhận `UNKNOWN`; phát triển lặp nhanh. |
| `complexitytyped` | `complexity_typed` | < ω (n) | Kiểm chứng số học bị chặn (V₀ / V₁ / S¹₂ / V_NP / V_PH / IΔ₀); thời gian đa thức; CI ≤ 30 s | Giao thức mật mã, thời gian thực, hệ thống nhúng. |
| `formal` | `formal` | ω | Kiểm chứng SMT đầy đủ (chiến lược mặc định) | Mặc định `dev` cho hồ sơ `research`. |
| `proof` | `proof` | ω + 1 | Khối chiến thuật người dùng + kiểm tra lại bởi nhân (áp đảo SMT; chấp nhận quy nạp) | Các định lý / bổ đề nền tảng. |
| `thorough` | `thorough` | ω · 2 | Chạy đua danh mục (portfolio race) với thời gian chờ mở rộng; bắt buộc `decreases` / `invariant` / `frame` | Phát hiện các đặc tả còn thiếu. |
| `reliable` | `reliable` | ω · 2 + 1 | `thorough` + đồng thuận chéo giữa các bộ giải: hai bộ điều hợp đều phải trả về UNSAT | Trả về `UNKNOWN` khi có bất đồng. |
| `certified` | `certified` | ω · 2 + 2 | `reliable` + hiện thực hóa chứng chỉ + xuất đa định dạng | Mặc định `release` cho hồ sơ `research`; bắt buộc để xuất `.verum-cert` (Coq / Lean / Dedukti / Metamath). |
| `coherentstatic` | `coherent_static` | ω · 2 + 3 | Nhất quán vận hành yếu — chứng chỉ α + khẳng định ε ký hiệu; đa thức theo `\|P\|·\|φ\|`; CI ≤ 60 s | Phương án dự phòng sản xuất cho mã yêu cầu tính nhất quán. |
| `coherentruntime` | `coherent_runtime` | ω · 2 + 4 | Nhất quán vận hành lai — chứng chỉ α + bộ giám sát ε lúc chạy; giới hạn vết; CI ≤ 5 phút | Nhất quán lai; chấp nhận giám sát lúc chạy. |
| `coherent` | `coherent` | ω · 2 + 5 | Nhất quán vận hành nghiêm ngặt — kiểm tra hai chiều α/ε; đơn mũ; CI ≤ 30 phút | Mã an toàn trọng yếu đòi hỏi tính nhất quán vận hành đầy đủ. |
| `synthesize` | `synthesize` | ≤ ω · 3 + 1 | Tìm kiếm chứng minh nghịch đảo (tổng hợp); các lỗ hổng được điền bởi bộ điều hợp SyGuS do bộ định tuyến năng lực điều phối | Chi phí không giới hạn — chỉ bật khi chủ động chọn (opt-in). |

**Chiều hướng** — `@verify(proof)` trên một hàm được biên dịch dưới
`@verify(runtime)` luôn được chấp nhận (nới lỏng → nghiêm ngặt, đơn điệu theo
thứ tự ν). Chiều ngược lại đòi hỏi chứng minh lại và bị pha suy luận mức độ từ
chối.

Xem [Kiểm chứng dần dần](/vi/docs/verification/gradual-verification) để biết thứ
tự tọa độ ν đầy đủ, bảng điều phối của bộ định tuyến năng lực, và sự đánh đổi
giữa chi phí / tính đầy đủ cho từng chiến lược.

## `[verify]` — kiểm chứng hình thức {#verify-formal-verification}

```toml
[verify]
# Hành vi cơ sở
default_strategy      = "formal"          # runtime | static | fast | formal |
                                          # proof | thorough | reliable | certified | synthesize
solver_timeout_ms     = 10_000
enable_telemetry      = true              # ghi .verum/state/smt-stats.json
persist_stats         = true
fail_on_divergence    = true              # hướng tới tương lai: được phân tích & xác thực, chưa nối dây

# Các nút chỉnh ngân sách / đo hiệu năng — xem `docs/verification/performance.md` và
# `docs/verification/cli-workflow.md` để biết quy trình làm việc.
total_budget            = "120s"          # thất bại biên dịch nếu vượt quá thời gian đồng hồ thực này
slow_threshold          = "5s"            # gắn cờ các hàm chậm hơn ngưỡng này
profile_slow_functions  = true            # bật profiler khi truyền --profile
profile_threshold       = "1s"            # chỉ đo hiệu năng các hàm vượt quá ngưỡng này

# Bộ nhớ đệm trên đĩa
cache_dir               = ".verum/verify-cache"
cache_max_size          = "500MB"
cache_ttl               = "30d"           # loại bỏ các mục cũ hơn thời hạn này

# Bộ nhớ đệm CI dùng chung — S3 hoặc Redis, đọc + ghi chứng minh qua các lần chạy.
distributed_cache       = "s3://my-bucket/verify-cache"
distributed_cache_trust = "signatures"    # all | signatures | signatures_and_expiry

# Ghi đè theo từng mô-đun hướng tới tương lai (được phân tích & xác thực, chưa nối vào điều phối).
[verify.modules."crypto.signing"]
strategy                = "certified"
solver_timeout_ms       = 60_000

# Các hồ sơ đặt tên — được chọn qua `verum verify --verify-profile <name>`.
# Kế thừa đang hoạt động: cờ CLI > profile > [verify] > mặc định.
[verify.profiles.release]
default_strategy        = "certified"
solver_timeout_ms       = 300_000

[verify.profiles.ci]
default_strategy        = "fast"
solver_timeout_ms       = 3_000
total_budget            = "60s"
```

:::note{title="Các trường [verify] hướng tới tương lai"}
`[verify.modules."<path>"]` và `[verify].fail_on_divergence` được trình
nạp tệp kê khai phân tích và kiểm tra hợp lệ (phát ra vết gỡ lỗi khi được
đặt), nhưng hiện chưa được nối vào đường ống điều phối kiểm chứng. Các
hồ sơ đặt tên dưới `[verify.profiles.<name>]`, `default_strategy`,
`solver_timeout_ms`, `enable_telemetry`, `persist_stats`, và
`[verify.solver.*]` đều đang hoạt động.
:::

Hệ số nhân thời gian chờ theo chiến lược: `fast 0.3×`, `thorough 2×`,
`certified 3×`, `synthesize 5×`.

Thứ tự ưu tiên đang hoạt động (cao nhất → thấp nhất):

1. Cờ CLI (`--solver`, `--timeout`, `--budget`, `--distributed-cache`, …).
2. `[verify.profiles.<name>]` đang hoạt động nếu `--verify-profile <name>` được đặt.
3. `[verify]` ở cấp cao nhất.
4. Giá trị mặc định tích hợp sẵn.

*(Các bảng `[verify.modules."module.path"]` được dành riêng hiện đã
được phân tích cú pháp nhưng chưa được tra cứu trong quá trình điều phối.)*

Khoảng thời gian dễ đọc cho người: hậu tố `s`, `m`, `h`, `d` (hoặc một số
nguyên trần = giây).

### `[verify.solver]` — tinh chỉnh bộ máy kiểm chứng {#verify-solver-verification-engine-tuning}

Các bảng cấu hình bất phụ thuộc bộ giải (solver-agnostic) cho các hệ thống con
kiểm chứng hình thức của Verum (khử lượng từ, nội suy, khử cận tĩnh, mô phỏng
tương đương hai chiều / bisimulation, logic phân tách, trích xuất nhân không thỏa
mãn / unsat-core, tối ưu hóa, danh mục song song và bộ nhớ đệm kiểm chứng liên
lần biên dịch). Xem
[Kiến trúc → Tích hợp SMT → Các nút cấu hình](/vi/docs/architecture/smt-integration#configuration-knobs)
để biết ma trận đầy đủ và phạm vi tham số. Các bộ máy giải nền là thành phần
nội bộ của trình biên dịch và không được cấu hình thông qua các phần tệp kê khai
dành riêng cho nhà cung cấp.

:::info{title="Viết sai tên khóa tại đây là LỖI, không bị bỏ qua"}
`[verify.solver]` và các bảng con của nó giải tuần tự hóa với
`deny_unknown_fields`. Việc viết `[verify.solver.sep-logic]` (dùng dấu gạch ngang)
hoặc `max_unfoldng_depth` sẽ làm thất bại việc phân tích tệp kê khai và nêu tên
khóa vi phạm, thay vì bị âm thầm lược bỏ.

Hai hệ quả đáng lưu ý:

* **Bảng khai báo một phần là hợp lệ.** Mọi trường đều có giá trị mặc định, nên
  `[verify.solver.qe] simplify_level = 0` giữ nguyên sáu khóa còn lại của bảng
  đó — cùng các bảng anh em — chính xác như cũ.
* **Các giá trị chỉ được đọc một lần, từ sớm.** `verum build` và `verum verify`
  cài đặt khối này trước khi bất kỳ công việc kiểm chứng nào bắt đầu; tầng kiểm
  chứng từ chối việc cài đặt muộn hơn thay vì để một thành phần chạy theo tệp kê
  khai và thành phần khác chạy theo mặc định.
:::

```toml
[verify.solver]
# Chế độ điều phối chiến lược
backend                 = "auto"          # auto | portfolio | capability (bí danh: capability-based, smart)

# Khử lượng từ (Quantifier elimination)
[verify.solver.qe]
timeout_ms              = 5_000
simplify_level          = 2               # 0=skip | 1=simplify | 2=+propagate-values | 3=+ctx-simplify
use_qe_lite             = true
use_qe_sat              = true
use_model_projection    = true
use_skolemization       = true

# Nội suy (Interpolation)
[verify.solver.interpolation]
algorithm               = "MBI"           # McMillan | Pudlak | Dual | Symmetric | MBI | PingPong | Pogo
strength                = "Balanced"      # Weakest | Balanced | Strongest | ModelBased (PascalCase)
simplify                = true
timeout_ms              = 5_000
quantifier_elimination  = true            # nếu false, project_onto_shared trả về nguyên văn đầu vào
max_projection_vars     = 100             # MBI dừng sớm khi tập khử vượt quá ngưỡng này

# Kiểm chứng tĩnh (khử cận)
[verify.solver.static]
timeout_ms              = 30_000          # toàn cục
constraint_timeout_ms   = 100             # mỗi ràng buộc
enable_proofs           = true
enable_unsat_cores      = true
minimize_cores          = true
enable_caching          = true
max_cache_size          = 10_000
auto_tactics            = true
memory_limit_mb         = 4_096

# Mô phỏng tương đương hai chiều (Bisimulation)
[verify.solver.bisimulation]
max_depth               = 100
timeout_ms              = 30_000
generate_counterexamples = true
infinite_strategy       = "BoundedUnfolding"  # BoundedUnfolding | CoinductiveHypothesis | GreatestFixpoint | Hybrid (PascalCase)

# Logic phân tách (Separation logic)
[verify.solver.sep_logic]
entailment_timeout_ms   = 5_000
max_unfolding_depth     = 10
enable_frame_inference  = true            # đặt false để bỏ qua tính toán phần dư (~giảm 30% bộ mã hóa)

# Trích xuất nhân không thỏa mãn (Unsat-core)
[verify.solver.unsat_core]
minimize                = true
quick_extraction        = false
max_iterations          = 100
timeout_ms              = 10_000
proof_based             = false

# Bộ tối ưu hóa (MaxSAT, Pareto)
[verify.solver.optimizer]
incremental             = true            # nếu false, push/pop là thao tác rỗng (no-op)
max_solutions           = 100             # giới hạn mặt Pareto; trường có kiểu
                                          # `Maybe<usize>`, nên giá trị canh gác âm
                                          # không thể phân tích — bỏ qua khóa để
                                          # dùng mặc định là 100 (`unwrap_or(100)`),
                                          # KHÔNG phải không giới hạn
timeout_ms              = 30_000
enable_cores            = true
method                  = "Lexicographic" # Lexicographic | Pareto | Independent | Box (PascalCase)

# Danh mục song song (Parallel portfolio)
[verify.solver.parallel]
num_workers             = 8
timeout_ms              = 30_000
enable_sharing          = true            # cổng kiểm soát rộng hơn đối với enable_lemma_exchange
enable_lemma_exchange   = true            # chỉ có hiệu lực khi enable_sharing cũng là true
race_mode               = true
lemma_exchange_interval_ms = 500
max_lemmas_per_exchange = 10
enable_cube_and_conquer = false
cubes_per_worker        = 4

# Bộ nhớ đệm kiểm chứng (tái sử dụng kết quả kiểm chứng liên lần biên dịch)
[verify.solver.cache]
max_size                = 2_000           # số mục
max_size_bytes          = 524_288_000     # số nguyên byte (u64)
ttl                     = { secs = 2_592_000, nanos = 0 } # bảng std::time::Duration (30 ngày)
statistics_driven       = true            # chỉ lưu đệm các truy vấn tốn kém
min_decisions_to_cache  = 1_000
min_conflicts_to_cache  = 100
min_solve_time_ms       = 100
```

:::tip{title="Kỷ luật phạm vi tham số kiểm chứng"}
Mỗi tham số tinh chỉnh trong phần này được nối dây tới một phạm vi cụ thể bên
trong tầng kiểm chứng (toàn tiến trình, theo từng ngữ cảnh, hoặc theo từng truy
vấn). Ánh xạ này không thể hoán đổi cho nhau — gán một tham số ở sai phạm vi có
thể âm thầm trở thành thao tác rỗng (no-op). Trình kiểm chứng chọn đúng phạm vi
cho từng khóa, và cẩm nang vận hành tại
[Kiểm chứng → Tinh chỉnh bộ giải → Kỷ luật phạm vi tham số](/vi/docs/verification/solver-tuning#parameter-scope-discipline)
lập tài liệu cho mọi nút chỉnh mà tệp kê khai phơi bày.
:::

### Tóm lược: cách tệp kê khai đi tới trình kiểm chứng {#recap-how-the-manifest-reaches-the-verifier}

Toàn bộ chuỗi xử lý khi bạn đặt một giá trị trong `verum.toml`:

```
Verum.toml [verify.solver.<sub>]
    ↓ (VerifyConfig.solver — verum_cli::config)
verum_smt::config::install(…)   ← một lần, trước mọi công việc kiểm chứng
    ↓ (verum_smt::config::effective)
Các hàm tạo hệ thống con (QuantifierEliminator::new, StaticVerifier,
                          SeparationLogic::new, SepLogicEncoder::new)
    ↓ (được tham chiếu bởi phương thức trình kiểm chứng)
Cấu hình bộ máy kiểm chứng nội bộ
    ↓ (nối dây theo từng lần gọi trên mỗi ngữ cảnh truy vấn mới)
Các tham số trình kiểm chứng theo từng truy vấn
```

`Default::default()` cố ý KHÔNG được định tuyến lại qua cấu hình đã cài đặt —
chỉ các hàm tạo `new()` mới tham chiếu cấu hình đó. Một bài kiểm thử hoặc bên
gọi yêu cầu các giá trị mặc định nguyên nghĩa vẫn nhận được đúng chúng, bất kể
tệp kê khai ở nơi khác quy định gì.

## `[workspace]` {#workspace}

```toml
[workspace]
members = ["core", "api", "cli"]
exclude = ["vendor/*"]
```

## `[registry]` {#registry}

```toml
[registry]
index = "https://registry.example.com"
```

Cung cấp URL gốc của sổ đăng ký (registry) mà không có `/api/v1`; các lệnh gói
sẽ tự nối đường dẫn API. `publish`, `search` và `install` đọc thiết lập này từ
tệp kê khai đang hoạt động. Hãy đặt tường minh vì giá trị mặc định khi không có
dự án và khi có tệp kê khai là khác nhau. Một tệp kê khai không hợp lệ sẽ được
báo lỗi thay vì chọn một sổ đăng ký dự phòng. Xem
[Các gói Cog](/vi/docs/tooling/cog-packages#configure-a-registry) để biết quy
trình xuất bản và các giới hạn của nó.

## Các phần tính năng ngôn ngữ {#language-feature-sections}

Chín phần trực giao lần lượt bật/tắt một hệ thống con. Mọi trường đều mặc định
theo một giá trị hợp lý; chỉ cần đưa vào những trường bạn muốn thay đổi.

### `[types]` {#types}

```toml
[types]
dependent              = true
refinement             = true
cubical                = true
higher_kinded          = true
universe_polymorphism  = false       # tùy chọn bật (opt-in); hiếm & tốn kém
coinductive            = true
quotient               = true
instance_search        = true
coherence_check_depth  = 16
```

### `[runtime]` {#runtime}

```toml
[runtime]
cbgr_mode            = "mixed"       # managed | checked | unsafe | mixed
async_scheduler      = "work_stealing"  # single_threaded | multi_threaded | work_stealing
async_worker_threads = 0             # 0 = số CPU logic
futures              = true
nurseries            = true
task_stack_size      = 0             # 0 = mặc định của hệ điều hành
heap_policy          = "adaptive"    # aggressive | conservative | adaptive
panic                = "unwind"      # unwind | abort
```

### `[codegen]` {#codegen}

```toml
[codegen]
tier                    = "aot"      # interpret | aot | check
mlir_gpu                = false      # đường dẫn MLIR cho mã @device(GPU)
gpu_backend             = "auto"     # auto | metal | cuda | rocm | vulkan
monomorphization_cache  = true
proof_erasure           = true
debug_info              = "line"     # none | line | full
tail_call_optimization  = true
vectorize               = true
inline_depth            = 3
```

Khi biên dịch mã máy, `debug_info` trong `[codegen]` được ưu tiên hơn `debug` trong hồ sơ đã chọn. Nếu bỏ qua `debug_info`, theo mặc định `dev` bật thông tin gỡ lỗi còn `release` tắt thông tin này. Giá trị `none` tắt thông tin gỡ lỗi một cách tường minh. `line` và `full` bật cùng một loại thông tin gỡ lỗi LLVM. `debug_assertions` hoạt động độc lập.

### `[meta]` {#meta}

```toml
[meta]
compile_time_functions  = true
quote_syntax            = true
macro_recursion_limit   = 128
reflection              = true
derive                  = true
max_stage_level         = 2          # 0=runtime, 1=meta fn, 2+=đa tầng (multi-stage)
```

### `[protocols]` {#protocols}

```toml
[protocols]
coherence                 = "strict"       # strict | lenient | unchecked
resolution_strategy       = "most_specific" # most_specific | first_declared | error
blanket_impls             = true
higher_kinded_protocols   = true
associated_types          = true
generic_associated_types  = true
```

### `[context]` {#context}

```toml
[context]
enabled              = true
unresolved_policy    = "error"       # error | warn | allow
negative_constraints = true
propagation_depth    = 32
```

### `[safety]` {#safety}

```toml
[safety]
unsafe_allowed       = true
ffi                  = true
ffi_boundary         = "strict"      # strict | lenient
capability_required  = false
mls_level            = "public"      # public | secret | top_secret
forbid_stdlib_extern = false
```

Các lệnh trên tệp (`check`, `build`, `run` và `verify`) sử dụng tệp kê khai
sở hữu tệp nguồn, sau đó áp dụng các ghi đè tường minh từ CLI. Chúng sử dụng
cùng ranh giới dự án với việc nạp mô-đun: thư mục chứa tệp kê khai, các thư mục
con trực tiếp của nó, và cây thư mục `src` của nó. Một tệp độc lập không liên
quan sẽ dùng thiết lập mặc định ngay cả khi lệnh được chạy từ bên trong một thư
mục dự án.

`unsafe_allowed = false` cũng áp dụng bên trong các closure, tác vụ trì hoãn
(deferred work) và các khai báo lồng nhau. `ffi = false` từ chối các khai báo
bên ngoài (`external`); `ffi_boundary = "strict"` phát ra cảnh báo cho một khai
báo bên ngoài không có `unsafe`, trong khi `"lenient"` bỏ qua cảnh báo đó.

Mức `mls_level` được nâng cao sẽ bật các kiểm tra phân loại trên các khai báo
và các ranh giới ngữ cảnh đã cấu hình. Đây không phải là một chứng minh về bảo
mật luồng thông tin xuyên suốt đồ thị lời gọi; xem
[ranh giới phân loại](/vi/docs/stdlib/security/capabilities#compiler-classification-annotations).

### `[test]` {#test}

```toml
[test]
differential     = false             # VBC và LLVM AOT phải khớp nhau
property_testing = true
proptest_cases   = 256
property_seed    = "0x40bcc236d2644c70" # hạt giống phát lại hex 64-bit tùy chọn (-Z test.property_seed=<hex>)
fuzzing          = false
timeout_secs     = 60
parallel         = true
coverage         = false
deny_warnings    = false
```

### `[debug]` {#debug}

Cấu hình Giao thức Bộ điều hợp Gỡ lỗi (DAP — Debug Adapter Protocol) cho tích
hợp IDE.

```toml
[debug]
dap_enabled        = true
step_granularity   = "statement"     # statement | line | instruction
inspect_depth      = 8
port               = 0              # 0 = tự động chọn; dùng khi --transport socket
show_erased_proofs = false
```

`verum dap` từ chối khởi động khi `dap_enabled = false`.

## `[linker]` — liên kết gốc {#linker-native-linking}

Điều khiển trình liên kết (linker) đầy đủ (được phân tích bởi `verum_compiler`):

```toml
[linker]
output            = "executable"     # executable | shared | static | object
lto               = "thin"           # none | thin | full
use_lld           = true             # mặc định true trên mọi nền tảng
pic               = true
strip             = false
strip_debug_only  = false
debug_info        = true
static_link       = false
entry_point       = "main"
target            = "native"
library_paths     = ["/usr/local/lib"]
libraries         = ["ssl", "crypto"]
exports           = ["verum_init"]
extra_flags       = ["-Wl,--gc-sections"]

[linker.linux]
library_paths     = ["/opt/local/lib"]
libraries         = ["dl"]

[linker.macos]
extra_flags       = ["-framework", "CoreFoundation"]

[linker.windows]
libraries         = ["kernel32", "user32"]
```

Ghi đè theo phạm vi hồ sơ:

```toml
[profile.release.linker]
lto               = "full"
strip             = true
```

## `[llvm]`, `[optimization]`, `[lto]`, `[pgo]`, `[cross_compile]` {#llvm-optimization-lto-pgo-crosscompile}

Cấu hình phụ trợ LLVM và các phần dựng mã gốc hướng tới tương lai.
Chỉ `[llvm]` được bước sinh mã tiêu thụ tích cực; `[optimization]`,
`[lto]`, `[pgo]`, và `[cross_compile]` được trình nạp tệp kê khai phân
tích và kiểm tra hợp lệ nhưng hiện chưa được nối vào đường ống biên dịch.

```toml
# Đang hoạt động: được phụ trợ LLVM tiêu thụ
[llvm]
target_triple    = "x86_64-unknown-linux-gnu"   # target triple cho sinh mã LLVM
target_cpu       = "native"                     # "native" | "generic" | "znver3" | …
target_features  = "+avx2,+fma"                 # phân tách bằng dấu phẩy, tiền tố `+`/`-`

# Hướng tới tương lai: được phân tích & xác thực, chưa nối vào sinh mã
[optimization]
level    = 3           # điều khiển đang hoạt động: [profile.<dev|release>].opt_level
size_opt = false
inline   = true

[lto]
enabled = true         # điều khiển đang hoạt động: [linker].lto = "thin" | "full" hoặc --lto
mode    = "thin"

[pgo]
enabled      = true    # chưa nối vào phụ trợ LLVM/MLIR
profile_path = "target/pgo/default.profdata"

[cross_compile]
target  = "aarch64-apple-darwin"                # điều khiển đang hoạt động: [llvm].target_triple hoặc --target
sysroot = "/opt/xcode-sdks/MacOSX.sdk"          # chưa nối dây
linker  = "clang"                               # chưa nối dây
```

:::warning{title="Các phần hướng tới tương lai: [optimization], [lto], [pgo], và [cross_compile]"}
Trình nạp tệp kê khai phân tích và kiểm tra hợp lệ `[optimization]`, `[lto]`,
`[pgo]`, và `[cross_compile]` (ghi một dòng chẩn đoán khi có giá trị khác
mặc định), nhưng chưa phần nào trong bốn phần này thực sự đi vào đường ống
biên dịch hoặc trình liên kết. Hãy dùng các tùy chọn điều khiển đang hoạt động thay thế:

- **Target triple / biên dịch chéo:** `[llvm].target_triple` hoặc
  `--target <TRIPLE>` (xem
  [Cài đặt → Biên dịch chéo các chương trình Verum](/vi/docs/getting-started/installation#cross-compiling-verum-programs)).
- **Mức tối ưu hóa:** `[profile.<dev|release>].opt_level`. Giá trị mặc định là `0` cho `dev` và `3` cho `release`. Nếu bỏ qua `debug_assertions`, các kiểm tra gỡ lỗi chỉ bật ở mức `0`.
- **LTO:** `[linker].lto = "thin" | "full"` (hoặc
  `[profile.release.linker].lto`) hoặc `--lto thin|full`.
- **PGO, sysroot tùy chỉnh, và trình điều khiển liên kết tùy chỉnh:** truyền
  các cờ nền tảng qua `[linker].extra_flags` hoặc trực tiếp qua trình liên kết
  hệ thống của bạn.
:::

Các tùy chọn tệp kê khai đang hoạt động và cờ CLI tương đương (lúc biên dịch):

| Trường TOML đang hoạt động | Cờ CLI |
|----------------------------|--------|
| `[llvm].target_triple` | `--target TRIPLE` |
| `[profile.release]` | `--release` chọn hồ sơ này và giữ nguyên giá trị `opt_level` được chỉ định rõ, kể cả `0`. |
| `[linker].lto` / `[profile.release.linker].lto` | `--lto thin\|full` |
| `[linker].static_link` | `--static-link` |
| `[linker].strip` / `[linker].strip_debug_only` | `--strip` / `--strip-debug` |
| xuất tạo tác (artefacts) | `--emit-asm`, `--emit-llvm`, `--emit-bc`, `--emit-types`, `--emit-vbc` |

Các cờ CLI **luôn ghi đè** các thiết lập tệp kê khai đang hoạt động cho bản
dựng hiện tại; các giá trị trong `Verum.toml` mô tả đường cơ sở của dự án.

## `[lint]` — chính sách linter {#lint-linter-policy}

Phần `[lint]` điều khiển `verum lint`. Nó hỗ trợ mức độ nghiêm trọng theo từng
quy tắc, các hồ sơ, ghi đè theo từng tệp, các tầng kiến trúc đặt tên, cưỡng chế
quy ước đặt tên, cùng với các chính sách về kiểu tinh chỉnh / năng lực / ngữ
cảnh / tầng CBGR / kiểm chứng vốn chỉ có ở Verum.

```toml
[lint]
extends  = "recommended"          # minimal | recommended | strict | relaxed
disabled = []
denied   = ["deprecated-syntax"]

[lint.severity]
unused-import     = "warn"
deprecated-syntax = "error"

[lint.rules.unused-public]
enabled = true

[lint.rules.inconsistent-public-doc]
enabled = true

[lint.per_file_overrides]
"tests/**" = { allow = ["unused-result", "todo-in-code"] }

[lint.architecture.layers]
core   = { allow_imports = ["core"] }
domain = { allow_imports = ["core", "domain"] }

[lint.refinement_policy]
public_api_must_refine_int   = true
require_verify_on_refined_fn = true

[lint.context_policy.modules]
"core.*" = { forbid = ["Database", "Logger", "Clock"] }
```

Lược đồ đầy đủ, mọi nút chỉnh, mọi cấu hình đặt sẵn và ngăn xếp thứ tự ưu tiên:
**[Tham chiếu → Cấu hình Lint](/vi/docs/reference/lint-configuration)**.

## `[lsp]` {#lsp}

```toml
[lsp]
enable_cost_hints = true             # hiển thị gợi ý chi phí tầng CBGR / kiểu tinh chỉnh nội dòng
validation_mode   = "incremental"    # incremental | batch
auto_import       = true
format_on_save    = false
```

## `Verum.lock` {#verum-lock}

Được tạo tự động. Ghim chính xác các phiên bản của toàn bộ các phụ thuộc bắc
cầu. Hãy commit tệp này đối với các dự án nhị phân; tùy chọn đối với các thư
viện.

## Ghi đè từ CLI (`-Z`) {#cli-overrides-z}

Bất kỳ giá trị nào trong tệp kê khai đều có thể được ghi đè trên dòng lệnh mà
không cần chỉnh sửa tệp:

```bash
verum build -Z codegen.tier=interpret -Z safety.unsafe_allowed=false
verum run --no-cubical -Z runtime.cbgr_mode=unsafe
verum test -Z test.parallel=false -Z test.timeout_secs=120
```

Thứ tự ưu tiên (thấp → cao):

1. Giá trị mặc định tích hợp sẵn
2. Các giá trị trong `verum.toml`
3. Các cờ CLI cấp cao (`--tier`, `--no-cubical`, `--cbgr`, `--gpu`)
4. Các ghi đè `-Z KEY=VALUE`

Các khóa không hợp lệ sẽ tạo ra một thông báo lỗi mô tả liệt kê tất cả các tiền
tố hợp lệ. Lỗi chính tả sẽ kích hoạt gợi ý "bạn có muốn nói đến..." (did you mean)
thông qua khoảng cách chỉnh sửa (edit distance).

## Kiểm tra & xác thực {#inspecting-validating}

```bash
verum config show              # tập tính năng đã phân giải dễ đọc cho người
verum config show --json       # JSON cho máy đọc
verum config validate          # thoát với mã 0 nếu hợp lệ, khác 0 kèm chẩn đoán nếu lỗi
```

`verum config show` kiểm tra `verum.toml` sau khi áp dụng các tùy chọn dòng lệnh. Lệnh hiển thị giá trị `debug_info` đã chỉ định sau khi tính đến thay đổi qua `-Z codegen.debug_info=<MODE>`. Nếu chưa chỉ định giá trị, lệnh dùng `[profile.dev].debug` và hiển thị `line` khi giá trị là `true` và `none` khi giá trị là `false`. Trường JSON là `features.codegen.debug_info`.

## Xem thêm {#see-also}

- **[Các gói Cog](/vi/docs/tooling/cog-packages)** — câu chuyện phân phối gói.
- **[Hệ thống biên dịch](/vi/docs/tooling/build-system)** — cách tệp kê khai điều
  khiển trình biên dịch.
- **[Các lệnh CLI](/vi/docs/reference/cli-commands)** — các lệnh con của `verum`
  tiêu thụ các thiết lập này.
