---
sidebar_position: 1
title: math
description: "Ngăn xếp toán học phân tầng — libm, đại số tuyến tính, giải tích, tensor, đạo hàm tự động, mạng nơ-ron, SSM, tác tử, toán học thuần túy."
status: partial
status_detail: "Các kiểm thử tuân thủ trên trình thông dịch vượt qua cho core-tests/math/{integers, random, agent, big_uint, bitvec, linalg, observational, strata} (complete), trong khi các cây con tính toán khoa học (bao gồm advanced, autodiff, checked, complex, internal, tensor), mạng nơ-ron/SSM/tác tử, toán học thuần túy và ∞-topos (absolute_layer, algebra, analysis, category, cohesive, cubical, day_convolution, diakrisis_primitive, dual_absolute_layer, fibration, giry, graph, hott, infinity_category, infinity_topos, kan_extension, logic, model_category, operad, quantum_logic, sdg, simplicial, topology) và khung nền tảng (arnold_catastrophe, baez_dolan, connes_reconstruction, diakrisis, lurie_htt, msfs, owl2_fs, petz_classification, registry, schreiber_dcct) có độ bao phủ trình thông dịch một phần; tính tương đương AOT gốc được theo dõi riêng."
locale: "vi"
canonicalId: "stdlib/math"
canonicalSha256: "7f543f8082c00c46"
slug: "/vi/docs/stdlib/math"
---

# `core.math` — Toán học {#core-math-mathematics}

`core.math` là thư viện toán học phân tầng của Verum: một ngăn xếp tính toán
khoa học 10 tầng song hành cùng một nhánh toán học thuần túy, ∞-topos và các
khung nền tảng. Thư viện hoàn toàn không phụ thuộc libm — mọi thủ tục vô hướng,
siêu việt và đại số tuyến tính đều được cài đặt bằng Verum trên nền các hàm nội
tại của CPU.

- **Các tầng Ring** (`core/rings.toml`):
  - **Ring 2 (`data`)**: ngăn xếp toán học cốt lõi (`core.math` và
    `core.math.frameworks.msfs.key_symbols`).
  - **Ring 3 (`runtime`)**: các mô-đun con bắc cầu thời gian chạy và vectơ
    (`core.math.distributed`, `core.math.random_vec`,
    `core.math.stack_model`).
  - **Ring 5 (`domain`)**: các danh mục tiên đề khung ngoài và tự nhận thức
    (`core.math.frameworks`, `core.math.foundations`).
- **Đường dẫn gắn kết (`mount`):** `core.math` tái xuất các mục thường dùng từ
  các Tầng 0–7, hoặc bạn có thể nhập trực tiếp từng mô-đun con riêng lẻ (như
  `core.math.linalg`, `core.math.calculus`, `core.math.big_uint`,
  `core.math.coding`, `core.math.hott`, hoặc `core.math.frameworks`).
- **Khi nào chọn `core.math` so với các lựa chọn khác:** dùng `core.math.simple`
  cho các trình trợ giúp tensor/huấn luyện tiện lợi, `core.math.advanced` cho
  việc chia ô tường minh, bộ đệm và nhân CPU tùy chỉnh, `core.simd` cho các làn
  SIMD khả chuyển thô, và `core.random` cho bộ sinh giả ngẫu nhiên vô hướng hoặc
  ngẫu nhiên an toàn mật mã.

## Chọn miền `core.math` phù hợp {#choosing-a-math-domain}

| Khối lượng công việc | Bắt đầu với | Ring | Điểm đầu vào điển hình |
|---|---|---|---|
| Toán học vô hướng, số học nguyên, số nguyên lớn, vectơ bit | `constants`, `elementary`, `integers`, `ieee754`, `big_uint`, `bitvec` | Ring 2 | `f64_decompose`, `BigUint`, phép chia Euclid/sàn/trần |
| Vectơ, ma trận, phân rã ma trận, giải tích số | `linalg`, `calculus`, `complex` | Ring 2 | Phép toán ma trận, chuyển vị, tích phân/vi phân số |
| Tensor, đạo hàm tự động, mạng nơ-ron, SSM | `tensor`, `autodiff`, `differentiable`, `nn`, `ssm`, `gpu` | Ring 2 | `DynTensor`, đạo hàm tự động xuôi/ngược, các tầng (layer) |
| Giao tiếp tập thể phân tán & PRNG vectơ | `distributed`, `random_vec` | Ring 3 | Siêu dữ liệu tập thể, RNG vectơ có thể tách |
| Toán học thuần túy, HoTT/cubical, ∞-topos & các tiên đề khung | `algebra`, `category`, `hott`, `cubical`, `infinity_topos`, `frameworks/*` | Ring 2 / Ring 5 | Đường đi, thớ (fibration), lý thuyết nhận thức, OWL 2 FS |

## Bắt đầu nhanh {#quick-start}

Gắn kết trực tiếp một mô-đun con chuyên biệt — ở đây là `core.math.integers` cho phép chia Euclid/sàn và các phép toán lý thuyết số:

```verum
mount core.math.integers.{div_floor, div_euclidean, mod_euclidean, gcd};

fn main() {
    assert_eq(div_floor(-7, 3), -3);
    assert_eq(div_euclidean(-7, 3), -3);
    assert_eq(mod_euclidean(-7, 3), 2);
    assert_eq(gcd(48, 18), 6);
}
```

## Trạng thái mô-đun {#module-status}

Mỗi mô-đun `core.math.*` đã kiểm toán theo dõi mức độ tuân thủ trong `core-tests/math/`
theo [quy ước trạng thái chung](./status-convention.md#status-keywords):

| Mô-đun | Trạng thái | Bộ kiểm thử tuân thủ |
|---|---|---|
| `integers.vr` | **complete** | [core-tests/math/integers](https://github.com/verum-lang/verum/tree/main/core-tests/math/integers) — các biến thể `DivMode`, phép chia Euclid/sàn/trần, GCD/LCM và số học mô-đun |
| `random.vr` | **complete** | [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — khởi tạo `RandomKey` và các thao tác khóa PRNG có thể tách |
| `agent.vr` | **complete** | [core-tests/math/agent](https://github.com/verum-lang/verum/tree/main/core-tests/math/agent) — `AgentRole` và các nguyên thủy trạng thái tác tử |
| `big_uint.vr` | **complete** | [core-tests/math/big_uint](https://github.com/verum-lang/verum/tree/main/core-tests/math/big_uint) — số học không dấu độ chính xác tùy ý `BigUint` |
| `bitvec.vr` | **complete** | [core-tests/math/bitvec](https://github.com/verum-lang/verum/tree/main/core-tests/math/bitvec) — các hàm tạo và phép toán vectơ bit độ rộng cố định |
| `linalg.vr` | **complete** | [core-tests/math/linalg](https://github.com/verum-lang/verum/tree/main/core-tests/math/linalg) — chuyển vị ma trận và bề mặt dữ liệu đại số tuyến tính |
| `observational.vr` | **complete** | [core-tests/math/observational](https://github.com/verum-lang/verum/tree/main/core-tests/math/observational) — bề mặt `OttType` của lý thuyết kiểu quan sát |
| `strata.vr` | **complete** | [core-tests/math/strata](https://github.com/verum-lang/verum/tree/main/core-tests/math/strata) — các biến thể và thẻ `Stratum` phân tầng MSFS |
| `tensor.vr` | **partial** | [core-tests/math/tensor](https://github.com/verum-lang/verum/tree/main/core-tests/math/tensor) — khoảng byte, vật mang số nguyên, quyền sở hữu lưu trữ, ép kiểu, khung nhìn theo bước nhảy và kiểm tra biên trên trình thông dịch và AOT |
| `ieee754_deterministic.vr` | **partial** | [core-tests/math/ieee754_deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/math/ieee754_deterministic) — so sánh chính xác từng bit cho `exp`, `exp2`, `expm1`, `ln` và `log2` |
| `autodiff.vr` | **partial** | [core-tests/math/autodiff](https://github.com/verum-lang/verum/tree/main/core-tests/math/autodiff) — tập con đạo hàm tự động xuôi/ngược |
| `distributed.vr` | **partial** | [core-tests/math/distributed](https://github.com/verum-lang/verum/tree/main/core-tests/math/distributed) — các kiểu và siêu dữ liệu giao tiếp tập thể |
| `simple.vr` | **partial** | [core-tests/math/simple](https://github.com/verum-lang/verum/tree/main/core-tests/math/simple) — cực trị có dấu, hòa giá trị và độ lớn dưới trình thông dịch và AOT |
| `checked.vr` | **partial** | [core-tests/math/checked](https://github.com/verum-lang/verum/tree/main/core-tests/math/checked) — `CheckedResult` và các phép toán `Int64` có kiểm tra/bão hòa |
| `category_finite.vr` | **partial** | [core-tests/math/category_finite](https://github.com/verum-lang/verum/tree/main/core-tests/math/category_finite) — phạm trù hữu hạn, đối tượng, cấu xạ và tra cứu hợp thành |
| `advanced.vr`, `bits.vr`, `bytecode.vr`, `coding.vr`, `complex.vr`, `concrete_accessible.vr`, `constants.vr`, `examples.vr`, `ffi.vr`, `internal.vr`, `mlir.vr`, `tactics.vr` | **partial** | [core-tests/math/advanced](https://github.com/verum-lang/verum/tree/main/core-tests/math/advanced), [core-tests/math/bits](https://github.com/verum-lang/verum/tree/main/core-tests/math/bits), [core-tests/math/bytecode](https://github.com/verum-lang/verum/tree/main/core-tests/math/bytecode), [core-tests/math/coding](https://github.com/verum-lang/verum/tree/main/core-tests/math/coding), [core-tests/math/complex](https://github.com/verum-lang/verum/tree/main/core-tests/math/complex), [core-tests/math/concrete_accessible](https://github.com/verum-lang/verum/tree/main/core-tests/math/concrete_accessible), [core-tests/math/constants](https://github.com/verum-lang/verum/tree/main/core-tests/math/constants), [core-tests/math/examples](https://github.com/verum-lang/verum/tree/main/core-tests/math/examples), [core-tests/math/ffi](https://github.com/verum-lang/verum/tree/main/core-tests/math/ffi), [core-tests/math/internal](https://github.com/verum-lang/verum/tree/main/core-tests/math/internal), [core-tests/math/mlir](https://github.com/verum-lang/verum/tree/main/core-tests/math/mlir), [core-tests/math/tactics](https://github.com/verum-lang/verum/tree/main/core-tests/math/tactics) |
| `differentiable.vr`, `gpu.vr`, `guardrails.vr`, `nn.vr`, `rag.vr`, `random_vec.vr`, `ssm.vr` | **partial** | [core-tests/math/differentiable](https://github.com/verum-lang/verum/tree/main/core-tests/math/differentiable), [core-tests/math/gpu](https://github.com/verum-lang/verum/tree/main/core-tests/math/gpu), [core-tests/math/guardrails](https://github.com/verum-lang/verum/tree/main/core-tests/math/guardrails), [core-tests/math/nn](https://github.com/verum-lang/verum/tree/main/core-tests/math/nn), [core-tests/math/rag](https://github.com/verum-lang/verum/tree/main/core-tests/math/rag), [core-tests/math/random_vec](https://github.com/verum-lang/verum/tree/main/core-tests/math/random_vec), [core-tests/math/ssm](https://github.com/verum-lang/verum/tree/main/core-tests/math/ssm) — vật mang khả vi, bộ mô tả GPU, giao thức mạng nơ-ron `Module`, các nguyên thủy RAG/rào chắn bảo vệ/SSM và PRNG vectơ |
| `absolute_layer.vr`, `accessible.vr`, `algebra.vr`, `analysis.vr`, `category.vr`, `cohesive.vr`, `cubical.vr`, `day_convolution.vr`, `diakrisis_primitive.vr`, `dual_absolute_layer.vr`, `epistemic.vr`, `fibration.vr`, `giry.vr`, `graph.vr`, `hott.vr`, `infinity_category.vr`, `infinity_topos.vr`, `kan_extension.vr`, `logic.vr`, `meta_cls.vr`, `model_category.vr`, `open_question.vr`, `operad.vr`, `quantum_logic.vr`, `sdg.vr`, `simplicial.vr`, `stack_model.vr`, `syn_mod_axioms.vr`, `topology.vr`, `rich_s/conditions`, `s_definable/class_s_s` | **partial** | Các bộ kiểm thử toán học thuần túy, ∞-topos và phạm trù trong [core-tests/math](https://github.com/verum-lang/verum/tree/main/core-tests/math) bao phủ cấu trúc đại số/tôpô/giải tích, đường đi HoTT/cubical, các thức cố kết, mở rộng Kan, tích chập Day, ma trận mật độ logic lượng tử, giao thức đơn hình/phạm trù mô hình/∞-phạm trù/∞-topos, đại số sigma Giry, hình học vi phân tổng hợp và các chứng nhân vật mang nhận thức/Diakrisis/MSFS |
| `frameworks/*` (`arnold_catastrophe`, `baez_dolan`, `connes_reconstruction`, `diakrisis`, `lurie_htt`, `msfs/{baseline, key_symbols, self_containment, strcat}`, `owl2_fs/{mod, count, types}`, `petz_classification`, `registry`, `schreiber_dcct`) | **partial** | Các bộ kiểm thử vật mang tiên đề khung trong [core-tests/math/frameworks](https://github.com/verum-lang/verum/tree/main/core-tests/math/frameworks) bao phủ phân loại thảm họa, thẻ nhận thức, các loại/số lượng OWL 2 FS, tính duy nhất của sổ đăng ký khung chuẩn tắc và các giao thức chứng nhân phạm trù/hình học |

## Tổng quan các tầng {#layer-overview}

Các mô-đun con phẳng trong `core/math/` là các tệp `.vr` đơn lẻ (không có dấu
`/` ở cuối); chỉ có `frameworks/`, `foundations/`, `rich_s/`, và
`s_definable/` là các thư mục con.

```text
Tầng 9  Tác tử, rào chắn bảo vệ & RAG            agent  guardrails  rag
Tầng 8  Mô hình không gian trạng thái & phân tán  ssm  distributed (Ring 3)
Tầng 7  Mạng nơ-ron                             nn
Tầng 6  Đạo hàm tự động                         differentiable  autodiff
Tầng 5  GPU / bộ tăng tốc                       gpu
Tầng 4  Hệ thống tensor                         tensor
Tầng 3  Giải tích số & ngẫu nhiên vectơ         calculus  random_vec (Ring 3)  (PRNG vô hướng: core.random.deterministic)
Tầng 2  Đại số tuyến tính (kiểu BLAS)           linalg
Tầng 1  Toán học vô hướng                       constants  elementary  hyperbolic  special
Tầng 0  Nền tảng                                ieee754  ieee754_deterministic  integers  bits  checked  libm  big_uint
```

**Toán học thuần túy:** `algebra`, `category`, `category_finite`,
`accessible`, `concrete_accessible`, `topology`, `analysis`,
`analysis_axioms`, `logic`, `hott`, `hott_theorems`, `cubical`,
`simplicial`, `infinity_category`, `infinity_topos`, `kan_extension`,
`fibration`, `model_category`, `operad`, `number_theory`,
`number_theory_axioms`, `coding`, `graph`.

**Nền tảng ∞-Topos:** `quantum_logic`, `giry`, `epistemic`,
`cohesive`, `day_convolution`, `sdg`.

**Các gói nền tảng & khung làm việc:** các thư mục con `frameworks/`,
`foundations/`, `rich_s/`, `s_definable/`, cùng các mô-đun Diakrisis và MSFS
cấp cao (`strata`, `stack_model`, `meta_cls`, `meta_cls_theorems`,
`syn_mod`, `syn_mod_axioms`, `absolute_layer`, `dual_absolute_layer`,
`dual_absolute_layer_theorems`, `diakrisis_primitive`, `open_question`).

**Các phần khác:** `complex`, `bitvec`, `observational`, `examples`,
`internal`, `bytecode`, `mlir`, `simple`, `advanced`, `tactics`.

---

## Tầng 0 — Nền tảng {#layer-0-foundation}

### `math.ieee754` {#math-ieee754}

Các hàm phân rã trả về các bản ghi gồm ba trường công khai. `sign` là
`true` đối với bit dấu âm. `exponent` là trường số mũ lệch không dấu.
`mantissa` chứa các bit phần thập phân được lưu trữ. Hàm hợp thành
tương ứng chấp nhận kiểu bản ghi được trình bày dưới đây.

| Định dạng | Phân rã | Bản ghi | Hợp thành |
| --- | --- | --- | --- |
| Binary64 | `f64_decompose(x: Float)` | `F64Bits { sign: Bool, exponent: UInt16, mantissa: UInt64 }` | `f64_compose(bits: F64Bits) -> Float` |
| Binary32 | `f32_decompose(x: Float32)` | `F32Bits { sign: Bool, exponent: UInt8, mantissa: UInt32 }` | `f32_compose(bits: F32Bits) -> Float32` |

```verum
mount core.math.ieee754.{F64Bits, f64_compose, f64_decompose};

fn main() {
    let bits = f64_decompose(-1.5);
    assert(bits.sign);
    assert_eq(bits.exponent, 1023);
    assert_eq(bits.mantissa, 0x8000000000000_u64);

    let one = F64Bits { sign: false, exponent: 1023, mantissa: 0 };
    assert_eq(f64_compose(one), 1.0);
}
```

`classify` và `classify_f32` phân biệt các giá trị không (zero), dưới chuẩn
(subnormal), chuẩn (normal), vô cùng và NaN. Mô-đun cũng cung cấp các vị từ
tương ứng, cùng với `signbit` và `copysign`. Đối với binary64, `next_up`
và `next_down` trả về giá trị biểu diễn được liền kề theo hướng đã chọn.
`ulp_distance` đếm số bước biểu diễn được, coi hai số không có dấu là
bằng nhau và trả về `UInt64.MAX` nếu một trong hai đầu vào là NaN.

Hàm nội tại `core.intrinsics.conversion.f64_from_bits` diễn giải lại một
`UInt64` thành binary64. Ép kiểu bit gốc (native bitcast) và các hằng số thực
tuần tự hóa bảo toàn toàn bộ 64 bit, bao gồm cả tải trọng NaN (NaN payload).

Thanh ghi trình thông dịch bảo toàn mọi giá trị hữu hạn, vô cùng và NaN
báo hiệu (signalling NaN). Đối với NaN im lặng (quiet NaN), bit dấu và 48 bit
phần thập phân thấp luôn được giữ nguyên. Ba bit tải trọng trên (các bit
phần thập phân từ 50 đến 48) quyết định những giá trị NaN im lặng nào khớp
chính xác. Một NaN im lặng dương khớp khi các bit này bằng không. Một NaN
im lặng âm khớp với các giá trị từ không đến sáu. Đối với hai trường hợp còn
lại, một phép ép kiểu bit tường minh hoặc lệnh nạp hằng số thực sẽ báo giới
hạn thanh ghi. Kết quả số học, số thực nhập từ kịch bản hoặc lời gọi ngoại
(foreign call), và số thực đọc từ vùng lưu trữ đóng gói có thể đã bị xóa ba
bit này khi `f64_to_bits` quan sát giá trị.

### `math.ieee754_deterministic` {#math-ieee754deterministic}

Mô-đun xuất khẩu `sqrt(x: Float) -> Float` và
`sqrtf(x: Float32) -> Float32`. Cả hai đều bảo toàn dấu của số không.
Chúng trả về dương vô cùng cho dương vô cùng và NaN cho các đầu vào âm khác
không. Trình thông dịch và mã gốc (native code) sử dụng phép căn bậc hai ở
độ chính xác đã khai báo.

`hypot(x, y)` và `hypotf(x, y)` tính độ dài của một vectơ hai chiều. Nếu
một trong hai thành phần là vô cùng, kết quả là dương vô cùng ngay cả khi
thành phần còn lại là NaN. Hai thành phần bằng không cho kết quả dương không.

`cbrt(x)` và `cbrtf(x)` tính căn bậc ba thực. Chúng bảo toàn dấu của số
không và vô cùng, đồng thời chấp nhận các đầu vào hữu hạn âm.

Bốn hàm này thao tác trên các phần định trị nguyên (integer significands) và
làm tròn một lần về kết quả biểu diễn được gần nhất, chọn phần định trị chẵn
khi hòa. Các tên kết thúc bằng `f` nhận và trả về `Float32`. Hai hàm còn lại
sử dụng `Float` (binary64).

Hàm mũ tự nhiên `exp(x)` tính *e* lũy thừa *x*. Hàm mũ cơ số hai `exp2(x)`
tính hai lũy thừa *x*. Cả hai đều dùng binary64. Các hàm binary32 tương ứng
là `expf(x)` và `exp2f(x)`. Cả bốn hàm trả về một cho số không với mọi dấu,
không cho âm vô cùng và dương vô cùng cho dương vô cùng. Đầu vào NaN tạo ra
NaN.

Sử dụng `expm1(x)` cho *e* lũy thừa *x* trừ một, hoặc `expm1f(x)` cho
binary32. Các hàm này trừ một trước khi làm tròn. Điều này bảo toàn các kết
quả nhỏ gần không, nơi việc làm tròn hàm mũ trước có thể cho ra chính xác
một. Cả hai đều bảo toàn dấu của số không. Âm vô cùng ánh xạ tới −1, dương
vô cùng tới dương vô cùng và NaN tới NaN.

Phần cài đặt bao chặn kết quả bằng số học nguyên. Đối với hàm mũ tự nhiên,
trước tiên nó bao đóng phần dư sau khi trừ đi một bội số của ln(2). Nó tăng
độ chính xác cho đến khi cả hai đầu mút làm tròn về cùng một giá trị, kể cả
với các kết quả dưới chuẩn. Nếu ngân sách độ chính xác cạn kiệt trước khi
hai đầu mút khớp nhau, phép toán sẽ panic.

Các hàm lượng giác (`sin`, `cos`, `tan`, `asin`, `acos`, `atan`, `atan2`),
hypebolic (`sinh`, `cosh`, `tanh`), logarit (`ln`, `log2`, `log10`, `ln1p`)
và lũy thừa (`pow`) còn lại — cùng với các hàm tương ứng binary32 `*f` —
cũng được cài đặt bằng Verum thuần túy trong
`core/math/ieee754_deterministic.vr`, sử dụng các bao đóng dấu phẩy tĩnh
thích ứng được xây dựng hoàn toàn trên các hàm nội tại đã đăng ký
`sqrt_f64`/`sqrt_f32` và `f{32,64}_{to,from}_bits`. Để dùng các hàm siêu việt
đa dụng nhanh hơn mà không cần làm tròn chính xác từng bit, xem
`core.math.libm` hoặc `core.math.elementary`.

### `math.integers` {#math-integers}

```verum
public type DivMode is Truncate | Floor | Ceiling | Euclidean;

div_floor(a, b)         div_ceiling(a, b)
div_euclidean(a, b)     mod_euclidean(a, b)   mod_floor(a, b)
div(a, b, mode: DivMode)                      divmod(a, b) -> (q, r)

gcd(a, b) -> Int        gcd_binary(a, b) -> Int      lcm(a, b) -> Int
gcd_extended(a, b) -> (gcd, x, y)                  // ax + by = gcd
mod_inverse(a, m) -> Maybe<Int>
pow_mod(base, exp, m) -> Int                       // core.math.number_theory cung cấp mod_pow
```

`gcd`, `gcd_binary` và `lcm` trả về các số nguyên có dấu không âm. Chúng sẽ
panic nếu kết quả vượt quá `Int.MAX`. Các dạng có kiểm tra `try_gcd` và
`try_lcm` trả về `Maybe<Int>`. Ví dụ, `try_gcd(Int.MIN, -12)` trả về
`Some(4)`, và `lcm(0, Int.MIN)` trả về không.

`gcd_magnitude(a, b)` trả về ước chung chính xác dưới dạng `UInt64`. Hàm này
cũng khả dụng dưới tên `core.math.number_theory.gcd`. Với `(Int.MIN, 0)` ước
chung là 9223372036854775808. Để tính bội chung nhỏ nhất với kết quả
`UInt64`, hãy dùng `try_lcm_magnitude(a, b)`. Hàm trả về `None` khi tích
vượt quá `UInt64.MAX`.

`core.math.number_theory.prime_factors` phân tích độ lớn thành thừa số nguyên
tố và lặp lại từng số nguyên tố theo bội số của nó. Với `Int.MIN`, hàm trả
về 63 số hai. `IntFraction.try_new(p, q)` rút gọn cả hai thành phần trước khi
kiểm tra phạm vi có dấu của chúng. Hàm trả về `None` nếu mẫu số bằng không
hoặc phân số rút gọn không thể có mẫu số dương với cả hai thành phần nằm
trong `Int`.

### `math.bits` {#math-bits}

```verum
clz(x) / clz32(x)              ctz(x) / ctz32(x)
popcnt(x) / popcnt32(x)
ffs(x) / ffs32(x)              fls(x) / fls32(x)
highest_bit(x) / lowest_bit(x)
rotl(x, n) / rotr(x, n)        rotl32 / rotr32
bswap(x) / bswap32 / bswap16
bitreverse(x)
```

### `math.checked` {#math-checked}

Các lớp bọc số học an toàn trước tràn số (lớp mỏng trên các hàm nội tại,
nhưng sử dụng các kiểu tinh chỉnh để ghi nhận bất biến).

### `math.big_uint` {#math-biguint}

Số nguyên không dấu có độ chính xác tùy ý (`BigUint`) được lưu trữ dưới dạng
các đoạn (limb) `List<UInt32>` little-endian đã chuẩn hóa không có đoạn số
không ở cuối (`BigUint.zero()` có không đoạn). Được xây dựng cho việc xác minh
khóa công khai RSA/DH và số học mô-đun khi các số nguyên 64-bit cố định là
không đủ.

| Mục | Chữ ký | Ngữ nghĩa |
| --- | --- | --- |
| `BigUint.zero` / `BigUint.one` | `fn() -> BigUint` | Phần tử đơn vị cộng và đơn vị nhân |
| `BigUint.from_u64` | `fn(n: UInt64) -> BigUint` | Khởi tạo từ một số nguyên không dấu 64-bit |
| `BigUint.from_bytes_be` | `fn(bytes: &[Byte]) -> BigUint` | Giải mã các byte trên đường truyền theo thứ tự big-endian (loại bỏ các byte không dẫn đầu) |
| `BigUint.to_bytes_be` | `fn(&self, target_len: Int) -> Maybe<List<Byte>>` | Mã hóa big-endian có đệm số không bên trái tới `target_len`; trả về `Maybe.None` nếu âm hoặc quá nhỏ không chứa nổi `bit_len()` |
| `BigUint.is_zero` | `fn(&self) -> Bool` | `true` khi và chỉ khi `self` không có đoạn nào |
| `BigUint.bit_len` | `fn(&self) -> Int` | Vị trí của bit bật cao nhất (`0` cho số không) |
| `BigUint.cmp` / `BigUint.equals` | `fn(&self, other: &BigUint) -> Int` / `-> Bool` | So sánh ba chiều (`-1`, `0`, `+1`) và bằng nhau theo giá trị |
| `add` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Phép cộng không dấu chính xác |
| `sub_checked` | `fn(a: &BigUint, b: &BigUint) -> Maybe<BigUint>` | Trả về `Maybe.None` khi tràn dưới (`a < b`) |
| `mul` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | Phép nhân các đoạn theo thuật toán phổ thông `O(n · m)` |
| `rem` | `fn(a: &BigUint, m: &BigUint) -> BigUint` | Phép chia dài cơ số `2^32` đã chuẩn hóa (Thuật toán D); trả về `BigUint.zero()` nếu `m.is_zero()` |
| `shl` | `fn(a: &BigUint, n: Int) -> BigUint` | Dịch trái logic `n` bit |
| `modexp` | `fn(base: &BigUint, exp: &BigUint, modulus: &BigUint) -> BigUint` | Bình phương và nhân nhị phân từ phải sang trái rút gọn theo `modulus` ở mỗi bước |

```verum
mount core.math.big_uint.{BigUint, modexp};

fn rsa_public_step() {
    let base = BigUint.from_u64(42_u64);
    let exp = BigUint.from_u64(17_u64);
    let modulus = BigUint.from_u64(3233_u64);
    let cipher = modexp(&base, &exp, &modulus);
    assert(cipher.equals(&BigUint.from_u64(2557_u64)));
}
```

:::caution{title="Không chạy trong thời gian hằng"}
`core.math.big_uint` thực hiện phép nhân phổ thông có thời gian biến thiên và
lũy thừa mô-đun phụ thuộc nhánh rẽ. Mô-đun phù hợp cho xác minh khóa công khai
và số mũ công khai, không phù hợp cho việc ký hoặc giải mã khóa bí mật với
các số mũ nhạy cảm.
:::

### `math.libm` {#math-libm}

Thư viện toán học vô hướng thuần Verum (`sin`, `cos`, `exp`, `log`, `pow`, v.v.)
được cài đặt trên nền các hàm nguyên thủy cấp bit ở trên mà không có bất kỳ
phụ thuộc thư viện C nào. `core.math.libm.atan` và `atan2` sử dụng một chuỗi
đa thức ngắn gần `|x| = 1`; hãy ưu tiên `core.math.elementary` cho
`atan`/`atan2` có rút gọn miền hoặc `core.math.ieee754_deterministic` để có
kết quả làm tròn đúng.

---

## Tầng 1 — Toán học vô hướng {#layer-1-scalar-math}

### Phép nhân số phức {#complex-multiplication}

`core.math.complex.Complex<T>` hỗ trợ `left * right` khi các thành phần cài
đặt `Copy` và các phép cộng, trừ, nhân đều trả về `T`. Ví dụ,
`Complex<Int>.new(2, 3) * Complex<Int>.new(4, 5)` bằng
`Complex<Int>.new(-7, 22)`.

Đối với các thành phần cài đặt `Clone`, `left.product(&right)` mượn cả hai
toán hạng và nhân các thành phần đã nhân bản của chúng. Hãy giữ các toán hạng
còn sống nếu kiểu thành phần có thể mượn từ đối tượng nhận của phép nhân bản.
`left.scale(&factor)` nhân cả hai thành phần với một đại lượng vô hướng được
mượn có kiểu `T`.

:::note{title="Hành vi và độ chính xác của toán học vô hướng"}

Các phép kiểm chứng đã ghi nhận của `core.math.elementary` sử dụng các đầu
vào khác không để phân biệt hàm được chọn với kết quả có giá trị mặc định:

```
sin(1)      0.8414709848078965      cos(1)     0.5403023058681397
exp(1)      2.71828182442294        log(e)     0.9999999998112601
sqrt(2)     1.4142135623730951      exp2(3)    8
log2(8)     2.9999999999999996      log10(1e3) 3
pow(2,0.5)  1.4142135623730951      hypot(3,4) 5
log1p(1)    0.6931471805599453      expm1(1)   1.7182818244229399
```

Mỗi giá trị đều là con số chính xác. Các sai lệch còn lại là độ chính xác
thông thường, không phải do gọi nhầm hàm đích: `exp`, `expm1` và `log` đạt
khoảng chín chữ số có nghĩa, vốn là cài đặt thuần Verum của ngăn xếp này
chứ không phải libm của nền tảng.

`atan` sử dụng rút gọn miền để bảo toàn khoảng giá trị `(−π/2, π/2)` và
tránh sự hội tụ chậm của chuỗi Taylor ngắn gần `|x| = 1`.
Các phép so sánh đã ghi nhận cho thấy:

```text
input   elementary atan       reference
-2.0    -1.1071487177940904    -1.1071487177940906
 0.999   0.7848979134744296     0.784897913314115
 1.0     0.785398163562613      0.7853981633974483
 1.001   0.785897913320462      0.7858979134807815
```

Sai số cực đại ghi nhận trên `[−40, 40]` là `1.65e-10`; đây là một phép
kiểm chứng số bị chặn, không phải bảo đảm trên mọi đầu vào dấu phẩy động.
`atan2` sử dụng cùng một cài đặt.

**Ba cài đặt của `atan`.** `core.math.elementary.atan` / `atan2` sử dụng
rút gọn miền và đạt độ chính xác khoảng `1.65e-10` (`atan(1.0) ≈ 0.7853981636`);
`core.math.libm.atan` / `atan2` tính một chuỗi Taylor ngắn gần
`|x| = 1` (`atan(1.0) ≈ 0.7543`); và `core.math.ieee754_deterministic.atan` /
`atan2` sử dụng các bao đóng dấu phẩy tĩnh thích ứng cho kết quả binary64
được làm tròn đúng (`atan(1.0) = 0.7853981633974483`). Lệnh `mount core.math.*`
đơn thuần sẽ phân giải tới `core.math.elementary`; hãy chỉ rõ tên mô-đun khi
việc làm tròn nghiêm ngặt là quan trọng.

`core.math.elementary.asin` và `acos` nhận giá trị trong `[−1, 1]` và
trả về radian. Tại `0.5`, kết quả là π/6 và π/3 theo độ chính xác dấu phẩy
động. Gần `1`, `acos` tính trực tiếp góc nhỏ.
Đối với đầu vào có khoảng giá trị chưa biết, `asin_safe` và `acos_safe`
trả về `None` cho NaN hoặc giá trị nằm ngoài đoạn này.
:::

### `math.constants` {#math-constants}

Các hằng số binary64/binary32 cơ bản và bí danh kiểu tinh chỉnh cho các miền
toán học:

| Ký hiệu | Định nghĩa / Giá trị | Miền hoặc vai trò |
| --- | --- | --- |
| `PI`, `TAU`, `E`, `PHI` | Hằng số `Float` | Hằng số đường tròn, số mũ tự nhiên và tỷ lệ vàng (cùng `SQRT2`, `SQRT3`, `SQRT5`, `FRAC_1_SQRT2`, `FRAC_1_SQRT_PI`, `FRAC_2_SQRT_PI`, `LN2`, `LN10`, `LOG2_E`, `LOG10_E`, `LOG2_10`, `LOG10_2`, `FRAC_PI_2`..`FRAC_PI_8`, `FRAC_1_PI`, `FRAC_2_PI`) |
| `EPSILON`, `INFINITY`, `NEG_INFINITY`, `NAN`, `MAX_FLOAT`, `MIN_POSITIVE`, `MIN_SUBNORMAL` | Hằng số IEEE 754 `Float` | Các giá trị đặc biệt và giới hạn của binary64 (cùng `EPSILON_F32`, `MAX_F32`, `MIN_POSITIVE_F32` cho `Float32`) |
| `NonNegative` | `type NonNegative is Float{>= 0.0};` | `[0, ∞)` |
| `Positive` | `type Positive is Float{> 0.0};` | `(0, ∞)` |
| `UnitInterval` | `type UnitInterval is Float{it >= 0.0 && it <= 1.0};` | `[0, 1]` |
| `MathProbability` / `Probability` | `type MathProbability is Float{it > 0.0 && it < 1.0};` | Khoảng mở `(0, 1)` (`Probability` là bí danh cho `MathProbability`) |
| `ClosedProbability` | `type ClosedProbability is Float{it >= 0.0 && it <= 1.0};` | Đoạn đóng `[0, 1]` |
| `Angle` | `type Angle is Float{it >= -PI && it < PI};` | Góc chính `[-π, π)` tính bằng radian |
| `PositiveAngle` | `type PositiveAngle is Float{it >= 0.0 && it < TAU};` | Góc không âm `[0, 2π)` tính bằng radian |
| `Correlation` | `type Correlation is Float{it >= -1.0 && it <= 1.0};` | Hệ số tương quan `[-1, 1]` |
| `NatInt`, `PosInt`, `Dim` | `Int{>= 0}`, `Int{> 0}`, `USize{> 0}` | Số nguyên không âm, số nguyên dương và chiều ma trận dương |

### `math.elementary` {#math-elementary}

```verum
// Lượng giác
sin(x) / cos(x) / tan(x)               asin(x) / acos(x) / atan(x) / atan2(y, x)
sincos(x) -> (Float, Float)

// Hàm mũ & logarit
exp(x) / exp2(x) / expm1(x)            log(x) / log2(x) / log10(x) / log1p(x)

// Lũy thừa & căn
pow(x, y) / powi(x, n: Int)            sqrt(x) / cbrt(x) / hypot(x, y)

// Làm tròn
floor / ceil / round / rint / trunc / fract

// Cực tiểu/cực đại/kẹp
min(a, b) / max(a, b) / clamp(x, lo, hi)
abs(x) / signum(x)

// Phép toán hợp nhất
fma(a, b, c)                            // (a*b + c) với một lần làm tròn
lerp(a, b, t)                            // nội suy tuyến tính
inverse_lerp(a, b, x) -> Float           // vị trí của x trong [a, b]
remap(x, lo1, hi1, lo2, hi2) -> Float    // ánh xạ lại x từ [lo1, hi1] sang [lo2, hi2]
smoothstep(edge0, edge1, x) / smootherstep(edge0, edge1, x)

// Biến thể an toàn — trả về Maybe<T>
sqrt_safe(x) / log_safe(x) / asin_safe(x) / acos_safe(x)
```

### `math.hyperbolic` {#math-hyperbolic}

```verum
sinh / cosh / tanh                     asinh / acosh / atanh
```

Các hàm hypebolic và hypebolic ngược thuần Verum được xây dựng trên
`core.math.elementary` (`exp`, `log`, `sqrt`).

### `math.special` {#math-special}

```verum
gamma(x) / lgamma(x) / digamma(x)
beta(x, y) / lbeta(x, y)
erf(x) / erfc(x) / erfinv(x)
```

Các hàm đặc biệt thuần Verum (xấp xỉ Lanczos / Stirling và khai triển chuỗi)
được xây dựng trên `core.math.elementary`.

---

## Tầng 2 — Đại số tuyến tính {#layer-2-linear-algebra}

### `math.linalg` {#math-linalg}

`Matrix.from_data(data, rows, cols)` nhận một danh sách theo thứ tự hàng
(row-major). Cả hai chiều phải không âm, tích của chúng phải vừa trong `Int`,
và danh sách phải có đúng số phần tử đó. Một danh sách rỗng có thể biểu diễn
một ma trận có không hàng hoặc không cột. `get(row, col)` và
`set(row, col, value)` yêu cầu cả hai tọa độ nằm trong trục tương ứng của
chúng. Một tọa độ vượt ngoài biên sẽ panic.

`transpose()` hoán đổi số hàng và số cột, kể cả khi một trong hai bằng không.
`matmul()` trên một ma trận `m` nhân `k` và một ma trận `k` nhân `n` trả về
một ma trận `m` nhân `n` theo thứ tự hàng. Khi `k` bằng không, mọi phần tử
đầu ra đều là phần tử đơn vị cộng. `matvec()` tuân theo cùng quy tắc cho từng
hàng đầu ra.

`Vector.get(i)` và `Matrix.get(row, col)` trả về phần tử theo giá trị. Cả
hai đều panic khi chỉ số vượt biên. Bộ nhận `@noescape &self` của chúng giới
hạn việc mượn dùng chung đối với bộ chứa trong phạm vi lời gọi. Mọi tham
chiếu được lưu trong phần tử trả về vẫn giữ nguyên thời gian sống ban đầu.

`Vector.get_ref(i)` và `Matrix.get_ref(row, col)` trả về một tham chiếu dùng
chung tới phần tử được lưu trữ. Cả hai đều kiểm tra từng chỉ số, bao gồm cả
cận dưới của nó. Hãy dùng các hàm truy cập này để kiểm tra một phần tử affine
thông qua chủ sở hữu của nó. Đối với phần tử sao chép được, `Vector.get_or(i, default)`
trả về phần tử khi chỉ số nằm trong biên và giá trị được cung cấp trong trường
hợp ngược lại.

`clone()` trên cả hai bộ chứa yêu cầu `T: Clone` và gọi cài đặt nhân bản của
phần tử. `Vector.swap(&mut other)` hoán đổi các danh sách nền của các vectơ
cùng độ dài. `Matrix.swap_rows(i, j)` hoán đổi hai hàng tại chỗ. Cả hai phép
hoán đổi cũng hỗ trợ các phần tử không có cài đặt nhân bản.

`gemv` chấp nhận `Transpose.NoTrans`, `Transpose.Trans` và `Transpose.ConjTrans`.
Đối với ma trận có `m` hàng và `n` cột, phép nhân chuyển vị đọc `m` phần tử
đầu vào và cập nhật `n` phần tử đầu ra. Sai lệch kích thước sẽ panic.

`gemm` tính `C = α op(A) op(B) + β C`. Hai cờ chuyển vị lựa chọn độc lập
ma trận gốc, chuyển vị của nó hoặc chuyển vị liên hợp phức của nó. Các chiều
bên trong phải khớp nhau, và `C` phải có số hàng và số cột kết quả tương ứng.
Với chiều bên trong rỗng, phép toán nhân tỷ lệ `C` với `β`.

`trsm` ghi đè `B` bằng nghiệm của `op(A) X = α B` ở bên trái hoặc
`X op(A) = α B` ở bên phải. Cờ tam giác mô tả ma trận vuông `A` được lưu
trước khi chuyển vị. `DiagonalType.Unit` coi đường chéo của nó toàn là một.

`syrk` cập nhật tam giác được chọn của một đầu ra vuông bằng
`α A Aᵀ + β C` hoặc `α Aᵀ A + β C`. Tam giác đối diện giữ nguyên các phần
tử ban đầu của nó. Tích đối xứng này sử dụng chuyển vị thông thường ngay cả
khi bên gọi truyền `Transpose.ConjTrans`.

```verum
let a = Matrix.from_data([1.0, 2.0, 3.0, 4.0], 2, 2);
let mut c = Matrix.from_data([1.0, 2.0, 77.0, 4.0], 2, 2);
syrk(TriangularType.Upper, Transpose.NoTrans, 1.0, &a, 2.0, &mut c);
assert(c.get(0, 0) == 7.0 && c.get(0, 1) == 15.0);
assert(c.get(1, 0) == 77.0 && c.get(1, 1) == 33.0);
```

`Vector<T>` và `Matrix<T>` có kích thước tại thời điểm chạy. `StaticVector<T, N>`
và `StaticMatrix<T, M, N>` mang các kích thước dương của chúng dưới dạng các
tham số `meta USize`. `StaticMatrix.from_rows` nhận chính xác `M` hàng gồm `N`
phần tử. Gọi `into_rows()` tiêu thụ ma trận và trả về các hàng theo đúng thứ
tự ban đầu.
Trình thông dịch VBC hỗ trợ trích xuất các hàng cố định này. Quá trình biên
dịch gốc của một chương trình trích xuất và lập chỉ mục chúng có thể dừng
trong khi chứng minh vùng lưu trữ của mảng trả về qua các nhánh luồng điều khiển.

```verum
let wide: StaticMatrix<Int, 2, 3> = StaticMatrix.from_rows([[1, 2, 3], [4, 5, 6]]);
let rows = wide.into_rows();
assert(rows[1][0] == 4);
```

```verum
// Cấp 1 (phép toán vectơ)
dot(a, b) -> T                          nrm2(a) -> R           asum(a) -> R
iamax(a) -> Int                          // chỉ số của max |phần tử|
scal(alpha, a)                            axpy(alpha, x, y)      // y := αx + y
copy(src, dst)                            swap(a, b)
rotg(a, b) -> (r, z, c, s)               rot(x, y, c, s)

// Cấp 2 (ma trận-vectơ)
gemv(trans, alpha, A, x, beta, y)        // y := α op(A) x + β y
trsv(uplo, trans, diag, A, x)            // giải hệ tam giác
ger(alpha, x, y, A)                       // A := α x yᵀ + A
syr(alpha, x, A)                           // hạng 1 đối xứng

// Cấp 3 (ma trận-ma trận)
gemm(trans_a, trans_b, alpha, A, B, beta, C)
trsm(side, uplo, trans_a, diag, alpha, A, B)
syrk(uplo, trans, alpha, A, beta, C)

// Phân rã
lu(A) -> LUDecomposition<T>
qr(A) -> QRDecomposition<T>
cholesky(A) -> Maybe<CholeskyDecomposition<T>>
svd(A) -> SVDDecomposition<T>

// Bộ giải
determinant(A) -> T
inverse(A) -> Maybe<Matrix<T>>
solve(A, b) -> Maybe<Vector<T>>           // Ax = b
```

`lu<T, R>(&a)` chọn phần tử trụ theo độ lớn trong mỗi cột. `T` là kiểu phần
tử ma trận và `R` là kiểu số thực trả về bởi chuẩn của nó. Dùng `lu_solve`
với cùng một bộ thừa số vuông cho các vế phải liên tiếp. Một giá trị không
chính xác trên đường chéo của thừa số trên sẽ khiến `lu_solve` panic.
`solve<T, R>` trả về `Maybe.None` cho một ma trận vuông suy biến. `inverse<T, R>`
giải tìm mọi cột của ma trận nghịch đảo chỉ với một phép phân rã LU và cũng
trả về `Maybe.None` cho một ma trận suy biến.

```verum
let a = Matrix.from_data([0.0, 3.0, 2.0, 4.0], 2, 2);
let b = Vector.from_list([-3.0, 4.0]);
let factors = lu<Float, Float>(&a);
let x = lu_solve<Float>(&factors, &b);
assert(x.get(0) == 4.0 && x.get(1) == -1.0);
```

`cholesky(&a)` phân rã một ma trận vuông đối xứng xác định dương bằng tam
giác dưới của nó. Một phần tử trụ không dương trả về `Maybe.None`. Truyền
thừa số tới `cholesky_solve` để giải một hệ khác với cùng ma trận đó.

Đối với một ma trận thực có số hàng tối thiểu bằng số cột, `qr_solve` sử dụng
phép phân rã QR Householder của nó để giải bài toán bình phương tối thiểu. Với
hạng cột đầy đủ, phần dư trực giao với các cột của đầu vào. Nếu một phần tử
đường chéo của thừa số tam giác có độ lớn tối đa bằng epsilon máy, `qr_solve`
gán thành phần nghiệm đó bằng không.

Đối với một ma trận thực hữu hạn có `m` hàng và `n` cột, `svd(&a).into_factors()`
trả về `(u, values, vt)`. Với `k = min(m, n)`, `u` có `k` cột trực chuẩn,
`values` chứa `k` giá trị kỳ dị không âm theo thứ tự giảm dần, và `vt` là
thừa số phải chuyển vị đầy đủ `n` nhân `n`. Nhân `u`, đường chéo của `values`
và `k` hàng đầu tiên của `vt` sẽ tái tạo lại `a`.

```verum
let a = Matrix.from_data([1.0, 2.0, 2.0, 1.0], 2, 2);
let (_, values, _) = svd<Float>(&a).into_factors();
assert((values.get(0) - 3.0).abs() < 1e-12);
assert((values.get(1) - 1.0).abs() < 1e-12);
assert((cond<Float>(&a) - 3.0).abs() < 1e-12);
```

`try_cond(&a)` trả về `Maybe.Some` của tỷ số giữa giá trị kỳ dị lớn nhất và
nhỏ nhất. Một phổ rỗng hoặc giá trị kỳ dị nhỏ nhất bằng không cho kết quả
`Maybe.None`. `cond(&a)` panic trên phổ rỗng. Đối với một ma trận suy biến,
nó chia một cho không trong kiểu vô hướng. `Float` và `Float32` trả về dương
vô cùng. `rank(&a, tol)` đếm các giá trị kỳ dị lớn hơn hẳn dung sai tuyệt đối
không âm. Các cột của `null_space(&a, tol)` tạo thành một cơ sở trực chuẩn
cho không gian hạch phải tương ứng.

Đối với một ma trận vuông đối xứng hữu hạn, `eigh(&a).into_eigenpairs()` trả
về các trị riêng theo thứ tự giảm dần và một ma trận có các cột là các vectơ
riêng tương ứng của chúng. Một đầu vào bất đối xứng sẽ kích hoạt khẳng định
lỗi (assertion). `into_eigenvalues()` tiêu thụ cùng phép phân rã đó và chỉ
trả về các trị riêng của nó dưới dạng `List<T>`.

Đối với một ma trận vuông thực hữu hạn, `schur(&a).into_factors()` trả về
`(t, z)`. Các cột trực giao của `z` thỏa mãn `a z = z t`. Đường chéo của `t`
chứa các khối thực một nhân một và các khối hai nhân hai cho các cặp liên hợp.
`eig(&a).into_parts()` trả về các vectơ song song gồm phần thực và phần ảo theo
thứ tự khối. Mỗi cặp liên hợp liệt kê phần ảo dương trước. Phép lặp Schur sẽ
panic nếu chạm giới hạn số vòng lặp.

```verum
let a = Matrix.from_data([0.0, -2.0, 2.0, 0.0], 2, 2);
let (real, imaginary) = eig<Float>(&a).into_parts();
assert(real.get(0) == 0.0 && real.get(1) == 0.0);
assert(imaginary.get(0) == 2.0 && imaginary.get(1) == -2.0);
```

`power_iteration(&a, max_iter, tol)` bắt đầu với vectơ toàn số một đã chuẩn
hóa. Nó dừng khi chuẩn Euclid của `a v − λ v` tối đa bằng `tol` hoặc cạn
ngân sách lặp. `inverse_iteration(&a, sigma, max_iter, tol)` tái sử dụng phép
phân rã của `a − sigma I`. Các vectơ đơn vị liên tiếp chỉ khác nhau về dấu
biểu diễn cùng một hướng. Một phép giải dịch chuyển suy biến sẽ panic.

---

## Tầng 3 — Giải tích số & ngẫu nhiên {#layer-3-numerical-analysis-random}

### `math.calculus` {#math-calculus}

```verum
// Đạo hàm
diff_forward(f, x, h) -> Float               // O(h)
diff_backward(f, x, h) -> Float              // O(h)
diff_central(f, x, h) -> Float               // O(h²)
diff2_central(f, x, h) -> Float              // đạo hàm cấp hai, O(h²)
diff_central_5pt(f, x, h) -> Float           // stencil 5 điểm, O(h⁴)
optimal_h(x) -> Float                        // cbrt(EPSILON) * max(|x|, 1.0)
derivative(f, x) -> Float                    // sai phân trung tâm với optimal_h
richardson(f, x, h, order: USize) -> Float   // order trong 1..=10
gradient(f, &x, h) -> Vector<Float>
jacobian(f, &x, h) -> Matrix<Float>
hessian(f, &x, h) -> Matrix<Float>

// Tích phân
trapezoid(f, a, b, n: USize) -> Float
simpson(f, a, b, n: USize) -> Float          // yêu cầu n dương chẵn
simpson38(f, a, b, n: USize) -> Float        // yêu cầu n dương chia hết cho 3
romberg(f, a, b, max_iter: USize, tol: Float) -> Float
gauss_legendre(f, a, b, n: USize) -> Float   // 2, 3, hoặc 5 điểm (mặc định 5)
adaptive_simpson(f, a, b, tol: Float, max_depth: USize) -> Float

// Bộ giải phương trình vi phân thường (ODE) — hệ dy/dt = f(t, y)
type ODESystem is fn(Float, &Vector<Float>) -> Vector<Float>;
type ODESolution is List<(Float, Vector<Float>)>;

euler(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
heun(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
midpoint(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk4(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk45(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, tol: Float) -> ODESolution

// Tìm nghiệm
type RootResult is
    | Found(Float)
    | NoConvergence(Float);                  // mang xấp xỉ cuối cùng

bisection(f, a, b, tol, max_iter: USize) -> RootResult
newton_raphson(f, df, x0, tol, max_iter: USize) -> RootResult   // đạo hàm giải tích df tường minh
newton(f, x0, tol, max_iter: USize) -> RootResult               // không cần đạo hàm (sai phân trung tâm)
secant(f, x0, x1, tol, max_iter: USize) -> RootResult
brent(f, a, b, tol, max_iter: USize) -> RootResult

// Tối ưu hóa
type OptimResult is {
    x:          Vector<Float>,
    f_val:      Float,
    converged:  Bool,
    iterations: USize,
};

gradient_descent(f, grad_f, x0, alpha, tol, max_iter: USize) -> OptimResult
gradient_descent_bt(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
newton_optimize(f, grad_f, hess_f, x0, tol, max_iter: USize) -> OptimResult
bfgs(f, grad_f, x0, tol, max_iter: USize) -> OptimResult
```

Lưu ý sự khác biệt giữa `newton` và `newton_raphson`: `newton` không cần đạo
hàm và xấp xỉ `f'(x)` bằng sai phân trung tâm sử dụng `optimal_h(x)`, trong khi
`newton_raphson` nhận một đạo hàm giải tích `df`. Mọi hàm tìm nghiệm đều trả
về `RootResult` (`Found(x)` hoặc `NoConvergence(last)`), và mọi bộ tối ưu hóa
đều trả về `OptimResult` (mang theo điểm cuối `x`, giá trị hàm mục tiêu `f_val`,
cờ hội tụ `converged`, và số bước lặp `iterations`).

### Lấy mẫu ngẫu nhiên (`core.random.deterministic`) {#mathrandom}

Các bộ sinh giả ngẫu nhiên tất định và các phân phối vô hướng/danh sách nằm
trong `core.random.deterministic` (Ring 1.5). Các bộ lấy mẫu trả về hoặc mượn
`core.math.linalg.Vector<Float>` nằm riêng trong `core.math.random_vec`
(Ring 3, trình bày bên dưới).

```verum
type RandomKey is { high: UInt64, low: UInt64 };

// BỘ SINH THÔ — chỉ là một luồng bit, không gì khác.
type XorShift128 is { ... };          type PCG is { ... };
XorShift128.new(seed: UInt64) -> XorShift128
PCG.new(seed: UInt64, stream: UInt64) -> PCG   // hai từ: seed và stream

gen.next_u64() -> UInt64      gen.next_bounded(bound) -> UInt64
gen.next_f64() -> Float       gen.next_f32() -> Float32
gen.next_bool() -> Bool

// LẤY MẪU — `Rng` là một BẢN GHI giữ một khóa, và nó sở hữu
// các phương thức phân phối có trạng thái. Các bộ sinh thô ở trên KHÔNG có những phương thức này.
type Rng is { key: RandomKey };
Rng.new(seed: UInt64) -> Rng            Rng.from_key(key) -> Rng

rng.uniform_01() -> Float                // [0.0, 1.0)
rng.uniform(low, high) -> Float
rng.normal_01() -> Float
rng.normal(mean, std) -> Float
rng.exponential(rate) -> Float
rng.bernoulli(p) -> Bool
rng.uniform_int(bound) -> UInt64
rng.next_key() -> RandomKey
rng.permutation(n) -> List<USize>
rng.shuffle(&mut xs)
```
```verum
mount core.random.deterministic.{Rng};
mount core.collections.{List};

fn main() {
    let mut r = Rng.new(7);
    let a = r.uniform_01();
    let b = r.uniform_01();
    print(f"advances={a != b} in_range={a >= 0.0 && a < 1.0}");

    let mut xs: List<Int> = List.from([1, 2, 3, 4, 5, 6, 7, 8]);
    r.shuffle(&mut xs);
    let mut sum = 0;
    for i in 0..8 { sum = sum + xs[i]; }
    print(f"shuffle len={xs.len()} sum={sum}");
}
```

```text
advances=true in_range=true
shuffle len=8 sum=36
```

:::note{title="Các bộ lấy mẫu vô hướng và danh sách nhận khóa trong core.random.deterministic"}
`Rng` là một lớp bọc có trạng thái quanh `RandomKey` (`{ high: UInt64, low: UInt64 }`),
trong khi các bộ sinh thô như `XorShift128` và `PCG` là các kiểu riêng biệt.
Các hàm tự do không trạng thái nhận khóa trong `core.random.deterministic`
bao gồm `uniform_01`, `uniform`, `uniform_int`, `uniform_int_range`,
`normal_01`, `normal`, `truncated_normal`, `exponential`, `bernoulli`,
`bernoulli_vec` (trả về `List<Bool>`), `geometric`, `poisson`,
`gamma_sample`, `beta_sample`, `chi_squared`, `student_t`, `cauchy`,
`permutation`, `shuffle_vec`, `choice`, `choice_with_replacement`, và
`choice_without_replacement`.

Các bộ lấy mẫu `Vector<Float>` — bao gồm `categorical`, `categorical_logits`,
`multinomial`, và các hàm sinh vectơ `*_vec` — nằm trong
`core.math.random_vec`, không nằm trong `core.random.deterministic`.
:::

### Bộ lấy mẫu vectơ (`core.math.random_vec`, Ring 3) {#vector-samplers-core-math-randomvec-ring-3}

`core.math.random_vec` bắc cầu giữa `core.random.deterministic.RandomKey`
(Ring 1.5) và `core.math.linalg.Vector<Float>` (Ring 2), vì vậy nó được đặt
trong **Ring 3 (`runtime`)** để bảo toàn thứ tự phụ thuộc ring hướng xuống
nghiêm ngặt. Mọi hàm đều tách `RandomKey` được cung cấp thành các khóa con
độc lập cho từng phần tử thông qua `key.split_n(...)`.

| Hàm | Chữ ký | Ngữ nghĩa |
| --- | --- | --- |
| `uniform_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Lấy mẫu `n` giá trị độc lập trong `[0.0, 1.0)` |
| `uniform_range_vec` | `fn(key: RandomKey, n: USize, low: Float, high: Float) -> Vector<Float>` | Lấy mẫu `n` giá trị độc lập trong `[low, high)` |
| `normal_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | Lấy mẫu `n` giá trị chuẩn tắc `N(0, 1)` |
| `normal_vec_params` | `fn(key: RandomKey, n: USize, mean: Float, std: Float) -> Vector<Float>` | Lấy mẫu `n` giá trị chuẩn `N(mean, std²)` |
| `exponential_vec` | `fn(key: RandomKey, n: USize, rate: Float) -> Vector<Float>` | Lấy mẫu `n` giá trị phân phối mũ với tham số `rate` |
| `categorical` | `fn(key: RandomKey, probs: &Vector<Float>) -> USize` | Lấy mẫu một chỉ số hạng mục trong `0..probs.len()` từ các xác suất đã chuẩn hóa |
| `categorical_logits` | `fn(key: RandomKey, logits: &Vector<Float>) -> USize` | Lấy mẫu Gumbel-max ổn định số học từ các log-xác suất chưa chuẩn hóa |
| `multinomial` | `fn(key: RandomKey, probs: &Vector<Float>, n: USize) -> Vector<Float>` | Rút `n` mẫu hạng mục độc lập và trả về số đếm theo từng hạng mục |

---

## Tầng 4 — Hệ thống tensor {#layer-4-tensor-system}

Một `DynTensor<T>` có kiểu phần tử và hình dạng được xác định tại thời điểm
chạy. `Tensor<T>` và `RuntimeShapedTensor<T>` là các bí danh cho cùng kiểu đó.
Một `DynTensor<USize>` có thể mang các chỉ số, và một `DynTensor<Bool>` có
thể mang các vị từ tạo ra từ phép so sánh từng phần tử. Truyền mặt nạ đó
tới `where_tensor(&mask, &x, &y)` để chọn phần tử từ `x` tại mỗi vị trí đúng
và từ `y` tại mỗi vị trí sai. Cả ba tensor phải có cùng hình dạng và thiết
bị. Kết quả giữ nguyên hình dạng và kiểu phần tử của `x`. Trên CPU,
`ge(&scores, &zero)` bao gồm cả các điểm số bằng không. Với các điểm số
`[-1, 3, 0, -2]`, mặt nạ chọn giá trị thứ hai và thứ ba từ `x` và giá trị
thứ nhất và thứ tư từ `y`. Mỗi toán hạng sử dụng bước nhảy (stride) riêng
của nó.

Các truy vấn hình dạng dùng chung một giao diện cho mọi kiểu phần tử.
`rank()` và `ndim()` cho biết số trục. `dim(axis)` đọc độ dài của một trục
và yêu cầu `axis < rank()`. Các hàm số học khai báo yêu cầu riêng của chúng.
Ví dụ, `tensor_sqrt` yêu cầu phần tử thỏa `RealField`.

```verum
mount core.math.tensor.{DynTensor, Tensor, RuntimeShapedTensor, tensor_sqrt};
mount core.math.algebra.RealField;

fn index_rank(indices: &DynTensor<USize>) -> USize { indices.rank() }
fn mask_rank(mask: &Tensor<Bool>) -> USize { mask.ndim() }
fn first_dimension<T>(values: &RuntimeShapedTensor<T>) -> USize { values.dim(0) }
fn numeric_root<T: RealField>(values: &DynTensor<T>) -> DynTensor<T> { tensor_sqrt(values) }
```

Trình biên dịch chấp nhận một truy vấn hạng trên một tensor chỉ số. Áp dụng
`tensor_sqrt` cho tensor đó sẽ gây ra lỗi ràng buộc tại điểm gọi.
Sự phân biệt tương tự cũng áp dụng cho các hàm tổng quát theo kiểu phần tử.

`core.math.tensor.Device.from_device_id(id)` chuyển đổi một định danh trong
sổ đăng ký thành `Maybe<Device>`. Định danh CPU cho `Maybe.Some(Device.CPU)`.
Một GPU có chỉ số vẫn giữ nguyên chỉ số của nó. Một định danh TPU cho
`Maybe.None`. `Device.current()` đọc vị trí đặt này từ `ComputeDevice` được
cung cấp. Hai vị trí CPU so sánh bằng nhau. Hai vị trí GPU so sánh bằng nhau
khi chỉ số thiết bị của chúng khớp nhau. Một vị trí CPU và một vị trí GPU
so sánh khác nhau. `core.math.simple.device()` đọc vị trí mặc định của sổ
đăng ký. Cả hai đều báo lỗi vị trí không được hỗ trợ nếu định danh được
chọn không thể biểu diễn.

Các hàm khởi tạo của `core.math.simple` gồm `zeros`, `ones`, `full`, `arange`,
`linspace`, `eye` và `tensor` yêu cầu `ComputeDevice` của bên gọi.
`layer_norm(shape)` dùng cùng ngữ cảnh đó để tạo các tensor tỷ lệ (scale) và
độ lệch (bias). `rms_norm(width)` dùng nó để tạo tensor tỷ lệ.
Các hàm lấy mẫu `rand` và `randn`, cùng với các hàm khởi tạo tầng
`linear` và `linear_no_bias`, yêu cầu cả `Random` và `ComputeDevice`.
Bên gọi có thể khai báo các ngữ cảnh này trong chữ ký của mình hoặc cung cấp
chúng trước lời gọi. Ví dụ, các khai báo sau vượt qua kiểm tra kiểu.

```verum
mount core.context.random.Random;
mount core.math.gpu.ComputeDevice;
mount core.math.simple.{SimpleTensor, full, randn};

fn constant(shape: &[USize]) -> SimpleTensor using [ComputeDevice] { full(shape, 4.5) }
fn normal(shape: &[USize]) -> SimpleTensor using [Random, ComputeDevice] { randn(shape) }
```

`core.math.simple.reshape` chấp nhận các độ dài trục có dấu. Một giá trị `-1`
yêu cầu độ dài duy nhất bảo toàn số phần tử đầu vào. Với 24 phần tử,
`[2, -1, 3]` phân giải thành `[2, 4, 3]`. Một hình dạng rỗng mô tả một đại
lượng vô hướng. Với một tensor rỗng, `[3, -1]` phân giải thành `[3, 0]`,
trong khi `[0, -1]` để trục được suy diễn ở trạng thái mơ hồ. Phép tính
hình dạng từ chối nhiều trục suy diễn, các độ dài âm khác, tích vượt quá
`USize` và sự thay đổi số lượng phần tử.

Các tensor được điền giá trị sử dụng vùng lưu trữ CPU do `ComputeDevice` của
bên gọi lựa chọn. `full<Float>` lưu các giá trị 64 bit và `full<Float32>` lưu
các giá trị 32 bit. `zeros_like`, `ones_like` và `full_like` cấp phát trên
thiết bị của tensor đầu vào với hình dạng của nó. Một hình dạng rỗng chứa
một đại lượng vô hướng. Một trục có độ dài bằng không làm cho tensor rỗng và
bảo toàn độ dài các trục khác. Vùng lưu trữ CPU hỗ trợ tối đa tám trục. Yêu
cầu điền giá trị trên GPU sẽ thất bại trước khi cấp phát.

```verum
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.{DynTensor, full};

fn make_sheet() -> DynTensor<Float> using [ComputeDevice] {
    let mut t = full<Float>(&[2, 3], 7.25);
    t.set(&[1, 2], -3.5);
    t
}
```

Với một nhà cung cấp CPU, `make_sheet().get(&[1, 2])` đọc được `-3.5` và năm
tọa độ còn lại giữ nguyên `7.25`. Các hàm tạo CPU `eye`, `arange` và
`linspace` phơi bày hình dạng và kiểu phần tử của vùng lưu trữ đã tính.
Ví dụ, `eye(2)` có hình dạng `[2, 2]`, với các số một trên đường chéo.

`core.math.tensor.mm` nhân hai tensor hạng hai. Ví dụ,
`[[1, -2, 3], [4, 0, -1]]` nhân với `[[2, 1], [-1, 3], [0, 2]]`
cho `[[4, 1], [8, 2]]`. `bmm` ghép cặp các ma trận trong hai tensor hạng ba
có kích thước lô bằng nhau. `matmul` phát tán (broadcast) các chiều lô dẫn
đầu và rút gọn trục cuối của toán hạng trái với trục hàng ma trận của toán
hạng phải. Các trục lô đơn vị có thể mở rộng độc lập. Hai vectơ tạo ra tích
vô hướng. Một vectơ ghép với một ma trận tạo ra một vectơ. Một phép rút gọn
rỗng tạo ra các số không. Các chiều rút gọn hoặc chiều lô không tương thích
sẽ báo lỗi.

`TensorView<T>.as_strided(tensor_handle(&source), shape, strides, offset)` đếm
các phần tử theo thứ tự logic của `source`. Độ dịch (offset) chọn phần tử đầu
tiên. Hình dạng `[2, 2]`, bước nhảy `[3, -1]` và độ dịch `2` chọn các chỉ số
`[[2, 1], [5, 4]]`. Khung nhìn (view) giữ lại tensor nền. Gọi `to_tensor()`
để vật chất hóa các giá trị đã chọn.

`core.math.advanced.tensor_with_buffer` mượn một lát cắt có thể ghi mà không
sao chép các phần tử của nó. Với hình dạng `[2, 2]` và bước nhảy `[3, 1]`,
hai hàng chiếm các vị trí `0, 1` và `3, 4`. Phần tử tại vị trí `2` vẫn không
bị chạm tới. Giữ khung nhìn do `write` trả về cho lần truy cập tiếp theo.
Để đảo ngược thứ tự hàng, dùng `HostTensorView<Float>.at_offset` với bước nhảy
`[-3, 1]` và gốc `3`. Các trục có thể ghi phải có các khoảng (span) rời nhau.

`core.math.internal.tensor_debug_info` chụp một ảnh chụp nhanh của một `DynTensor`.
Trường `id` của nó định danh kết quả trong phạm vi runtime. `storage_size` đếm
số byte tải trọng đã cấp phát, có thể khác với tích giữa số phần tử logic và
kích thước của kiểu phần tử.

Đối với hai ma trận CPU, hãy đặt `PrecisionMode` thành `MatrixFloat32` cho
các phần tử `Float32` hoặc `MatrixFloat64` cho `Float`. Cả hai chế độ đều
làm tròn về giá trị gần nhất, hòa về số chẵn, và bảo toàn các giá trị dưới
chuẩn. `core.math.advanced.matmul_precise` sử dụng các ô (tile) kích thước 32
dọc theo mỗi trục. `matmul_tiled` nhận ba kích thước ô dương và yêu cầu một
`ComputeDevice` CPU. Cả hai đều từ chối các kiểu phần tử không khớp cũng như
các chế độ `Float16`, `BFloat16` và `TensorFloat32`.

Trong `core.math.advanced`, `CpuStream.new(DeviceId.cpu(), initial, tasks)` nhận
quyền sở hữu một lô các giá trị `CpuTask`. `record_event(&work, 2)` đánh dấu
điểm sau hai tác vụ mà không chạy chúng. Giữ luồng do `wait_event(work, &event)`
trả về. Lời gọi này chạy các tác vụ đến điểm đó mà không lặp lại các tác vụ
đã hoàn thành. `stream_synchronize` chạy phần còn lại và trả về luồng.
`with_stream` chạy các tác vụ còn lại và truyền trạng thái cuối cùng cho một
hàm gọi lại (callback). Luồng từ chối các sự kiện từ lô khác và không thể gửi
việc tới GPU.

Để đăng ký một hạt nhân (kernel) CPU trong `core.math.advanced`, hãy giữ
`KernelRegistry<T>` mới mà `register_kernel` trả về khi thành công. Sổ đăng
ký ban đầu không thay đổi. `core.math.internal.invoke_kernel_direct(&registry, &name, inputs)`
tra cứu chính xác tên đó và mượn các tensor đầu vào. Nó chấp nhận các tensor
CPU kiểu `Float` hoặc `Float32` và kiểm tra hỗ trợ SIMD của đích cũng như
số lượng đầu vào trước khi chạy bất kỳ hàm gọi lại nào. Hàm gọi lại hình dạng
chạy trước. Nếu hạt nhân trả về hạng hoặc độ dài trục khác, lời gọi trả về
`KernelError.ShapeMismatch`.

Đối với một tensor chỉ số `indices: DynTensor<USize>`, `indices.cast<Float32>()`
bảo toàn hình dạng và làm tròn trực tiếp từng số nguyên sang binary32. Ví dụ,
`16777217` trở thành `16777216`. Hãy giữ lại tensor chỉ số ban đầu cho các
lần tra cứu chính xác.

### Phép thu gọn và phân loại {#reductions-and-classification}

Trong VBC, `core.math.simple.sum`, `mean`, `min` và `max` thu gọn toàn bộ
tensor thành một đại lượng vô hướng. `sum_dim` và `mean_dim` loại bỏ trục
được chọn và giữ nguyên thứ tự các trục còn lại. Trục âm được đếm từ cuối
lên. Đối với một tensor chứa các số nguyên từ 0 đến 23 theo hình dạng
`[2, 3, 4]`, tổng theo trục 1 có hình dạng `[2, 4]` và phần tử tại `[1, 2]`
là 54. `core.math.tensor.sum_keepdim` bảo toàn trục đó với độ dài một. Một
trục nằm ngoài hạng của tensor sẽ báo lỗi. Trên backend gốc macOS, phép thu
gọn theo trục trên hình dạng `[2, 3]` có thể tạo ra tensor một phần tử trong
khi cần tổng ba cột.

Trong VBC, `core.math.tensor.softmax` và `log_softmax` chuẩn hóa từng làn
dọc theo trục đã chọn. Các hàng độc lập nhau khi trục là `-1`. Với các logit
`[[1000, 1001], [1000, 999]]`, hàng đầu tiên có xác suất
`[0.26894142, 0.73105858]`. Dọc theo trục `0`, cột đầu tiên có xác suất
`[0.5, 0.5]`. Cả hai hàm đều bảo toàn hình dạng và kiểu phần tử của tensor.
Hàm softmax gốc (native) chuẩn hóa tất cả phần tử cùng nhau thay vì theo từng
trục.

`core.math.tensor.one_hot<Float32>(labels, 3)` biến một `DynTensor<USize>`
chứa `[2, 0, 1]` thành ba hàng `[0, 0, 1]`, `[1, 0, 0]` và `[0, 1, 0]` trong
VBC. `one_hot<Float>` tạo các phần tử độ chính xác kép. Nhãn phải tạo thành
một tensor hạng một, số lớp phải dương, và mỗi nhãn phải nhỏ hơn số lớp đó.
Một vectơ nhãn rỗng cho hình dạng `[0, classes]`. Phép toán one-hot gốc sẽ
báo lỗi.

`core.math.tensor.accuracy` đếm số phần tử bằng nhau trong các tensor cùng
hình dạng. `top_k_accuracy` nhận các điểm số có hình dạng `[rows, classes]`
và một chỉ số lớp cho mỗi hàng, có thể lấy từ `argmax_axis`. Khi điểm số
bằng nhau, chỉ số lớp nhỏ hơn được xếp trước. Chỉ số lớp phải nằm trong phạm
vi, và `k` phải nằm từ một đến số lượng lớp. Đối với điểm số và nhãn có dấu,
`true_positives`, `false_positives` và `false_negatives` coi các giá trị lớn
hơn không là lớp dương.

Trong VBC với nhà cung cấp tính toán CPU, `bernoulli<Float>(shape, p)` lấy
một mẫu phân phối đều từ nhà cung cấp `Random` đang hoạt động cho mỗi phần
tử. Một mẫu nhỏ hơn `p` cho `1.0`, và một mẫu lớn hơn hoặc bằng `p` cho
`0.0`. Khoảng giá trị hợp lệ của `p` là từ 0 đến 1 (bao gồm cả hai đầu mút).
Với các logit có hình dạng `[rows, classes]`, `categorical_sample<Float>(&logits)`
lấy mẫu một lần cho mỗi logit và trả về một chỉ số lớp nguyên cho mỗi hàng.



---

## Tầng 5 — GPU {#layer-5-gpu}

`get_registry()` phát hiện các thiết bị ở lần gọi đầu tiên và trả về một ảnh
chụp nhanh dùng chung. CPU chiếm chỉ số không. `get_registry().get_device(DeviceId.cpu())`
trả về thông tin bộ xử lý của nó, và `select_device(DeviceSelector.ByIndex(i))`
trả về `None` cho chỉ số vượt quá sổ đăng ký. Trong trình thông dịch mặc định,
các phép cấp phát và sao chép trên `DeviceId.cpu()` sử dụng bộ nhớ máy chủ
(host memory). Việc liệt kê GPU vật lý qua sổ đăng ký này chưa khả dụng đối
với Metal, CUDA, ROCm và Vulkan.

| Phép toán | Kết quả |
|---|---|
| `get_registry().device_count()` | Số lượng thiết bị đã đăng ký, bao gồm CPU |
| `GPUBuffer.allocate(count, device)` | Vùng lưu trữ sở hữu cho `count` phần tử của kiểu bộ đệm đã khai báo |
| `to_device(&values[..], device)` | Bộ đệm sở hữu chứa các phần tử của lát cắt máy chủ |
| `to_host(&buffer)` | Một `List<T>` mới theo thứ tự phần tử ban đầu |
| `buffer.free()` | Tiêu thụ bộ đệm và giải phóng vùng cấp phát của nó |
| `parallel_devices(&ids[..], &data[..], f)` | Áp dụng `f(device, &element)` theo thứ tự thiết bị và trả về kết quả trong một danh sách |

Các phép truyền dữ liệu chấp nhận số nguyên kích thước máy, số nguyên 8, 16,
32 và 64 bit, `Float32` và `Float`. Chúng kiểm tra kiểu phần tử và số byte
trước khi sao chép. Một lát cắt số rỗng cho bộ đệm rỗng và đọc lại thành
danh sách rỗng. Ánh xạ thiết bị yêu cầu ít nhất một phần tử đầu vào cho mỗi
thiết bị được yêu cầu.

```verum
let words: [UInt16; 3] = [17767, 256, 65531];
let buffer: GPUBuffer<UInt16> = to_device(&words[..], DeviceId.cpu());
let result = to_host(&buffer);
assert_eq(result[1], words[1]);
```

`unsafe { ptr.add(n) }` dịch chuyển một `DevicePtr<T>` tiến lên `n` phần tử.
Con trỏ gốc giữ nguyên địa chỉ của nó. Dịch tiến ba phần tử sẽ di chuyển
ba byte đối với `UInt8` và sáu byte đối với `UInt16`. Độ dịch byte phải
vừa trong `ISize`. Kết quả phải nằm trong cùng vùng cấp phát hoặc trỏ tới
vị trí ngay sau phần tử cuối cùng của nó. Chỉ con trỏ nằm trong biên mới
có thể được giải tham chiếu.

`MemorySpace` mô tả vị trí đặt, và `PinnedBuffer<T>` định danh một vùng nhớ
máy chủ được ghim (pinned host range). API hạt nhân khai báo
`launch(config, kernel, args)` và `device_synchronize()`. Các kiểu luồng, sự
kiện và đồ thị của nó là `GpuStream`, `GpuEvent` và `CudaGraph`.

Xem [`simd.gpu`](/vi/docs/stdlib/simd#gpu-simd-gpu) và
[`intrinsics → gpu`](/vi/docs/stdlib/intrinsics#gpu) để biết các hàm nội tại
phía thiết bị.

---

## Tầng 6 — Đạo hàm tự động {#layer-6-automatic-differentiation}

```verum
type DiffMode is ReverseMode | ForwardMode | MixedMode { threshold: Float };

DiffMode.auto(input_dim, output_dim) -> DiffMode
// Chọn ForwardMode khi output_dim > input_dim, ngược lại chọn ReverseMode.

type Differentiable is protocol {
    type Tangent;     type Cotangent;
    fn zero_tangent(&self) -> Self.Tangent;
    fn add_tangent(a: Self.Tangent, b: Self.Tangent) -> Self.Tangent;
    fn scale_tangent(t: Self.Tangent, s: Float) -> Self.Tangent;
}

// Gradient
grad(f) -> fn(input) -> Cotangent
value_and_grad(f) -> fn(input) -> (output, gradient)
grad_argnums(f, positions) -> fn(input) -> List<Cotangent>

// Tích vectơ-Jacobian
vjp(f, x) -> VJPResult<In, Out>
jvp(f, x, direction) -> JVPResult<Out>

// Bậc cao
jacobian(f, &x) -> Matrix<Float>
hessian(f) -> fn(&Vector<Float>) -> Matrix<Float>
hvp(f, &x, &v) -> Vector<Float>             // Tích Hessian-vectơ
gnvp(f, &x, &v) -> Vector<Float>            // Tích Gauss–Newton

// Điều khiển
stop_gradient(x) -> T
custom_vjp(primal, vjp_fn)
GradientScope.no_grad()
GradientScope.enable_grad()
GradientScope.inference_mode()

// Bộ nhớ
core.math.autodiff.checkpoint(f, x)         // đánh dấu băng gradient đang hoạt động
recompute(values)
```

`ComputeGraph.new()` tạo một đồ thị rỗng. Phương thức `record_op` ghi nhận
các phụ thuộc theo thứ tự toán hạng. Đầu vào bên ngoài không đóng góp cạnh
nào. Dùng một giá trị đã tính hai lần sẽ thêm hai cạnh. Tái sử dụng một ID
đầu ra hoặc dùng một đầu vào làm đầu ra sẽ trả về lỗi mà không làm thay đổi
đồ thị. Việc ghi nhận đơn thuần không tính toán gradient.

`core.math.autodiff.TensorTape` ghi nhận các phép toán CPU một cách tường
minh. Gọi `watch(&w)` trên từng lá. Dùng `apply` cho `Add`, `Sub`, `Mul`,
`Div`, `Neg` và `Sum` toàn phần. Đối với phép toán tùy chỉnh, gọi
`register_vjp` và `apply_custom` trên cùng băng (tape) đó. `backward(&loss)`
yêu cầu một giá trị mất mát đã ghi nhận có một phần tử. `get_grad(&w)` chỉ
trả về gradient cho những lá đã đóng góp vào mất mát.

Để tính trung bình gradient qua hai bước, dùng `accumulated_backward(&first, 2, false)`,
gọi lại `watch` trên cùng các trọng số đó, ghi nhận đồ thị thứ hai và gọi
`accumulated_backward(&second, 2, true)`. Chỉ bước cuối cùng mới cung cấp
giá trị trung bình cục bộ. Với `w = 3` và các mất mát `w²` và `4w`, gradient
là `(6 + 4) / 2 = 5`. Hãy khởi tạo một băng mới cho lô tiếp theo.

### Phạm vi ghi nhận {#recording-scopes}

`GradientScope.no_grad()` tạm ngừng ghi nhận trên băng hiện tại.
`GradientScope.enable_grad()` có thể khôi phục việc ghi nhận bên trong một
phạm vi `no_grad`. `GradientScope.inference_mode()` giữ việc ghi nhận bị
tạm ngừng xuyên suốt các lời gọi lồng nhau tới `enable_grad`. Việc hủy bỏ
(drop) bộ bảo vệ sẽ khôi phục chế độ bao bọc bên ngoài. Một ngoại lệ được
kiểm tra sẽ khôi phục chế độ đang hoạt động khi đi vào biểu thức `try` của
khối phục hồi.

Việc ghi nhận bám theo phép tính đang hoạt động và không yêu cầu nhà cung
cấp `AutodiffContext`. `with_no_grad(f)` và `with_inference(f)` giữ bộ bảo
vệ tương ứng trong khi `f` chạy. Bắt đầu tính đạo hàm khi việc ghi nhận
đang bị tạm ngừng sẽ báo lỗi. Một phép tính vô hướng thực hiện trong lúc
tạm ngừng ghi nhận vẫn đóng góp giá trị của nó vào kết quả và đóng góp
không vào đạo hàm của nó.

### Vị trí điểm kiểm tra {#checkpoint-positions}

`core.math.autodiff.compute_checkpoint_schedule(layer_count, budget)` trả về
các vị trí tầng theo thứ tự tăng dần. Một chuỗi rỗng không có vị trí nào. Đối
với một chuỗi khác rỗng, vị trí không đại diện cho đầu vào ban đầu. Ngân
sách giới hạn số lượng vị trí bổ sung mà lịch trình giữ lại. Chín tầng với
một khe bổ sung cho `[0, 5]`. Với tám khe, giãn cách căn bậc hai cho
`[0, 3, 6]`.

### Điểm kiểm tra tensor {#tensor-checkpoints}

Trong trình thông dịch mã byte, `core.math.advanced.checkpoint(segment, inputs)`
chạy một phân đoạn tensor một lần. `GradientCheckpoint` của nó sở hữu phân
đoạn và các tensor đầu vào của nó. Gọi `value()` để lấy kết quả lượt tiến
và `pullback(seed)` để lấy danh sách các gradient đầu vào theo đúng thứ tự
đầu vào. Mỗi lần `pullback` tính lại phân đoạn đó. Hãy cài đặt
`CheckpointSegment.forward` sao cho việc phát lại tạo ra cùng kết quả từ
các đầu vào đã lưu. `pullback` của nó nhận các đầu vào đó, đầu ra đã tính
lại và gradient đi vào. Hãy cung cấp tích vectơ–Jacobian cho phép toán của
bạn. Hạt giống (seed) phải khớp với hình dạng và thiết bị của đầu ra, và mỗi
gradient trả về phải khớp với đầu vào tương ứng.

Đối với bình phương của 3, một hạt giống −2 cho gradient −12.

```verum
module checkpoint_doc_example;
mount core.math.advanced.{CheckpointSegment, checkpoint};
mount core.math.gpu.{ComputeDevice, CPUDevice};
mount core.math.tensor.{DynTensor, full, mul, mul_scalar};

type Square is ();

implement CheckpointSegment<Float> for Square {
    fn forward(&self, inputs: &[DynTensor<Float>]) -> DynTensor<Float> {
        mul(&inputs[0], &inputs[0])
    }

    fn pullback(&self, inputs: &[DynTensor<Float>], output: &DynTensor<Float>,
                seed: &DynTensor<Float>) -> List<DynTensor<Float>> {
        List.of(mul(&mul_scalar(&inputs[0], 2.0), seed))
    }
}

fn square_and_pullback(x: Float, seed: Float) -> (Float, Float) {
    provide ComputeDevice = CPUDevice;
    let square: Square = Square;
    let inputs: List<DynTensor<Float>> = List.of(full<Float>(&[1], x));
    let tape = checkpoint(square, inputs);
    let grads = tape.pullback(full<Float>(&[1], seed));
    (tape.value().item(), grads[0].item())
}
```

Đối với một chuỗi các phân đoạn một ngôi, `optimal_checkpoint(layers, input)`
giữ lại đầu vào tại mỗi ranh giới khối. Mỗi khối chứa tối đa
`ceil(sqrt(layers.len()))` tầng. Lượt lùi đi qua các khối theo thứ tự ngược
lại, tính lại đầu ra của từng khối và áp dụng các `pullback` phân đoạn từ
cuối về đầu. Một chuỗi rỗng trả về đầu vào và truyền thẳng hạt giống qua.
Hàm được định danh tách biệt `core.math.autodiff.checkpoint` đánh dấu băng
gradient đang hoạt động trong trình thông dịch. Hãy dùng API tensor ở trên
khi lượt lùi cần phát lại một phân đoạn được cung cấp.

### Co giãn hàm mất mát độ chính xác hỗn hợp {#mixed-precision-loss-scaling}

`core.math.advanced.MixedPrecisionContext.with_scale(s)` nhận một `Float`
dương, hữu hạn. `scale_loss` áp dụng hệ số co giãn đó trước khi làm tròn kết
quả về độ chính xác lưu trữ của tensor. Ví dụ, với hệ số co giãn 4, một
gradient Float32 được lưu là −10 sẽ hoàn giãn về −2.5. `unscale_and_check(&mut grads)`
cập nhật mọi tensor trong danh sách, kể cả các khung nhìn có bước nhảy. Nó
trả về `false` khi bất kỳ kết quả nào là vô cùng hoặc NaN. Bước đó chia đôi
hệ số co giãn và đặt lại bộ đếm tăng trưởng. Sau 2.000 bước hữu hạn liên
tiếp, hệ số co giãn tăng gấp đôi. Một lần cập nhật sẽ giữ nguyên hệ số cũ
nếu giá trị mới bị tràn dưới về không hoặc tràn trên về vô cùng.

### Ma trận Hessian của hàm vô hướng {#hessians-of-scalar-functions}

`hessian(f)(&point)` định giá hàm gọi lại một lần và trả về một ma trận
vuông `Matrix<Float>` theo thứ tự hàng. Mỗi tọa độ đầu vào có đạo hàm riêng
của nó, kể cả các tọa độ có giá trị bằng nhau. Một điểm rỗng cho ma trận
không nhân không. Hàm gọi lại nhận một `Vector<Float>` dùng chung và trả về
một `Float` hữu hạn. Dùng `point.get_or(i, 0.0)` để đọc một tọa độ.

`hvp(f, &point, &direction)` tính tích Hessian với một vectơ hướng trong
một lượt theo hướng. Nó nhận một thành phần hướng hữu hạn cho mỗi tọa độ đầu
vào. Với `f(x, y) = x³ + 2xy + xy²` tại `(-2, 3)`, các hàng của Hessian là
`[-12, 8]` và `[8, -4]`. Hướng `(2, -3)` cho kết quả `(-48, 28)`.

Cả hai phép toán đều lấy vi phân các lệnh vô hướng mà hàm gọi lại đi tới.
Chúng từ chối tọa độ đầu vào không hữu hạn và báo lỗi nếu hàm gọi lại lưu
một tọa độ đang lấy vi phân vào trường của bản ghi.

### Đạo hàm chế độ tiến vô hướng {#scalar-forward-mode-derivatives}

`jvp(f, x, direction)` trả về một `JVPResult`. Gọi `primal()` để mượn giá
trị của `f(x)` và `tangent()` để mượn đạo hàm theo hướng. Hàm gọi lại chạy
một lần. Với bình phương của 3, hướng −2 cho giá trị gốc (primal) là 9 và
tiếp tuyến là −12. Hướng bằng không cho tiếp tuyến bằng không. Đối với hàm
luôn trả về 3, tiếp tuyến bằng không ngay cả khi đầu vào của nó cũng bằng 3.

Trình thông dịch và backend gốc macOS hỗ trợ các đa thức `Float` này, bao
gồm cả hàm gọi lại bắt giữ một hệ số độc lập. Việc ghi nhận gradient lồng
nhau sẽ báo lỗi lấy vi phân bậc cao. Truyền một bản ghi có cài đặt
`Differentiable` riêng của nó sẽ báo lỗi vật mang không được hỗ trợ trong
quá trình lấy vi phân tiến vô hướng.

### Gradient vô hướng trong trình thông dịch {#scalar-gradients-in-the-interpreter}

`grad(f)` trả về một hàm đạo hàm. `value_and_grad(f)` trả về một hàm định
giá giá trị gốc một lần và trả về cả giá trị lẫn đạo hàm của nó. Kiểu đầu
vào cho các hàm đồng bộ này cài đặt `Differentiable` và `Copy`. Một bằng
chứng `Copy` bảo đảm rằng việc thu hồi đầu vào không thể chạy hàm hủy của
người dùng. Các giao diện tổng quát `vjp` và `jvp` nhận một đầu vào
`Differentiable`. Băng vô hướng của chúng thực thi số học `Float` trong
trình thông dịch.

Với `f(x) = (x − 2)⁴ + x`, `value_and_grad(f)(4.0)` cho `(20.0, 33.0)`,
và `value_and_grad(f)(-1.0)` cho `(80.0, -107.0)`.

`grad_argnums(f, positions)` nhận một hàm gọi lại có một đối số vị trí.
Chọn `[0]` trả về danh sách chứa đối tiếp tuyến (cotangent) của đối số đó.
Chọn `[]` định giá hàm gọi lại một lần và trả về một danh sách rỗng. Một vị
trí lặp lại hoặc chỉ số nằm ngoài danh sách tham số của hàm gọi lại sẽ báo
lỗi khi phép biến đổi được khởi tạo.

`jacobian` và `gnvp` nhận một hàm gọi lại có kiểu `fn(&Vector<Float>) ->
Vector<Float>`. Đầu vào và đạo hàm của chúng là các vectơ. Việc thực thi
các tích này trên các vectơ khác rỗng đòi hỏi ghi nhận tập hợp (aggregate
recording), điều mà băng trình thông dịch vô hướng chưa hỗ trợ.

`vjp(f, x)` định giá `f` một lần. Kết quả giữ lại giá trị gốc và các phép
toán đã ghi nhận. Gọi `primal()` để mượn giá trị đó và `pullback(seed)` để
nhân đạo hàm với một hạt giống đối tiếp tuyến. Mỗi lần `pullback` bắt đầu
với hạt giống được cung cấp, vì vậy bạn có thể tái sử dụng một kết quả sau
khi lấy vi phân một đầu vào khác.

Với `f(x) = x³ − 4x + 1`, giá trị gốc tại 2 là 1 và đạo hàm là 8. Hạt giống
−0.5 cho −4. Tại −1 giá trị gốc là 4 và đạo hàm là −1. Hạt giống 3 khi đó
cho −3. Trình thông dịch giữ lại băng vô hướng đã ghi nhận sau khi kết quả
ra khỏi phạm vi, nên việc ghi nhận lặp đi lặp lại có thể làm tăng bộ nhớ.

Trong trình thông dịch, mỗi lần ghi nhận vô hướng có thể giữ tối đa 65.536
nút tensor. Đầu vào, các kết quả trung gian và mọi toán hạng được ghi nhận
riêng đều tính vào giới hạn này. Nếu băng không thể lưu thêm phép toán nào
nữa, trình thông dịch từ chối đạo hàm đó. Một lần ghi nhận mới bắt đầu với
sức chứa riêng của nó.

Trong quá trình ghi nhận gradient `Float` vô hướng, một phương thức nguồn
số học được chọn sẽ đóng góp phần số học do thân của nó thực thi. Đối tượng
nhận và các đối số tường minh giữ nguyên các liên kết gradient của chúng qua
lời gọi, cũng như đại lượng vô hướng trả về. Điều này bao gồm cả các giá
trị trực tiếp lẫn các tham chiếu cục bộ truyền vào `self` theo giá trị. Các
đối tượng nhận dạng tham chiếu không thể khôi phục nguồn gốc băng gradient
sẽ báo lỗi gradient không được hỗ trợ.
Một quy tắc đạo hàm tích hợp cho một tên như `sin` được áp dụng khi phép
toán tích hợp đó thực thi. Một phương thức nguồn cùng tên đó sẽ đi theo
thân của chính nó.

Hành vi trình thông dịch này không xác lập phép lấy vi phân tensor hoặc mã
gốc, cũng không xác thực phép biến đổi trình biên dịch riêng biệt cho các
hàm `@differentiable`. Xem [biên dịch đạo hàm tự động](/vi/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation).

### Attention tích vô hướng có tỷ lệ {#scaled-dot-product-attention}

`core.math.autodiff.memory_efficient_attention(q, k, v)` nhận các truy vấn
hình dạng `[B,H,Q,D]`, các khóa hình dạng `[B,H,K,D]` và các giá trị hình
dạng `[B,H,K,V]`. Đầu ra của nó có hình dạng `[B,H,Q,V]`. Cả ba tensor dùng
chung một thiết bị. Mỗi lô và đầu chú ý tính hàm softmax riêng trên các
khóa với hệ số tỷ lệ `1 / sqrt(D)`. Độ rộng đặc trưng phải dương, và một
chuỗi truy vấn khác rỗng cần ít nhất một khóa.

`memory_efficient_attention_pullback(q, k, v, dy)` nhận một đối tiếp tuyến
có hình dạng đầu ra và trả về ba gradient đầu vào theo thứ tự truy vấn,
khóa và giá trị. Phép `pullback` tính lại từng hàng trọng số attention tại
một thời điểm. Cả hai hàm đều hỗ trợ các tensor CPU kiểu `Float` và `Float32`
trong trình thông dịch. Hãy gọi trực tiếp phép `pullback` tensor cho phép
toán này.

Với một lô và một đầu chú ý, các truy vấn `[0, ln(3)]` và các khóa `[0, 1]`
cho xác suất các hàng là `[1/2, 1/2]` và `[1/4, 3/4]`. Với các giá trị
`[[2, -1], [6, 3]]`, đầu ra là `[[4, 1], [5, 2]]`. Một đối tiếp tuyến đầu ra
`[[2, -1], [-3, 2]]` cho các gradient truy vấn `[1, -0.75]`.

### Giá trị tiếp tuyến và hệ số vô hướng {#tangent-values-and-scalar-coefficients}

`core.math.differentiable` định nghĩa `Differentiable` và `AutodiffScalar`.
Cả hai đều khả dụng qua `core.math` và `core.math.autodiff`.
Gọi `primal.zero_tangent()` để lấy phần tử đơn vị cộng. Một vectơ giữ
nguyên độ dài của nó, một ma trận giữ nguyên số hàng và số cột của nó, và
một tensor động sử dụng hình dạng và thiết bị của tensor gốc.

`Float`, `Vector<Float>` và `Matrix<Float>` cài đặt `Differentiable`.
Tiếp tuyến của chúng có cùng kiểu với giá trị gốc. `scale_tangent` nhân
từng phần tử với hệ số được cung cấp và trả về tiếp tuyến đã co giãn.
Các tensor động cài đặt giao thức này cho các phần tử thỏa mãn
`AutodiffScalar`, vốn mở rộng `RealField` với
`from_float(value: Float) -> Self`.

Phép chuyển đổi `Float` bảo toàn hệ số. Phép chuyển đổi `Float32` làm tròn
sang binary32. Ví dụ, 16777217 chuyển thành 16777216 ở `Float32` và giữ
nguyên 16777217 ở `Float`. Các phép chuyển đổi này cho phép các quy tắc
tensor biểu diễn một hằng số theo kiểu phần tử.
Cài đặt vô hướng độc lập của `Differentiable` dành cho `Float`.
Các bản ghi do người dùng định nghĩa có thể cài đặt trực tiếp giao thức này.
`@derive(Differentiable)` báo cảnh báo `W0507` vì trình biên dịch chưa có
bộ sinh cho giao thức đó.

---

## Tầng 7 — Mạng nơ-ron {#layer-7-neural-networks}

Chọn hợp đồng lượt tiến dựa trên các phụ thuộc mà tầng cần. `Module<In, Out>`
có phương thức `forward(&self, input: In) -> Out` không phụ thuộc ngữ cảnh.
`StochasticModule<In, Out>` khai báo `using [Random, ComputeDevice]` trên
cùng phép toán đó. Nhập `Random` từ `core.context.random` và `ComputeDevice`
từ `core.math.gpu`. Cả hai giao thức đều phơi bày `parameters()` và
`parameters_mut()` để mượn các trọng số tensor.

```verum
fn predict<M: Module<Int, Int>>(layer: &M, input: Int) -> Int {
    layer.forward(input)
}

fn sample<M: StochasticModule<Int, Int>>(layer: &M, input: Int) -> Int using [Random, ComputeDevice] {
    layer.forward(input)
}
```

`Linear`, `Embedding`, `Conv1d`, `Conv2d` và các tầng chuẩn hóa cài đặt
`Module`. Các hàm khởi tạo của chúng có thể yêu cầu một thiết bị hoặc khởi
tạo ngẫu nhiên ngay cả khi lượt tiến của chúng không cần ngữ cảnh. `Dropout`,
`MultiHeadAttention`, `FeedForward` và `TransformerBlock` cài đặt
`StochasticModule`. Các khối attention và transformer nhận `AttentionInput(input, mask)`.
Đối với một mô hình không gian trạng thái có chứa attention, hãy dùng ràng
buộc ngẫu nhiên khi gọi `Jamba`, `JambaLayer` hoặc `MoETransformerBlock`.

`Dropout.new(p)` chấp nhận `0 ≤ p < 1` và khởi đầu ở chế độ huấn luyện.
`eval()` chuyển nó sang suy luận. Chế độ suy luận và huấn luyện với `p == 0`
trả về nguyên vẹn đầu vào và không lấy mẫu ngẫu nhiên nào. Với `p` dương,
phép toán lượt tiến lấy mẫu một mặt nạ và nhân tỷ lệ các phần tử được giữ
lại với `1 / (1 - p)`. Một lời gọi tới nhà cung cấp `Random` được tiêm vào
vốn được cài đặt bằng các phương thức bản ghi thông thường cũng có thể thất
bại tại thời điểm chạy khi chọn phương thức của nhà cung cấp.

Dùng `Parameterized.params()` và `params_mut()` cho các bản ghi tham số có
trạng thái gradient. `Parameter.from_tensor(data)` nhận một tensor số thực
có sẵn. `Parameter.new(shape)` tạo các số không và yêu cầu `ComputeDevice`.
Một bộ tối ưu hóa nhận các tham chiếu tham số khả biến trong `step` và
`zero_grad`. Cả `SGD.simple(lr)` và `AdamW.new(lr, weight_decay)` đều hỗ
trợ đọc và thay đổi tốc độ học thông qua `Optimizer`.

`core.math.simple.train` chấp nhận một mô hình cài đặt cả
`Trainable<SimpleTensor, SimpleTensor>` lẫn `Parameterized`. Cài đặt
`zero_grad` để xóa gradient của mô hình và `backward` để tích lũy đạo hàm
được cung cấp vào các tham số của nó. Mỗi lô khác rỗng cung cấp một chỉ số
lớp nguyên cho mỗi hàng logit. Vòng lặp huấn luyện xóa gradient, chạy các
lượt tiến và lùi của mô hình, rồi truyền `params_mut()` tới `AdamW.step`.
Bộ tối ưu hóa giữ các mô-men của nó qua các epoch trong cùng lời gọi tới
`train`. Một epoch rỗng giữ nguyên các trọng số.

Ví dụ, xét một mô hình hai lớp cộng một độ lệch (bias) cho mỗi lớp vào đầu
vào bằng không. Khởi đầu cả hai độ lệch ở `1.0` và huấn luyện trên lớp `1`,
mỗi epoch một lần. Trên trình thông dịch VBC CPU, hai epoch với tốc độ học
tích hợp sẵn `0.001` và suy giảm trọng số `0.01` cho các độ lệch xấp xỉ
`0.9979800363` và `1.0019799639`. Giá trị mất mát được báo cáo giảm từ
`0.6931` xuống `0.6921`.

Ở chế độ huấn luyện, `BatchNorm.new(channels).forward(input)` giữ trục 1
cho các kênh và tính trung bình cũng như phương sai tổng thể của từng kênh
trên cả lô và mọi trục không gian. Đầu ra có cùng hình dạng với đầu vào. Với
tỷ lệ ban đầu bằng một và độ dịch bằng không, một kênh có đầu vào hằng sẽ
tạo ra toàn số không.

| Phép toán | Đầu vào |
| --- | --- |
| `Linear.new` | Độ rộng đầu vào, độ rộng đầu ra, cờ độ lệch |
| `Embedding.new` | Kích thước từ vựng, độ rộng nhúng |
| `Conv2d.new` | Số kênh đầu vào, số kênh đầu ra, `(height, width)` |
| `LayerNorm.new` / `RMSNorm.new` / `BatchNorm.new` | Lát cắt hình dạng / độ rộng / số lượng đặc trưng |
| `MultiHeadAttention.new` | Độ rộng nhúng, số đầu chú ý, xác suất dropout |
| `FeedForward.new` | Độ rộng, độ rộng ẩn, xác suất dropout, hàm kích hoạt |
| `TransformerBlock.new` | Độ rộng, số đầu chú ý, độ rộng ẩn, xác suất dropout |
| `RoPE.new` | Độ rộng chẵn dương và cơ số tần số dương |
| `SGD.new` | Tốc độ học, động lượng, suy giảm trọng số |
| `CosineScheduler.new` | Tốc độ ban đầu, tốc độ tối thiểu, số bước làm ấm, tổng số bước |
| `LinearWarmup` | `target_lr` và `warmup_steps` |
| `cross_entropy_loss` | Các logit thực `[batch, classes]` và chỉ số lớp nguyên `[batch]` |
| `mse_loss` / `binary_cross_entropy` | Các tensor dự đoán và mục tiêu |
| `clip_grad_norm` | Danh sách tham số khả biến và chuẩn tối đa không âm |

Các hàm kích hoạt bao gồm `relu`, `gelu`, `silu`, `sigmoid`, `softmax_axis`
và `softplus`.

---

## Tầng 8 — SSM & phân tán {#layer-8-ssm-distributed}

### `math.ssm` — mô hình không gian trạng thái {#math-ssm-state-space-models}

```verum
S4Layer<D, N>.dplr_init()
Mamba<D, N>.new(vocab_size, n_layers, expand_factor, conv_kernel)
BiMambaBlock<D, N>.new(expand_factor, conv_kernel)
MoELayer<D, H, E>.new(strategy, activation, balance_loss, capacity_factor)

public type RoutingStrategy is TopK { k: USize } | ExpertChoice { k: USize } | SoftMoE;
public type BalanceLoss is Auxiliary { coefficient: Float } | ZLoss { coefficient: Float } | Combined { aux: Float, z: Float };
```

### `math.distributed` {#math-distributed}

Trong trình thông dịch mã byte, `DataParallel<M, I, O>.new(model, devices)`
cấu hình một `Module<DynTensor<I>, DynTensor<O>>` có thể nhân bản để xử lý
một lô hàng. `I` và `O` mặc định là `Float`. Truyền một lát cắt khác rỗng
gồm các mục `Device.CPU`. Trên một mục CPU, `forward` gọi mô hình gốc một
lần. Với nhiều mục, nó đi qua các phân mảnh khác rỗng theo thứ tự, trao cho
mỗi phân mảnh một bản sao mô hình. Kích thước các phân mảnh chênh nhau tối
đa một hàng, với các hàng dư được gán cho những phân mảnh đầu tiên. Ví dụ,
năm hàng và hai mục tạo ra các lô kích thước ba và hai. Các đầu ra được nối
lại dọc theo trục không theo thứ tự đầu vào. Một lô rỗng đi qua mô hình gốc
một lần.

`parameters()` và `parameters_mut()` phơi bày các trọng số của mô hình gốc.
Các thay đổi thực hiện ở đó sẽ hiển thị với các bản sao được tạo ở lượt
`forward` tiếp theo. Các mục GPU bị từ chối khi khởi tạo lớp bọc. Trên macOS,
quá trình biên dịch gốc của một lượt `forward` đa bản sao có thể dừng trước
khi thực thi khi trình biên dịch không thể xác định vùng lưu trữ của một
mảng đóng gói qua các nhánh.

`ProcessGroup.world()` đọc `WORLD_SIZE` và `RANK` của tiến trình worker được
khởi chạy, hoặc `OMPI_COMM_WORLD_SIZE` và `OMPI_COMM_WORLD_RANK` của Open MPI.
Mỗi cặp phải được cung cấp cùng nhau. Nếu cả hai cặp đều tồn tại, kích thước
và hạng của chúng phải khớp nhau. Nếu không có cặp nào, một tiến trình có
hạng không trong một thế giới kích thước một. `ProcessGroup.from_ranks(ranks)`
nhận một danh sách có thứ tự khác rỗng gồm các hạng thế giới phân biệt. `rank()`
của nó là vị trí của bên gọi trong danh sách đó. Một bên gọi nằm ngoài nhóm
không thể tham gia. [Môi trường worker](https://docs.pytorch.org/docs/stable/elastic/run.html) · [Môi trường Open MPI](https://docs.open-mpi.org/en/main/tuning-apps/environment-var.html)

Trong một nhóm đơn phần tử, các phép thu gọn bảo toàn các giá trị được cung
cấp. `all_gather` và `gather` thêm một trục dẫn đầu có độ dài một. `broadcast`
và `gather` định danh nguồn hoặc đích của chúng bằng hạng thế giới. Một phép
tập thể đòi hỏi tiến trình thứ hai sẽ báo lỗi phương tiện truyền tải liên tiến
trình không khả dụng.

`ColumnParallelLinear.new(in_features, out_features, group, gather_output)`
tách các đặc trưng đầu ra trên toàn nhóm. Khi tắt thu gom (gathering), mỗi
hạng trả về các cột đầu ra riêng của nó. `RowParallelLinear.new(in_features,
out_features, group, input_is_parallel)` tách các đặc trưng đầu vào. Cả hai
hàm khởi tạo yêu cầu `Random` và `ComputeDevice`, và số đặc trưng được phân
vùng phải chia hết cho kích thước nhóm. `with_bias()` thêm một độ lệch có
thể huấn luyện được khởi tạo bằng không. `parameters_mut()` phơi bày ma trận
trọng số cục bộ theo sau bởi độ lệch tùy chọn của nó.

`RowParallelLinear.local_contribution(input)` tính tích cục bộ trước khi
lấy tổng hoặc cộng độ lệch. Với đầu vào đầy đủ `[1, 2, 3, 4]` và các hàng
trọng số cục bộ `[1, 2]` và `[3, 4]`, hai đóng góp là `5` và `25`.
Khi bật `input_is_parallel`, chỉ truyền các đặc trưng đầu vào của hạng này.
Một phép `forward` song song theo hàng hoàn chỉnh cộng các đóng góp và cộng
thêm độ lệch
một lần. Nó đòi hỏi phép tập thể của nhóm, tương tự như một phép `forward`
song song theo cột có thu gom.

`DistributedDataParallel` nhận một mô hình và một nhóm tiến trình.

`PipelineParallel.new(stages, stage_devices, num_microbatches)` nhận một danh
sách có thứ tự các giai đoạn `CheckpointSegment<T>` một ngôi và các hạng thế
giới của chúng. Đối với `OneFOneBSchedule` cục bộ,
`forward_backward_1f1b(inputs, &objective)` chạy từng vi lô (microbatch) qua
mọi giai đoạn, áp dụng hàm mục tiêu vô hướng, rồi gọi `pullback` của từng giai
đoạn theo thứ tự ngược lại. Một vị trí đặt từ xa sẽ thất bại trước khi giai
đoạn đầu tiên chạy. Các biến thể lịch trình khác chưa có bộ thực thi.

Hàm mục tiêu là một `CheckpointSegment<T>` một ngôi có đầu ra gồm một phần
tử. `pullback` của nó nhận hạt giống `1 / num_microbatches`.
`PipelineStep<T>` trả về phơi bày giá trị mất mát trung bình qua `mean_loss()`
và một gradient đầu vào cho mỗi vi lô, theo đúng thứ tự đầu vào, qua
`input_gradients()`. Với các đầu vào `2` và `−1`, các giai đoạn `x²` và
`3x + 1`, và hàm mục tiêu bình phương, mất mát trung bình là `92.5` và các
gradient đầu vào là `156` và `−24`.

`FSDP<M, In, Out>` bọc một `Module<In, Out>`. Các kiểu đầu vào và đầu ra mặc
định là `DynTensor<Float>`. Trong một nhóm đơn phần tử, mỗi tham số và
gradient của nó giữ nguyên hình dạng và giá trị ban đầu. Các lời gọi tới
`parameters_mut()` thay đổi mô hình được dùng bởi lượt `forward` kế tiếp.
`NoShard` và `ShardGradOp` có thể chạy một lượt `forward` nhân bản cục bộ.
Với nhiều bên tham gia, `FullShard` yêu cầu trao đổi tham số và
`reduce_scatter_grads()` yêu cầu trao đổi gradient. Yêu cầu một trong hai
phép trao đổi đó hoặc cấu hình độ chính xác hỗn hợp sẽ gây ra lỗi trước khi
gọi mô hình hoặc cập nhật tham số.

`ActorMesh.spawn(dims, init, capacity)` tạo các tác tử (actor) cục bộ và các
hộp thư FIFO bị chặn. Trình khởi chạy hỗ trợ một máy chủ. Nó gọi `init(rank)`
một lần cho mỗi GPU logic và khe đường ống theo thứ tự hạng. Ví dụ,
`MeshDims.new(1, 2, 2)` tạo bốn tác tử với các hạng từ 0 đến 3. Dùng
`mesh.state_at(rank)` để đọc trạng thái hiện tại của một tác tử.

Gọi `mesh.broadcast(message)` với một thông điệp có thể nhân bản thuộc kiểu
của tác tử. `List<Bool>` của nó ghi nhận xem mỗi hộp thư có chấp nhận thông
điệp theo thứ tự hạng hay không. Một hộp thư đầy hoặc đã đóng trả về `false`.
Gọi `mesh.process_one(rank)` sẽ chuyển thông điệp cũ nhất tới tác tử đó và
trả về phản hồi tùy chọn của nó. Một hộp thư rỗng báo `TryRecvError.Empty`
khi còn mở và `TryRecvError.Disconnected` sau khi đóng.

`mesh.slice_mesh(selector)` chọn các hạng dọc theo các trục máy chủ, GPU và
đường ống. Hai phép chọn chồng lấn cùng trỏ tới những tác tử giống nhau.
Truyền lưới ban đầu tới phương thức `broadcast`, `process_one` hoặc `close`
của một vùng chọn. Đối với một lưới có hai GPU và hai khe đường ống, chọn
GPU 1 và mọi khe đường ống sẽ nhắm tới các hạng 2 và 3.

`RdmaRef<T>.from_local(value, actor)` chuyển quyền sở hữu cho tầng truyền
tải. Cung cấp một `RdmaContext` tin cậy với ID miền duy nhất và cài đặt
`RdmaPayload` cho kiểu giá trị. Mỗi thẻ vùng (region token) định danh một
thế hệ duy nhất của một lượt đăng ký. `fetch` và `write` kiểm tra miền và
tính còn sống (liveness) trước khi truyền. Một lượt đăng ký có thể hết hạn
sau `is_valid()`, vì vậy nhà cung cấp phải kiểm tra lại chủ sở hữu và thế
hệ khi đọc hoặc ghi. Thư viện chuẩn không cung cấp trình điều khiển RDMA
phần cứng nào.

---

## Tầng 9 — Tác tử, RAG, rào chắn bảo vệ {#layer-9-agents-rag-guardrails}

### `math.agent` {#math-agent}

`StructuredOutputPrompt<T>` nhận một thông điệp hệ thống và cung cấp JSON
Schema trả về bởi `T.json_schema()`. Cài đặt `JsonSchemaType` và
`TryFrom<JsonValue, Error = AgentParseError>` trên kiểu kết quả. Các ví dụ
truyền tới `add_example` sử dụng `core.encoding.json.JsonValue`.
`parse_response` chấp nhận một tài liệu JSON hoàn chỉnh hoặc một câu trả
lời JSON đặt trong khối mã (fenced JSON), từ chối các khóa đối tượng trùng
lặp và lan truyền lỗi chuyển đổi của kiểu kết quả. Một lỗi cú pháp mang
theo độ dịch byte của nó trong phản hồi.

`FunctionCall.parse_arguments<T>()` đọc một tài liệu JSON hoàn chỉnh từ lời
gọi. Cài đặt `TryFrom<JsonValue, Error = AgentParseError>` trên `T` để xác
thực các đối số đã giải mã. Văn bản dư ở cuối, khối mã Markdown và các giá
trị bị từ chối bởi phép chuyển đổi sẽ trả về lỗi.

`PromptTemplate<Params>` sử dụng các giá trị văn bản do `Params.to_map()`
cung cấp. Đối với một mẫu như `é {name}, {name}`, kết xuất với tên `Ada` tạo
ra `é Ada, Ada`. Quá trình kết xuất bảo toàn các phần giữ chỗ chưa biết và
dấu ngoặc nhọn bên trong giá trị thay thế. Dùng `validate(&params)` để kiểm
tra xem mỗi phần giữ chỗ có giá trị được cung cấp hay không.

`Agent.think(&mut self, observation: Text)` trả về một phản hồi `Text`.
`Agent.act(&mut self, action: Text)` trả về `Result<JsonValue, Error>`. Giá
trị thành công của nó sử dụng `core.encoding.json.JsonValue`.
Cả hai phương thức đều nhận một yêu cầu có quyền sở hữu, thứ mà một tác tử
có trạng thái có thể lưu lại sau khi lời gọi kết thúc.

Đăng ký một `Tool` bằng `LLMAgent.with_tool(tool)` hoặc `ReActAgent.with_tool(tool)`
và sử dụng tác tử được trả về. `Tool.execute` nhận một `Map<Text, JsonValue>`
dùng chung và trả về `Result<JsonValue, Error>`. Một công cụ cộng số lượng ký
tự của một nhãn vào một số sẽ nhận chuỗi `é,к` và số nguyên `7` từ
`score(label="é,к", count=7)`, và có thể trả về `JsonValue.JsonInt(10)`. Dạng
JSON `{"name":"score","arguments":{"label":"x","count":3}}` truyền cùng các
kiểu đối số đó. Một công cụ không xác định hoặc một đối số có tên sai định
dạng sẽ trả về lỗi.

Một lời gọi công cụ thành công sẽ thêm kết quả JSON của nó vào cuộc hội
thoại. Một lượt chạy ReAct trình kết quả đó cho mô hình như là quan sát tiếp
theo, hoặc trình lỗi khi công cụ thất bại. Một câu trả lời cuối cùng sẽ kết
thúc vòng lặp. Dùng hết `with_max_iterations(n)` sẽ trả về lỗi. Thay thế một
công cụ dưới cùng tên vẫn giữ nguyên công cụ đó trong bất kỳ tác tử nào khác
vẫn đang sở hữu nó. Các lời gọi `act` trực tiếp liên tiếp trên cùng một
`LLMAgent` đã đăng ký có thể báo chẩn đoán tham chiếu được lưu trữ trong quá
trình kiểm tra kiểu.

Một `LLMAgent` đưa lời nhắc hệ thống và các lượt trước đó vào khi sinh phản
hồi. `generate(&prompt)` đọc lịch sử hội thoại. `think(observation)` cũng
lưu thông điệp của người dùng và phản hồi của trợ lý thành một lượt. Gọi
`reset()` sẽ xóa các lượt và giữ lại lời nhắc hệ thống.

`with_max_tokens(n)` giới hạn mỗi phản hồi tối đa `n` token được sinh ra.
Ngân sách bằng không sẽ bỏ qua lời gọi mô hình. Với ngân sách dương, bộ tách
token (tokenizer) phải cung cấp một tiền tố khác rỗng. Mô hình nhận toàn bộ
tiền tố ở mỗi bước và trả về các logit có hình dạng `[1, prefix length, vocabulary]`.
Quá trình sinh dừng lại trước khi thêm EOS (ID token 2) vào phản hồi.

`GuardedAgent.new(agent, input_guardrail, output_guardrail)` chấp nhận các
cài đặt riêng biệt của `Guardrail`. Ví dụ, một rào chắn đầu vào
`LengthGuardrail.max_only(3).with_truncation()` truyền `"écl"` tới tác tử
cho quan sát `"éclair"`. Quy tắc đầu ra kiểm tra phản hồi từ `think`. Một
hành động bị chặn trả về lỗi trước khi `act` chạm tới tác tử bên dưới.

`GuardedAgent<A>` mặc định cả hai kiểu chính sách là `GuardrailChain`. Một
chuỗi sở hữu các quy tắc không đồng nhất sẽ báo lỗi thời điểm chạy khi nó
giải phóng một quy tắc đã bị xóa kiểu. Các lời gọi khả biến lặp lại trên một
tác tử dùng các chuỗi này cũng có thể tạo ra chẩn đoán tham chiếu được lưu trữ
trong quá trình kiểm tra kiểu. Các kiểu quy tắc cụ thể bảo toàn thông tin sở
hữu của chúng.

`LlmTokenizer.encode(&text)` trả về một `List<U32>`, và `decode(tokens)` nhận
một `&[U32]`. Để đưa các ID token vào mô hình, hãy tạo một tensor CPU bằng
`DynTensor.from_indices(values, shape)`. Các giá trị đầu vào là một `&[USize]`
theo thứ tự hàng và số lượng của chúng phải bằng tích các chiều. `to_indices()`
trả về các giá trị nguyên chính xác theo thứ tự hàng.

`SpeculativeDecoder.new(draft, target, k)` nhận hai mô hình nhân quả cài đặt
`Module<DynTensor<USize>, DynTensor<Float>>`. Truyền một tensor token CPU khác
rỗng có hình dạng `[1, length]` tới `generate_step(&ids)`. Mỗi mô hình nhận
một tiền tố đầy đủ và trả về các logit có hình dạng `[1, prefix length, vocabulary]`.
Mô hình nháp (draft) đề xuất `k` token tham lam. Một lời gọi mô hình đích duy
nhất kiểm tra các đề xuất so với các dự đoán từ các vị trí đầu vào liền trước.

Kết quả là một cặp gồm `List<U32>` được phát ra và độ dài của nó. Tại điểm
bất đồng đầu tiên, danh sách kết thúc bằng phần hiệu chỉnh của mô hình đích.
Nếu tất cả đề xuất đều khớp, danh sách bao gồm thêm một token của mô hình đích.
Ngân sách bằng không gọi mô hình đích một lần và trả về một token.

`ContinuousBatcher.new(model, max_batch_size)` chấp nhận kích thước lô dương.
Gửi các ID token và ngân sách sinh token bằng `add_request` và giữ lại ID yêu
cầu được trả về. Mỗi lần gọi `step()` tiếp nhận các yêu cầu đang xếp hàng theo
thứ tự đến, thực hiện một lời gọi mô hình cho các yêu cầu đang hoạt động cần
token, và trả về các cặp `(id, tokens)` đã hoàn thành. Một yêu cầu hoàn tất
khi đạt ngân sách token hoặc gặp EOS (ID token 2). Một yêu cầu có ngân sách
bằng không trả về danh sách rỗng. Ngân sách dương yêu cầu một tiền tố khác rỗng.

Mô hình nhận một tensor CPU đệm phải (right-padded) có hình dạng `[batch, time]`
và trả về các logit có hình dạng `[batch, time, vocabulary]`. Bộ lập lịch lấy
mỗi dự đoán tại token cuối cùng của yêu cầu tương ứng. Một bước chỉ chứa các
yêu cầu ngân sách bằng không sẽ bỏ qua lời gọi mô hình.

Trong trình thông dịch, `sample_top_p(logits, p)` coi các phần tử của một
`DynTensor<Float>` khác rỗng như một phân phối duy nhất. Nó sắp xếp xác suất
token từ cao nhất đến thấp nhất, giữ lại tiền tố ngắn nhất có tổng xác suất
tối thiểu bằng `p`, và lấy mẫu trong tiền tố đó. `U32` trả về là chỉ số theo
thứ tự hàng logic. Khi khối lượng xác suất bằng không, bộ lấy mẫu chọn token
có xác suất cao nhất. Một tensor rỗng hoặc `p` nằm ngoài `[0, 1]` sẽ báo lỗi.
Backend gốc hạ phép toán này xuống argmax với mọi `p`.

```verum
type KVCache is { ... };                       PagedKVCache.new(num_blocks, block_size, num_heads, head_dim)

LLMAgent.new(model, tokenizer, system_prompt)
ReActAgent.new(model, tokenizer)
MemoryStore.new(embedding_model, embedding_dimension)

flash_attention(q, k, v, causal) / paged_attention(...)
sample_top_p(logits, p) / sample_temperature(logits, t) / sample_greedy(logits)

type ChatMessage is { role: AgentRole, content: MessageContent, name: Maybe<Text> };
type FunctionSchema is { name: Text, description: Text, parameters: JsonSchema };
type ExecutableTool is protocol {
    fn schema(&self) -> FunctionSchema;
    fn execute(&self, arguments: Text) -> Result<JsonValue, Error>;
}

QuantizedLinear.from_float(&layer, bits)
```

`QuantizedLinear.from_float(&layer, bits)` xây dựng một tầng suy luận từ
một `Linear` và bảo toàn độ lệch tùy chọn của nó. Mỗi hàng đầu ra của ma trận
trọng số có hệ số tỷ lệ và điểm không riêng. Cả hai độ rộng mã được hỗ trợ,
4 và 8 bit, đều sử dụng vùng lưu trữ byte có dấu. Trên trình thông dịch,
`forward` chấp nhận một vectơ đầu vào hoặc một lô vectơ có chiều cuối cùng
bằng độ rộng đầu vào.

`CallableTool<Params, Output>` phân tích cú pháp một tài liệu JSON và gọi
hàm được cung cấp khi `Params.try_from` chấp nhận giá trị của nó. Cài đặt
`JsonSchemaType` và `TryFrom<JsonValue, Error = AgentParseError>` trên kiểu
tham số, và `Into<JsonValue>` trên kiểu đầu ra. Ví dụ, một công cụ nhân đôi
một số nguyên không âm trả về `JsonValue.JsonInt(14)` cho văn bản đối số `7`.
JSON sai định dạng và các giá trị bị từ chối bởi kiểu tham số sẽ báo lỗi.

`FunctionCallingAgent.with_tool(tool)` đăng ký một `ExecutableTool`. Lược đồ
của nó cung cấp tên, mô tả và lược đồ tham số được gửi tới mô hình.
`generate_with_tools(messages)` chấp nhận phản hồi của mô hình có mảng
`tool_calls`. Mỗi mục cung cấp một ID, một tên và một giá trị đối số JSON.
Ví dụ, phản hồi này gọi hai công cụ số học theo thứ tự.

```json
{"tool_calls":[{"id":"first","name":"offset","arguments":2},{"id":"second","name":"scale","arguments":4}]}
```

Khi `offset` cộng ba và `scale` nhân với ba, đầu vào tiếp theo của mô hình
chứa `5` dưới khóa `first` và `12` dưới khóa `second`. Các lỗi công cụ cũng
mang theo ID lời gọi của chúng. Sau đó mô hình có thể trả về văn bản cuối
cùng của nó. Một lô vượt quá ngân sách còn lại sẽ không chạy lời gọi nào.
Một đối số bị thiếu hoặc lô rỗng trả về lỗi. `ToolChoice.Required` yêu cầu
một lời gọi ban đầu, `Specific(name)` kiểm tra toàn bộ lô đối chiếu với tên
đó, và `None` bỏ qua việc điều phối công cụ.

`FunctionCallResult.success(id, value).to_message_content()` trả về
`MessageContent.FunctionResultContent`. Trường `name` công khai của nó chứa
ID lời gọi và trường `content` công khai của nó chứa văn bản JSON của kết quả.

`MemoryStore.new(model, dimension)` nhận một mô hình nhúng trả về một vectơ
hữu hạn, khác không với số chiều đã chỉ định cho mỗi đoạn văn bản.
`add(content, metadata)` lưu trữ một mục. `add_batch(contents, metadata_list)`
ghép cặp từng văn bản với bản đồ siêu dữ liệu tại cùng vị trí và yêu cầu các
danh sách có độ dài bằng nhau.

`retrieve(&query, k)` trả về tối đa `k` cặp gồm văn bản và độ tương đồng
cosin, sắp xếp theo điểm số với các mục đến trước đứng trước khi hòa. Một
kho rỗng hoặc giới hạn bằng không trả về danh sách rỗng mà không gọi mô hình.
`remove(predicate)` xóa mọi mục có siêu dữ liệu thỏa mãn vị từ.

### `math.guardrails` {#math-guardrails}

Dùng `ClassificationResult.new()` để tạo một kết quả rỗng. Gọi
`set_score(label, score)` để ghi nhận hoặc thay thế một độ tin cậy nằm trong
đoạn từ 0 đến 1 (bao gồm cả hai đầu mút). `get(&label)` trả về `Maybe<Float>`.
Một nhãn bị thiếu trả về `Maybe.None`. Điểm số bằng không trả về
`Maybe.Some(0.0)`. `exceeds_threshold(&label, threshold)` chấp nhận dấu bằng
và trả về `false` cho nhãn bị thiếu.

| API | Mục đích |
|---|---|
| `ContentClassifier.new(model)` | Bọc một mô hình với các ngưỡng phân loại mặc định. |
| `Guardrail` | Giao thức kiểm tra văn bản đầu vào và đầu ra. |
| `PIIFilter.with_patterns(patterns, replacement)` | Dùng các mẫu che mờ và văn bản thay thế do bên gọi cung cấp. |
| `TopicGuardrail.new(classifier, allowed_topics, blocked_topics)` | Kiểm tra điểm số chủ đề đối chiếu với các danh sách đã cấu hình. |
| `GuardrailChain.new(mode)` | Tập hợp các kiểm tra đầu vào và đầu ra dưới một `GuardrailMode`. |
| `GuardedAgent.new(agent, input_guardrails, output_guardrails)` | Gắn các kiểm tra riêng biệt vào đầu vào và đầu ra của tác tử. |

### `math.rag` {#math-rag}

```verum
public type Document is { public id: Text, public content: Text, public metadata: Map<Text, Value>, public embedding: Maybe<DynTensor<Float>> };
VectorStore is protocol { ... };
HNSWIndex.new(dim, m, ef_construction)
TextChunker.new(chunk_size, overlap)
BM25Index.new()
HybridRetriever.new(dense_store, sparse_index)   // dense_weight mặc định là 0.5
RAGPipeline.new(embedder, generator, vector_store)
```

`VectorStore.add` chấp nhận một lát cắt được mượn gồm các tài liệu. Bên gọi
có thể tạo một `List<Document>` cục bộ và truyền lát cắt của nó cho một kho
tổng quát. Một kho giữ lại tài liệu sau khi lời gọi kết thúc phải sở hữu dữ
liệu mà nó giữ lại. Cài đặt HNSW nhân bản các tài liệu có vectơ nhúng.

`TextChunker.chunk` đo kích thước và phần chồng lấn theo đơn vị giá trị vô
hướng Unicode. Dấu phân tách được tính vào kích thước mục tiêu. Với mục tiêu
bằng bốn, phần chồng lấn bằng một, và `|` làm dấu phân tách, `A𝄞|λ|界` tạo
ra `A𝄞|λ` và `λ|界`. Các đoạn văn được giữ nguyên vẹn, nên một đoạn (chunk)
có thể vượt quá kích thước mục tiêu.

`TextChunker.chunk_with_metadata(&text, &metadata)` trả về một danh sách tài
liệu. Mỗi tài liệu sở hữu một bản đồ siêu dữ liệu với các mục được cung cấp,
chỉ số `chunk_index` đánh số từ không, và tổng số đoạn `total_chunks`. Một
chuỗi `source` cung cấp tiền tố ID tài liệu. Ví dụ, một nguồn `manual` cho
`manual_0` và `manual_1`. Nếu thiếu `source` hoặc `source` có kiểu khác, tiền
tố sẽ là `doc`. Bản đồ đầu vào giữ nguyên nội dung ban đầu của nó.

`Document.clone()` cấp cho bản sao một bản đồ siêu dữ liệu riêng của nó. Bạn
có thể thay thế hoặc thêm một mục siêu dữ liệu trên bản sao trong khi tài
liệu gốc vẫn giữ nguyên các mục của nó.

`HNSWIndex.search(&query, k)` xếp hạng các láng giềng theo khoảng cách
Euclid và trả về tối đa `k` cặp gồm ID tài liệu và điểm tương đồng. Điểm số
là `1 / (1 + distance)`, nên các láng giềng gần hơn xuất hiện trước. Một phép
tìm kiếm với `k = 0` trả về danh sách rỗng.

---

## Toán học thuần túy {#pure-mathematics}

Các giao diện, mô hình thực thi được và các giả định toán học tường minh
được sử dụng bởi hệ thống kiểm chứng và `theory_interop`. Mức độ hỗ trợ khác
nhau theo từng nhánh: một giao thức được khai báo, một phép kiểm tra luật
kiểu Boolean và một chứng minh được kiểm tra bởi nhân chứng minh cung cấp
các bảo đảm khác nhau.

- **`algebra`** — nhóm, vành, trường, dàn, mô-đun.
- **`graph`** — các cấu trúc đồ thị phạm trù/đơn hình/phổ.
  `graph.dijkstra` tính các trọng số cực tiểu từ một đỉnh trong đồ thị
  có hướng với trọng số cạnh không âm. `Map` trả về gán giá trị không cho
  đỉnh xuất phát, ngay cả khi nó vắng mặt trong đồ thị, và bỏ qua các đỉnh
  khác không tới được. Các cạnh song song và cạnh có trọng số bằng không đều
  tham gia vào cùng phép tính đường đi. Trình thông dịch chạy thuật toán trên
  `AdjacencyList`. Trên macOS, quá trình biên dịch gốc dừng lại khi phân giải
  bộ lặp khoảng nguyên trong phép quét khoảng cách cực tiểu.
- **`category`** — phạm trù, hàm tử, biến đổi tự nhiên, cặp liên hợp,
  đơn tử (monad), giới hạn, đối giới hạn.
- **`topology`** — tôpô đại cương, đa tạp, đồng điều.
- **`analysis`** (và `analysis_axioms`) — giải tích thực, giải tích hàm, lý thuyết độ đo.
- **`logic`** — mệnh đề như kiểu (propositions-as-types), hạng tử chứng
  minh, tính quyết định được.
- **`hott`** — HoTT hình khối (cubical HoTT): `I`, `HottPath`, `refl`,
  `transport`, `hcomp`, `Equiv`, `IsContr`, `IsProp`, `ua`, `funext`, `S1`,
  `Susp`, `Trunc`, `Quotient`, cùng các vật mang `PathInt` cụ thể
  (`refl_int`, `path_trans`, `path_inv`, `path_is_refl`). Một nhà cung cấp
  thương `Q` sử dụng một quan hệ `R` cài đặt `QuotientRelation<A>`. Với một cặp
  có thứ tự `(a, b)`, `R.at(a, b)` cho kiểu của bằng chứng của nó. Khi có một
  nhân chứng thuộc kiểu đó, `Q.relate(a, b, witness)` trả về một đường đi từ
  `Q.class(a)` tới `Q.class(b)`.
- **`hott_theorems`** — các định lý đã được chứng minh về truyền tải HoTT,
  groupoid đường đi, `ap`, và `PathInt` cụ thể (xem bên dưới).
- **`cubical`** — các phép toán khoảng, `Face`, `comp`, `Glue`.
- **`simplicial`** — `SimplicialSet`, `KanComplex`, `InfinityGroupoid`.
- **`infinity_category`** — `QuasiCategory`, `InfinityFunctor`, `MappingSpace`.
- **`infinity_topos`** — `Sieve`, `GrothendieckTopology`, `InfPresheaf`,
  `InfSheaf`, `InfinityTopos`, `GeometricMorphism`, `DescentObstruction`.
- **`kan_extension`** — `InfLeftKanExtension`, `InfRightKanExtension`,
  `PointwiseKanExtension`.
- **`fibration`** — `GrothendieckFibration`, `CartesianMorphism`.
- **`model_category`** — `QuillenModelStructure`, `WeakEquivalenceClass`,
  `CofibrationClass`, `FibrationClass`, `TrivialCofibration`,
  `TrivialFibration`, `CofibrantObject`, `FibrantObject`,
  `ModelHomotopyCategory`, `QuillenAdjunction`, `QuillenEquivalence`.
- **`operad`** — operad, operad `E_n`, ∞-operad.
- **`number_theory`** (và `number_theory_axioms`) — số tự nhiên Peano,
  số nguyên tố, tính chia hết, số học đồng dư.
- **`coding`** — mã Hamming nhị phân `[7, 4, 3]` và mặt phẳng Fano `PG(2, 2)`
  (xem bên dưới).

### Các định lý Lý thuyết kiểu Đồng luân (`core.math.hott_theorems`) {#homotopy-type-theory-theorems-core-math-hotttheorems}

`core.math.hott_theorems` chứng minh các tính chất về truyền tải (transport),
groupoid đường đi, tính hàm tử và đường đi số nguyên trên các nguyên thủy
trong `core.math.hott` với không một khai báo `axiom` nào:

| Nhóm | Chiến thuật giải | Các định lý đã chứng minh |
| --- | --- | --- |
| Bổ đề truyền tải (`@verify(formal)`) | `proof by cubical` | `transport_concat`, `transport_refl`, `transport_const` |
| Cấu trúc groupoid của kiểu (`@verify(formal)`) | `proof by cubical` | `path_left_identity`, `path_right_identity`, `path_left_inverse`, `path_right_inverse`, `path_assoc`, `path_sym_sym` |
| Tính hàm tử của `ap` (`@verify(formal)`) | `proof by cubical` | `ap_concat`, `ap_sym`, `ap_id`, `ap_compose` |
| `PathInt` cụ thể & các định luật đẳng thức | `proof by auto` | `path_refl_endpoints_equal`, `path_refl_source_is_base`, `path_refl_target_is_base`, `refl_paths_are_refl`, `path_inv_source_is_target`, `path_inv_target_is_source`, `path_inv_inv_source`, `path_inv_inv_target`, `path_trans_source_is_left_source`, `path_trans_target_is_right_target`, `path_trans_refl_right_target`, `path_trans_refl_left_source`, `path_eq_symmetric`, `path_eq_transitive`, `path_eq_congruence_succ`, `succ_injective`, `zero_neq_succ` |

### Mã hóa đại số (`core.math.coding`) {#algebraic-coding-core-math-coding}

`core.math.coding` cài đặt mã Hamming nhị phân hoàn hảo `[7, 4, 3]` trên
`F_2` bằng số học bit thuần túy, cùng với tầng trọng số 3 của nó — mặt phẳng
Fano bảy đường thẳng `PG(2, 2)`. Các từ mã là các mặt nạ bit `Int`, trong đó
tọa độ `j ∈ 1..=7` tương ứng với bit `j - 1` và cột `j` của ma trận kiểm tra
chẵn lẻ `H` là `binary(j)`, nhờ vậy hội chứng (syndrome) của một lỗi đơn bit
tại tọa độ `j` chính bằng `j`.

| Mục | Chữ ký / Giá trị | Ngữ nghĩa |
| --- | --- | --- |
| `HAMMING7_H1`, `HAMMING7_H2`, `HAMMING7_H3` | `0b1010101`, `0b1100110`, `0b1111000` | Các mặt nạ hàng kiểm tra chẵn lẻ của mã Hamming `[7, 4]` |
| `hamming_weight` | `fn(w: Int{>= 0}) -> Int` | Đếm bit bật SWAR không vòng lặp (`result >= 0`) |
| `word_parity` | `fn(w: Int{>= 0}) -> Int` | Trọng số modulo 2 (`0` hoặc `1`) |
| `hamming_syndrome` | `fn(w: Int{>= 0, < 128}) -> Int` | `0` trên các từ mã, hoặc tọa độ `1..=7` của lỗi đơn bit gần nhất duy nhất |
| `hamming_is_codeword` | `fn(w: Int{>= 0, < 128}) -> Bool` | `true` khi và chỉ khi `hamming_syndrome(w) == 0` |
| `hamming_correct` | `fn(w: Int{>= 0, < 128}) -> Int` | Sửa mọi lỗi đơn bit (đồng nhất trên các từ mã) |
| `hamming_encode` | `fn(data: Int{>= 0, < 16}) -> Int` | Bộ mã hóa hệ thống đặt `d0..d3` tại tọa độ `3, 5, 6, 7` và các bit chẵn lẻ tại `1, 2, 4` |
| `hamming_decode_data` | `fn(w: Int{>= 0, < 128}) -> Int` | Trích xuất nhóm 4 bit dữ liệu (`0..15`) từ một từ mã |
| `hamming_codewords` | `fn() -> List<Int>` | Tất cả 16 từ mã theo thứ tự tăng dần |
| `fano_lines` | `fn() -> List<Int>` | Bảy đường thẳng Fano của `PG(2, 2)` dưới dạng mặt nạ từ mã 7-bit trọng số 3 |
| `fano_lines_points` | `fn() -> List<List<Int>>` | Bảy đường thẳng Fano dưới dạng tập con 3 điểm `{p, (p + 1) % 7, (p + 3) % 7}` của `{0..6}` |

Các định lý đã chứng minh (`proof by auto`) trong `core.math.coding`:
`hamming7_perfect_tiling` (các hình cầu bán kính 1 quanh 16 từ mã lát kín duy
nhất toàn bộ 128 từ 7-bit) và `hamming7_weight_census` (phân bố trọng số chính
xác `1, 0, 0, 7, 7, 0, 0, 1`).

```verum
mount core.math.coding.{
    hamming_correct,
    hamming_decode_data,
    hamming_encode,
    hamming_syndrome,
};

fn hamming_roundtrip() {
    let cw = hamming_encode(0b1011);
    let flipped = cw ^ (1 << 4);            // làm hỏng tọa độ 5
    assert_eq(hamming_syndrome(flipped), 5);
    let repaired = hamming_correct(flipped);
    assert_eq(repaired, cw);
    assert_eq(hamming_decode_data(repaired), 0b1011);
}
```

### Mô hình phạm trù và bằng chứng luật {#categorical-models-and-law-evidence}

Một `InfinityCategory` khai báo kiểu đối tượng `Object`, kiểu mũi tên `Arrow`
và các phép toán đầu mút thuần túy `source` và `target`. Đối với `p: &F` với
`F: InfPresheaf<C>`, `p.sections(c)` là kiểu của các tiết diện của tiền bó
(presheaf) đó tại đối tượng `c`. Thu hẹp dọc theo `f: C.Arrow` nhận một
tiết diện kiểu `p.sections(C.target(f))` và trả về một tiết diện kiểu
`p.sections(C.source(f))`. Một tiết diện từ một tiền bó khác hoặc đầu mút
khác cần bằng chứng rằng hai kiểu khớp nhau.

Một site ghép cặp một phạm trù với một tôpô trên phạm trù đó. Cho
`category: C` và `topology: J`, trong đó `J: GrothendieckTopology<C>`,
`Site.new(category, topology)` khởi tạo một `Site<C, J>`. Các phương thức
`category()` và `topology()` của nó mượn các giá trị được cung cấp. Ví dụ,
trên một phạm trù có một đối tượng và mũi tên đồng nhất của nó, tôpô thô
nhất yêu cầu sàng (sieve) phải chứa mũi tên đồng nhất. Tôpô mà mọi sàng
đều phủ cũng chấp nhận sàng rỗng.

Mô hình tận cùng `point_simplicial_set()` cài đặt `InfinityTopos` với một
đối tượng và một mũi tên, cả hai đều có kiểu `()`. Biểu diễn tiền bó của nó
sử dụng phạm trù rỗng. Ở mỗi bậc, họ rỗng duy nhất các thành phần tương ứng
với đơn hình hằng tại đỉnh không. Việc lấy một mặt hoặc một suy biến sẽ từ
chối một đơn hình tại đỉnh khác. Trên mô hình này, `is_presentable()` trả
về `true`, và `is_cocartesian_closed()` kiểm tra hai phép hợp thành của
đánh giá và chuyển vị trên mũi tên duy nhất. Cả hai phương thức đều trả về
`Bool`.
[Mô hình điểm tận cùng](https://github.com/verum-lang/verum/blob/main/core/math/examples.vr)

Một mô hình `SheafInfinityTopos<C>` khai báo `Topology` của nó, một kiểu bó
hóa (sheafification) cho mỗi tiền bó và một kiểu bó biểu diễn được cho phép
nhúng Yoneda của nó. Với một `site: Site<C, X.Topology>`,
`construct_sheaf_topos<C, X>(site)` gọi `X.from_site(site)` và trả về mô
hình `X` do bên gọi lựa chọn.
[Khai báo bó và site](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

Đối với các cấu xạ hình học `f: X → Y` và `g: Y → Z`,
`compose_geometric(f, g)` trả về một cấu xạ từ `X` tới `Z`.
Gọi `apply_direct_image(&simplex)` áp dụng các tác động ảnh xuôi của `f`
rồi tới `g`. Gọi `apply_inverse_image(&simplex)` áp dụng các tác động ảnh
ngược của `g` rồi tới `f`. Hai phạm trù ở giữa phải khớp nhau.
`id_geometric<X>()` cung cấp các tác động đồng nhất bảo toàn đơn hình đầu vào.
Thư viện lưu các khai báo cặp liên hợp và tính khớp trái dưới dạng giá trị
boolean. Việc định giá một ánh xạ đơn hình kiểm tra tác động của nó tại đầu
vào đó.
[Khai báo cấu xạ hình học](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

[`core.math.category`](https://github.com/verum-lang/verum/blob/main/core/math/category.vr)
phơi bày `Category<Obj, Mor>` với các vật mang đối tượng và cấu xạ tường
minh. `Mor` là một kiểu phẳng: `source` và `target` là các phép toán, không
phải các chỉ số ràng buộc những đối tượng nào một cấu xạ kết nối. `compose(f, g)`
có nghĩa là **g sau f**. Chữ ký của nó không cưỡng chế `target(f) == source(g)`;
một mô hình tổng quát phải xử lý tường minh điều kiện miền xác định đó.

Các phương thức `left_identity`, `right_identity` và `associativity` trả về
`Bool`. Chúng là các truy vấn chẩn đoán. Việc tuân thủ giao thức và giá trị
trả về `true` không thiết lập các luật phạm trù phổ quát hay cung cấp các giá
trị chứng minh của nhân chứng minh.

[`core.math.concrete_accessible`](https://github.com/verum-lang/verum/blob/main/core/math/concrete_accessible.vr)
cung cấp `TerminalCategory`, cài đặt `Category<(), ()>`. Nó có một đối tượng
và một mũi tên, nên mọi cặp mũi tên đều hợp thành được. Các phép toán đồng
nhất, hợp thành, nguồn và đích của nó có thể thực thi được; các truy vấn luật
so sánh các biểu thức xây dựng từ các phép toán đó. Kiểm tra mã nguồn, một
bên tiêu thụ phạm trù tổng quát và việc tuần tự hóa/thực thi VBC đều vận
hành mô hình cụ thể này. Nó không phải là cài đặt của Set, Cat hay Top, và
mô-đun không cung cấp nhân chứng phổ quát cho tính khả tiếp cận hay cấu
trúc Grothendieck.

[`core.math.accessible`](https://github.com/verum-lang/verum/blob/main/core/math/accessible.vr)
giữ lại các vật mang trong `AccessibleCategory<Obj, Mor, kappa>` và
`LambdaPresentable<Obj, Mor, C, lambda>`, trong đó `C` phải cài đặt
`Category<Obj, Mor>`. `underlying_object` của một đối tượng trình bày được
trả về `Obj`. Các giao diện này phát biểu các yêu cầu của mô hình; các truy
vấn Boolean của chúng không phải là chứng minh cho tính chính quy, tính trình
bày được hay tính khả tiếp cận. Các khai báo viết dưới dạng `axiom` vẫn là
những giả định tường minh.

[`core.math.category_finite`](https://github.com/verum-lang/verum/blob/main/core/math/category_finite.vr)
lưu trữ các biểu diễn hữu hạn. Việc khởi tạo `FiniteCategory` hay thêm một
mục vào bảng không chứng thực các luật của nó. Các API tra cứu đồng nhất và
hợp thành của nó trả về `Text` rỗng cho các mục bị thiếu, nên bên gọi không
được diễn giải một mục bị thiếu như một phần tử đồng nhất hay hợp thành đã
được thiết lập.

[Trình kiểm tra phạm trù hữu hạn gốc](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/category_algebra.rs)
tách biệt sẽ xác thực một ảnh chụp nhanh biểu diễn hữu hạn. Nó yêu cầu một
phần tử đồng nhất cho mọi đối tượng và một hợp thành cho mọi cặp hợp thành
được, kiểm tra các đầu mút, và kiểm tra các phương trình đồng nhất và kết
hợp. Nó cũng kiểm tra lại các mục bảng đã lưu, bao gồm cả những mục bị ảnh
hưởng bởi việc thay thế một cấu xạ. Trình kiểm tra này không được gọi tự
động bởi API biểu diễn Verum, và thành công đối với một mô hình hữu hạn được
liệt kê không chứng minh cho một khẳng định về một phạm trù vô hạn.

### Nền tảng ∞-Topos {#topos-foundations}

Mô-đun cấp cao `core.math` tái xuất khẩu `OrthomodularLattice` từ
`core.math.algebra`, `MeasurableSpace` từ `core.math.analysis`, và
`SymmetricMonoidalCategory` từ `core.math.category`.

- **`quantum_logic`** — `EpistemicHilbertSpace`, độ đo, giao hoán tử.
- **`giry`** — `ProbabilityMeasure`, đơn tử Giry, `LlmOracle`.
  Dùng `FunctorProposal.new(name, log_prob)` để cung cấp các điểm số theo
  thứ tự từ vựng. `softmax_probs(&proposals)` của oracle trả về một xác suất
  cho mỗi đề xuất theo cùng thứ tự. Ở nhiệt độ 2, các điểm số `2 * ln(3)`,
  không và âm vô cùng cho các xác suất `0.75`, `0.25` và không. Âm vô cùng
  che một đề xuất. Danh sách rỗng tạo ra danh sách rỗng. Danh sách khác rỗng
  phải chứa một điểm số hữu hạn. Phương thức từ chối NaN và dương vô cùng,
  và oracle yêu cầu một nhiệt độ hữu hạn dương.
- **`epistemic`** — đồ thị khẳng định hữu hạn và độ phủ trạng thái.
  `Theory.is_covered_by(&witnesses)` nhận một danh sách các ánh xạ từ ID
  khẳng định tới `EpistemicStatus`. Mỗi khẳng định mục tiêu phải xuất hiện
  trong ít nhất một ánh xạ ở trạng thái bằng hoặc cao hơn trạng thái của nó.
  Các ánh xạ khác nhau có thể làm chứng cho các khẳng định khác nhau. Một
  mục tiêu rỗng được phủ bởi họ rỗng. Một khẳng định mục tiêu đã bị rút lại
  vẫn cần một nhân chứng dưới chính ID của nó.
  [Khai báo lý thuyết và trạng thái](https://github.com/verum-lang/verum/blob/main/core/math/epistemic.vr)

- **`cohesive`** — cấu trúc cố kết: Π ⊣ Disc ⊣ Γ ⊣ coDisc.
- **`day_convolution`** — tích chập Day hữu hạn, đơn vị Yoneda và
  `CognitiveExtension`.
- **`sdg`** — hình học vi phân tổng hợp: `D`, `TangentBundle`,
  `JetBundle`, `DifferentialForm`, `DeRhamComplex`, `SdgConnection`
  (`flat_connection`, `curvature`, `parallel_transport`), và các lớp bọc thức
  `ImModality` / `RhModality`.

#### Kỳ vọng và entropy tương đối {#expectations-and-relative-entropy}

Một `MeasuredSpace` cung cấp `integrate_reference`, thực hiện lấy tích phân
một đại lượng quan sát được vô hướng trên độ đo tham chiếu của nó. Gọi
`Shared.new(space)` một lần và truyền các bản sao của tay cầm đó tới các
hàm mật độ trên cùng độ đo tham chiếu.
`ProbabilityMeasure.new(density, reference)` yêu cầu một mật độ có kiểu
`fn(Float) -> NonNegative`, trong đó `NonNegative` đến từ `core.math.constants`.
Hàm khởi tạo kiểm tra rằng khối lượng tích phân sai khác một tối đa `1e-12`.
`measure.expect(&observable)` gia trọng đại lượng quan sát được bằng mật độ.
Các điểm có mật độ bằng không đóng góp bằng không, ngay cả khi đại lượng
quan sát được tiến ra vô cùng tại đó.

Ví dụ, gán cho các điểm 0 và 1 các trọng số tham chiếu 2 và 1. Các mật độ
`p = (1/8, 3/4)` và `q = (1/4, 1/2)` khi đó cho các xác suất `(1/4, 3/4)` và
`(1/2, 1/2)`. Trung bình của `p` là 0.75. Với logarit tự nhiên,
`kl_divergence(&p, &q)` xấp xỉ 0.130812 và chiều ngược lại xấp xỉ 0.143841.
Một tập hợp có khối lượng `p` dương tại nơi `q` triệt tiêu cho dương vô cùng.
`RadonNikodym.new(q, p)` cho mật độ của `p` đối với `q`, ở đây là 0.5 tại
điểm 0 và 1.5 tại điểm 1. Hàm khởi tạo từ chối khối lượng `p` dương trên một
tập có độ đo `q` bằng không. Đạo hàm của nó nhận giá trị không trên các điểm
triệt tiêu chung.

Một độ đo Dirac định giá đại lượng quan sát được tại điểm của nó. Khởi tạo
một độ đo Dirac bằng `giry_unit(reference, point)`, hoặc dùng
`measure.into_giry()` cho một mật độ. `giry_map(mu, f, target)` tính các kỳ
vọng bằng cách hợp thành đại lượng quan sát được với `f`.
`giry_bind(mu, kernel)` lấy tích phân kỳ vọng có điều kiện của hạt nhân đối
với `mu`. Khởi tạo hạt nhân bằng `MarkovKernel.new(source, target, conditional)`,
sử dụng cùng nguồn dùng chung với `mu`. Để hợp thành hai hạt nhân, hãy dùng
chung đích thứ nhất với nguồn thứ hai.

`core.math.quantum_logic.axiom_antitone(a, b)` và
`axiom_orthomodular_law(a, b)` chấp nhận một `OrthomodularLattice` có
`PartialEq`. Cả hai đều suy ra thứ tự từ `a.meet(b).eq(a)`. Khi `a ≤ b`, hàm
đầu kiểm tra `b⊥ ≤ a⊥` và hàm sau kiểm tra `a ∨ (a⊥ ∧ b) = b`. Cả hai kéo
theo đều đúng khi `a ≤ b` sai. `Bool2` và `Pow2` trong `core.math.examples`
cung cấp phép bằng này.

Trong `core.math.day_convolution`, `Presheaf<C>` mang tay cầm tập tiết diện,
các hàm thu hẹp và tính hàm tử cho một phạm trù nền `C: Category<Int, Int>`.
Gọi `day_conv(base, f, g)` để ghép cặp hai tiền bó trên phạm trù đó. Năm đối
số của `convolve` là phép tích chập được mượn, một nhân chứng được mượn cài
đặt `SmcFull<C>`, đối tượng đích, và hai hàm liệt kê các tiết diện của `f`
và `g` tại một đối tượng. Với mỗi mũi tên từ `a ⊗ b` tới đích, kết quả chứa
một `FactorizationTriple` cho mỗi cặp tiết diện. Các trường công khai của nó
là `obj_a`, `obj_b`, `mor`, `fa` và `gb`. Danh sách này là biểu diễn tự do
của đối cuối (coend). Việc tính chính đối cuối đòi hỏi lấy thương theo phép
đánh chỉ số lại dọc theo các cấu xạ.
[Khai báo tích chập Day](https://github.com/verum-lang/verum/blob/main/core/math/day_convolution.vr)

`cohesive_topos_data<H, M>` nhận một mô hình cài đặt `CohesiveStructure<H>`
và thu thập topos nền, bốn hàm tử, ba phép hợp thành thức (modality) và ba
nhân chứng cặp liên hợp của nó vào một bản ghi `CohesiveToposData<H>`.
`differentially_cohesive_data<H, M>` nhận một mô hình `DifferentiallyCohesive<H>`
và đưa ba thức vi phân cùng hai cặp liên hợp bổ sung của nó vào
`DifferentiallyCohesiveData<H>`. Cả hai đều yêu cầu `H: InfinityTopos`. Mô
hình cung cấp các hàm đồng bộ trên các tay cầm đối tượng số nguyên.

`composed_apply<H>(&modality, &handle)` áp dụng hàm bên trong một lần và
truyền kết quả của nó cho hàm bên ngoài. Thức giữ lại topos bao quanh `H`
đã khai báo của nó. Khi hàm bên trong cộng bốn và hàm bên ngoài nhân ba kết
quả, thức hình dạng hợp thành ánh xạ tay cầm `5` thành `27`.
[Khai báo cố kết](https://github.com/verum-lang/verum/blob/main/core/math/cohesive.vr)

Việc dựng các đối tượng biến đổi và chứng minh các luật cố kết cho một tải
trọng đòi hỏi một mô hình bao quanh cụ thể và các ánh xạ so sánh đã được
kiểm chứng. Các lớp bọc thức trong `sdg` phơi bày các giá trị nền của chúng.
[Khai báo SDG](https://github.com/verum-lang/verum/blob/main/core/math/sdg.vr)

#### Phủ Čech hữu hạn {#finite-čech-covers}

`core.math.infinity_topos.compute_cech_nerve(&cover, target, max_level)`
trả về `Result<CechNerve, CechNerveError>`. Ở bậc `k`, một thành phần gồm
`k + 1` vị trí có thứ tự trong phủ. Chỉ mục biểu diễn các bậc từ 0 đến 5
và chấp nhận tối đa `MAX_CECH_COMPONENTS` (1.000.000) thành phần trên các bậc
được yêu cầu. Nó kiểm tra số lượng trước khi cấp phát bản sao của phủ. Nó
tính từng bộ giá trị riêng lẻ theo yêu cầu.

`component_count(level)` cho biết số lượng bộ. `component(level, ordinal)`
trả về các tay cầm thành viên của chúng theo thứ tự từ điển của vị trí.
`face(level, ordinal, position)` loại bỏ một vị trí, và
`degeneracy(level, ordinal, position)` lặp lại vị trí đó. Các phép toán này
trả về `Maybe`. Các tay cầm bằng nhau ở những vị trí khác nhau giữ các số
thứ tự riêng biệt. Với một phủ `[1001, -12]`, số thứ tự 2 ở bậc 1 biểu thị
`[-12, 1001]`. Các mặt của nó có số thứ tự 0 và 1.

`check_descent(&restrictions, &local_sections, &nerve, candidate)` kiểm tra
một tiết diện toàn cục số nguyên đề xuất của một tiền bó giá trị tập hữu
hạn. Cung cấp một cài đặt `CechRestrictions` có `to_member` thu hẹp ứng viên
về một thành viên phủ. `from_first` và `from_second` của nó thu hẹp hai tiết
diện cục bộ về cùng một phần giao có thứ tự. Một phủ khác rỗng yêu cầu
bậc 1. Phép kiểm tra đối chiếu chính xác toàn bộ các tiết diện cục bộ và
mọi phần giao có thứ tự. Một thất bại chỉ ra dữ liệu bị thiếu hoặc điểm bất
đồng đầu tiên. Thành công sẽ kiểm chứng ứng viên này. Sự tồn tại của một
tiết diện cho mọi họ tương thích, tính duy nhất và hạ bậc cao hơn đòi hỏi
bằng chứng toán học bổ sung.

Bên gọi cung cấp các ánh xạ thu hẹp trước và xử lý `Result` trả về từ
`compute_cech_nerve` trước khi kiểm tra ứng viên.
[Khai báo Čech hữu hạn](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

### Các phần khác {#miscellaneous}

- **`complex`** — số phức (`Complex<T>`).
- **`category_finite`** — biểu diễn phạm trù hữu hạn: các đối tượng, cấu xạ,
  bảng đồng nhất và bảng hợp thành.
- **`bitvec`** — vectơ bit có độ rộng cố định cho phần cứng đã kiểm chứng và mật mã học.
- **`observational`** — lý thuyết kiểu quan sát (`OttType`, `OttValue`, `OttEqResult`).
- **`examples`** — các cài đặt tham chiếu minh họa bao quát các tầng đại số,
  phạm trù, đơn hình và tôpô.
- **`internal`** — `core.math.bytecode.FunctionBody` xuất khẩu VBC tuyến tính
  cho số học vô hướng, đếm bit và siêu dữ liệu tensor. `core.math.mlir.MLIRBuilder`
  xuất khẩu MLIR vô hướng. `emit` suy diễn kiểu kết quả và `emit_typed` kiểm
  tra kiểu được yêu cầu. Cả hai bộ dựng đều kiểm tra kiểu toán hạng và quyền
  sở hữu trước khi nối thêm một lệnh. Dùng `finish` để xuất các byte hoặc
  văn bản mô-đun mà không thực thi mã đã sinh.

  Trong `core.math.internal`, `ffi_symbol` tra cứu chính xác một cặp thư viện
  và ký hiệu trong các mục `FFIExport` bạn cung cấp. Kết quả thiếu hoặc trùng
  lặp sẽ trả về lỗi. `ffi_call_raw` kiểm tra số lượng đối số trước khi gọi bộ
  chuyển đổi đã đăng ký. Bộ chuyển đổi nhận từ không đến ba đối số `USize` và
  trả về một `USize`. Việc tra cứu không bao giờ nạp một thư viện hoặc coi
  một số nguyên như một địa chỉ hàm.

  `copy_bytes` và `fill_bytes` xác thực toàn bộ phạm vi trước khi ghi. Đối
  với các phạm vi chồng lấn trong cùng một lát cắt byte khả biến, dùng
  `copy_bytes_within`. Hàm `compare_bytes` so sánh các byte không dấu, kể cả
  các số không. Các phạm vi không hợp lệ trả về `Result.Err(ByteSpanError)`.

  `Value.from_int(n)` trả về một `IntegerValue`. Số nguyên có dấu 48 bit nằm
  vừa trong một từ VBC. Ngoài phạm vi này, giá trị sở hữu một tải trọng `I64`.
  Gọi `to_int()` để khôi phục con số ban đầu. Một chỉ số bảng VM không hợp
  lệ khi làm từ nội tuyến.

- **`simple` / `advanced`** — API tiện lợi / API tinh chỉnh chi tiết.
  `core.math.advanced.Workspace.from_buffer(&mut bytes, first, length)` mượn
  một khoảng của một `List<Byte>` sẵn có. Nó trả về `Maybe.Some(workspace)`
  khi khoảng đó nằm vừa trong danh sách đã khởi tạo và các byte của nó chiếm
  các địa chỉ liên tiếp. Một khoảng rỗng là hợp lệ. Các vị trí vượt ngoài
  biên và các khoảng khác rỗng gồm các khe byte cỡ từ trả về `Maybe.None`.
  Không gian làm việc sử dụng vùng lưu trữ có thể định địa chỉ trên máy chủ
  được cung cấp.

  `workspace.alloc(size, alignment)` trả về một lát cắt khả biến có kích
  thước chính xác `size` byte. Căn chỉnh (alignment) là một lũy thừa dương
  của hai đo tại địa chỉ lưu trữ thực tế, bao gồm vị trí bắt đầu của một
  lát cắt con. Không đủ chỗ và căn chỉnh không hợp lệ trả về `Maybe.None` và
  bảo toàn con trỏ hiện tại. Một yêu cầu không byte có thể tiêu thụ phần đệm
  căn chỉnh. Vùng lưu trữ rỗng không có địa chỉ byte hỗ trợ căn chỉnh bằng một.
  `capacity()` báo cáo độ dài ban đầu, `used()` bao gồm cả phần đệm và
  `remaining()` báo cáo không gian còn khả dụng. Sau lần sử dụng cuối cùng
  của một lát cắt đã trả về, `reset()` làm cho toàn bộ bộ đệm khả dụng trở
  lại và bảo toàn nội dung của nó.

  Để thực hiện các lần cấp phát giữ chỗ liên tiếp, hãy truyền không gian làm
  việc tới một hàm nhận `&mut Workspace`. Một lần gọi `alloc` trực tiếp thứ
  hai trên một không gian làm việc cục bộ được trích xuất từ `Maybe.Some` có
  thể báo `E312` ngay cả sau lần sử dụng cuối cùng của lát cắt đầu tiên.
- **`tactics`** — thư viện chiến thuật (tactic) cho tự động hóa chứng minh.

---

## Các gói nền tảng và khung làm việc {#foundational-and-framework-packages}

Song hành cùng các tầng tính toán khoa học và toán học thuần túy, `core.math`
chứa bốn thư mục con và một tập hợp các mô-đun MSFS và Diakrisis cấp cao hỗ
trợ siêu phân loại hình thức, kiểm toán biên chứng minh và tương tác chéo giữa
các khung làm việc.

:::info{title="Phân biệt định lý đã chứng minh với tiên đề @framework"}
Các mô-đun trong nhánh này kết hợp hai loại khai báo tách biệt:

- **Các khai báo `theorem` đã chứng minh** được giải phóng bởi ngăn xếp kiểm
  chứng của Verum (`proof by auto`, `proof by cubical`, v.v.) và không đưa vào
  giả định ngoài nào ngoài các ký hiệu mà chúng trích dẫn.
- **Các khai báo `axiom` gắn `@framework(<corpus>, "<citation>")`** là các
  định đề biên tin cậy tường minh trích dẫn kết quả từ tài liệu toán học bên
  ngoài. Mọi phụ thuộc bắc cầu vào một tiên đề `@framework` đều được ghi nhận
  trong chứng chỉ chứng minh và được liệt kê bởi `verum audit --framework-axioms`.
:::

### Các thư mục con dưới `core/math/` {#subdirectories-under-core-math}

| Thư mục con | Ring | Nội dung | Định lý đã chứng minh so với tiên đề `@framework` |
| --- | --- | --- | --- |
| `frameworks/` | Ring 5 (`frameworks.msfs.key_symbols` ở Ring 2) | Các gói trích dẫn ngoài: `lurie_htt`, `schreiber_dcct`, `connes_reconstruction`, `petz_classification`, `arnold_catastrophe`, `baez_dolan`, `diakrisis` (bộ siêu phân loại), `diakrisis_biadjunction`, `diakrisis_stack_model`, `diakrisis_extensions`, `diakrisis_acts`; các thư mục con lồng nhau `owl2_fs/` (Ngữ nghĩa trực tiếp W3C OWL 2 qua `types`, `count`, `object_property`, `data_range`, `class_expr`, `class_axiom`, `object_property_axiom`, `data_property_axiom`, `datatype_definition`, `key`, `assertion`), `msfs/` (`baseline`, `key_symbols`, `self_containment`, `strcat`, `axis_surface`), `bounded_arithmetic/` (`v_0`, `v_1`, `s_2_1`, `v_np`, `v_ph`, `i_delta_0`); và danh mục thời gian chạy `registry` (`FrameworkClass`, `FrameworkRecord`, `FrameworkRegistry`, `populate_canonical_standard`, `populate_diakrisis_extensions`, `populate_msfs_catalogue`, `populate_bounded_arithmetic_family`, `populate_full_canonical`, `registry_meta_classifier_unique`). | Hầu như toàn bộ là tiên đề `@framework` ghép với các hàm trợ giúp sổ đăng ký thuần túy tại thời gian chạy (`registry.vr`). |
| `foundations/` | Ring 5 | `self_recognition` — bản phản chiếu tham số hóa bằng nhân chứng của các quy tắc nhân Verum (`k_refine_depth_strict_comprehension`, `k_univ_predicative_hierarchy`, `k_pos_strict_positivity_blocks_berardi`, `k_norm_strong_normalisation_under_prop_axioms`, `k_fwax_prop_only_admission`, `k_adj_unit_identity`, `k_adj_counit_identity`, `ladder_nu_strict_monotonicity`, `articulation_hygiene_no_overlap`). | Chỉ có tiên đề `@framework(diakrisis, ...)` (không có khai báo `theorem` đã chứng minh). |
| `rich_s/` | Ring 2 | Các vật mang Siêu lý thuyết Giàu hợp lý `(R1)`–`(R5)` (`conditions`: `RichS`, `RobinsonQInterpretation`, `ModelInU2`, `GodelCoding`, `AccessibilityWitness`, `LambekScottAdjunction`), các thành viên chuẩn tắc (`examples`: ZFC, NBG, MLTT, CIC, HoTT, Cubical HoTT, linear+!, Eff, Lurie ∞-topos, cohesive, NCG, motivic), và các phản nhân chứng độc lập (`non_examples`). | Chỉ có tiên đề `@framework(msfs, ...)`. |
| `s_definable/` | Ring 2 | Lớp `S_S` gồm các cấu trúc định nghĩa được bởi S (`class_s_s`: `SSMembership`, `RefinedSSMembership`), các tiên đề Bổ đề 3.4 và vật mang (`axioms`, `lemma_3_4`: `FormallySDefinable`), và `theorems`. | Hỗn hợp: `class_s_s` và `axioms` khai báo các tiên đề `@framework(msfs, ...)`; `lemma_3_4.vr` tái xuất các tiên đề đó và chứng minh `msfs_lemma_3_4_outputs_in_s_s_global`; `theorems.vr` chứng minh `msfs_ss_local_implies_global`, `msfs_ss_either_flag_implies_global`, và `msfs_refined_ss_depth_nonneg`. |

### Các mô-đun Diakrisis và MSFS cấp cao {#top-level-diakrisis-and-msfs-modules}

| Mô-đun | Ring | Các kiểu chính & vật mang thực thi được | Biên `theorem` đã chứng minh so với `axiom` `@framework` |
| --- | --- | --- | --- |
| `core.math.strata` | Ring 2 | `MathObject`, `Stratum` (`L_Fnd`, `L_Cls`, `L_Cls_top`, `L_Abs`), `math_stratum_tag`, các nhân chứng kiến thiết (`StratumDefinabilityWitness`, `StratumMembershipWitness`, `StratumExclusionWitness`, `EmptyStratumRefutation`, `NonCollapseWitness`, `StrictInclusionWitness`, `ConcreteStrictInclusionWitness`, `infty_cosmoi_no_max1_witness`, `strata_non_vacuity_witness`) | Chỉ có tiên đề `@framework(msfs, ...)` (Mệnh đề 2.2 / 2.3 và bác bỏ `L_Abs = ∅`) |
| `core.math.stack_model` | Ring 3 | `Universe`, `universe_as_text`, `universe_eq`, `universe_lt`, `StackArticulation` | Chỉ có tiên đề `@framework(diakrisis, ...)` (nâng vũ trụ `κ_1 → κ_2`, phản chiếu Drake, tính không biểu diễn được, cận chặt 2-không-đạt-tới) |
| `core.math.meta_cls` và `core.math.meta_cls_theorems` | Ring 2 | `MetaClsWitness`, `MetaClsTopWitness`, `CanonicalMaxClassifierWitness`, `CanonicalPhiFWitness`, `EssentialSurjectivityPhiFWitness`, `FullFaithfulPhiFWitness`, `WhiteheadLiftWitness`, `MetaCategoricityWitness`, `StructuralMultiplicityWitness` | Tách biệt: `meta_cls.vr` khai báo các tiên đề bước `@framework(msfs, ...)`; `meta_cls_theorems.vr` chứng minh `msfs_theorem_9_3_meta_categoricity_full`, `msfs_theorem_9_4_structural_multiplicity_full`, và `msfs_theorem_9_6_meta_classification_stabilization_full` dưới dạng `theorem` trên các nhân chứng đó |
| `core.math.syn_mod_axioms` và `core.math.syn_mod` | Ring 2 | Các vật mang phạm trù `Syn(F)` / `Mod(F)` và cầu nối tính khả tiếp cận | Tách biệt: `syn_mod_axioms.vr` khai báo các tiên đề `@framework(msfs, ...)`; `syn_mod.vr` chứng minh `msfs_definition_3_3_o2_via_accessibility` và `syn_mod_lemma_3_4_steps_2_3` dưới dạng `theorem` |
| `core.math.absolute_layer` | Ring 2 | `FSWitness`, `Pi4Witness`, `Pi3MaxWitness`, `RefinedLAbsWitness`, `sample_fs_non_vacuity_witness` | Chỉ có tiên đề `@framework(msfs, ...)` (Định nghĩa 4.4 và các cầu nối bước AFN-T) |
| `core.math.dual_absolute_layer` và `core.math.dual_absolute_layer_theorems` | Ring 2 | `DualConditionFS`, `DualConditionPi4`, `DualConditionPi3Max`, `DualLAbsCandidate`, `AcOcMoritaDualityWitness`, và các giao thức bước nhân chứng | Tách biệt: `dual_absolute_layer.vr` khai báo các tiên đề `@framework(msfs, ...)`; `dual_absolute_layer_theorems.vr` chứng minh `msfs_theorem_10_4_ac_oc_morita_duality_full` dưới dạng `theorem` |
| `core.math.diakrisis_primitive` | Ring 2 | `DiakrisisPrimitive`, `RefinedDiakrisisPrimitive`, `CanonicalDiakrisisPrimitive`, `canonical_diakrisis_primitive`, `canonical_refined_diakrisis_primitive` | `theorem` đã chứng minh (`diakrisis_refined_t_alpha_rank_nonneg`); không có khai báo `axiom` |
| `core.math.open_question` | Ring 2 | `OpenQuestionStatus` (`OqClosed`, `OqOpen`, `OqClosedByLP`), `OpenQuestion`, `ConcreteOpenQuestion`, `open_question_is_closed_status`, `open_question_is_open_status`, `msfs_open_question_q1`..`q5`, `msfs_open_questions_registry` | `theorem` đã chứng minh (`open_question_status_dichotomy`); không có khai báo `axiom` |

---

## Xem thêm {#see-also}

- **[simd](/vi/docs/stdlib/simd)** — các vectơ SIMD được `math.tensor` sử dụng bên dưới.
- **[intrinsics](/vi/docs/stdlib/intrinsics)** — các hàm nguyên thủy CPU/GPU thô.
- **[theory_interop](/vi/docs/stdlib/theory-interop)** — sổ đăng ký lý thuyết, dịch thuật, kiểm toán tính nhất quán và tọa độ MSFS tiêu thụ `math.infinity_topos`, `math.kan_extension`, và `math.giry`.
- **[action](/vi/docs/stdlib/action)** — các thực thi phía DC và danh mục đơn tử Kleisli ghép cặp với `core.math`.
- **[architecture](/vi/docs/stdlib/architecture)** — nền tảng `@arch_module` và các chú thích tầng MSFS.
- **[proof](/vi/docs/stdlib/proof)** — các chứng chỉ chứng minh kiểm chứng nghĩa vụ của mô-đun toán học.
- **[Kiểm chứng → cubical & HoTT](/vi/docs/verification/cubical-hott)** — các kiểu đường đi hình khối được mô hình hóa bởi `math.hott` và `math.hott_theorems`.
- **[Kiểm chứng → tiên đề khung](/vi/docs/verification/framework-axioms)** — kiểm toán các định đề `@framework` trong `core.math.frameworks`.
