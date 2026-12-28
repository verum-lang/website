---
sidebar_position: 31
title: "Tinh chỉnh bộ giải"
description: "Tài liệu tham chiếu đầy đủ về tinh chỉnh công cụ kiểm chứng hình thức của Verum — ngân sách độc lập bộ giải, chiến lược, hồ sơ cấu hình, ghi đè theo mô-đun, tham số hệ thống con và các công thức quy trình làm việc."
locale: "vi"
canonicalId: "verification/solver-tuning"
canonicalSha256: "38ffdd2eb3b541f7"
slug: "/vi/docs/verification/solver-tuning"
---

# Tinh chỉnh bộ giải {#solver-tuning}

Trang này là **sổ tay vận hành** cho công cụ kiểm chứng độc lập bộ giải
của Verum: ngân sách, chiến lược, hồ sơ cấu hình, ghi đè theo mô-đun
và các nút tinh chỉnh hệ thống con cho khử lượng từ, nội suy, kiểm chứng tĩnh,
logic phân tách, lõi không thỏa được, danh mục song song và bộ nhớ đệm kết quả.

Nếu bạn chỉ muốn tăng ngân sách cho từng hàm, hãy dùng
`@verify(thorough)` và dừng đọc tại đây. Nếu bạn cần giới hạn
bộ nhớ trong CI, tinh chỉnh khử lượng từ hoặc nội suy, hay
gỡ lỗi một chứng minh bị kẹt, đây chính là trang cần đánh dấu lại.

Các bản cài đặt bộ giải bên dưới là thành phần nội bộ của trình biên dịch;
tệp kê khai công khai và cờ CLI chỉ phơi bày các điều khiển ở mức chiến lược
và mức hệ thống con thay vì các bảng backend gắn với nhà cung cấp cụ thể.

## Công thức nhanh — từ triệu chứng đến nút tinh chỉnh {#symptom-to-knob}

| Triệu chứng | Nút đầu tiên cần điều chỉnh | Nơi thiết lập |
|---|---|---|
| Một hàm khó đơn lẻ bị quá thời gian | `@verify(thorough)` (gấp 2× thời gian chờ + đua danh mục chiến lược) | Thuộc tính hàm |
| Kiểm tra truy vấn bộ giải đã sinh hoặc thời gian từng mệnh đề | `verum verify --dump-smt <DIR>` / `--profile-obligation` | Cờ CLI |
| Bản dựng CI tốn quá nhiều thời gian kiểm chứng | `--timeout <SECS>` hoặc `[verify] total_budget` | CLI / `verum.toml` |
| Vòng lặp lượng từ / `forall` trả về `Unknown` | Tinh chỉnh giới hạn khử lượng từ / MBQI / E-matching | `[verify.solver.qe]` |
| Chứng minh chuẩn kiểm toán cần kiểm tra chéo | `@verify(certified)` hoặc `verum verify --mode certified` | Thuộc tính / CLI |
| Lặp nhanh trong giai đoạn tạo mẫu thử | `@verify(runtime)` hoặc `verum verify --mode runtime` | Thuộc tính / CLI |

---

## Bắt đầu nhanh {#quick-start}

Giữ các mục tiêu chứng minh trong phạm vi số học số nguyên tuyến tính có thể quyết định (`QF_LIA`) để bộ giải SMT giải phóng chúng trong vài mili-giây dưới ngân sách bộ giải mặc định:

```verum
/// Linear integer arithmetic (QF_LIA) discharges in milliseconds under default budgets.
fn clamp_u16(x: Int) -> Int
    ensures result >= 0 && result <= 65535
{
    if x < 0 { 0 } else if x > 65535 { 65535 } else { x }
}

theorem clamped_shift_bounded(x: Int)
    requires x >= 0 && x <= 100
    ensures x + 1 >= 1 && x + 1 <= 101
{
    proof by auto
}

fn main() {
    assert_eq(clamp_u16(-5), 0);
    assert_eq(clamp_u16(70000), 65535);
    assert_eq(clamp_u16(443), 443);
    print(f"solver-tuning clamp_u16(443) = {clamp_u16(443)}");
}
```

## Cách đọc trang này {#how-to-read-this-page}

Mỗi tiểu mục trình bày **một struct cấu hình** trong ngăn xếp
kiểm chứng. Với mỗi struct, bạn sẽ thấy:

- **Chủ sở hữu** — hệ thống con nào sở hữu struct đó.
- **Nơi thiết lập** — mục trong tệp kê khai, cờ CLI hoặc thuộc tính `@verify`.
- **Mặc định** — giá trị bạn nhận được từ `Default::default()`.
- **Tác dụng** — việc thay đổi giá trị thực sự làm gì.
- **Phạm vi nối kết** — phạm vi tham số bộ chuyển đổi bộ giải nào (toàn cục,
  Config, hoặc Solver) mà trường đó tác động tới; xem [kỷ luật phạm vi](#parameter-scope-discipline)
  để biết lý do điều này quan trọng.

Mọi trường được liệt kê đều điều khiển lần gọi bộ giải tương ứng.

:::info{title="Cấu hình tệp kê khai"}
`[verify.solver]` và các bảng con của nó được giải tuần tự hóa với `deny_unknown_fields`:
một khóa hoặc bảng viết sai chính tả sẽ làm quá trình phân tích thất bại và chỉ rõ thành phần vi phạm.
Một bảng không đầy đủ hoàn toàn hợp lệ — mọi trường đều có giá trị mặc định, vì vậy việc đặt một khóa
sẽ giữ nguyên các trường cùng cấp và các bảng khác.

Tên bảng con tuân theo hệ thống con kiểm chứng: `[verify.solver.qe]`,
`[verify.solver.interpolation]`, `[verify.solver.static]`,
`[verify.solver.bisimulation]`, `[verify.solver.sep_logic]`,
`[verify.solver.unsat_core]`, `[verify.solver.optimizer]`,
`[verify.solver.parallel]`, và `[verify.solver.cache]`.

Các ngân sách kiểm chứng cấp cao nhất (`solver_timeout_ms`, `default_strategy`,
`total_budget`, `slow_threshold`), các hồ sơ đặt tên `[verify.profiles.<name>]`,
và các ghi đè `[verify.modules."<path>"]` nằm trực tiếp bên dưới
`[verify]`. Hai struct nội bộ trên trang này — `RefinementConfig` và
`SubsumptionConfig` — kế thừa ngân sách của chúng từ `[verify]` thay vì
phơi bày các bảng tệp kê khai riêng biệt.
:::

---

## Ba tầng tinh chỉnh {#three-layers-of-tuning}

Khi bạn tinh chỉnh bộ giải, giá trị sẽ đi qua ba
tầng lồng nhau:

```
verum.toml [verify.*]            ← chính sách dự án bền vững
   ↓
CLI flag (--solver, --timeout)   ← ghi đè cho từng lần gọi
   ↓
@verify(strategy) attribute      ← ghi đè cho từng hàm
```

Tầng **cụ thể nhất** sẽ thắng. Thứ tự ưu tiên dự kiến
(cao nhất → thấp nhất; lưu ý rằng `[verify.modules."<path>"]` và
`fail_on_divergence` hiện được phân tích cú pháp như các khóa tệp kê khai
mang tính định hướng tương lai và chưa được nối vào bộ điều phối kiểm chứng):

1. Cờ CLI (`verum verify --timeout 60`, tính bằng giây nguyên)
2. Hồ sơ tệp kê khai đang kích hoạt (`[verify.profiles.<name>]` khi
   dùng `--verify-profile <name>`)
3. Ghi đè tệp kê khai theo mô-đun (`[verify.modules."<path>"]`)
4. `[verify]` / `[verify.solver]` cấp cao nhất
5. Thuộc tính `@verify(strategy)` trên hàm
6. Giá trị mặc định tích hợp sẵn

Bên trong tầng 4 (tệp kê khai), các struct bên dưới là
lược đồ chuẩn xác.

---

## Ngân sách kiểm chứng, hồ sơ cấu hình và ghi đè theo mô-đun {#verification-budgets-profiles-and-module-overrides}

Hầu hết các dự án chỉ cần thiết lập `[verify]` cấp cao nhất, các hồ sơ đặt tên
được chọn bằng `verum verify --verify-profile <name>`, và các ghi đè theo
mô-đun:

```toml
[verify]
default_strategy      = "formal"     # mặc định cho @verify (CLI `verum verify` mặc định là `--mode proof`)
solver_timeout_ms     = 10_000       # base budget; fast=0.3x, thorough=2x, certified=3x, synthesize=5x
total_budget          = "120s"
slow_threshold        = "5s"
fail_on_divergence    = true         # khóa tệp kê khai định hướng tương lai

[verify.modules."crypto.signing"]    # khóa ghi đè theo mô-đun định hướng tương lai
strategy              = "certified"
solver_timeout_ms     = 60_000

[verify.profiles.ci]
default_strategy      = "fast"
solver_timeout_ms     = 3_000
total_budget          = "60s"

[verify.profiles.release]
default_strategy      = "certified"
solver_timeout_ms     = 300_000
fail_on_divergence    = true
```

---

## RefinementConfig — phân kiểu con kiểu tinh chỉnh {#refinementconfig-refinement-type-subtyping}

**Chủ sở hữu**: `verum_types::refinement::RefinementChecker`.

**Nơi thiết lập**: `[verify]` cấp cao nhất (`solver_timeout_ms`) và ghi đè
theo mô-đun (`[verify.modules."<path>"]`).

**Dùng khi**: mỗi lần trình kiểm tra kiểu chứng minh một phép
phân kiểu con kiểu tinh chỉnh `T{φ1} <: T{φ2}` — tức là ở mọi nơi
kiểu tinh chỉnh xuất hiện, bao gồm tham số hàm, kiểu trả về,
và các ràng buộc `let`.

| Trường | Mặc định | Tác dụng |
|-------|--------:|--------|
| `enable_smt` | `true` | Khi là `false`, lùi về bao hàm chỉ dựa trên cú pháp — nhanh nhưng bảo thủ (từ chối các chương trình hợp lệ cần giải hình thức). |
| `timeout_ms` | `100` | Ngân sách kiểm chứng cho mỗi truy vấn. Đặc tả quy định 10–500 ms cho kiểm tra kiểu tinh chỉnh; giá trị ngoài khoảng này sẽ phát cảnh báo tại thời điểm kiểm tra kiểu. |
| `enable_cache` | `true` | Ghi nhớ các điều kiện kiểm chứng (VC) theo dấu vân tay SHA-256 của chúng. Tắt tính năng này làm tăng ~30% tổng thời gian kiểm chứng. |
| `max_cache_size` | `10 000` | Giới hạn LRU. Mỗi mục chiếm ~512 B, nên 10 nghìn mục ≈ 5 MB. |

**Công thức — phản hồi IDE nhanh**:

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.cache]
max_size          = 50_000   # bigger cache = more reuse
```

**Công thức — CI nghiêm ngặt**:

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000   # generous; CI cares about correctness, not latency
```

---

## QEConfig — khử lượng từ {#qeconfig-quantifier-elimination}

**Chủ sở hữu**: `verum_smt::quantifier_elim::QuantifierEliminator`.

**Được dùng bởi**: tổng hợp bất biến, tính toán tiền điều kiện yếu nhất,
chiếu kiểu tinh chỉnh.

| Trường | Mặc định | Tác dụng |
|-------|--------:|--------|
| `timeout_ms` | `5 000` | Ngân sách bộ giải cho mỗi lần gọi khử lượng từ (QE). |
| `max_iterations` | `10` | Dành riêng cho khử lượng từ lặp (hiện chưa sử dụng). |
| `use_qe_lite` | `true` | Thử chiến thuật `qe-light` của bộ giải trước — nhanh cho số học tuyến tính. |
| `use_qe_sat` | `true` | Tiền xử lý SAT các công thức nặng về Boolean trước khi QE. |
| `use_model_projection` | `true` | Phép chiếu dựa trên mô hình cho các trường hợp phi tuyến. |
| `use_skolemization` | `true` | Phương án dự phòng bằng hàm Skolem khi QE-lite + phép chiếu thất bại. |
| `simplify_level` | `2` | Xem bảng chuỗi bên dưới. |

`simplify_level` ánh xạ tới các chuỗi chiến thuật bộ giải tăng dần:

| Mức | Chuỗi |
|-------|-------|
| `0` | `skip` (đồng nhất — không viết lại) |
| `1` | `simplify` |
| `2` (mặc định) | `simplify` ∘ `propagate-values` |
| `3+` | `simplify` ∘ `propagate-values` ∘ `ctx-simplify` |

Mức cao hơn tạo ra các bất biến nhỏ gọn / dễ đọc hơn nhưng
tốn nhiều thời gian hơn. `0` hữu ích khi bạn muốn đưa thẳng
kết quả QE tới một bộ viết lại hạ nguồn vốn đã có sẵn bộ
đơn giản hóa riêng.

---

## InterpolationConfig — nội suy Craig {#interpolationconfig-craig-interpolation}

**Chủ sở hữu**: `verum_smt::interpolation::InterpolationEngine`.

**Được dùng bởi**: kiểm chứng hợp thành (tách một mục tiêu khó
thành A ⇒ I, I ∧ B ⇒ ⊥), tổng hợp bất biến quy nạp (dùng
biểu thức nội suy làm bất biến ứng cử).

| Trường | Mặc định | Tác dụng |
|-------|---------|--------|
| `algorithm` | `MBI` | Chọn: `McMillan` (dựa trên chứng minh, mạnh nhất), `Pudlak` (đối ngẫu, yếu nhất), `Dual` (kết hợp), `Symmetric` (tránh thiên lệch McMillan/Pudlak), `MBI` (dựa trên mô hình, gốc của bộ giải), `PingPong` / `Pogo` (chuyên biệt). |
| `strength` | `Balanced` | `Weakest` (Pudlák) / `Strongest` (McMillan) / `Balanced` / `ModelBased`. |
| `simplify` | `true` | Chạy `simplify` trên kết quả trước khi trả về. |
| `timeout_ms` | `Some(5 000)` | Ngân sách bộ giải cho mỗi lần nội suy; `None` = không giới hạn (chỉ dùng cho các lần chạy ngoại tuyến). |
| `proof_based` | `false` | Dành riêng cho phương án dự phòng dựa trên chứng minh. |
| `model_based` | `true` | Dành riêng cho gợi ý dự phòng MBI. |
| `quantifier_elimination` | `true` | Khi là `false`, `project_onto_shared` của MBI bỏ qua QE và trả về công thức gốc. Tính đúng đắn McMillan (`A ⇒ I`) được bảo toàn; vế `I ∧ B ⇒ ⊥` bị suy giảm. |
| `max_projection_vars` | `100` | Từ chối phép chiếu MBI khi tập biến cần khử lớn hơn ngưỡng này — có thể tăng theo cấp số nhân trong một số lý thuyết. |

**Công thức — heap lớn**:

```toml
[verify.solver.interpolation]
algorithm            = "MBI"
quantifier_elimination = false   # ~30% encoder reduction
max_projection_vars  = 50         # bail earlier on blowup
```

---

## StaticVerificationConfig — cận / an toàn {#staticverificationconfig-bounds-safety}

**Chủ sở hữu**: `verum_smt::static_verification::StaticVerifier`.

**Được dùng bởi**: loại bỏ các kiểm tra thời gian chạy tại thời điểm biên dịch
(được điều khiển nội bộ qua `CompilerOptions` / `VerificationPhaseConfig.enable_bounds_elimination`).

| Trường | Mặc định | Tác dụng |
|-------|--------:|--------|
| `timeout_ms` | `30 000` | Thời gian đồng hồ thực toàn cục cho toàn bộ lượt kiểm chứng. |
| `constraint_timeout_ms` | `100` | Ngân sách bộ giải cho mỗi ràng buộc — kích hoạt suy giảm uyển chuyển (ràng buộc được giữ lại trong CFG thời gian chạy thay vì bị loại bỏ). |
| `enable_proofs` | `true` | Yêu cầu bộ giải sinh chứng minh. |
| `enable_unsat_cores` | `true` | Trích xuất các lõi không thỏa được tối thiểu phục vụ chẩn đoán. |
| `minimize_cores` | `true` | Lặp để tìm lõi *tối thiểu* (tốn chi phí hơn). |
| `enable_caching` | `true` | Tra cứu bộ nhớ đệm chứng minh qua các lần chạy. |
| `max_cache_size` | `10 000` | Giới hạn LRU trên bộ nhớ đệm chứng minh. |
| `enable_parallel` | `false` | Dành riêng — các ngữ cảnh bộ chuyển đổi bộ giải hiện tại chưa hỗ trợ Send/Sync. |
| `num_workers` | `cpus().max(4)` | Dành riêng. Được đặt sàn là 4, nên máy 2 lõi vẫn ghi nhận là 4. |
| `auto_tactics` | `true` | Dùng cơ chế tự động chọn chiến thuật của bộ giải khi khởi tạo bộ giải. |
| `memory_limit_mb` | `Some(4096)` | Trần bộ nhớ toàn tiến trình — xem [kỷ luật phạm vi tham số](#parameter-scope-discipline) để biết vì sao tham số này là toàn cục chứ không theo từng bộ giải. |

---

## Công cụ điểm bất động — mệnh đề Horn và quan hệ đệ quy {#fixedpoint-engine-horn-clauses-and-recursive-relations}

API tích hợp Rust `verum_smt::fixedpoint::FixedPointEngine` giải các
mệnh đề Horn có ràng buộc (CHC) và các quan hệ đệ quy trên công cụ
điểm bất động nội bộ của trình biên dịch. Việc đăng ký một quan hệ sẽ
chuyển giao khai báo của nó cho công cụ và trả về một tay nắm chia sẻ.
Khai báo giữ nguyên chính xác các kiểu tham số, bao gồm độ rộng vector bit
và các sort đặt tên. Các sự kiện bảo toàn giá trị hằng; mệnh đề Horn
ràng buộc phổ quát các biến đã khai báo và giữ nguyên các ràng buộc của chúng.
`RecursivePredicate.vars`, `DatalogRule.vars`, và `CHC.vars` khai báo
tường minh các biến ràng buộc đó; các hằng ký hiệu chưa khai báo bị từ chối.
Mọi tiền đề đệ quy và điều kiện bảo vệ đều tham gia vào phép kéo theo.
Các định nghĩa đệ quy được xác thực hoàn toàn trước khi cài đặt các quy tắc của chúng.
Chỉ đăng ký một quan hệ không thêm bất kỳ sự kiện nào. Do đó, một chu trình
đệ quy không có mầm khởi đầu sẽ không suy ra điều gì trong điểm bất động nhỏ nhất.

Đối với truy vấn khả năng suy dẫn, `Sat` nghĩa là nguyên tử được truy vấn
suy ra từ các quy tắc đã đăng ký, còn `Unsat` nghĩa là không. `Unknown` là
không thể kết luận; nó không được phép giải phóng một nghĩa vụ chứng minh.
Thiết lập các giới hạn công cụ và tài nguyên thông qua các tham số công cụ
độc lập bộ giải được truyền cho `set_params`. Câu trả lời của bộ giải không
phải là chứng chỉ chứng minh được kiểm tra bởi nhân.

`validate_solution` kiểm tra một phép diễn giải đề xuất hoàn chỉnh đối với
mọi quy tắc gốc, khẳng định nền và thuộc tính toàn cục được cung cấp.
Mỗi quan hệ có các tham số ký hiệu tường minh, phân biệt theo đúng thứ tự
tham số đã đăng ký. Thân của nó phải là một công thức lý thuyết không chứa
lượng từ trên các tham số đó; các tham chiếu vị từ đệ quy, ký hiệu tự do
chưa ràng buộc và định nghĩa hàm ẩn đều bị từ chối. Các phép diễn giải thiếu
hoặc không rõ và các kiểu tham số không khớp đều là lỗi. Một khẳng định nền
sai được kiểm tra như một nghĩa vụ, thay vì được giả định để làm mọi chứng minh
trở nên rỗng tuếch.

Quá trình xác thực dùng một bộ giải mới và chỉ chấp nhận khi mọi nghĩa vụ
phủ định đều không thỏa được. `validate_solution_with_config` chấp nhận một
`ContextConfig` cho kiểm tra này; kết quả `unknown` giữ nguyên lý do của nó
dưới dạng lỗi. Việc chấp nhận thiết lập một xấp xỉ trên quy nạp, chứ không phải
điểm bất động nhỏ nhất hay tính đúng đắn của chương trình nguồn. Các câu trả lời
truy vấn thô được phơi bày riêng rẽ và không bị chuyển đổi thành nghiệm rỗng.
Một thân vị từ như `x >= 0` là một thuộc tính của các trạng thái thuộc quan hệ đó,
không phải một bất biến toàn cục vô điều kiện.

`RecursiveProgramVerifier.verify_recursive_program` kiểm tra một
`RecursiveProgram` tường minh: các khai báo quan hệ, quy tắc Horn và các giá trị
`VerificationCondition` được lượng từ hóa phổ quát. Mỗi điều kiện ràng buộc các
đầu vào, đầu ra và biến trung gian của nó, chỉ rõ các giả thiết quan hệ khả đạt
cùng các ràng buộc đường đi, và phát biểu khẳng định bắt buộc. Tất cả các quan hệ
được đăng ký trước các quy tắc, cho phép đệ quy hỗ tương. Các định nghĩa hoặc
điều kiện an toàn bị thiếu, quan hệ không xác định, biến chưa ràng buộc và kiểu
không khớp đều là lỗi; một quan hệ cố ý để trống cần một quy tắc có điều kiện bảo vệ sai tường minh.

Trình kiểm chứng hạ tầng phủ định của từng khẳng định xuống một quan hệ vi phạm mới.
Nó chỉ trả về `Verified` khi mọi vi phạm đều không thể đạt tới, hoặc `Refuted`
kèm chỉ số của điều kiện thất bại và bất kỳ câu trả lời thô nào từ backend. Kết quả
`unknown` là lỗi, bao gồm cả cạn kiệt tài nguyên. Mỗi lần gọi dùng một công cụ mới
để các mô hình trước đó và các đăng ký thất bại không thể ảnh hưởng tới những lần
kiểm tra sau. `verify_recursive_program_with_params` chấp nhận các tham số công cụ
điểm bất động và tài nguyên; lời gọi mặc định dùng thuật toán SPACER CHC và thời hạn
kiểm chứng tiêu chuẩn.

Đây là tính đúng đắn từng phần của mô hình được cung cấp. Bên gọi phải thiết lập
rằng các quy tắc của mô hình bao phủ chương trình thực tế và các điều kiện của nó
diễn đạt đúng hợp đồng dự định. Tính dừng là một kiểm tra riêng trên mô hình tự gọi
tường minh và hàm xếp hạng; cả hai kết quả đều không thiết lập sự tương ứng với
mã nguồn hay cung cấp chứng chỉ được kiểm tra bởi nhân.

Đây là API tích hợp bộ giải Rust, không phải một chú thích mã nguồn Verum.

---

## SubsumptionConfig — nội bộ phân kiểu con kiểu tinh chỉnh {#subsumptionconfig-refinement-subtyping-internals}

**Chủ sở hữu**: `verum_smt::subsumption::SubsumptionChecker`.

| Trường | Mặc định | Tác dụng |
|-------|--------:|--------|
| `cache_size` | `10 000` | Giới hạn LRU trên bộ nhớ đệm kết quả. |
| Thời gian chờ mỗi truy vấn | `100` ms | Ngân sách kiểm chứng cho mỗi truy vấn trên `SubsumptionConfig`. **Được cập nhật động** bất cứ khi nào `RefinementConfig.timeout_ms` hoặc `[verify].solver_timeout_ms` thay đổi để ngân sách mới có hiệu lực ngay lập tức. |

Đây là một struct nội bộ; thông thường bạn không cấu hình trực tiếp nó —
`[verify].solver_timeout_ms` và `RefinementConfig.timeout_ms` sẽ lan truyền xuống đây.

---

## Hàm xếp hạng trên các chuyển tiếp có điều kiện bảo vệ {#ranking-functions-over-guarded-transitions}

`verum_smt::ranking::RankingFunction::verify` nhận các tham số ký hiệu tường minh,
một vị từ miền, các đối số kế tiếp có điều kiện bảo vệ và một `ContextConfig`.
Nó chứng minh rằng miền kéo theo cả một hạng (rank) nguyên không âm lẫn
ràng buộc bổ sung của ứng cử viên. Với mọi chuyển tiếp, miền và điều kiện
bảo vệ đường đi phải kéo theo rằng các đối số kế tiếp đồng thời vẫn nằm trong miền
và làm giảm nghiêm ngặt hạng đó. Ràng buộc bổ sung được chứng minh, không bao giờ
được giả định để che giấu các phản ví dụ.

Chỉ `Unsat` của từng nghĩa vụ phủ định mới được tính là thành công. `false`
bác bỏ hạng ứng cử; nó không chứng minh tính không dừng. `Unknown` của bộ giải và
các mô hình dị dạng trả về lỗi. Các tham số phải là những hằng ký hiệu phân biệt,
và mỗi phần tử kế tiếp phải có đúng sort tương ứng. Thiết lập tài nguyên áp dụng
cho từng nghĩa vụ.

`RecursiveProgramVerifier::verify_termination` dùng cùng bộ kiểm tra đó với các
tham số tường minh của hàm và các lệnh tự gọi có điều kiện bảo vệ. Đây là các API
mô hình Rust; chúng không chứng nhận thân mã nguồn tùy ý, các cạnh đệ quy bị bỏ sót,
đệ quy hỗ tương, ngữ nghĩa tràn số nguyên hay phát lại nhân. Các bộ chuyển đổi nguồn
phải cung cấp mọi chuyển tiếp liên quan và tính đến phần thực thi xen giữa.

### Kiểm tra thân vòng lặp có cấu trúc {#checking-structured-loop-bodies}

`verify_loop_invariant_with_precondition` kiểm tra một vị từ đầu vào tường minh,
bất biến, thân, điều kiện thoát và hậu điều kiện. Bước khởi tạo phải suy ra được từ
vị từ đầu vào và các kiểu vô hướng đã khai báo. Bước bảo toàn kiểm tra bất biến ở
trạng thái kế tiếp thực tế, và bước đủ điều kiện thoát kiểm tra hậu điều kiện.
`verify_termination_in_domain` dùng cùng phép hạ tầng thân và bộ kiểm chứng xếp hạng
dùng chung để chứng minh tính không âm, tính đóng của miền và tính giảm nghiêm ngặt.
Bên gọi cũng phải thiết lập việc đi vào miền được cung cấp.

Thân được hỗ trợ gồm các biểu thức `Int` và `Bool`, các phép gán tuần tự,
các ràng buộc cục bộ theo phạm vi đơn giản, các khối lệnh và các nhánh điều kiện.
Mọi phép gán đọc trạng thái liền trước. Các nhánh hợp nhất thông qua biểu thức
điều kiện có kiểu, bảo toàn cả hai đường đi mà không liệt kê tổ hợp đường đi;
phần đuôi khối và các ràng buộc bị che khuất giữ nguyên nghĩa từ vựng của chúng.
Các phép cộng, trừ, nhân và đảo dấu được thực thi phải nằm trong giới hạn 64-bit có dấu
ở mọi bước trung gian. Các điều kiện rẽ nhánh và điều kiện đoản mạch Boolean bảo vệ
những nghĩa vụ an toàn này. Các hạng tử đặc tả dùng số học số nguyên toán học trên
các trạng thái nguồn bị chặn.

Tên không xác định, kiểu không tương thích và hiệu ứng không được hỗ trợ trả về lỗi.
Lời gọi hàm, biến đổi tham chiếu hoặc kiểu tổng hợp, vòng lặp lồng nhau, chuyển điều
khiển sớm, điều kiện bảo vệ mẫu, phép chia, chia lấy dư và phép toán theo bit đòi hỏi
ngữ nghĩa bổ sung và bị từ chối. API kế thừa `verify_loop_invariant` không cung cấp
giả thiết đầu vào nào ngoài kiểu; `verify_termination` không cung cấp giới hạn miền lẫn
điều kiện thoát. Cả hai đều không suy diễn giả thiết còn thiếu từ bất biến hay hạng ứng cử.
Các API Rust này kiểm chứng mảnh AST được hỗ trợ; chúng không chứng nhận đầu ra trình
biên dịch tùy ý hay tạo ra chứng chỉ nhân.


### Điều kiện khung vô hướng {#scalar-frame-conditions}

`verify_frame_condition_with_precondition` dùng cùng chuyển tiếp nguồn đã kiểm tra
đó để chứng minh rằng mọi biến trạng thái nằm ngoài danh sách `modifies` đều giữ
nguyên giá trị ban đầu khi trả về. Nó kiểm tra toàn bộ thân hàm, bao gồm các
khối lồng nhau, các nhánh, biến cục bộ theo phạm vi và tính an toàn số học trung gian.
API tiện ích `verify_frame_condition` chỉ giả định các kiểu đã khai báo tại đầu vào.
Các tên không xác định trong danh sách `modifies` là lỗi, và việc cho phép mọi
biến thay đổi không giúp bỏ qua bước xác thực thân hàm. Chỉ một nghĩa vụ được chứng minh
mới thành công; các phản ví dụ và kết quả bộ giải không kết luận đều là lỗi.

Đây là điều kiện khung hậu trạng thái cho mảnh vô hướng được hỗ trợ. Một phép ghi
tạm thời sau đó khôi phục lại vẫn có thể thỏa mãn nó. Nó không phải là bảo đảm về
vết ghi (write-footprint), bí danh heap (heap-aliasing) hay can thiệp đồng thời;
các lời gọi hàm và hiệu ứng bộ nhớ cần ngữ nghĩa được kiểm tra riêng trước khi
các API này có thể chấp nhận chúng.

---

## BisimulationConfig — tương đương đồng quy nạp {#bisimulationconfig-coinductive-equivalence}

**Chủ sở hữu**: `verum_smt::coinductive::BisimulationChecker`.

**Phạm vi**: bộ kiểm tra quan sát ở mức biểu thức Rust. Chỉ riêng lược đồ kiểu
nguồn không thể thiết lập điểm bất động lớn nhất hay tính năng suất (productivity).

| Trường | Mặc định | Tác dụng |
|-------|--------:|--------|
| `max_depth` | `100` | Giới hạn cứng đối với việc mở rộng hàm hủy đệ quy. Chạm giới hạn trả về `Unknown`. |
| `timeout_ms` | `30 000` | Ngân sách bộ giải cho mỗi truy vấn. |
| `generate_counterexamples` | `true` | Khi là `false`, để khe phản ví dụ là `None` nhằm tiết kiệm công định dạng — hữu ích khi bạn chỉ cần câu trả lời Boolean. |
| `infinite_strategy` | `BoundedUnfolding` | `BoundedUnfolding` kiểm tra các quan sát hữu hạn; chạm giới hạn là không kết luận được. `CoinductiveHypothesis` không thể giải phóng các quan sát đệ quy chưa phân giải. `GreatestFixpoint` đòi hỏi một mô hình đã phân giải và trả về kết quả không xác định trong API chỉ biểu thức. `Hybrid` giữ nguyên các giới hạn này. |

### Đồng quy nạp trên mô hình có kiểu {#coinduction-over-a-typed-model}

`verum_smt::coinductive::CoinductionModel` kiểm tra một quan hệ ứng cử `R`
trên các cặp trạng thái ký hiệu. Biểu diễn trạng thái bên trái và bên phải có thể
có các sort khác nhau; mỗi trạng thái khởi đầu và phần tử kế tiếp phải giữ nguyên
sort của phía mình. Mọi cặp quan sát phải có sort khớp nhau.

Mô hình cung cấp các trạng thái khởi đầu, các cặp quan sát và các cặp kế tiếp.
`verify(ContextConfig)` giải phóng các nghĩa vụ sau:

1. Cặp khởi đầu thuộc về `R`.
2. Mọi cặp trong `R` đều có các quan sát bằng nhau, với **mọi** cặp quan sát.
3. Mọi cặp kế tiếp của mọi cặp trong `R` đều thuộc về `R`.

Gộp lại, hai nghĩa vụ sau phát biểu `R ⊆ F(R)`, trong đó `F` kết hợp phép hội
của đẳng thức quan sát với tư cách thành viên của mọi cặp kế tiếp trong đối số quan hệ
của nó. Đối số đó chỉ xuất hiện dương tính, nên `F` đơn điệu.
Đồng quy nạp khi đó suy ra cặp khởi đầu nằm trong điểm bất động lớn nhất của `F`.
Các biểu thức có thể phụ thuộc vào cả hai trạng thái ký hiệu: đây là mô hình
cho hành vi đồng thời của chúng, không phải giả thiết về các cài đặt độc lập.

Mỗi nghĩa vụ được kiểm tra bằng cách hỏi xem phủ định của nó có thỏa được hay không.
Chỉ `Unsat` mới giải phóng được nó. `CandidateRefuted` xác định nghĩa vụ thất bại
và kèm theo phản ví dụ của bộ giải khi có sẵn; một ứng cử viên thất bại
không chứng minh rằng các trạng thái khởi đầu là không tương đương. `Unknown` vẫn
là không kết luận được, và chính sách tài nguyên đã cấu hình áp dụng cho từng truy vấn bộ giải.

Điều này thiết lập một định lý về mô hình được cung cấp. Việc nối kết các quan sát
và phần tử kế tiếp với quá trình thực thi mã nguồn thực tế, chứng minh tính năng suất,
và phát lại bằng chứng trong nhân chứng minh Verum là những nghĩa vụ riêng biệt.
Bộ kiểm tra chỉ biểu thức không tự động xây dựng sự tương ứng đó.

---

## SepLogicConfig — logic phân tách {#seplogicconfig-separation-logic}

**Chủ sở hữu**: `verum_smt::separation_logic::SepLogicEncoder`.

**Được dùng bởi**: kiểm chứng hình dạng heap (danh sách liên kết, cây,
các vị từ đồ thị).

| Trường | Mặc định | Tác dụng |
|-------|--------:|--------|
| `entailment_timeout_ms` | `5 000` | Ngân sách bộ giải cho mỗi phép kéo theo logic. |
| `max_unfolding_depth` | `10` | Giới hạn việc mở rộng vị từ đệ quy (`ListSeg`, `TreePred`). |
| `enable_frame_inference` | `true` | Kiểm soát `infer_frame`; khi là `false`, trả về lỗi có kiểu để các bên gọi chỉ cần kiểm tra tính hợp lệ của phép kéo theo bỏ qua bước tính phần dư (~30% giảm tải bộ mã hóa trên các heap lớn). |
| `enable_symbolic_execution` | `true` | Dành riêng — tính năng chưa được bật mặc định trong bộ mã hóa. |
| `enable_caching` | `true` | Dành riêng — hạ tầng bộ nhớ đệm mã hóa đã tồn tại nhưng hiện chưa được đọc. |

---

## UnsatCoreConfig — trích xuất lõi không thỏa được tối thiểu {#unsatcoreconfig-minimal-core-extraction}

**Chủ sở hữu**: `verum_smt::unsat_core::UnsatCoreExtractor`.

**Được dùng bởi**: báo cáo lỗi kiểu tinh chỉnh (những mệnh đề nào
mâu thuẫn nhau?), gỡ lỗi tìm kiếm chứng minh.

| Trường | Mặc định | Tác dụng |
|-------|--------:|--------|
| `minimize` | `true` | Lặp để tìm một lõi *tối thiểu*. |
| `quick_extraction` | `false` | Đánh đổi tính tối thiểu lấy tốc độ — trả về lõi không thỏa được đầu tiên mà bộ giải tìm thấy. |
| `max_iterations` | `100` | Giới hạn số vòng lặp tối thiểu hóa. |
| `timeout_ms` | `Some(10 000)` | Ngân sách bộ giải cho mỗi lần trích xuất — được gộp chung vào cùng `Params` thiết lập `unsat_core: true`. |
| `proof_based` | `false` | Dùng API chứng minh của bộ giải thay vì theo dõi giả thiết — chậm hơn nhưng chính xác hơn. |

---

## ParallelConfig — danh mục song song + chia để trị lập phương {#parallelconfig-portfolio-cube-and-conquer}

**Chủ sở hữu**: `verum_smt::parallel::ParallelSolver`.

**Được dùng bởi**: các chế độ `@verify(thorough)` và `@verify(certified)`
— nhiều luồng bộ giải chạy đua để giải phóng cùng một mục tiêu.

| Trường | Mặc định | Tác dụng |
|-------|--------:|--------|
| `num_workers` | `cpus()` | Số lượng luồng worker. |
| `strategies` | `default_strategies()` | Danh sách chiến lược theo từng worker (logic, chiến thuật, seed). |
| `timeout_ms` | `Some(30 000)` | Thời hạn toàn cục. |
| `enable_sharing` | `true` | **Cổng kiểm soát rộng hơn** — bắt buộc phải là `true` để cho phép *bất kỳ* trao đổi nào giữa các worker. |
| `enable_lemma_exchange` | `true` | Cổng theo tính năng; chỉ có hiệu lực khi `enable_sharing` cũng là `true`. |
| `race_mode` | `true` | Worker hoàn thành đầu tiên sẽ chấm dứt các worker còn lại. |
| `lemma_exchange_interval_ms` | `500` | Tần suất các worker trao đổi các mệnh đề đã học. |
| `max_lemmas_per_exchange` | `10` | Giới hạn kích thước dữ liệu truyền mỗi vòng. |
| `enable_cube_and_conquer` | `false` | Phân hoạch không gian tìm kiếm. |
| `cubes_per_worker` | `4` | Mục tiêu phân hoạch. |

**Công thức — kiểm chứng tất định**:

```toml
[verify.solver.parallel]
enable_sharing  = false   # no cross-talk
race_mode       = false   # all workers finish; stable result
num_workers     = 1       # single-thread for full reproducibility
```

---

## OptimizerConfig — MaxSAT / Pareto {#optimizerconfig-maxsat-pareto}

**Chủ sở hữu**: `verum_smt::optimizer::MaxSATSolver` / `verum_smt::optimizer::ParetoOptimizer` (hệ thống con tối ưu hóa theo lý thuyết).

**Được dùng bởi**: tối ưu hóa theo lý thuyết (tinh chỉnh nỗ lực tốt nhất,
giải ràng buộc mềm có trọng số).

| Trường | Mặc định | Tác dụng |
|-------|---------|--------|
| `incremental` | `true` | Kiểm soát thao tác phạm vi `push` / `pop`. Khi là `false`, `push`/`pop` là lệnh rỗng (được ghép cặp để ngăn xếp luôn cân bằng). |
| `max_solutions` | `Some(100)` | Giới hạn cho phép liệt kê biên Pareto. Không phải không giới hạn — một biên rộng hơn 100 sẽ bị cắt bớt. |
| `timeout_ms` | `Some(30 000)` | Ngân sách bộ giải cho mỗi truy vấn. |
| `enable_cores` | `true` | Trích xuất lõi không thỏa được phục vụ gỡ lỗi ràng buộc mềm. |
| `method` | `Lexicographic` | `Lexicographic` (ưu tiên theo thứ tự từ điển) / `Pareto` (biên Pareto) / `Independent` / `Box` (hộp bao). |

---

## CacheConfig — bộ nhớ đệm kết quả kiểm chứng {#cacheconfig-verification-result-cache}

**Chủ sở hữu**: `verum_smt::verification_cache::VerificationCache`.

**Được dùng bởi**: tái sử dụng kết quả SMT giữa các bản dựng (`.verum/verify-cache`).

| Trường | Mặc định | Tác dụng |
|-------|--------:|--------|
| `max_size` | `2 000` | Giới hạn số lượng mục. |
| `max_size_bytes` | `524_288_000` (`500 MB`) | Giới hạn bộ nhớ (`u64` byte). |
| `ttl` | `{ secs = 2_592_000, nanos = 0 }` (`30 days`) | Thời gian hết hạn kết quả (bảng TOML `std::time::Duration`). |
| `statistics_driven` | `true` | Khi là `false`, lưu đệm mọi thứ. Khi là `true`, lọc việc chèn vào bộ nhớ đệm dựa trên thống kê của bộ giải. |
| `min_decisions_to_cache` | `1 000` | ≥ số quyết định SMT này → lưu đệm. |
| `min_conflicts_to_cache` | `100` | ≥ số xung đột này → lưu đệm. |
| `min_solve_time_ms` | `100` | ≥ thời gian giải trôi qua này → lưu đệm. |
| `distributed_cache` | `None` | Bảng `DistributedCacheConfig` tùy chọn (`{ s3_url, cache_dir, trust, verify_signatures }`); đối với một chuỗi URL trần, dùng `[verify].distributed_cache` ở cấp cao nhất. |

Việc lưu đệm dựa trên thống kê chỉ kích hoạt cho các bên gọi đi qua
`VerificationCache::insert_with_stats`. Đường dẫn mặc định `get_or_verify`
dùng `insert` vô điều kiện, nên các ngưỡng thống kê ở trên chỉ áp dụng khi
bên gọi cung cấp thống kê một cách tường minh.

---

## Kỷ luật phạm vi tham số {#parameter-scope-discipline}

Tầng SMT có ba phạm vi tham số tách biệt **không thể hoán đổi
cho nhau** — ngay cả với cùng một khóa tham số:

| Phạm vi | Cơ chế | Độ bền |
|-------|-----------|-------------|
| Toàn cục (Global) | Tham số runtime toàn tiến trình | Toàn tiến trình; lần gọi gần nhất thắng. |
| Ngữ cảnh (Context) | Tùy chọn khởi tạo ngữ cảnh kiểm chứng | Áp dụng khi một ngữ cảnh mới được khởi tạo. |
| Truy vấn (Query) | Tham số bộ giải theo từng truy vấn | Có phạm vi trong một lần gọi kiểm tra duy nhất. |

Vị trí phạm vi đã được xác minh cho từng điều khiển kiểm chứng:

| Điều khiển | Toàn cục | Ngữ cảnh | Truy vấn |
|---------|:------:|:-------:|:-----:|
| Trần bộ nhớ (`memory_limit_mb`) | Hỗ trợ | Bị bỏ qua | Định tuyến sai truy vấn |
| Hạt giống tái lập (Reproducibility seed) | Hỗ trợ | Một phần | Hỗ trợ |
| Tự động chọn chiến thuật (`auto_tactics`) | Hỗ trợ | Hỗ trợ | Không hỗ trợ |
| Sinh chứng minh (`enable_proofs`) | Hỗ trợ | Hỗ trợ | Không hỗ trợ |
| Thời hạn (`timeout_ms`) | Một phần | Hỗ trợ | Hỗ trợ |
| Trích xuất lõi không thỏa được (`enable_unsat_cores`) | Không hỗ trợ | Hỗ trợ | Hỗ trợ — phải gộp vào cùng lô tham số với thời hạn |
| Chiến lược lượng từ | không áp dụng | không áp dụng | Hỗ trợ (tùy chọn theo từng truy vấn) |

:::warning{title="Đừng tin vào trực giác của bạn"}
Một tham số trông có vẻ thiết lập được ở bất kỳ phạm vi nào thường lại
không phải vậy. Hành vi bỏ qua âm thầm của bộ chuyển đổi khiến một lựa chọn
sai tạo ra kiểu lỗi "cấu hình trông có vẻ hoạt động" chỉ bộc lộ khi tải nặng
(`memory_max_size` là ví dụ kinh điển: đặt nó trên `Config` vẫn cho bản dựng
thành công nhưng bộ chuyển đổi bỏ qua giới hạn; đặt nó trên `Solver` khiến
bộ chuyển đổi định tuyến sai các truy vấn dễ).

Nếu bạn đang thêm một tham số mới vào trình kiểm chứng, hãy **kiểm chứng
bằng thực nghiệm** ở từng phạm vi trước khi commit. Bộ kiểm thử tuân thủ
của trình kiểm chứng bao gồm các bài kiểm thử hồi quy cho mọi tham số đã được
nối kết theo cách này.
:::

### Lệnh gọi tham số bộ giải có tính ghi đè {#solver-parameter-calls-are-destructive}

Một cạm bẫy tinh tế ở ranh giới bộ chuyển đổi: việc áp dụng một tập tham số
lên một thực thể bộ giải đang chạy sẽ *thay thế* trạng thái tham số hiện tại
của nó. Trình kiểm chứng gộp mọi tham số tinh chỉnh theo từng bộ giải vào một
lần áp dụng theo lô duy nhất cho mỗi truy vấn, nhờ đó hai lần gọi liền kề
không thể vô tình xóa sạch thiết lập của nhau. Bộ kiểm thử tuân thủ có một
bài kiểm thử hồi quy cố định hành vi gộp này.

---

## Các quy trình làm việc phổ biến {#common-workflows}

### Nhạy độ trễ (IDE / khi đang gõ) {#latency-sensitive-ide-on-type}

```toml
[verify.profiles.dev]
default_strategy  = "fast"
solver_timeout_ms = 2_000

[verify.solver.qe]
timeout_ms        = 500
simplify_level    = 1        # cheaper

[verify.solver.cache]
max_size          = 100_000  # bigger reuse window
ttl               = { secs = 604_800, nanos = 0 }  # 7 ngày (bảng std::time::Duration; hoặc đặt [verify].cache_ttl = "7d")
```

### CI / bản dựng sản xuất {#ci-production-builds}

```toml
[verify.profiles.ci]
default_strategy  = "thorough"
solver_timeout_ms = 15_000
total_budget      = "120s"

[verify.solver.static]
auto_tactics      = false    # remove heuristic non-determinism
memory_limit_mb   = 16_384

[verify.solver.parallel]
enable_sharing    = false    # determinism
race_mode         = false
num_workers       = 1
```

### Gỡ lỗi chứng minh chuyên sâu {#deep-proof-debugging}

```toml
[verify.solver.unsat_core]
minimize          = true
proof_based       = true     # slow but precise
timeout_ms        = 60_000

[verify.solver.optimizer]
incremental       = false    # no scope reuse — clean state per query
```

### Siêu thận trọng (bản phát hành / tạo tác được chứng nhận) {#ultra-conservative-release-certified-artefacts}

```toml
[verify]
default_strategy   = "certified"
solver_timeout_ms  = 60_000
fail_on_divergence = true

[verify.solver.static]
enable_proofs      = true

[verify.solver.parallel]
enable_sharing     = false
race_mode          = false

[verify.solver.unsat_core]
proof_based        = true
```

---

## Đo lường từ xa & kiểm tra {#telemetry-inspection}

Sau một bản dựng với `verum build --smt-stats` hoặc một lượt chạy `verum verify`,
hãy kiểm tra xem từng thiết lập thực sự đã đạt được gì:

```bash
verum smt-stats              # human-readable
verum smt-stats --json       # machine-readable
verum smt-stats --reset
```

Đầu ra bao gồm tổng số mục tiêu, thời gian giải trung bình và tổng thời
gian giải, các kết quả, số lượt điều phối theo chiến lược, tình trạng
kiểm chứng chéo, cùng số lượng mục tiêu, tỷ lệ phần trăm đã giải và thời
gian trung bình theo mili-giây cho từng lý thuyết. Hãy dùng nó để xác
thực rằng một thay đổi tinh chỉnh đã mang lại hiệu quả như kỳ vọng trước
khi commit tệp kê khai.

---

## Xem thêm {#see-also}

- **[Kiến trúc → Tích hợp SMT](/vi/docs/architecture/smt-integration)** —
  cách các cấu hình truyền từ phiên làm việc xuống bộ giải.
- **[Tham chiếu → verum.toml](/vi/docs/reference/verum-toml)** —
  lược đồ `[verify]` đầy đủ.
- **[Kiểm chứng → Định tuyến SMT](./smt-routing.md)** —
  logic chọn backend theo từng lý thuyết.
- **[Kiểm chứng → Hiệu năng](./performance.md)** —
  sự đánh đổi giữa chi phí và tính đầy đủ trên các chiến lược.
- **[Kiểm chứng → Quy trình CLI](./cli-workflow.md)** —
  ghi đè theo từng lần gọi và quản lý ngân sách.