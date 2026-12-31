---
sidebar_position: 1
title: "math（數學）"
description: "分層數學堆疊 — libm、線性代數、微積分、張量、自動微分、神經網路、狀態空間模型、代理與純數學。"
status: partial
status_detail: "直譯器一致性測試在 core-tests/math/{integers, random, agent, big_uint, bitvec, linalg, observational, strata}（complete）下通過，而科學計算（包含 advanced、autodiff、checked、complex、internal、tensor）、神經網路／SSM／代理、純數學與 ∞-拓樸斯（absolute_layer、algebra、analysis、category、cohesive、cubical、day_convolution、diakrisis_primitive、dual_absolute_layer、fibration、giry、graph、hott、infinity_category、infinity_topos、kan_extension、logic、model_category、operad、quantum_logic、sdg、simplicial、topology）以及基礎框架子樹（arnold_catastrophe、baez_dolan、connes_reconstruction、diakrisis、lurie_htt、msfs、owl2_fs、petz_classification、registry、schreiber_dcct）具備 partial 直譯器涵蓋；原生 AOT 對等性則另行追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/math"
canonicalSha256: "7f543f8082c00c46"
slug: "/zh-tw/docs/stdlib/math"
---

# `core.math` — 數學 {#core-math-mathematics}

`core.math` 是 Verum 的分層數學程式庫：包含一個 10 層的科學計算堆疊，以及純數學、∞-拓樸斯與基礎架構分支。它完全不依賴 libm —— 每個純量、超越函式與線性代數常式皆以 Verum 建構於 CPU 內建指令（intrinsics）之上。

- **環層級（Ring layers）**（`core/rings.toml`）：
  - **Ring 2 (`data`)**：核心數學堆疊（`core.math` 與 `core.math.frameworks.msfs.key_symbols`）。
  - **Ring 3 (`runtime`)**：執行期與向量橋接子模組（`core.math.distributed`、`core.math.random_vec`、`core.math.stack_model`）。
  - **Ring 5 (`domain`)**：外部框架公理目錄與自我識別（`core.math.frameworks`、`core.math.foundations`）。
- **掛載路徑：** `core.math` 會重新匯出第 0–7 層的常用項目，您也可以直接匯入個別子模組（例如 `core.math.linalg`、`core.math.calculus`、`core.math.big_uint`、`core.math.coding`、`core.math.hott` 或 `core.math.frameworks`）。
- **何時選擇 `core.math` 與其他替代方案：** 需要便利的張量／訓練輔助函式時請用 `core.math.simple`；需要顯式分塊（tiling）、緩衝區與自訂 CPU 核心時請用 `core.math.advanced`；需要原始可攜式 SIMD 通道請用 `core.simd`；需要純量偽隨機或密碼學安全亂數產生器則請用 `core.random`。

## 選擇 `core.math` 領域 {#choosing-a-math-domain}

| 工作負載 | 建議起步模組 | 環層級 | 典型進入點 |
|---|---|---|---|
| 純量數學、整數算術、大整數、位元向量 | `constants`, `elementary`, `integers`, `ieee754`, `big_uint`, `bitvec` | Ring 2 | `f64_decompose`, `BigUint`, 歐幾里得／向下／向上取整除法 |
| 向量、矩陣、分解、數值微積分 | `linalg`, `calculus`, `complex` | Ring 2 | 矩陣運算、轉置、數值積分／微分 |
| 張量、自動微分、神經網路、狀態空間模型（SSM） | `tensor`, `autodiff`, `differentiable`, `nn`, `ssm`, `gpu` | Ring 2 | `DynTensor`, 前向／反向自動微分、網路層 |
| 分散式集合通訊與向量 PRNG | `distributed`, `random_vec` | Ring 3 | 集合通訊中繼資料、可分裂向量 RNG |
| 純數學、HoTT/立方型別論、∞-拓樸斯與框架公理 | `algebra`, `category`, `hott`, `cubical`, `infinity_topos`, `frameworks/*` | Ring 2 / Ring 5 | 路徑、纖維化、認識論理論、OWL 2 FS |

## 快速入門 {#quick-start}

可直接掛載特定的子模組——以下使用 `core.math.integers` 執行歐幾里得／向下取整除法與數論運算：

```verum
mount core.math.integers.{div_floor, div_euclidean, mod_euclidean, gcd};

fn main() {
    assert_eq(div_floor(-7, 3), -3);
    assert_eq(div_euclidean(-7, 3), -3);
    assert_eq(mod_euclidean(-7, 3), 2);
    assert_eq(gcd(48, 18), 6);
}
```

## 模組狀態 {#module-status}

每個經稽核的 `core.math.*` 模組皆依循[共用狀態慣例](./status-convention.md#status-keywords)，於 `core-tests/math/` 追蹤其一致性狀態：

| 模組 | 狀態 | 一致性測試套件 |
|---|---|---|
| `integers.vr` | **complete** | [core-tests/math/integers](https://github.com/verum-lang/verum/tree/main/core-tests/math/integers) — `DivMode` 變體、歐幾里得／向下／向上取整除法、GCD/LCM 與模數算術 |
| `random.vr` | **complete** | [core-tests/math/random](https://github.com/verum-lang/verum/tree/main/core-tests/math/random) — `RandomKey` 建構與可分裂 PRNG 金鑰操作 |
| `agent.vr` | **complete** | [core-tests/math/agent](https://github.com/verum-lang/verum/tree/main/core-tests/math/agent) — `AgentRole` 與代理狀態原語 |
| `big_uint.vr` | **complete** | [core-tests/math/big_uint](https://github.com/verum-lang/verum/tree/main/core-tests/math/big_uint) — `BigUint` 任意精度無號算術 |
| `bitvec.vr` | **complete** | [core-tests/math/bitvec](https://github.com/verum-lang/verum/tree/main/core-tests/math/bitvec) — 固定寬度位元向量建構函式與運算 |
| `linalg.vr` | **complete** | [core-tests/math/linalg](https://github.com/verum-lang/verum/tree/main/core-tests/math/linalg) — 矩陣轉置與線性代數資料介面 |
| `observational.vr` | **complete** | [core-tests/math/observational](https://github.com/verum-lang/verum/tree/main/core-tests/math/observational) — 觀察型別論 `OttType` 介面 |
| `strata.vr` | **complete** | [core-tests/math/strata](https://github.com/verum-lang/verum/tree/main/core-tests/math/strata) — MSFS 分層 `Stratum` 變體與標籤 |
| `tensor.vr` | **partial** | [core-tests/math/tensor](https://github.com/verum-lang/verum/tree/main/core-tests/math/tensor) — 直譯器與 AOT 上的位元組跨距、整數載體、儲存空間所有權、轉型、跨步視圖與邊界檢查 |
| `ieee754_deterministic.vr` | **partial** | [core-tests/math/ieee754_deterministic](https://github.com/verum-lang/verum/tree/main/core-tests/math/ieee754_deterministic) — `exp`、`exp2`、`expm1`、`ln` 與 `log2` 的逐位元精確比較 |
| `autodiff.vr` | **partial** | [core-tests/math/autodiff](https://github.com/verum-lang/verum/tree/main/core-tests/math/autodiff) — 前向／反向自動微分（automatic differentiation）子集 |
| `distributed.vr` | **partial** | [core-tests/math/distributed](https://github.com/verum-lang/verum/tree/main/core-tests/math/distributed) — 集合通訊型別與中繼資料 |
| `simple.vr` | **partial** | [core-tests/math/simple](https://github.com/verum-lang/verum/tree/main/core-tests/math/simple) — 直譯器與 AOT 下的有號極值、平手（tie）處理與量值 |
| `checked.vr` | **partial** | [core-tests/math/checked](https://github.com/verum-lang/verum/tree/main/core-tests/math/checked) — `CheckedResult` 與已檢查／飽和 `Int64` 運算 |
| `category_finite.vr` | **partial** | [core-tests/math/category_finite](https://github.com/verum-lang/verum/tree/main/core-tests/math/category_finite) — 有限範疇、物件、態射與合成查表 |
| `advanced.vr`, `bits.vr`, `bytecode.vr`, `coding.vr`, `complex.vr`, `concrete_accessible.vr`, `constants.vr`, `examples.vr`, `ffi.vr`, `internal.vr`, `mlir.vr`, `tactics.vr` | **partial** | [core-tests/math/advanced](https://github.com/verum-lang/verum/tree/main/core-tests/math/advanced), [core-tests/math/bits](https://github.com/verum-lang/verum/tree/main/core-tests/math/bits), [core-tests/math/bytecode](https://github.com/verum-lang/verum/tree/main/core-tests/math/bytecode), [core-tests/math/coding](https://github.com/verum-lang/verum/tree/main/core-tests/math/coding), [core-tests/math/complex](https://github.com/verum-lang/verum/tree/main/core-tests/math/complex), [core-tests/math/concrete_accessible](https://github.com/verum-lang/verum/tree/main/core-tests/math/concrete_accessible), [core-tests/math/constants](https://github.com/verum-lang/verum/tree/main/core-tests/math/constants), [core-tests/math/examples](https://github.com/verum-lang/verum/tree/main/core-tests/math/examples), [core-tests/math/ffi](https://github.com/verum-lang/verum/tree/main/core-tests/math/ffi), [core-tests/math/internal](https://github.com/verum-lang/verum/tree/main/core-tests/math/internal), [core-tests/math/mlir](https://github.com/verum-lang/verum/tree/main/core-tests/math/mlir), [core-tests/math/tactics](https://github.com/verum-lang/verum/tree/main/core-tests/math/tactics) |
| `differentiable.vr`, `gpu.vr`, `guardrails.vr`, `nn.vr`, `rag.vr`, `random_vec.vr`, `ssm.vr` | **partial** | [core-tests/math/differentiable](https://github.com/verum-lang/verum/tree/main/core-tests/math/differentiable), [core-tests/math/gpu](https://github.com/verum-lang/verum/tree/main/core-tests/math/gpu), [core-tests/math/guardrails](https://github.com/verum-lang/verum/tree/main/core-tests/math/guardrails), [core-tests/math/nn](https://github.com/verum-lang/verum/tree/main/core-tests/math/nn), [core-tests/math/rag](https://github.com/verum-lang/verum/tree/main/core-tests/math/rag), [core-tests/math/random_vec](https://github.com/verum-lang/verum/tree/main/core-tests/math/random_vec), [core-tests/math/ssm](https://github.com/verum-lang/verum/tree/main/core-tests/math/ssm) — 可微載體、GPU 描述子、神經網路 `Module` 協定、RAG／護欄／SSM 原語與向量 PRNG |
| `absolute_layer.vr`, `accessible.vr`, `algebra.vr`, `analysis.vr`, `category.vr`, `cohesive.vr`, `cubical.vr`, `day_convolution.vr`, `diakrisis_primitive.vr`, `dual_absolute_layer.vr`, `epistemic.vr`, `fibration.vr`, `giry.vr`, `graph.vr`, `hott.vr`, `infinity_category.vr`, `infinity_topos.vr`, `kan_extension.vr`, `logic.vr`, `meta_cls.vr`, `model_category.vr`, `open_question.vr`, `operad.vr`, `quantum_logic.vr`, `sdg.vr`, `simplicial.vr`, `stack_model.vr`, `syn_mod_axioms.vr`, `topology.vr`, `rich_s/conditions`, `s_definable/class_s_s` | **partial** | [core-tests/math](https://github.com/verum-lang/verum/tree/main/core-tests/math) 中的純數學、∞-拓樸斯與範疇論測試套件，涵蓋代數／拓樸／分析結構、HoTT／立方路徑、凝聚模態、Kan 擴張、Day 摺積、量子邏輯密度矩陣、單純／模型／∞-範疇／∞-拓樸斯協定、Giry σ-代數、合成微分幾何以及認識論／Diakrisis／MSFS 載體見證 |
| `frameworks/*`（`arnold_catastrophe`, `baez_dolan`, `connes_reconstruction`, `diakrisis`, `lurie_htt`, `msfs/{baseline, key_symbols, self_containment, strcat}`, `owl2_fs/{mod, count, types}`, `petz_classification`, `registry`, `schreiber_dcct`） | **partial** | [core-tests/math/frameworks](https://github.com/verum-lang/verum/tree/main/core-tests/math/frameworks) 中的框架公理載體測試套件，涵蓋突變分類、認識論標籤、OWL 2 FS 種類／計數、規範框架登錄唯一性以及範疇／幾何見證協定 |

## 層級總覽 {#layer-overview}

`core/math/` 中的扁平子模組皆為單一 `.vr` 檔案（結尾不帶 `/`）；僅 `frameworks/`、`foundations/`、`rich_s/` 與 `s_definable/` 為子目錄。

```text
Layer 9  代理、護欄與 RAG                        agent  guardrails  rag
Layer 8  狀態空間模型與分散式運算                ssm  distributed (Ring 3)
Layer 7  神經網路                               nn
Layer 6  自動微分                               differentiable  autodiff
Layer 5  GPU / 加速器                           gpu
Layer 4  張量系統                               tensor
Layer 3  數值分析與向量隨機抽樣                  calculus  random_vec (Ring 3)  (純量 PRNG: core.random.deterministic)
Layer 2  線性代數（BLAS 風格）                   linalg
Layer 1  純量數學                               constants  elementary  hyperbolic  special
Layer 0  基礎設施                               ieee754  ieee754_deterministic  integers  bits  checked  libm  big_uint
```

**純數學：** `algebra`、`category`、`category_finite`、
`accessible`、`concrete_accessible`、`topology`、`analysis`、
`analysis_axioms`、`logic`、`hott`、`hott_theorems`、`cubical`、
`simplicial`、`infinity_category`、`infinity_topos`、`kan_extension`、
`fibration`、`model_category`、`operad`、`number_theory`、
`number_theory_axioms`、`coding`、`graph`。

**∞-拓樸斯基礎：** `quantum_logic`、`giry`、`epistemic`、
`cohesive`、`day_convolution`、`sdg`。

**基礎與框架套件：** 子目錄 `frameworks/`、
`foundations/`、`rich_s/`、`s_definable/`，以及頂層 Diakrisis 與
MSFS 模組（`strata`、`stack_model`、`meta_cls`、`meta_cls_theorems`、
`syn_mod`、`syn_mod_axioms`、`absolute_layer`、`dual_absolute_layer`、
`dual_absolute_layer_theorems`、`diakrisis_primitive`、`open_question`）。

**其他：** `complex`、`bitvec`、`observational`、`examples`、
`internal`、`bytecode`、`mlir`、`simple`、`advanced`、`tactics`。

---

## Layer 0 — 基礎設施 {#layer-0-foundation}

### `math.ieee754` {#math-ieee754}

分解函式會回傳包含三個公開欄位的記錄：`sign` 為負號位元時為 `true`；`exponent` 為無號偏移指數（biased exponent）欄位；`mantissa` 包含儲存的小數位元。對應的組合函式則接受如下所示的記錄型別。

| 格式 | 分解 | 記錄 | 組合 |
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

`classify` 與 `classify_f32` 可區分零、次正規數（subnormal）、正規數（normal）、無窮大與 NaN 值。此模組亦提供對應的述詞，以及 `signbit` 與 `copysign`。對於 binary64，`next_up` 與 `next_down` 會回傳選定方向上的相鄰可表示值。`ulp_distance` 會計算可表示步數，將正零與負零視為相等，若任一輸入為 NaN 則回傳 `UInt64.MAX`。

內建函式 `core.intrinsics.conversion.f64_from_bits` 會將 `UInt64` 重新解譯為 binary64。原生位元轉換與序列化浮點數常數會保留全部 64 個位元，包含 NaN 酬載（payload）。

直譯器暫存器會保留每個有限值、無窮大與發信 NaN（signalling NaN）。對於靜默 NaN（quiet NaN），正負號與低 48 個小數位元永遠會保留。高三位酬載位元（小數位元 50 至 48）決定哪些靜默 NaN 能精確容納。當這些位元皆為零時，正靜默 NaN 可精確容納；當數值為零至六時，負靜默 NaN 可精確容納。對於其餘兩種情況，顯式位元轉換或浮點數常數載入會回報暫存器限制。算術運算結果、自指令碼或外部呼叫匯入的浮點數，以及從緊湊儲存區讀取的浮點數，在 `f64_to_bits` 觀察該值時，這三個位元可能已被清除。

### `math.ieee754_deterministic` {#math-ieee754deterministic}

此模組匯出 `sqrt(x: Float) -> Float` 與 `sqrtf(x: Float32) -> Float32`。兩者皆保留零的正負號；正無窮大回傳正無窮大，非零負數輸入則回傳 NaN。直譯器與原生程式碼皆以宣告精度執行平方根運算。

`hypot(x, y)` 與 `hypotf(x, y)` 計算二維向量的長度。若任一分量為無窮大，即使另一分量為 NaN，結果仍為正無窮大；兩個零分量則得出正零。

`cbrt(x)` 與 `cbrtf(x)` 計算實數立方根。它們保留零與無窮大的正負號，並接受有限負數輸入。

這四個函式皆對整數有效位數（significands）進行運算，並對最近的可表示結果做單次捨入（遇平手時取偶數有效位數）。結尾為 `f` 的函式接受並回傳 `Float32`，另外兩個則使用 `Float`（binary64）。

自然指數函式 `exp(x)` 計算 *e* 的 *x* 次方；以二為底的指數函式 `exp2(x)` 計算二的 *x* 次方。兩者皆使用 binary64。對應的 binary32 函式為 `expf(x)` 與 `exp2f(x)`。這四個函式對正零或負零皆回傳 1，對負無窮大回傳 0，對正無窮大回傳正無窮大；NaN 輸入則產生 NaN。

請使用 `expm1(x)` 計算 *e* 的 *x* 次方減一，或使用 `expm1f(x)` 處理 binary32。這些函式會在捨入前先減一，以保留接近零的小數值結果（若先捨入指數結果，可能會直接得出精確的 1）。兩者皆保留零的正負號；負無窮大對應至 −1，正無窮大對應至正無窮大，NaN 對應至 NaN。

此實作使用整數算術為結果建立上下界（bounds）。對於自然指數，它會先在減去 ln(2) 的倍數後包絡餘數，並逐步提高精度，直到兩個端點捨入至相同數值為止（包括次正規數結果）。若在端點達成一致前即耗盡精度預算，該運算會觸發 panic。

其餘的三角函式（`sin`、`cos`、`tan`、`asin`、`acos`、`atan`、`atan2`）、雙曲函式（`sinh`、`cosh`、`tanh`）、對數函式（`ln`、`log2`、`log10`、`ln1p`）及冪函式（`pow`）——連同其 binary32 `*f` 對應函式——同樣以純 Verum 實作於 `core/math/ieee754_deterministic.vr`，使用僅建構於已註冊之 `sqrt_f64`/`sqrt_f32` 與 `f{32,64}_{to,from}_bits` 內建指令上的自適應定點包絡（adaptive fixed-point enclosures）。若需要更快且不嚴格要求位元精確捨入的通用超越函式，請參閱 `core.math.libm` 或 `core.math.elementary`。

### `math.integers` {#math-integers}

```verum
public type DivMode is Truncate | Floor | Ceiling | Euclidean;

div_floor(a, b)         div_ceiling(a, b)
div_euclidean(a, b)     mod_euclidean(a, b)   mod_floor(a, b)
div(a, b, mode: DivMode)                      divmod(a, b) -> (q, r)

gcd(a, b) -> Int        gcd_binary(a, b) -> Int      lcm(a, b) -> Int
gcd_extended(a, b) -> (gcd, x, y)                  // ax + by = gcd
mod_inverse(a, m) -> Maybe<Int>
pow_mod(base, exp, m) -> Int                       // core.math.number_theory 提供 mod_pow
```

`gcd`、`gcd_binary` 與 `lcm` 回傳非負有號整數；若結果超過 `Int.MAX` 則會觸發 panic。具檢查機制的 `try_gcd` 與 `try_lcm` 則回傳 `Maybe<Int>`。例如，`try_gcd(Int.MIN, -12)` 回傳 `Some(4)`，而 `lcm(0, Int.MIN)` 回傳零。

`gcd_magnitude(a, b)` 以 `UInt64` 回傳精確的公因數，亦可透過 `core.math.number_theory.gcd` 取得。對於 `(Int.MIN, 0)`，公因數為 9223372036854775808。若要計算回傳 `UInt64` 結果的最小公倍數，請使用 `try_lcm_magnitude(a, b)`；一旦乘積超過 `UInt64.MAX` 便會回傳 `None`。

`core.math.number_theory.prime_factors` 會分解絕對值並依重數重複列出每個質因數；對於 `Int.MIN` 會回傳 63 個 2。`IntFraction.try_new(p, q)` 會在測試有號範圍前先約分兩個分量；若分母為零，或約分後的分數無法在分子分母皆屬於 `Int` 的情況下具有正分母，則回傳 `None`。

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

溢位安全算術包裝層（建立於內建指令之上的薄層，並使用精化型別記錄不變量）。

### `math.big_uint` {#math-biguint}

以正規化小端序 `List<UInt32>` 字肢（limb）儲存的任意精度無號整數（`BigUint`），不含尾隨零字肢（`BigUint.zero()` 具有零個字肢）。專為固定 64 位元整數不足以勝任的公鑰 RSA/DH 驗證與模算術而設計。

| 項目 | 簽章 | 語意 |
| --- | --- | --- |
| `BigUint.zero` / `BigUint.one` | `fn() -> BigUint` | 加法與乘法單位元素 |
| `BigUint.from_u64` | `fn(n: UInt64) -> BigUint` | 從 64 位元無號整數建構 |
| `BigUint.from_bytes_be` | `fn(bytes: &[Byte]) -> BigUint` | 解碼大端序傳輸位元組（會移除前導零位元組） |
| `BigUint.to_bytes_be` | `fn(&self, target_len: Int) -> Maybe<List<Byte>>` | 編碼為大端序並於左側補零至 `target_len`；若為負數或過小無法容納 `bit_len()` 則回傳 `Maybe.None` |
| `BigUint.is_zero` | `fn(&self) -> Bool` | 當且僅當 `self` 不含任何字肢時為 `true` |
| `BigUint.bit_len` | `fn(&self) -> Int` | 最高設定位元的位置（零回傳 `0`） |
| `BigUint.cmp` / `BigUint.equals` | `fn(&self, other: &BigUint) -> Int` / `-> Bool` | 三向比較（`-1`、`0`、`+1`）與數值相等性 |
| `add` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | 精確無號加法 |
| `sub_checked` | `fn(a: &BigUint, b: &BigUint) -> Maybe<BigUint>` | 下溢（`a < b`）時回傳 `Maybe.None` |
| `mul` | `fn(a: &BigUint, b: &BigUint) -> BigUint` | 直式 `O(n · m)` 字肢乘法 |
| `rem` | `fn(a: &BigUint, m: &BigUint) -> BigUint` | 正規化基底 `2^32` 長除法（Algorithm D）；若 `m.is_zero()` 則回傳 `BigUint.zero()` |
| `shl` | `fn(a: &BigUint, n: Int) -> BigUint` | 邏輯左移 `n` 位元 |
| `modexp` | `fn(base: &BigUint, exp: &BigUint, modulus: &BigUint) -> BigUint` | 由右至左的二進位平方乘冪法，每步對 `modulus` 取餘數 |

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

:::caution{title="非常數時間執行"}
`core.math.big_uint` 執行變動時間的直式乘法與相依於分支的模指數運算。它適合用於公鑰驗證與公開指數，但不適用於涉及敏感指數的私鑰簽署或解密。
:::

### `math.libm` {#math-libm}

純 Verum 純量數學程式庫（`sin`、`cos`、`exp`、`log`、`pow` 等），建構於上述位元級原語之上，完全無 C 程式庫相依性。`core.math.libm.atan` 與 `atan2` 在 `|x| = 1` 附近使用短多項式級數；若需要經過範圍縮減（range-reduced）的 `atan`/`atan2`，請優先使用 `core.math.elementary`，或使用 `core.math.ieee754_deterministic` 取得正確捨入的結果。

---

## Layer 1 — 純量數學 {#layer-1-scalar-math}

### 複數乘法 {#complex-multiplication}

當分量實作 `Copy` 且加法、減法與乘法皆回傳 `T` 時，`core.math.complex.Complex<T>` 支援 `left * right`。例如，`Complex<Int>.new(2, 3) * Complex<Int>.new(4, 5)` 等於 `Complex<Int>.new(-7, 22)`。

對於實作 `Clone` 的分量，`left.product(&right)` 會借用兩個運算元並相乘其複製的分量；若分量型別可能從 clone 的接收者進行借用，請保持運算元存活。`left.scale(&factor)` 會將兩個分量乘以借用的 `T` 型別純量。

:::note{title="純量數學行為與精度"}

已記錄的 `core.math.elementary` 控制測試採用非零輸入，以區分選定的函式與預設值結果：

```
sin(1)      0.8414709848078965      cos(1)     0.5403023058681397
exp(1)      2.71828182442294        log(e)     0.9999999998112601
sqrt(2)     1.4142135623730951      exp2(3)    8
log2(8)     2.9999999999999996      log10(1e3) 3
pow(2,0.5)  1.4142135623730951      hypot(3,4) 5
log1p(1)    0.6931471805599453      expm1(1)   1.7182818244229399
```

每一個都是正確的數值。其餘差異屬於一般精度偏差，而非呼叫了錯誤的被呼叫函式：`exp`、`expm1` 與 `log` 精確至約九位有效數字，這是此堆疊的純 Verum 實作特性，而非平台的 libm。

`atan` 使用範圍縮減以維持其 `(−π/2, π/2)` 值域，並避免短泰勒級數在 `|x| = 1` 附近收斂緩慢的問題。實測比較結果如下：

```text
input   elementary atan       reference
-2.0    -1.1071487177940904    -1.1071487177940906
 0.999   0.7848979134744296     0.784897913314115
 1.0     0.785398163562613      0.7853981633974483
 1.001   0.785897913320462      0.7858979134807815
```

在 `[−40, 40]` 區間上記錄到的最大誤差為 `1.65e-10`；此為有界數值控制結果，並非對所有浮點數輸入的保證。`atan2` 使用相同的實作。

**三種 `atan` 實作。** `core.math.elementary.atan` / `atan2` 使用範圍縮減，達到約 `1.65e-10` 的精確度（`atan(1.0) ≈ 0.7853981636`）；`core.math.libm.atan` / `atan2` 在 `|x| = 1` 附近計算短泰勒級數（`atan(1.0) ≈ 0.7543`）；而 `core.math.ieee754_deterministic.atan` / `atan2` 使用自適應定點包絡，提供正確捨入的 binary64 結果（`atan(1.0) = 0.7853981633974483`）。單純使用 `mount core.math.*` 會解析至 `core.math.elementary`；當嚴格捨入至關重要時，請明確指定模組名稱。

`core.math.elementary.asin` 與 `acos` 接受 `[−1, 1]` 範圍內的值並回傳弳度（radians）。輸入 `0.5` 時，結果為精確至浮點數精度的 π/6 與 π/3。在接近 `1` 處，`acos` 會直接計算小角度。對於範圍未知的輸入，`asin_safe` 與 `acos_safe` 會在輸入為 NaN 或超出區間時回傳 `None`。
:::

### `math.constants` {#math-constants}

數學領域的基礎 binary64/binary32 常數與精化型別別名：

| 符號 | 定義 / 數值 | 定義域或角色 |
| --- | --- | --- |
| `PI`、`TAU`、`E`、`PHI` | `Float` 常數 | 圓周、指數與黃金比例常數（另有 `SQRT2`、`SQRT3`、`SQRT5`、`FRAC_1_SQRT2`、`FRAC_1_SQRT_PI`、`FRAC_2_SQRT_PI`、`LN2`、`LN10`、`LOG2_E`、`LOG10_E`、`LOG2_10`、`LOG10_2`、`FRAC_PI_2`..`FRAC_PI_8`、`FRAC_1_PI`、`FRAC_2_PI`） |
| `EPSILON`、`INFINITY`、`NEG_INFINITY`、`NAN`、`MAX_FLOAT`、`MIN_POSITIVE`、`MIN_SUBNORMAL` | `Float` IEEE 754 常數 | Binary64 特殊值與極限（另有供 `Float32` 使用的 `EPSILON_F32`、`MAX_F32`、`MIN_POSITIVE_F32`） |
| `NonNegative` | `type NonNegative is Float{>= 0.0};` | `[0, ∞)` |
| `Positive` | `type Positive is Float{> 0.0};` | `(0, ∞)` |
| `UnitInterval` | `type UnitInterval is Float{it >= 0.0 && it <= 1.0};` | `[0, 1]` |
| `MathProbability` / `Probability` | `type MathProbability is Float{it > 0.0 && it < 1.0};` | 開區間 `(0, 1)`（`Probability` 為 `MathProbability` 之別名） |
| `ClosedProbability` | `type ClosedProbability is Float{it >= 0.0 && it <= 1.0};` | 閉區間 `[0, 1]` |
| `Angle` | `type Angle is Float{it >= -PI && it < PI};` | 弳度主值角度 `[-π, π)` |
| `PositiveAngle` | `type PositiveAngle is Float{it >= 0.0 && it < TAU};` | 非負弳度角度 `[0, 2π)` |
| `Correlation` | `type Correlation is Float{it >= -1.0 && it <= 1.0};` | 相關係數 `[-1, 1]` |
| `NatInt`、`PosInt`、`Dim` | `Int{>= 0}`、`Int{> 0}`、`USize{> 0}` | 非負整數、正整數與正矩陣維度 |

### `math.elementary` {#math-elementary}

```verum
// 三角函式
sin(x) / cos(x) / tan(x)               asin(x) / acos(x) / atan(x) / atan2(y, x)
sincos(x) -> (Float, Float)

// 指數與對數
exp(x) / exp2(x) / expm1(x)            log(x) / log2(x) / log10(x) / log1p(x)

// 冪與根
pow(x, y) / powi(x, n: Int)            sqrt(x) / cbrt(x) / hypot(x, y)

// 捨入
floor / ceil / round / rint / trunc / fract

// 最小值 / 最大值 / 夾限
min(a, b) / max(a, b) / clamp(x, lo, hi)
abs(x) / signum(x)

// 融合運算
fma(a, b, c)                            // 單次捨入的 (a*b + c)
lerp(a, b, t)                            // 線性內插
inverse_lerp(a, b, x) -> Float           // x 在 [a, b] 中的位置
remap(x, lo1, hi1, lo2, hi2) -> Float    // 將 x 從 [lo1, hi1] 重新映射至 [lo2, hi2]
smoothstep(edge0, edge1, x) / smootherstep(edge0, edge1, x)

// 安全變體 — 回傳 Maybe<T>
sqrt_safe(x) / log_safe(x) / asin_safe(x) / acos_safe(x)
```

### `math.hyperbolic` {#math-hyperbolic}

```verum
sinh / cosh / tanh                     asinh / acosh / atanh
```

建構於 `core.math.elementary`（`exp`、`log`、`sqrt`）之上的純 Verum 雙曲與反雙曲函式。

### `math.special` {#math-special}

```verum
gamma(x) / lgamma(x) / digamma(x)
beta(x, y) / lbeta(x, y)
erf(x) / erfc(x) / erfinv(x)
```

建構於 `core.math.elementary` 之上的純 Verum 特殊函式（Lanczos / Stirling 近似與級數展開）。

---

## Layer 2 — 線性代數 {#layer-2-linear-algebra}

### `math.linalg` {#math-linalg}

`Matrix.from_data(data, rows, cols)` 接受列優先（row-major）列表。兩個維度皆須為非負數、其乘積必須能容納於 `Int`，且列表必須正好擁有該數量的元素。空列表可表示零列或零行的矩陣。`get(row, col)` 與 `set(row, col, value)` 要求兩個座標皆位於各自的軸範圍內；超出範圍的座標會觸發 panic。

`transpose()` 會交換列數與行數，即使其中之一為零亦然。對一個 `m` 乘 `k` 矩陣與一個 `k` 乘 `n` 矩陣呼叫 `matmul()`，會以列優先順序回傳一個 `m` 乘 `n` 矩陣；當 `k` 為零時，每個輸出元素皆為加法單位元素。`matvec()` 對每個輸出列套用相同規則。

`Vector.get(i)` 與 `Matrix.get(row, col)` 會以傳值方式回傳元素；兩者在索引超出邊界時皆會觸發 panic。它們的 `@noescape &self` 接收者將容器的共享借用限制在該次呼叫範圍內，而回傳元素中儲存的任何參考則保留其原始生命週期。

`Vector.get_ref(i)` 與 `Matrix.get_ref(row, col)` 會回傳儲存元素的共享參考。兩者皆會檢查每個索引（包含下界）。請使用這些存取器透過擁有者檢視仿射（affine）元素。對於可複製元素，`Vector.get_or(i, default)` 會在索引位於邊界內時回傳該元素，否則回傳所提供的預設值。

在任一容器上呼叫 `clone()` 需要 `T: Clone`，並會呼叫該元素的 clone 實作。`Vector.swap(&mut other)` 會交換等長向量的底層支援列表；`Matrix.swap_rows(i, j)` 會原地交換兩列。這兩個交換操作亦支援未實作 clone 的元素。

`gemv` 接受 `Transpose.NoTrans`、`Transpose.Trans` 與 `Transpose.ConjTrans`。對於具 `m` 列與 `n` 行的矩陣，轉置乘法會讀取 `m` 個輸入元素並更新 `n` 個輸出元素；形狀不匹配會觸發 panic。

`gemm` 計算 `C = α op(A) op(B) + β C`。兩個轉置旗標可獨立選擇原矩陣、其轉置或其共軛轉置。內維度必須一致，且 `C` 必須具備產生的列數與行數。當內維度為空時，該運算會將 `C` 縮放 `β` 倍。

`trsm` 會以左側 `op(A) X = α B` 或右側 `X op(A) = α B` 的解覆寫 `B`。三角旗標描述轉置前所儲存的方陣 `A`。`DiagonalType.Unit` 會將其對角線視為全 1。

`syrk` 會以 `α A Aᵀ + β C` 或 `α Aᵀ A + β C` 更新方陣輸出的選定三角區域，另一側三角區域則保留其原始元素。即使呼叫端傳入 `Transpose.ConjTrans`，此對稱乘積仍使用一般轉置。

```verum
let a = Matrix.from_data([1.0, 2.0, 3.0, 4.0], 2, 2);
let mut c = Matrix.from_data([1.0, 2.0, 77.0, 4.0], 2, 2);
syrk(TriangularType.Upper, Transpose.NoTrans, 1.0, &a, 2.0, &mut c);
assert(c.get(0, 0) == 7.0 && c.get(0, 1) == 15.0);
assert(c.get(1, 0) == 77.0 && c.get(1, 1) == 33.0);
```

`Vector<T>` 與 `Matrix<T>` 具有執行時期維度。`StaticVector<T, N>` 與 `StaticMatrix<T, M, N>` 則將其正數維度作為 `meta USize` 參數攜帶。`StaticMatrix.from_rows` 接受正好 `M` 列、每列 `N` 個元素；呼叫 `into_rows()` 會消耗該矩陣並依原始順序回傳各列。VBC 直譯器支援擷取這些固定列；若程式擷取並對其索引，在原生編譯階段於跨控制流證明回傳陣列的儲存區時可能會中止。

```verum
let wide: StaticMatrix<Int, 2, 3> = StaticMatrix.from_rows([[1, 2, 3], [4, 5, 6]]);
let rows = wide.into_rows();
assert(rows[1][0] == 4);
```

```verum
// Level 1（向量運算）
dot(a, b) -> T                          nrm2(a) -> R           asum(a) -> R
iamax(a) -> Int                          // 最大 |元素| 的索引
scal(alpha, a)                            axpy(alpha, x, y)      // y := αx + y
copy(src, dst)                            swap(a, b)
rotg(a, b) -> (r, z, c, s)               rot(x, y, c, s)

// Level 2（矩陣-向量）
gemv(trans, alpha, A, x, beta, y)        // y := α op(A) x + β y
trsv(uplo, trans, diag, A, x)            // 三角求解
ger(alpha, x, y, A)                       // A := α x yᵀ + A
syr(alpha, x, A)                           // 對稱秩 1 更新

// Level 3（矩陣-矩陣）
gemm(trans_a, trans_b, alpha, A, B, beta, C)
trsm(side, uplo, trans_a, diag, alpha, A, B)
syrk(uplo, trans, alpha, A, beta, C)

// 分解
lu(A) -> LUDecomposition<T>
qr(A) -> QRDecomposition<T>
cholesky(A) -> Maybe<CholeskyDecomposition<T>>
svd(A) -> SVDDecomposition<T>

// 求解器
determinant(A) -> T
inverse(A) -> Maybe<Matrix<T>>
solve(A, b) -> Maybe<Vector<T>>           // Ax = b
```

`lu<T, R>(&a)` 會在每一行中依量值大小選擇樞軸（pivot）。`T` 為矩陣元素型別，`R` 為其範數回傳的實數型別。可使用 `lu_solve` 搭配相同的方陣分解因子處理連續的右側向量；上三角因子對角線上出現精確零值會導致 `lu_solve` 觸發 panic。`solve<T, R>` 對奇異方陣回傳 `Maybe.None`。`inverse<T, R>` 透過單次 LU 分解求解反矩陣的每一行，且對奇異矩陣同樣回傳 `Maybe.None`。

```verum
let a = Matrix.from_data([0.0, 3.0, 2.0, 4.0], 2, 2);
let b = Vector.from_list([-3.0, 4.0]);
let factors = lu<Float, Float>(&a);
let x = lu_solve<Float>(&factors, &b);
assert(x.get(0) == 4.0 && x.get(1) == -1.0);
```

`cholesky(&a)` 使用下三角分解對稱正定方陣；非正樞軸會回傳 `Maybe.None`。將分解因子傳遞給 `cholesky_solve` 即可求解相同矩陣的另一組線性系統。

對於列數至少不少於行數的實數矩陣，`qr_solve` 會使用其 Householder QR 分解求解最小平差（least squares）。在滿行秩（full column rank）情況下，殘差會正交於輸入矩陣的各行；若三角因子的對角線元素量值不超過機器 epsilon，`qr_solve` 會將對應的解分量設為零。

對於具 `m` 列與 `n` 行的有限實數矩陣，`svd(&a).into_factors()` 會回傳 `(u, values, vt)`。設 `k = min(m, n)`，則 `u` 具有 `k` 個單範正交行，`values` 包含依降序排列的 `k` 個非負奇異值，而 `vt` 為完整的 `n` 乘 `n` 轉置右因子。將 `u`、`values` 所構成的對角矩陣與 `vt` 的前 `k` 列相乘，即可重建 `a`。

```verum
let a = Matrix.from_data([1.0, 2.0, 2.0, 1.0], 2, 2);
let (_, values, _) = svd<Float>(&a).into_factors();
assert((values.get(0) - 3.0).abs() < 1e-12);
assert((values.get(1) - 1.0).abs() < 1e-12);
assert((cond<Float>(&a) - 3.0).abs() < 1e-12);
```

`try_cond(&a)` 回傳最大與最小奇異值比值的 `Maybe.Some`；空頻譜或最小奇異值為零時則產生 `Maybe.None`。`cond(&a)` 在空頻譜時會觸發 panic；對於奇異矩陣，它會在純量型別中執行一除以零，`Float` 與 `Float32` 會回傳正無窮大。`rank(&a, tol)` 計算嚴格大於非負絕對容差（tolerance）的奇異值數量。`null_space(&a, tol)` 的各行構成對應右零空間（right null space）的單範正交基底。

對於有限對稱方陣，`eigh(&a).into_eigenpairs()` 會依降序回傳特徵值，以及一個以對應特徵向量為行的矩陣；非對稱輸入會觸發斷言。`into_eigenvalues()` 會消耗相同的分解並僅以 `List<T>` 回傳特徵值。

對於有限實數方陣，`schur(&a).into_factors()` 回傳 `(t, z)`。`z` 的正交行滿足 `a z = z t`。`t` 的對角線包含 1×1 實數區塊與代表共軛對的 2×2 區塊。`eig(&a).into_parts()` 依區塊順序回傳實部與虛部的平行向量，每個共軛對皆先列出其正虛部。若 Schur 疊代達到次數上限則會觸發 panic。

```verum
let a = Matrix.from_data([0.0, -2.0, 2.0, 0.0], 2, 2);
let (real, imaginary) = eig<Float>(&a).into_parts();
assert(real.get(0) == 0.0 && real.get(1) == 0.0);
assert(imaginary.get(0) == 2.0 && imaginary.get(1) == -2.0);
```

`power_iteration(&a, max_iter, tol)` 從正規化的全 1 向量開始，當 `a v − λ v` 的歐幾里得範數不超過 `tol` 或疊代預算耗盡時停止。`inverse_iteration(&a, sigma, max_iter, tol)` 會重複使用 `a − sigma I` 的分解；僅正負號不同的連續單位向量代表相同方向；奇異偏移求解會觸發 panic。

---

## Layer 3 — 數值分析與隨機抽樣 {#layer-3-numerical-analysis-random}

### `math.calculus` {#math-calculus}

```verum
// 微分
diff_forward(f, x, h) -> Float               // O(h)
diff_backward(f, x, h) -> Float              // O(h)
diff_central(f, x, h) -> Float               // O(h²)
diff2_central(f, x, h) -> Float              // 二階導數，O(h²)
diff_central_5pt(f, x, h) -> Float           // 5 點模板，O(h⁴)
optimal_h(x) -> Float                        // cbrt(EPSILON) * max(|x|, 1.0)
derivative(f, x) -> Float                    // 使用 optimal_h 的中央差分
richardson(f, x, h, order: USize) -> Float   // 階數介於 1..=10
gradient(f, &x, h) -> Vector<Float>
jacobian(f, &x, h) -> Matrix<Float>
hessian(f, &x, h) -> Matrix<Float>

// 積分
trapezoid(f, a, b, n: USize) -> Float
simpson(f, a, b, n: USize) -> Float          // 需要正偶數 n
simpson38(f, a, b, n: USize) -> Float        // 需要可被 3 整除的正數 n
romberg(f, a, b, max_iter: USize, tol: Float) -> Float
gauss_legendre(f, a, b, n: USize) -> Float   // 2、3 或 5 點（預設為 5）
adaptive_simpson(f, a, b, tol: Float, max_depth: USize) -> Float

// 常微分方程（ODE）求解器 — 系統 dy/dt = f(t, y)
type ODESystem is fn(Float, &Vector<Float>) -> Vector<Float>;
type ODESolution is List<(Float, Vector<Float>)>;

euler(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
heun(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
midpoint(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk4(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, h: Float) -> ODESolution
rk45(f: ODESystem, y0: &Vector<Float>, t0: Float, tf: Float, tol: Float) -> ODESolution

// 求根
type RootResult is
    | Found(Float)
    | NoConvergence(Float);                  // 攜帶最後的近似值

bisection(f, a, b, tol, max_iter: USize) -> RootResult
newton_raphson(f, df, x0, tol, max_iter: USize) -> RootResult   // 顯式導數 df
newton(f, x0, tol, max_iter: USize) -> RootResult               // 免導數（中央差分）
secant(f, x0, x1, tol, max_iter: USize) -> RootResult
brent(f, a, b, tol, max_iter: USize) -> RootResult

// 最佳化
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

請注意 `newton` 與 `newton_raphson` 的區別：`newton` 為免導數法，透過 `optimal_h(x)` 以中央差分近似 `f'(x)`；而 `newton_raphson` 則接受解析導數 `df`。每個求根器皆回傳 `RootResult`（`Found(x)` 或 `NoConvergence(last)`），而每個最佳化器皆回傳 `OptimResult`（攜帶最終點 `x`、目標函式值 `f_val`、收斂旗標 `converged` 與 `iterations`）。

### 隨機抽樣（`core.random.deterministic`） {#mathrandom}

確定性偽隨機產生器與純量／列表機率分佈位於 `core.random.deterministic`（Ring 1.5）。回傳或借用 `core.math.linalg.Vector<Float>` 的向量值抽樣器則獨立位於 `core.math.random_vec`（Ring 3，於下文說明）。

```verum
type RandomKey is { high: UInt64, low: UInt64 };

// 原始產生器 — 僅提供位元串流，不含其他功能。
type XorShift128 is { ... };          type PCG is { ... };
XorShift128.new(seed: UInt64) -> XorShift128
PCG.new(seed: UInt64, stream: UInt64) -> PCG   // 兩個字組：種子與串流

gen.next_u64() -> UInt64      gen.next_bounded(bound) -> UInt64
gen.next_f64() -> Float       gen.next_f32() -> Float32
gen.next_bool() -> Bool

// 抽樣 — `Rng` 是持有金鑰的記錄，並擁有具狀態的機率分佈方法。
// 上述原始產生器不具備這些方法。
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

:::note{title="core.random.deterministic 中接受金鑰的純量與列表抽樣器"}
`Rng` 是圍繞 `RandomKey`（`{ high: UInt64, low: UInt64 }`）的具狀態包裝器，而 `XorShift128` 與 `PCG` 等原始產生器則是獨立的型別。`core.random.deterministic` 中接受金鑰的無狀態自由函式包含 `uniform_01`、`uniform`、`uniform_int`、`uniform_int_range`、`normal_01`、`normal`、`truncated_normal`、`exponential`、`bernoulli`、`bernoulli_vec`（回傳 `List<Bool>`）、`geometric`、`poisson`、`gamma_sample`、`beta_sample`、`chi_squared`、`student_t`、`cauchy`、`permutation`、`shuffle_vec`、`choice`、`choice_with_replacement` 與 `choice_without_replacement`。

`Vector<Float>` 抽樣器——包含 `categorical`、`categorical_logits`、`multinomial` 與 `*_vec` 向量產生器——位於 `core.math.random_vec`，而非 `core.random.deterministic`。
:::

### 向量抽樣器（`core.math.random_vec`，Ring 3） {#vector-samplers-core-math-randomvec-ring-3}

`core.math.random_vec` 橋接了 `core.random.deterministic.RandomKey`（Ring 1.5）與 `core.math.linalg.Vector<Float>`（Ring 2），因此置於 **Ring 3（`runtime`）**以維持嚴格的向下環相依性。每個函式皆透過 `key.split_n(...)` 將傳入的 `RandomKey` 拆分為彼此獨立的逐元素子金鑰。

| 函式 | 簽章 | 語意 |
| --- | --- | --- |
| `uniform_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | 抽樣 `n` 個 `[0.0, 1.0)` 中的獨立數值 |
| `uniform_range_vec` | `fn(key: RandomKey, n: USize, low: Float, high: Float) -> Vector<Float>` | 抽樣 `n` 個 `[low, high)` 中的獨立數值 |
| `normal_vec` | `fn(key: RandomKey, n: USize) -> Vector<Float>` | 抽樣 `n` 個標準常態分佈數值 `N(0, 1)` |
| `normal_vec_params` | `fn(key: RandomKey, n: USize, mean: Float, std: Float) -> Vector<Float>` | 抽樣 `n` 個常態分佈數值 `N(mean, std²)` |
| `exponential_vec` | `fn(key: RandomKey, n: USize, rate: Float) -> Vector<Float>` | 以速率 `rate` 抽樣 `n` 個指數分佈數值 |
| `categorical` | `fn(key: RandomKey, probs: &Vector<Float>) -> USize` | 依據正規化機率抽樣一個落在 `0..probs.len()` 的類別索引 |
| `categorical_logits` | `fn(key: RandomKey, logits: &Vector<Float>) -> USize` | 從未正規化的對數機率進行數值穩定的 Gumbel-max 抽樣 |
| `multinomial` | `fn(key: RandomKey, probs: &Vector<Float>, n: USize) -> Vector<Float>` | 進行 `n` 次獨立類別抽樣並回傳各類別的計數 |

---

## Layer 4 — 張量系統 {#layer-4-tensor-system}

`DynTensor<T>` 具有在執行時期決定的元素型別與形狀；`Tensor<T>` 與 `RuntimeShapedTensor<T>` 為相同型別的別名。`DynTensor<USize>` 可承載索引，而 `DynTensor<Bool>` 可承載逐元素比較所產生的述詞。將該遮罩傳遞給 `where_tensor(&mask, &x, &y)`，即可在每個為真的位置從 `x` 選取元素，並在每個為假的位置從 `y` 選取元素；三個張量必須具有相同的形狀與裝置，而結果會保留 `x` 的形狀與元素型別。在 CPU 上，`ge(&scores, &zero)` 包含等於零的分數；對於分數 `[-1, 3, 0, -2]`，該遮罩會從 `x` 選取第二和第三個值，並從 `y` 選取第一和第四個值，每個運算元皆使用各自的跨距（strides）。

形狀查詢對所有元素型別皆使用相同的介面。`rank()` 與 `ndim()` 回傳軸數；`dim(axis)` 讀取單一軸的長度，並要求 `axis < rank()`。算術函式會宣告各自的需求，例如 `tensor_sqrt` 需要 `RealField` 元素。

```verum
mount core.math.tensor.{DynTensor, Tensor, RuntimeShapedTensor, tensor_sqrt};
mount core.math.algebra.RealField;

fn index_rank(indices: &DynTensor<USize>) -> USize { indices.rank() }
fn mask_rank(mask: &Tensor<Bool>) -> USize { mask.ndim() }
fn first_dimension<T>(values: &RuntimeShapedTensor<T>) -> USize { values.dim(0) }
fn numeric_root<T: RealField>(values: &DynTensor<T>) -> DynTensor<T> { tensor_sqrt(values) }
```

編譯器允許對索引張量進行階數（rank）查詢；但若對該張量套用 `tensor_sqrt`，則會在呼叫處產生約束錯誤。相同的區別亦適用於對元素型別進行泛型的函式。

`core.math.tensor.Device.from_device_id(id)` 會將登錄識別碼轉換為 `Maybe<Device>`：CPU 識別碼產生 `Maybe.Some(Device.CPU)`，具索引的 GPU 會保留其索引，而 TPU 識別碼則產生 `Maybe.None`。`Device.current()` 會從所提供的 `ComputeDevice` 讀取此配置位置。兩個 CPU 配置比較結果為相等；兩個 GPU 配置在其裝置索引相符時比較為相等；CPU 配置與 GPU 配置比較為不相等。`core.math.simple.device()` 會讀取登錄檔的預設配置；若選定的識別碼無法表示，兩者皆會回報不支援的配置。

`core.math.simple` 建構子 `zeros`、`ones`、`full`、`arange`、`linspace`、`eye` 與 `tensor` 皆需要呼叫端的 `ComputeDevice`。`layer_norm(shape)` 使用相同上下文建立縮放（scale）與偏移（bias）張量；`rms_norm(width)` 使用該上下文建立縮放張量。抽樣函式 `rand` 與 `randn`，以及網路層建構子 `linear` 與 `linear_no_bias`，則同時需要 `Random` 與 `ComputeDevice`。呼叫端可在其簽章中宣告這些上下文，或在呼叫前先行提供；例如下列宣告皆可通過型別檢查。

```verum
mount core.context.random.Random;
mount core.math.gpu.ComputeDevice;
mount core.math.simple.{SimpleTensor, full, randn};

fn constant(shape: &[USize]) -> SimpleTensor using [ComputeDevice] { full(shape, 4.5) }
fn normal(shape: &[USize]) -> SimpleTensor using [Random, ComputeDevice] { randn(shape) }
```

`core.math.simple.reshape` 接受有號軸長度；單一 `-1` 表示推導出能維持輸入元素總數的唯一長度。對於 24 個元素，`[2, -1, 3]` 會解析為 `[2, 4, 3]`；空形狀則描述單一純量。對於空張量，`[3, -1]` 會解析為 `[3, 0]`，而 `[0, -1]` 則使推導軸產生歧義。形狀計算會拒絕多個推導軸、其他負數長度、乘積超出 `USize` 以及元素總數改變的情況。

填充張量會使用由呼叫端 `ComputeDevice` 所選定的 CPU 儲存區。`full<Float>` 儲存 64 位元數值，而 `full<Float32>` 儲存 32 位元數值。`zeros_like`、`ones_like` 與 `full_like` 會在輸入張量所在的裝置上以相同形狀配置記憶體。空形狀包含一個純量；零長度軸會使張量成為空張量，並保留其他軸的長度。CPU 儲存區最多支援八個軸；請求在 GPU 上填充會在配置前失敗。

```verum
mount core.math.gpu.ComputeDevice;
mount core.math.tensor.{DynTensor, full};

fn make_sheet() -> DynTensor<Float> using [ComputeDevice] {
    let mut t = full<Float>(&[2, 3], 7.25);
    t.set(&[1, 2], -3.5);
    t
}
```

搭配 CPU 提供者時，`make_sheet().get(&[1, 2])` 會讀取 `-3.5`，而其餘五個座標保留 `7.25`。CPU 工廠函式 `eye`、`arange` 與 `linspace` 會揭露其計算儲存區的形狀與元素型別；例如 `eye(2)` 的形狀為 `[2, 2]`，對角線為 1。

`core.math.tensor.mm` 將兩個二階張量相乘；例如 `[[1, -2, 3], [4, 0, -1]]` 乘以 `[[2, 1], [-1, 3], [0, 2]]` 會得出 `[[4, 1], [8, 2]]`。`bmm` 將兩個具有相同批次大小的三階張量中的矩陣成對相乘。`matmul` 會廣播前置批次維度，並將左運算元的最後一軸與右運算元的矩陣列軸縮並（contract）；單例批次軸（singleton batch axes）可獨立擴展。兩個向量相乘產生純量點積；向量與矩陣相配產生向量；空縮並產生零；不相容的縮並或批次維度則會引發錯誤。

`TensorView<T>.as_strided(tensor_handle(&source), shape, strides, offset)` 依 `source` 的邏輯順序計算元素位置，其中 offset 選取第一個元素。形狀 `[2, 2]`、跨距 `[3, -1]` 與偏移 `2` 會選取索引 `[[2, 1], [5, 4]]`。此檢視（view）會保留底層張量；呼叫 `to_tensor()` 可具體化所選取的數值。

`core.math.advanced.tensor_with_buffer` 會借用可寫切片而不複製其元素。在形狀 `[2, 2]` 與跨距 `[3, 1]` 下，兩列分別佔據位置 `0, 1` 與 `3, 4`，位置 `2` 的元素維持不變；請保留 `write` 回傳的檢視以供後續存取。若要反轉列順序，請使用 `HostTensorView<Float>.at_offset` 搭配跨距 `[-3, 1]` 與原點 `3`；可寫軸必須具有互斥的區間（disjoint spans）。

`core.math.internal.tensor_debug_info` 會擷取 `DynTensor` 的快照。其 `id` 在執行期環境中識別該結果；`storage_size` 計算已配置的酬載位元組數，這可能與邏輯元素數乘以元素型別大小不同。

對於兩個 CPU 矩陣，將 `PrecisionMode` 設為 `MatrixFloat32` 用於 `Float32` 元素，或設為 `MatrixFloat64` 用於 `Float`；兩種模式皆使用最近捨入（ties to even）並保留次正規數值。`core.math.advanced.matmul_precise` 在每個軸上使用大小為 32 的區塊（tile）；`matmul_tiled` 接受三個正數區塊大小並需要 CPU `ComputeDevice`。兩者皆會拒絕不匹配的元素型別，以及 `Float16`、`BFloat16` 與 `TensorFloat32` 模式。

在 `core.math.advanced` 中，`CpuStream.new(DeviceId.cpu(), initial, tasks)` 會取得一批 `CpuTask` 值的所有權。`record_event(&work, 2)` 會標記兩個任務之後的時間點但不執行它們。請保留 `wait_event(work, &event)` 回傳的串流；該呼叫會執行至該時間點為止的任務，且不會重複執行已完成的任務。`stream_synchronize` 會執行剩餘任務並回傳串流；`with_stream` 會執行剩餘任務並將最終狀態傳遞給回呼函式。串流會拒絕來自其他批次的事件，且無法向 GPU 提交工作。

若要在 `core.math.advanced` 中註冊 CPU 核心，請保留 `register_kernel` 成功時回傳的新 `KernelRegistry<T>`；原登錄檔保持不變。`core.math.internal.invoke_kernel_direct(&registry, &name, inputs)` 會查找確切名稱並借用輸入張量。它接受型別為 `Float` 或 `Float32` 的 CPU 張量，並在執行任一回呼前檢查目標的 SIMD 支援與輸入數量。形狀回呼會先執行；若核心回傳不同的階數或軸長度，該呼叫會回傳 `KernelError.ShapeMismatch`。

對於索引張量 `indices: DynTensor<USize>`，`indices.cast<Float32>()` 會保留形狀並將每個整數直接捨入為 binary32；例如 `16777217` 會變成 `16777216`。請保留原始索引張量以供精確查找。

### 規約與分類 {#reductions-and-classification}

在 VBC 中，`core.math.simple.sum`、`mean`、`min` 與 `max` 會將整個張量規約為單一純量。`sum_dim` 與 `mean_dim` 會移除選定的軸，並依序保留其餘軸；負軸從尾端起算。對於形狀為 `[2, 3, 4]` 且包含 0 至 23 整數的張量，沿軸 1 求和後的形狀為 `[2, 4]`，且位於 `[1, 2]` 的元素為 54。`core.math.tensor.sum_keepdim` 則會保留該軸並將其長度設為 1；超出張量階數的軸會引發錯誤。在 macOS 原生後端上，對形狀 `[2, 3]` 進行軸規約時，在應輸出三個行總和的位置可能會產生單元素張量。

在 VBC 中，`core.math.tensor.softmax` 與 `log_softmax` 會沿著選定的軸正規化每一條通道（lane）；當軸為 `-1` 時，各列彼此獨立。對於 logits `[[1000, 1001], [1000, 999]]`，第一列的機率為 `[0.26894142, 0.73105858]`；沿軸 `0` 時，第一行的機率為 `[0.5, 0.5]`。兩個函式皆保留張量的形狀與元素型別。原生 softmax 會將所有元素一起正規化，而非逐軸進行。

在 VBC 中，`core.math.tensor.one_hot<Float32>(labels, 3)` 會將包含 `[2, 0, 1]` 的 `DynTensor<USize>` 轉換為三列 `[0, 0, 1]`、`[1, 0, 0]` 與 `[0, 1, 0]`；`one_hot<Float>` 則產生雙精度元素。標籤必須構成一階張量、類別數量必須為正數，且每個標籤必須小於該類別數量；空標籤向量會產生形狀 `[0, classes]`。原生 one-hot 運算會引發錯誤。

`core.math.tensor.accuracy` 計算相同形狀張量中相等元素的比例。`top_k_accuracy` 接受形狀為 `[rows, classes]` 的分數與每列一個類別索引（可由 `argmax_axis` 取得）；當分數平手時，較小的類別索引優先排名。類別索引必須在有效範圍內，且 `k` 必須介於 1 與類別數量之間。對於有號分數與標籤，`true_positives`、`false_positives` 與 `false_negatives` 會將大於零的值視為正類別。

在具備 CPU 計算提供者的 VBC 中，`bernoulli<Float>(shape, p)` 會對每個元素從作用中的 `Random` 提供者抽取一次均勻分佈樣本：小於 `p` 的抽樣得出 1.0，大於或等於 `p` 的抽樣得出 0.0；`p` 的接受範圍為閉區間 0 至 1。對於形狀為 `[rows, classes]` 的 logits，`categorical_sample<Float>(&logits)` 會對每個 logit 抽樣一次，並為每一列回傳一個整數類別索引。

---

## Layer 5 — GPU {#layer-5-gpu}

`get_registry()` 會在首次呼叫時探索裝置並回傳共享快照，其中 CPU 佔據索引零。`get_registry().get_device(DeviceId.cpu())` 回傳其處理器資訊，而 `select_device(DeviceSelector.ByIndex(i))` 對超出登錄範圍的索引回傳 `None`。在預設直譯器中，`DeviceId.cpu()` 上的記憶體配置與複製皆使用主機記憶體；透過此登錄檔進行實體 GPU 列舉目前不適用於 Metal、CUDA、ROCm 與 Vulkan。

| 運算 | 結果 |
|---|---|
| `get_registry().device_count()` | 已登錄裝置的數量（包含 CPU） |
| `GPUBuffer.allocate(count, device)` | 為宣告的緩衝區型別配置可容納 `count` 個元素的具所有權儲存區 |
| `to_device(&values[..], device)` | 包含主機切片元素的具所有權緩衝區 |
| `to_host(&buffer)` | 依原始元素順序產生的新 `List<T>` |
| `buffer.free()` | 消耗緩衝區並釋放其配置 |
| `parallel_devices(&ids[..], &data[..], f)` | 依裝置順序套用 `f(device, &element)` 並以列表回傳結果 |

資料傳輸接受機器字組大小整數、8、16、32 與 64 位元整數、`Float32` 及 `Float`，並在複製前檢查元素型別與位元組數。空數值切片會產生空緩衝區並讀回為空列表；裝置映射要求每個請求的裝置至少對應一個輸入元素。

```verum
let words: [UInt16; 3] = [17767, 256, 65531];
let buffer: GPUBuffer<UInt16> = to_device(&words[..], DeviceId.cpu());
let result = to_host(&buffer);
assert_eq(result[1], words[1]);
```

`unsafe { ptr.add(n) }` 會將 `DevicePtr<T>` 向前推進 `n` 個元素，同時原控制代碼保留其位址：對於 `UInt8` 推進三個元素會移動 3 個位元組，對 `UInt16` 則移動 6 個位元組。位元組偏移量必須能容納於 `ISize`，且結果必須留在同一配置內或指向其尾端後一個位置；僅邊界內的指標可進行解參考（dereference）。

`MemorySpace` 描述配置空間，而 `PinnedBuffer<T>` 識別固定（pinned）的主機記憶體範圍。核心 API 宣告了 `launch(config, kernel, args)` 與 `device_synchronize()`；其串流、事件與圖形型別分別為 `GpuStream`、`GpuEvent` 與 `CudaGraph`。

裝置端內建指令請參閱 [`simd.gpu`](/zh-tw/docs/stdlib/simd#gpu-simd-gpu) 與 [`intrinsics → gpu`](/zh-tw/docs/stdlib/intrinsics#gpu)。

---

## Layer 6 — 自動微分 {#layer-6-automatic-differentiation}

```verum
type DiffMode is ReverseMode | ForwardMode | MixedMode { threshold: Float };

DiffMode.auto(input_dim, output_dim) -> DiffMode
// 當 output_dim > input_dim 時選擇 ForwardMode，否則選擇 ReverseMode。

type Differentiable is protocol {
    type Tangent;     type Cotangent;
    fn zero_tangent(&self) -> Self.Tangent;
    fn add_tangent(a: Self.Tangent, b: Self.Tangent) -> Self.Tangent;
    fn scale_tangent(t: Self.Tangent, s: Float) -> Self.Tangent;
}

// 梯度
grad(f) -> fn(input) -> Cotangent
value_and_grad(f) -> fn(input) -> (output, gradient)
grad_argnums(f, positions) -> fn(input) -> List<Cotangent>

// 向量-Jacobian 乘積
vjp(f, x) -> VJPResult<In, Out>
jvp(f, x, direction) -> JVPResult<Out>

// 高階微分
jacobian(f, &x) -> Matrix<Float>
hessian(f) -> fn(&Vector<Float>) -> Matrix<Float>
hvp(f, &x, &v) -> Vector<Float>             // Hessian-向量乘積
gnvp(f, &x, &v) -> Vector<Float>            // Gauss–Newton 乘積

// 控制
stop_gradient(x) -> T
custom_vjp(primal, vjp_fn)
GradientScope.no_grad()
GradientScope.enable_grad()
GradientScope.inference_mode()

// 記憶體
core.math.autodiff.checkpoint(f, x)         // 標記作用中的梯度帶（gradient tape）
recompute(values)
```

`ComputeGraph.new()` 會建立一個空計算圖。`record_op` 方法依運算元順序記錄相依性；外部輸入不產生邊，重複使用某個計算值兩次會新增兩條邊。重複使用輸出 ID 或將輸入作為輸出會回傳錯誤且不修改計算圖。僅進行記錄並不會計算梯度。

`core.math.autodiff.TensorTape` 顯式記錄 CPU 運算。請對每個葉節點呼叫 `watch(&w)`，並針對 `Add`、`Sub`、`Mul`、`Div`、`Neg` 及完整 `Sum` 使用 `apply`；對於自訂運算，請在同一個梯度帶上呼叫 `register_vjp` 與 `apply_custom`。`backward(&loss)` 要求已記錄的損失具有單一元素；`get_grad(&w)` 僅為對該損失有貢獻的葉節點回傳梯度。

若要在兩個步驟上平均梯度，請使用 `accumulated_backward(&first, 2, false)`，對相同權重再次呼叫 `watch`，記錄第二個計算圖並呼叫 `accumulated_backward(&second, 2, true)`；僅有最後一步會使局部平均值可用。對於 `w = 3` 以及損失 `w²` 與 `4w`，梯度為 `(6 + 4) / 2 = 5`。請為下一批次啟動新的梯度帶。

### 記錄作用域 {#recording-scopes}

`GradientScope.no_grad()` 會暫停目前梯度帶上的記錄；`GradientScope.enable_grad()` 可在 `no_grad` 作用域內恢復記錄；而 `GradientScope.inference_mode()` 則會在巢狀呼叫 `enable_grad` 時持續維持記錄暫停。卸除守衛（guard）會還原外層模式；受檢查的例外狀況會還原進入恢復區塊 `try` 表達式時作用中的模式。

記錄會跟隨作用中的計算流程，不需要 `AutodiffContext` 提供者。`with_no_grad(f)` 與 `with_inference(f)` 會在執行 `f` 期間持有對應的守衛。在記錄暫停期間啟動微分運算會回報錯誤；在記錄暫停期間執行的純量計算仍會將其值貢獻至結果，並對其導數貢獻零。

### 檢查點位置 {#checkpoint-positions}

`core.math.autodiff.compute_checkpoint_schedule(layer_count, budget)` 會依遞增順序回傳層位置：空序列沒有位置，非空序列則以位置零代表初始輸入，而 `budget` 限制排程可保留的額外位置數量。九層搭配一個額外插槽會得出 `[0, 5]`；搭配八個插槽時，平方根間距會得出 `[0, 3, 6]`。

### 張量檢查點 {#tensor-checkpoints}

在位元組碼直譯器中，`core.math.advanced.checkpoint(segment, inputs)` 會執行一次張量區段。其 `GradientCheckpoint` 擁有該區段及其輸入張量；呼叫 `value()` 取得前向結果，呼叫 `pullback(seed)` 依輸入順序取得輸入梯度列表，每次 pullback 皆會重新計算該區段。實作 `CheckpointSegment.forward` 時，應確保重播會從儲存的輸入產生相同結果；其 `pullback` 會接收這些輸入、重新計算的輸出與傳入梯度，並由您提供該運算的向量–Jacobian 乘積。種子必須符合輸出的形狀與裝置，且每個回傳的梯度必須符合其對應輸入。

對於 3 的平方，種子 −2 會得出梯度 −12。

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

對於一連串單元（unary）區段，`optimal_checkpoint(layers, input)` 會在每個區塊邊界保留輸入；每個區塊最多包含 `ceil(sqrt(layers.len()))` 層。反向傳播會依反序造訪區塊、重新計算每個區塊的輸出，並由後往前套用區段 pullback；空序列會直接回傳輸入並將種子直通傳遞。需另外限定的 `core.math.autodiff.checkpoint` 會在直譯器中標記作用中的梯度帶；當反向傳播需要重播所提供的區段時，請使用上述張量 API。

### 混合精度損失縮放 {#mixed-precision-loss-scaling}

`core.math.advanced.MixedPrecisionContext.with_scale(s)` 接受正數且有限的 `Float`。`scale_loss` 會先套用該縮放比例，再將結果捨入至張量的儲存精度；例如縮放比例為 4 時，儲存為 Float32 的梯度 −10 會反縮放為 −2.5。`unscale_and_check(&mut grads)` 會更新列表中的每個張量（包含跨距檢視），當任何結果為無窮大或 NaN 時回傳 `false`——該步驟會將縮放比例減半並重設成長計數器；連續 2,000 個有限步驟後，縮放比例會加倍。若新數值會下溢為零或上溢為無窮大，更新會保留先前的縮放比例。

### 純量函式的 Hessian 矩陣 {#hessians-of-scalar-functions}

`hessian(f)(&point)` 會執行一次回呼函式，並以列優先順序回傳一個方陣 `Matrix<Float>`。每個輸入座標皆有其獨立的導數（包含數值相等的座標）；空點則得出 0×0 矩陣。回呼函式接受共享的 `Vector<Float>` 並回傳有限的 `Float`；請使用 `point.get_or(i, 0.0)` 讀取座標。

`hvp(f, &point, &direction)` 在單次方向傳遞中計算 Hessian 乘以方向向量；它為每個輸入座標接受一個有限的方向分量。對於 `f(x, y) = x³ + 2xy + xy²` 在 `(-2, 3)` 處，Hessian 各列為 `[-12, 8]` 與 `[8, -4]`，方向 `(2, -3)` 則得出 `(-48, 28)`。

這兩個運算皆會對回呼函式所觸及的純量指令進行微分。它們會拒絕非有限輸入座標；若回呼函式將微分中的座標儲存於記錄欄位，亦會回報錯誤。

### 純量前向模式導數 {#scalar-forward-mode-derivatives}

`jvp(f, x, direction)` 回傳一個 `JVPResult`。呼叫 `primal()` 可借用 `f(x)` 的值，呼叫 `tangent()` 可借用方向導數；回呼函式僅執行一次。對於 3 的平方，方向 −2 會得出原始值（primal）9 與切線值（tangent） −12；零方向則得出零切線值。對於永遠回傳 3 的函式，即使其輸入也等於 3，切線值仍為零。

直譯器與 macOS 原生後端皆支援此類 `Float` 多項式，包含擷取獨立係數的回呼函式。巢狀梯度記錄會引發高階微分錯誤；在純量前向微分期間傳入自行實作 `Differentiable` 的記錄，則會引發不支援的載體（unsupported-carrier）錯誤。

### 直譯器中的純量梯度 {#scalar-gradients-in-the-interpreter}

`grad(f)` 回傳導數函式；`value_and_grad(f)` 回傳會執行一次原始函式並同時回傳其值與導數的函式。這些同步函式的輸入型別須實作 `Differentiable` 與 `Copy`；`Copy` 見證確保在退役輸入時不會執行使用者解構子。通用的 `vjp` 與 `jvp` 介面接受 `Differentiable` 輸入，其純量梯度帶會在直譯器中執行 `Float` 算術。

對於 `f(x) = (x − 2)⁴ + x`，`value_and_grad(f)(4.0)` 得出 `(20.0, 33.0)`，而 `value_and_grad(f)(-1.0)` 得出 `(80.0, -107.0)`。

`grad_argnums(f, positions)` 接受具備一個位置參數的回呼函式。選取 `[0]` 會回傳包含該參數餘切值的列表；選取 `[]` 會執行一次回呼函式並回傳空列表。重複的位置或超出回呼函式參數列表的索引會在建構轉換時引發錯誤。

`jacobian` 與 `gnvp` 接受型別為 `fn(&Vector<Float>) -> Vector<Float>` 的回呼函式，其輸入與導數皆為向量。對非空向量執行這些乘積需要聚合記錄（aggregate recording），而純量直譯器梯度帶不支援此功能。

`vjp(f, x)` 會執行 `f` 一次，其結果保留原始值與已記錄的運算。呼叫 `primal()` 可借用該值，呼叫 `pullback(seed)` 則將導數乘以餘切種子。每次 pullback 皆以所提供的種子開始，因此您可以在對另一個輸入微分後重複使用同一結果。

對於 `f(x) = x³ − 4x + 1`，在 2 處的原始值為 1 且導數為 8，種子 −0.5 得出 −4；在 −1 處的原始值為 4 且導數為 −1，種子 3 則得出 −3。直譯器在結果離開作用域後仍會保留已記錄的純量梯度帶，因此重複記錄可能會增加記憶體用量。

在直譯器中，每個純量記錄最多可容納 65,536 個張量節點；輸入、中間結果與任何個別記錄的運算元皆計入此上限。若梯度帶無法再儲存更多運算，直譯器會拒絕該次微分；新的記錄則會以自身的容量重新開始。

在純量 `Float` 梯度記錄期間，選定的數值原始碼方法會貢獻其主體所執行的算術運算。接收者與顯式引數在跨呼叫時會保留其梯度連結，回傳的純量亦同。這涵蓋直接傳遞的值以及傳遞給傳值 `self` 的區域參考；無法還原梯度帶來源的參考接收者會產生不支援的梯度錯誤。像 `sin` 這類名稱的內建導數規則會在該內建運算執行時套用；同名的原始碼方法則遵循其自身主體。

此直譯器行為並不保證張量或原生微分的表現，亦不驗證針對 `@differentiable` 函式的獨立編譯器轉換。請參閱[自動微分編譯](/zh-tw/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)。

### 縮放點積注意力機制 {#scaled-dot-product-attention}

`core.math.autodiff.memory_efficient_attention(q, k, v)` 接受形狀為 `[B,H,Q,D]` 的查詢（queries）、形狀為 `[B,H,K,D]` 的鍵（keys）以及形狀為 `[B,H,K,V]` 的值（values），其輸出形狀為 `[B,H,Q,V]`。三個張量共用同一個裝置；每個批次與注意力頭皆以 `1 / sqrt(D)` 為縮放因子，在鍵上各自計算 softmax。特徵寬度必須為正數，且非空查詢序列至少需要一個鍵。

`memory_efficient_attention_pullback(q, k, v, dy)` 接受與輸出形狀相同的餘切張量，並依查詢、鍵、值的順序回傳三個輸入梯度。此 pullback 一次重新計算一列注意力權重。兩個函式皆在直譯器中支援 CPU `Float` 與 `Float32` 張量；針對此運算請直接呼叫該張量 pullback。

對於單一批次與單一注意力頭，查詢 `[0, ln(3)]` 與鍵 `[0, 1]` 會得出列機率 `[1/2, 1/2]` 與 `[1/4, 3/4]`；搭配值 `[[2, -1], [6, 3]]` 時，輸出為 `[[4, 1], [5, 2]]`。輸出餘切 `[[2, -1], [-3, 2]]` 會得出查詢梯度 `[1, -0.75]`。

### 切向量值與純量係數 {#tangent-values-and-scalar-coefficients}

`core.math.differentiable` 定義了 `Differentiable` 與 `AutodiffScalar`，兩者皆可透過 `core.math` 與 `core.math.autodiff` 取得。呼叫 `primal.zero_tangent()` 可取得加法單位元素：向量會保留其長度、矩陣會保留其列與行數，而動態張量則使用原始張量的形狀與裝置。

`Float`、`Vector<Float>` 與 `Matrix<Float>` 皆實作 `Differentiable`，其切向量與原始值具有相同型別；`scale_tangent` 會將每個元素乘以所提供的係數並回傳縮放後的切向量。對於滿足 `AutodiffScalar`（以 `from_float(value: Float) -> Self` 擴展 `RealField`）的元素，動態張量亦實作該協定。

`Float` 轉換會精確保留係數，`Float32` 轉換則捨入至 binary32；例如 16777217 轉為 `Float32` 會變成 16777216，轉為 `Float` 則維持 16777217。這些轉換讓張量規則得以用元素型別來表達常數。獨立的純量 `Differentiable` 實作適用於 `Float`；使用者自訂記錄可直接實作此協定。`@derive(Differentiable)` 會回報警告 `W0507`，因為編譯器沒有該協定的產生器。

---

## Layer 7 — 神經網路 {#layer-7-neural-networks}

請依網路層所需的相依性選擇前向傳遞契約：`Module<In, Out>` 提供無上下文的 `forward(&self, input: In) -> Out`，而 `StochasticModule<In, Out>` 則在同一運算上宣告 `using [Random, ComputeDevice]`。請從 `core.context.random` 匯入 `Random`，並從 `core.math.gpu` 匯入 `ComputeDevice`。兩個協定皆公開 `parameters()` 與 `parameters_mut()` 用於借用張量權重。

```verum
fn predict<M: Module<Int, Int>>(layer: &M, input: Int) -> Int {
    layer.forward(input)
}

fn sample<M: StochasticModule<Int, Int>>(layer: &M, input: Int) -> Int using [Random, ComputeDevice] {
    layer.forward(input)
}
```

`Linear`、`Embedding`、`Conv1d`、`Conv2d` 與正規化層皆實作 `Module`；即使其前向傳遞無需上下文，其建構子仍可能需要裝置或隨機初始化。`Dropout`、`MultiHeadAttention`、`FeedForward` 與 `TransformerBlock` 則實作 `StochasticModule`；注意力與 Transformer 區塊接受 `AttentionInput(input, mask)`。對於包含注意力機制的狀態空間模型，在呼叫 `Jamba`、`JambaLayer` 或 `MoETransformerBlock` 時請使用隨機（stochastic）約束。

`Dropout.new(p)` 接受 `0 ≤ p < 1` 並以訓練模式啟動；`eval()` 會將其切換至推論模式。推論模式以及 `p == 0` 時的訓練模式會原封不動回傳輸入，且不進行任何隨機抽樣。當 `p` 為正數時，前向運算會抽樣遮罩並將保留元素縮放 `1 / (1 - p)` 倍。對以一般記錄方法實作之注入 `Random` 提供者的呼叫，在執行時期選取提供者方法時亦可能會失敗。

對於具梯度狀態的參數記錄，請使用 `Parameterized.params()` 與 `params_mut()`。`Parameter.from_tensor(data)` 接受既有的浮點數張量；`Parameter.new(shape)` 建立全零張量並需要 `ComputeDevice`。最佳化器會在 `step` 與 `zero_grad` 中接收可變參數參考；`SGD.simple(lr)` 與 `AdamW.new(lr, weight_decay)` 皆支援透過 `Optimizer` 讀取與修改學習率。

`core.math.simple.train` 接受同時實作 `Trainable<SimpleTensor, SimpleTensor>` 與 `Parameterized` 的模型。實作 `zero_grad` 以清除模型梯度，並實作 `backward` 以將提供的導數累積至其參數中。每個非空批次為每一列 logits 提供一個整數類別索引。訓練迴圈會清除梯度、執行模型的前向與反向傳遞，接著將 `params_mut()` 傳遞給 `AdamW.step`；最佳化器會在同一 `train` 呼叫的各個訓練週期（epochs）間保留其動量矩（moments），而空訓練週期則保持權重不變。

例如，考慮一個為全零輸入加上每類別各一個偏移量（bias）的二分類模型：將兩個偏移量皆設為 `1.0` 並於每個週期對類別 `1` 訓練一次。在 CPU VBC 直譯器上，以內建學習率 `0.001` 與權重衰減 `0.01` 訓練兩個週期後，偏移量約為 `0.9979800363` 與 `1.0019799639`，回報的損失則從 `0.6931` 下降至 `0.6921`。

在訓練模式下，`BatchNorm.new(channels).forward(input)` 會將軸 1 保留為通道軸，並跨批次與所有空間軸計算每個通道的平均值與母體變異數，輸出形狀與輸入相同。在初始縮放為 1 與偏移為 0 時，具常數輸入的通道會產生全零輸出。

| 運算 | 輸入 |
| --- | --- |
| `Linear.new` | 輸入寬度、輸出寬度、偏移旗標 |
| `Embedding.new` | 詞彙表大小、嵌入寬度 |
| `Conv2d.new` | 輸入通道數、輸出通道數、`(height, width)` |
| `LayerNorm.new` / `RMSNorm.new` / `BatchNorm.new` | 形狀切片 / 寬度 / 特徵數量 |
| `MultiHeadAttention.new` | 嵌入寬度、注意力頭數、dropout 機率 |
| `FeedForward.new` | 寬度、隱藏層寬度、dropout 機率、激活函式 |
| `TransformerBlock.new` | 寬度、注意力頭數、隱藏層寬度、dropout 機率 |
| `RoPE.new` | 正偶數寬度與正頻率基底 |
| `SGD.new` | 學習率、動量、權重衰減 |
| `CosineScheduler.new` | 初始學習率、最小學習率、預熱步數、總步數 |
| `LinearWarmup` | `target_lr` 與 `warmup_steps` |
| `cross_entropy_loss` | 浮點數 logits `[batch, classes]` 與整數類別索引 `[batch]` |
| `mse_loss` / `binary_cross_entropy` | 預測張量與目標張量 |
| `clip_grad_norm` | 可變參數列表與非負最大範數 |

激活函式包含 `relu`、`gelu`、`silu`、`sigmoid`、`softmax_axis` 與 `softplus`。

---

## Layer 8 — 狀態空間模型與分散式運算 {#layer-8-ssm-distributed}

### `math.ssm` — 狀態空間模型 {#math-ssm-state-space-models}

```verum
S4Layer<D, N>.dplr_init()
Mamba<D, N>.new(vocab_size, n_layers, expand_factor, conv_kernel)
BiMambaBlock<D, N>.new(expand_factor, conv_kernel)
MoELayer<D, H, E>.new(strategy, activation, balance_loss, capacity_factor)

public type RoutingStrategy is TopK { k: USize } | ExpertChoice { k: USize } | SoftMoE;
public type BalanceLoss is Auxiliary { coefficient: Float } | ZLoss { coefficient: Float } | Combined { aux: Float, z: Float };
```

### `math.distributed` {#math-distributed}

在位元組碼直譯器中，`DataParallel<M, I, O>.new(model, devices)` 會配置一個可複製的 `Module<DynTensor<I>, DynTensor<O>>` 以處理列批次。`I` 與 `O` 預設為 `Float`；請傳入非空的 `Device.CPU` 項目切片。在單一 CPU 項目上，`forward` 會呼叫原模型一次；在多個項目上，它會依序造訪非空分片（shards），並為每個分片提供一個模型複本。各分片大小的差距最多為一列，多出的列會指派給最前面的分片；例如五列與兩個項目會產生大小為 3 與 2 的批次。輸出會依輸入順序沿軸 0 串接；空批次則由原模型執行一次。

`parameters()` 與 `parameters_mut()` 公開原模型的權重，在該處所做的變更對下一次 `forward` 建立的複本皆可見。建構包裝器時會拒絕 GPU 項目。在 macOS 上，當編譯器無法判定跨分支緊湊陣列的儲存區時，多副本前向傳遞的原生編譯可能會在執行前中止。

`ProcessGroup.world()` 會讀取啟動工作程序的 `WORLD_SIZE` 與 `RANK`，或 Open MPI 的 `OMPI_COMM_WORLD_SIZE` 與 `OMPI_COMM_WORLD_RANK`；每一對環境變數必須成對提供，若兩對同時存在，其大小與 rank 必須一致。若兩者皆不存在，該行程在世界大小為 1 的環境中具有 rank 0。`ProcessGroup.from_ranks(ranks)` 接受非空、已排序且不重複的世界 rank 列表，其 `rank()` 為呼叫端在該列表中的位置；群組外的呼叫端無法參與。[Worker 環境](https://docs.pytorch.org/docs/stable/elastic/run.html) · [Open MPI 環境](https://docs.open-mpi.org/en/main/tuning-apps/environment-var.html)

在單例群組中，規約運算會保留所提供的數值；`all_gather` 與 `gather` 會新增一個長度為 1 的前置軸。`broadcast` 與 `gather` 依世界 rank 識別其來源或目的地。需要第二個行程的集體通訊（collective）會回報跨行程傳輸不可用。

`ColumnParallelLinear.new(in_features, out_features, group, gather_output)` 會將輸出特徵跨群組切分；停用收集（gathering）時，每個 rank 會回傳各自負責的輸出行。`RowParallelLinear.new(in_features, out_features, group, input_is_parallel)` 則切分輸入特徵。兩個建構子皆需要 `Random` 與 `ComputeDevice`，且被分割的特徵數必須能被群組大小整除。`with_bias()` 會新增一個零初始化的可訓練偏移量；`parameters_mut()` 會依序公開局部權重矩陣及其選用偏移量。

`RowParallelLinear.local_contribution(input)` 會在加總或加上偏移量之前計算局部乘積。對於完整輸入 `[1, 2, 3, 4]` 與局部權重列 `[1, 2]` 及 `[3, 4]`，兩個貢獻值分別為 `5` 與 `25`。啟用 `input_is_parallel` 時，請僅傳入此 rank 的輸入特徵。完整的列平行 `forward` 會加總各貢獻值並僅加上一次偏移量；它需要群組集體通訊，有開啟收集的欄平行 `forward` 亦同。

`DistributedDataParallel` 接受一個模型與一個行程群組。

`PipelineParallel.new(stages, stage_devices, num_microbatches)` 接受有序的單元 `CheckpointSegment<T>` 階段列表及其對應的世界 rank。對於本地 `OneFOneBSchedule`，`forward_backward_1f1b(inputs, &objective)` 會將每個微批次（microbatch）依序通過每個階段、套用純量目標函式，接著依反序呼叫每個階段的 `pullback`；遠端配置會在第一個階段執行前失敗。其餘排程變體目前沒有執行器。

目標函式為輸出具有單一元素的單元 `CheckpointSegment<T>`，其 pullback 接收的種子為 `1 / num_microbatches`。回傳的 `PipelineStep<T>` 透過 `mean_loss()` 公開平均損失，並透過 `input_gradients()` 依輸入順序為每個微批次公開一個輸入梯度。對於輸入 `2` 與 `−1`、階段 `x²` 與 `3x + 1` 以及平方目標函式，平均損失為 `92.5`，輸入梯度則為 `156` 與 `−24`。

`FSDP<M, In, Out>` 包裝了一個 `Module<In, Out>`，輸入與輸出型別預設為 `DynTensor<Float>`。在單例群組中，每個參數及其梯度皆保留其原始形狀與數值；呼叫 `parameters_mut()` 會變更下一次 `forward` 所使用的模型。`NoShard` 與 `ShardGradOp` 可在本地執行複製式前向傳遞。當有多個參與者時，`FullShard` 需要參數交換，而 `reduce_scatter_grads()` 需要梯度交換；請求任一種交換或配置混合精度皆會在模型呼叫或參數更新前產生錯誤。

`ActorMesh.spawn(dims, init, capacity)` 會建立本地 actor 與有界 FIFO 信箱；此啟動器支援單一主機，並依 rank 順序為每個邏輯 GPU 與管線插槽呼叫一次 `init(rank)`。例如 `MeshDims.new(1, 2, 2)` 會建立 rank 0 至 3 的四個 actor；請使用 `mesh.state_at(rank)` 讀取 actor 的目前狀態。

使用 actor 型別的可複製訊息呼叫 `mesh.broadcast(message)`，其回傳的 `List<Bool>` 依 rank 順序記錄每個信箱是否接收了該訊息；已滿或已關閉的信箱會回傳 `false`。呼叫 `mesh.process_one(rank)` 會將最舊的訊息遞送給該 actor 並回傳其選用回覆；空信箱在開啟時回傳 `TryRecvError.Empty`，關閉後則回傳 `TryRecvError.Disconnected`。

`mesh.slice_mesh(selector)` 沿主機、GPU 與管線軸選取 rank；兩個重疊的選區會定址到相同的 actor。請將原 mesh 傳遞給選區的 `broadcast`、`process_one` 或 `close` 方法。對於具兩個 GPU 與兩個管線插槽的 mesh，選取 GPU 1 與所有管線插槽會鎖定 rank 2 與 3。

`RdmaRef<T>.from_local(value, actor)` 將所有權轉移給傳輸層。請提供具唯一網域 ID 的受信任 `RdmaContext`，並為值型別實作 `RdmaPayload`。每個區域權杖（region token）識別單一註冊世代；`fetch` 與 `write` 在傳輸前會檢查網域與存活性。註冊可能會在 `is_valid()` 之後過期，因此提供者在讀取或寫入時必須重新檢查擁有者與世代。標準程式庫不提供硬體 RDMA 驅動程式。

---

## Layer 9 — 代理、RAG 與護欄 {#layer-9-agents-rag-guardrails}

### `math.agent` {#math-agent}

`StructuredOutputPrompt<T>` 接受系統訊息並提供由 `T.json_schema()` 回傳的 JSON Schema。請在結果型別上實作 `JsonSchemaType` 與 `TryFrom<JsonValue, Error = AgentParseError>`；傳遞給 `add_example` 的範例使用 `core.encoding.json.JsonValue`。`parse_response` 接受完整的 JSON 文件或以程式碼圍欄包裹的 JSON 回應，會拒絕重複的物件鍵並傳遞結果型別的轉換錯誤；語法錯誤會攜帶其在回應中的位元組偏移量。

`FunctionCall.parse_arguments<T>()` 從呼叫中讀取一份完整的 JSON 文件。請在 `T` 上實作 `TryFrom<JsonValue, Error = AgentParseError>` 以驗證解碼後的引數；尾隨文字、Markdown 圍欄以及遭轉換拒絕的值皆會回傳錯誤。

`PromptTemplate<Params>` 使用由 `Params.to_map()` 提供的文字值。對於如 `é {name}, {name}` 的範本，以名稱 `Ada` 渲染會產生 `é Ada, Ada`。渲染會保留未知的佔位符以及替換值內部的大括號；請使用 `validate(&params)` 檢查每個佔位符是否皆有提供數值。

`Agent.think(&mut self, observation: Text)` 回傳 `Text` 回應；`Agent.act(&mut self, action: Text)` 回傳 `Result<JsonValue, Error>`，其成功值使用 `core.encoding.json.JsonValue`。兩個方法皆接收具所有權的請求，有狀態代理可在呼叫回傳後保存該請求。

透過 `LLMAgent.with_tool(tool)` 或 `ReActAgent.with_tool(tool)` 註冊 `Tool` 並使用回傳的代理。`Tool.execute` 接收共享的 `Map<Text, JsonValue>` 並回傳 `Result<JsonValue, Error>`。一個將標籤字元數加至數字的工具，從 `score(label="é,к", count=7)` 會收到文字 `é,к` 與整數 `7`，並可回傳 `JsonValue.JsonInt(10)`；JSON 形式 `{"name":"score","arguments":{"label":"x","count":3}}` 亦會傳遞相同的引數型別。未知的工具或格式錯誤的具名引數會回傳錯誤。

成功的工具呼叫會將其 JSON 結果加入對話中。ReAct 執行過程會將該結果作為下一個觀察呈現給模型，或在工具失敗時呈現該錯誤；最終答案會結束迴圈。耗盡 `with_max_iterations(n)` 會回傳錯誤。以相同名稱替換工具時，仍擁有舊工具的其他代理會保留該工具。在同一個已註冊的 `LLMAgent` 上連續直接呼叫 `act`，於型別檢查期間可能會回報儲存參考診斷訊息。

`LLMAgent` 在產生回應時會包含系統提示與先前的對話輪次。`generate(&prompt)` 會讀取對話歷史；`think(observation)` 亦會將使用者訊息與助理回應保存為一輪對話；呼叫 `reset()` 會清除對話輪次並保留系統提示。

`with_max_tokens(n)` 將每次回應限制為最多產生 `n` 個詞元（tokens）。預算為零會跳過模型呼叫；正數預算則要求分詞器（tokenizer）提供非空前綴。模型在每一步皆會接收完整前綴並提供形狀為 `[1, prefix length, vocabulary]` 的 logits；產生過程會在將 EOS（詞元 ID 2）加入回應之前停止。

`GuardedAgent.new(agent, input_guardrail, output_guardrail)` 接受各自獨立的 `Guardrail` 實作。例如，輸入規則 `LengthGuardrail.max_only(3).with_truncation()` 針對觀察 `"éclair"` 會將 `"écl"` 傳遞給代理；輸出規則會檢查來自 `think` 的回應；遭封鎖的動作會在 `act` 到達底層代理前直接回傳錯誤。

`GuardedAgent<A>` 將兩種策略型別皆預設為 `GuardrailChain`。擁有異質規則的鏈在釋放已抹除型別的規則時會引發執行時期錯誤；在具備這些鏈的代理上重複進行可變呼叫，於型別檢查期間亦可能產生儲存參考診斷訊息。具體規則型別則會保留其所有權資訊。

`LlmTokenizer.encode(&text)` 回傳 `List<U32>`，而 `decode(tokens)` 接受 `&[U32]`。若要將詞元 ID 饋送給模型，請使用 `DynTensor.from_indices(values, shape)` 建立 CPU 張量；輸入值為列優先的 `&[USize]`，且其數量必須等於各維度乘積。`to_indices()` 依列優先順序回傳精確的整數值。

`SpeculativeDecoder.new(draft, target, k)` 接受兩個實作 `Module<DynTensor<USize>, DynTensor<Float>>` 的因果模型（causal models）。將形狀為 `[1, length]` 的非空 CPU 詞元張量傳遞給 `generate_step(&ids)`。每個模型皆接收完整前綴並回傳形狀為 `[1, prefix length, vocabulary]` 的 logits。草稿模型（draft）會提出 `k` 個貪婪詞元，接著透過單次目標模型（target）呼叫，將提案與先前輸入位置的預測進行比對。

結果為包含所輸出 `List<U32>` 及其長度的配對。在第一個不一致處，列表會以目標模型的修正詞元作結；若所有提案皆相符，列表則會多包含一個目標詞元。預算為零時會呼叫目標模型一次並回傳一個詞元。

`ContinuousBatcher.new(model, max_batch_size)` 接受正數批次大小。使用 `add_request` 提交詞元 ID 與產生預算並保留回傳的請求 ID。每次 `step()` 會依到達順序接納排隊中的請求，對需要詞元的活躍請求進行一次模型呼叫，並回傳已完成的 `(id, tokens)` 配對。請求會在達到詞元預算或遇到 EOS（詞元 ID 2）時完成；零預算請求會回傳空列表，正數預算則要求非空前綴。

模型會接收經過右側填充（right-padded）、形狀為 `[batch, time]` 的 CPU 張量，並回傳形狀為 `[batch, time, vocabulary]` 的 logits。排程器會在每個請求的最後一個詞元位置提取預測；僅包含零預算請求的步驟會跳過模型呼叫。

在直譯器中，`sample_top_p(logits, p)` 會將非空 `DynTensor<Float>` 的元素視為單一機率分佈：它依機率由高至低排序詞元、保留總和至少為 `p` 的最短前綴，並在該前綴內抽樣。回傳的 `U32` 為邏輯列優先順序中的索引；在零機率質量下，抽樣器會選取最可能的詞元。空張量或超出 `[0, 1]` 的 `p` 會引發錯誤。原生後端會針對所有 `p` 將此運算降階為 argmax。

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

`QuantizedLinear.from_float(&layer, bits)` 從一個 `Linear` 層建構推論層並保留其選用偏移量；權重矩陣的每個輸出列皆擁有各自的縮放因子與零點（zero point）。兩種支援的編碼位寬（4 位元與 8 位元）皆使用有號位元組儲存。在直譯器上，`forward` 接受單一輸入向量，或最後一維為輸入寬度的一批向量。

`CallableTool<Params, Output>` 會解析一份 JSON 文件，並在 `Params.try_from` 接受其值時呼叫提供的函式。請在參數型別上實作 `JsonSchemaType` 與 `TryFrom<JsonValue, Error = AgentParseError>`，並在輸出型別上實作 `Into<JsonValue>`。例如，將非負整數加倍的工具針對引數文字 `7` 會回傳 `JsonValue.JsonInt(14)`；格式錯誤的 JSON 或遭參數型別拒絕的值皆會產生錯誤。

`FunctionCallingAgent.with_tool(tool)` 註冊一個 `ExecutableTool`，其 schema 提供傳送給模型的名稱、描述與參數 schema。`generate_with_tools(messages)` 接受包含 `tool_calls` 陣列的模型回應，其中每個項目提供一個 ID、一個名稱與一個 JSON 引數值；例如以下回應會依序呼叫兩個算術工具：

```json
{"tool_calls":[{"id":"first","name":"offset","arguments":2},{"id":"second","name":"scale","arguments":4}]}
```

當 `offset` 加 3 且 `scale` 乘以 3 時，下一個模型輸入會在 `first` 下包含 `5` 並在 `second` 下包含 `12`。工具錯誤同樣會攜帶其呼叫 ID，模型隨後即可回傳最終文字。超出剩餘預算的批次會執行零次呼叫；缺少引數或空批次則會回傳錯誤。`ToolChoice.Required` 要求進行初始呼叫、`Specific(name)` 會對整個批次檢查該名稱，而 `None` 則跳過工具派送。

`FunctionCallResult.success(id, value).to_message_content()` 回傳 `MessageContent.FunctionResultContent`，其公開 `name` 欄位包含呼叫 ID，公開 `content` 欄位則包含結果的 JSON 文字。

`MemoryStore.new(model, dimension)` 接受一個嵌入模型，該模型會為每段文字回傳一個有限、非零且符合指定維度的向量。`add(content, metadata)` 儲存單一項目；`add_batch(contents, metadata_list)` 將每段文字與相同位置的中繼資料對應表配對，並要求兩個列表長度相等。

`retrieve(&query, k)` 回傳最多 `k` 組文字與餘弦相似度配對，依分數排序，平手時先存入的項目優先；空儲存區或零限制會回傳空列表而不喚起模型。`remove(predicate)` 會移除其中繼資料滿足述詞的每個項目。

### `math.guardrails` {#math-guardrails}

使用 `ClassificationResult.new()` 建立空結果。呼叫 `set_score(label, score)` 記錄或替換介於閉區間 0 至 1 之間的信心分數。`get(&label)` 回傳 `Maybe<Float>`：缺少標籤時回傳 `Maybe.None`，分數為零則回傳 `Maybe.Some(0.0)`。`exceeds_threshold(&label, threshold)` 允許相等情況，並在缺少標籤時回傳 `false`。

| API | 用途 |
|---|---|
| `ContentClassifier.new(model)` | 以預設分類閾值包裝模型。 |
| `Guardrail` | 用於檢查輸入與輸出文字的協定。 |
| `PIIFilter.with_patterns(patterns, replacement)` | 使用呼叫端提供的遮罩（redaction）樣式與替換文字。 |
| `TopicGuardrail.new(classifier, allowed_topics, blocked_topics)` | 依配置的列表檢查主題分數。 |
| `GuardrailChain.new(mode)` | 在 `GuardrailMode` 下組裝輸入與輸出檢查。 |
| `GuardedAgent.new(agent, input_guardrails, output_guardrails)` | 為代理的輸入與輸出附加各自獨立的檢查。 |

### `math.rag` {#math-rag}

```verum
public type Document is { public id: Text, public content: Text, public metadata: Map<Text, Value>, public embedding: Maybe<DynTensor<Float>> };
VectorStore is protocol { ... };
HNSWIndex.new(dim, m, ef_construction)
TextChunker.new(chunk_size, overlap)
BM25Index.new()
HybridRetriever.new(dense_store, sparse_index)   // dense_weight 預設為 0.5
RAGPipeline.new(embedder, generator, vector_store)
```

`VectorStore.add` 接受借用的文件切片；呼叫端可建構區域 `List<Document>` 並將其切片傳遞給泛型儲存區。若儲存區需將文件保留至呼叫結束之後，必須取得其保留資料的所有權；HNSW 實作會複製包含嵌入向量的文件。

`TextChunker.chunk` 以 Unicode 純量值計算大小與重疊量，分隔符亦計入目標大小。當目標為 4、重疊為 1 且分隔符為 `|` 時，`A𝄞|λ|界` 會產生 `A𝄞|λ` 與 `λ|界`。段落會保持完整，因此單一區塊（chunk）可能超過目標大小。

`TextChunker.chunk_with_metadata(&text, &metadata)` 回傳文件列表。每份文件皆擁有包含所提供項目的中繼資料對應表、從零開始的 `chunk_index` 以及 `total_chunks` 計數。文字型別的 `source` 會提供文件 ID 前綴；例如來源為 `manual` 會產生 `manual_0` 與 `manual_1`，缺少來源或來源為其他型別時則使用前綴 `doc`。輸入對應表會保留其原始內容。

`Document.clone()` 會為複本提供專屬的中繼資料對應表；您可以在複本上替換或新增中繼資料項目，同時原文件保留其既有項目。

`HNSWIndex.search(&query, k)` 依歐幾里得距離對鄰近節點排序，並回傳最多 `k` 組文件 ID 與相似度分數配對。分數為 `1 / (1 + distance)`，因此較近的鄰居排在前面；`k = 0` 的搜尋會回傳空列表。

---

## 純數學 {#pure-mathematics}

供驗證系統與 `theory_interop` 使用的介面、可執行模型與顯式數學假設。支援程度依分支而異：宣告協定、布林定律檢查與經核心檢查的證明分別提供不同層級的保證。

- **`algebra`** — 群、環、體、格（lattices）、模（modules）。
- **`graph`** — 範疇／單純／譜圖結構。`graph.dijkstra` 計算具非負邊權重的有向圖中從單一頂點出發的最小權重。回傳的 `Map` 會將起始頂點指定為零（即使該頂點不在圖中），並省略其他無法到達的頂點；平行邊與零權重邊皆會參與相同的路徑計算。直譯器可在 `AdjacencyList` 上執行此演算法；在 macOS 上，原生編譯會在解析最小距離掃描中的整數範圍疊代器時中止。
- **`category`** — 範疇、函子、自然變換、伴隨（adjunctions）、單子（monads）、極限、餘極限。
- **`topology`** — 點集拓撲、流形、同調（homology）。
- **`analysis`**（與 `analysis_axioms`） — 實分析、泛函分析、測度論。
- **`logic`** — 命題即型別（propositions-as-types）、證明項、可判定性。
- **`hott`** — 立方同倫型別論（cubical HoTT）：`I`、`HottPath`、`refl`、`transport`、`hcomp`、`Equiv`、`IsContr`、`IsProp`、`ua`、`funext`、`S1`、`Susp`、`Trunc`、`Quotient`，以及具體 `PathInt` 載體（`refl_int`、`path_trans`、`path_inv`、`path_is_refl`）。商提供者（quotient provider）`Q` 使用實作 `QuotientRelation<A>` 的關係 `R`：對於有序對 `(a, b)`，`R.at(a, b)` 給出其證據的型別；給定該型別的見證，`Q.relate(a, b, witness)` 會回傳一條從 `Q.class(a)` 至 `Q.class(b)` 的路徑。
- **`hott_theorems`** — 已證明的 HoTT 傳輸、路徑群胚、`ap` 與具體 `PathInt` 定理（見下文）。
- **`cubical`** — 區間運算、`Face`、`comp`、`Glue`。
- **`simplicial`** — `SimplicialSet`、`KanComplex`、`InfinityGroupoid`。
- **`infinity_category`** — `QuasiCategory`、`InfinityFunctor`、`MappingSpace`。
- **`infinity_topos`** — `Sieve`、`GrothendieckTopology`、`InfPresheaf`、`InfSheaf`、`InfinityTopos`、`GeometricMorphism`、`DescentObstruction`。
- **`kan_extension`** — `InfLeftKanExtension`、`InfRightKanExtension`、`PointwiseKanExtension`。
- **`fibration`** — `GrothendieckFibration`、`CartesianMorphism`。
- **`model_category`** — `QuillenModelStructure`、`WeakEquivalenceClass`、`CofibrationClass`、`FibrationClass`、`TrivialCofibration`、`TrivialFibration`、`CofibrantObject`、`FibrantObject`、`ModelHomotopyCategory`、`QuillenAdjunction`、`QuillenEquivalence`。
- **`operad`** — 運算元組（operads）、`E_n` 運算元組、∞-運算元組。
- **`number_theory`**（與 `number_theory_axioms`） — Peano 自然數、質數、整除性、模算術。
- **`coding`** — 二進位 `[7, 4, 3]` 漢明碼與 Fano 平面 `PG(2, 2)`（見下文）。

### 同倫型別論定理（`core.math.hott_theorems`） {#homotopy-type-theory-theorems-core-math-hotttheorems}

`core.math.hott_theorems` 基於 `core.math.hott` 中的原語證明了傳輸、路徑群胚、函子性與整數路徑性質，且不含任何 `axiom` 宣告：

| 群組 | 消解策略 | 已證明定理 |
| --- | --- | --- |
| 傳輸引理（`@verify(formal)`） | `proof by cubical` | `transport_concat`、`transport_refl`、`transport_const` |
| 型別的群胚結構（`@verify(formal)`） | `proof by cubical` | `path_left_identity`、`path_right_identity`、`path_left_inverse`、`path_right_inverse`、`path_assoc`、`path_sym_sym` |
| `ap` 的函子性（`@verify(formal)`） | `proof by cubical` | `ap_concat`、`ap_sym`、`ap_id`、`ap_compose` |
| 具體 `PathInt` 與等式定律 | `proof by auto` | `path_refl_endpoints_equal`、`path_refl_source_is_base`、`path_refl_target_is_base`、`refl_paths_are_refl`、`path_inv_source_is_target`、`path_inv_target_is_source`、`path_inv_inv_source`、`path_inv_inv_target`、`path_trans_source_is_left_source`、`path_trans_target_is_right_target`、`path_trans_refl_right_target`、`path_trans_refl_left_source`、`path_eq_symmetric`、`path_eq_transitive`、`path_eq_congruence_succ`、`succ_injective`、`zero_neq_succ` |

### 代數編碼（`core.math.coding`） {#algebraic-coding-core-math-coding}

`core.math.coding` 以純位元算術實作 `F_2` 上的完美 `[7, 4, 3]` 二進位漢明碼（Hamming code），連同其權重為 3 的階層 —— 擁有七條線的 Fano 平面 `PG(2, 2)`。字組（word）為 `Int` 位元遮罩，其中座標 `j ∈ 1..=7` 對應至位元 `j - 1`，且奇偶校驗矩陣 `H` 的第 `j` 行為 `binary(j)`，因此位於座標 `j` 的單一位元錯誤之伴隨式（syndrome）恰等於 `j`。

| 項目 | 簽章 / 數值 | 語意 |
| --- | --- | --- |
| `HAMMING7_H1`、`HAMMING7_H2`、`HAMMING7_H3` | `0b1010101`、`0b1100110`、`0b1111000` | `[7, 4]` 漢明碼的奇偶校驗列遮罩 |
| `hamming_weight` | `fn(w: Int{>= 0}) -> Int` | 無迴圈 SWAR 漢明權重（`result >= 0`） |
| `word_parity` | `fn(w: Int{>= 0}) -> Int` | 權重模 2（`0` 或 `1`） |
| `hamming_syndrome` | `fn(w: Int{>= 0, < 128}) -> Int` | 碼字回傳 `0`，否則回傳唯一最近單一位元錯誤的座標 `1..=7` |
| `hamming_is_codeword` | `fn(w: Int{>= 0, < 128}) -> Bool` | 當且僅當 `hamming_syndrome(w) == 0` 時為 `true` |
| `hamming_correct` | `fn(w: Int{>= 0, < 128}) -> Int` | 更正任意單一位元錯誤（對碼字為恆等運算） |
| `hamming_encode` | `fn(data: Int{>= 0, < 16}) -> Int` | 系統編碼器，將 `d0..d3` 置於座標 `3, 5, 6, 7`，校驗位元置於 `1, 2, 4` |
| `hamming_decode_data` | `fn(w: Int{>= 0, < 128}) -> Int` | 從碼字提取 4 位元資料半位元組（`0..15`） |
| `hamming_codewords` | `fn() -> List<Int>` | 依升序排列的全部 16 個碼字 |
| `fano_lines` | `fn() -> List<Int>` | 以 7 位元權重為 3 之碼字遮罩表示的 `PG(2, 2)` 七條 Fano 線 |
| `fano_lines_points` | `fn() -> List<List<Int>>` | 以 `{0..6}` 的 3 點子集 `{p, (p + 1) % 7, (p + 3) % 7}` 表示的七條 Fano 線 |

`core.math.coding` 中的已證明定理（`proof by auto`）：
`hamming7_perfect_tiling`（圍繞 16 個碼字的半徑 1 球體唯一地鋪滿全部 128 個 7 位元字組）與 `hamming7_weight_census`（精確權重分佈 `1, 0, 0, 7, 7, 0, 0, 1`）。

```verum
mount core.math.coding.{
    hamming_correct,
    hamming_decode_data,
    hamming_encode,
    hamming_syndrome,
};

fn hamming_roundtrip() {
    let cw = hamming_encode(0b1011);
    let flipped = cw ^ (1 << 4);            // 翻轉座標 5
    assert_eq(hamming_syndrome(flipped), 5);
    let repaired = hamming_correct(flipped);
    assert_eq(repaired, cw);
    assert_eq(hamming_decode_data(repaired), 0b1011);
}
```

### 範疇模型與定律證據 {#categorical-models-and-law-evidence}

`InfinityCategory` 宣告其物件型別 `Object`、箭頭型別 `Arrow` 以及純端點運算 `source` 與 `target`。對於 `p: &F`（其中 `F: InfPresheaf<C>`），`p.sections(c)` 為該預層於物件 `c` 處的截面（sections）型別。沿 `f: C.Arrow` 的限制（restriction）會接受型別為 `p.sections(C.target(f))` 的截面，並回傳型別為 `p.sections(C.source(f))` 的截面；來自其他預層或其他端點的截面需要證據來證明兩個型別一致。

站點（site）將範疇與該範疇上的拓撲配對。給定 `category: C` 與 `topology: J`（其中 `J: GrothendieckTopology<C>`），`Site.new(category, topology)` 建構出 `Site<C, J>`，其 `category()` 與 `topology()` 方法借用所提供的值。例如，在僅有單一物件及其恆等箭頭的範疇上，最粗拓撲要求篩（sieve）必須包含恆等箭頭；而每個篩皆覆蓋的拓撲亦接受空篩。

終端模型 `point_simplicial_set()` 以單一物件與單一箭頭（型別皆為 `()`）實作 `InfinityTopos`，其預層表示法使用空範疇。在每個次數（degree）上，唯一的空分量族對應於頂點零處的常數單純形（constant simplex）；取面（face）或退化（degeneracy）會拒絕不同頂點上的單純形。在此模型上，`is_presentable()` 回傳 `true`，而 `is_cocartesian_closed()` 會在唯一箭頭上檢查求值（evaluation）與轉置（transposition）的兩個複合；兩個方法皆回傳 `Bool`。[終端點模型](https://github.com/verum-lang/verum/blob/main/core/math/examples.vr)

`SheafInfinityTopos<C>` 模型宣告其 `Topology`、針對每個預層的層化（sheafification）型別，以及用於其米田嵌入（Yoneda embedding）的可表示層型別。對於 `site: Site<C, X.Topology>`，`construct_sheaf_topos<C, X>(site)` 會呼叫 `X.from_site(site)` 並回傳呼叫端選定的模型 `X`。[層與站點宣告](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

對於幾何態射 `f: X → Y` 與 `g: Y → Z`，`compose_geometric(f, g)` 回傳從 `X` 至 `Z` 的態射。呼叫 `apply_direct_image(&simplex)` 會先套用 `f` 再套用 `g` 的直像（direct image）作用；呼叫 `apply_inverse_image(&simplex)` 則先套用 `g` 再套用 `f` 的逆像（inverse image）作用，中間的兩個範疇必須一致。`id_geometric<X>()` 提供保留輸入單純形的恆等作用。此程式庫將伴隨性與左正合性（left-exactness）宣告儲存為布林值；對單純形映射求值會檢查其在該輸入上的作用。[幾何態射宣告](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

[`core.math.category`](https://github.com/verum-lang/verum/blob/main/core/math/category.vr) 公開了具備顯式物件與態射載體的 `Category<Obj, Mor>`。`Mor` 為扁平型別：`source` 與 `target` 是運算，而非用來限制態射連接哪些物件的索引。`compose(f, g)` 意指 **g 接在 f 之後（g after f）**；其簽章並未強制要求 `target(f) == source(g)`，一般模型必須顯式處理該定義域條件。

`left_identity`、`right_identity` 與 `associativity` 方法皆回傳 `Bool`。它們屬於診斷查詢；符合協定以及回傳 `true` 並不能證明通用的範疇定律，也不會提供核心證明值。

[`core.math.concrete_accessible`](https://github.com/verum-lang/verum/blob/main/core/math/concrete_accessible.vr) 提供實作 `Category<(), ()>` 的 `TerminalCategory`。它具有一個物件與一個箭頭，因此每一對箭頭皆可複合；其恆等、複合、來源與目標運算皆可執行，而定律查詢則比較由這些運算建構出的表達式。原始碼檢查、泛型範疇消費者以及 VBC 序列化／執行皆驗證了此具體模型。它並非 Set、Cat 或 Top 的實作，且該模組不提供任何通用可達性（accessibility）或 Grothendieck 建構見證。

[`core.math.accessible`](https://github.com/verum-lang/verum/blob/main/core/math/accessible.vr) 在 `AccessibleCategory<Obj, Mor, kappa>` 與 `LambdaPresentable<Obj, Mor, C, lambda>` 中保留了載體，其中 `C` 必須實作 `Category<Obj, Mor>`；可表示物件的 `underlying_object` 回傳 `Obj`。這些介面陳述了模型需求；其布林查詢並非正則性（regularity）、可表示性或可達性的證明。以 `axiom` 撰寫的宣告仍為顯式假設。

[`core.math.category_finite`](https://github.com/verum-lang/verum/blob/main/core/math/category_finite.vr) 儲存有限表示法。建構 `FiniteCategory` 或新增表格項目並不會驗證其定律；其恆等與複合查詢 API 對遺漏的項目回傳空 `Text`，因此呼叫端絕不可將遺漏的項目解讀為已建立的恆等或複合態射。

獨立的[原生有限範疇檢查器](https://github.com/verum-lang/verum/blob/main/crates/verum_types/src/category_algebra.rs)會驗證有限表示法快照：它要求每個物件皆有恆等態射且每對可複合態射皆有複合結果，檢查端點，並檢查恆等與結合律等式；它亦會重新檢查已儲存的表格項目（包含因替換態射而受影響的項目）。Verum 表示法 API 不會自動喚起此檢查器，且在列舉式有限模型上的成功並不證明關於無限範疇的任何宣稱。

### ∞-拓樸斯基礎 {#topos-foundations}

頂層 `core.math` 模組從 `core.math.algebra` 重新匯出 `OrthomodularLattice`、從 `core.math.analysis` 重新匯出 `MeasurableSpace`，並從 `core.math.category` 重新匯出 `SymmetricMonoidalCategory`。

- **`quantum_logic`** — `EpistemicHilbertSpace`、測度、交換子（commutator）。
- **`giry`** — `ProbabilityMeasure`、Giry 單子、`LlmOracle`。
  使用 `FunctorProposal.new(name, log_prob)` 依詞彙表順序提供分數。Oracle 的 `softmax_probs(&proposals)` 依相同順序為每個提案回傳一個機率值。在溫度 2 下，分數 `2 * ln(3)`、零與負無窮大會得出機率 0.75、0.25 與零；負無窮大會遮罩該提案。空列表產生空列表；非空列表必須至少包含一個有限分數。該方法會拒絕 NaN 與正無窮大，且 oracle 需要正數且有限的溫度。
- **`epistemic`** — 有限宣稱圖與狀態覆蓋。
  `Theory.is_covered_by(&witnesses)` 接受一個從宣稱 ID 映射至 `EpistemicStatus` 的對應表列表。每個目標宣稱必須至少出現在一個對應表中，且其狀態不低於目標狀態；不同的對應表可見證不同的宣稱。空目標可由空族覆蓋；已撤回的目標宣稱仍須在其自身 ID 下具備見證。[理論與狀態宣告](https://github.com/verum-lang/verum/blob/main/core/math/epistemic.vr)

- **`cohesive`** — 凝聚結構（cohesive structure）：Π ⊣ Disc ⊣ Γ ⊣ coDisc。
- **`day_convolution`** — 有限 Day 摺積（Day convolution）、米田單位（Yoneda unit）與 `CognitiveExtension`。
- **`sdg`** — 綜合微分幾何（synthetic differential geometry）：`D`、`TangentBundle`、`JetBundle`、`DifferentialForm`、`DeRhamComplex`、`SdgConnection`（`flat_connection`、`curvature`、`parallel_transport`），以及模態包裝器 `ImModality` / `RhModality`。

#### 期望值與相對熵 {#expectations-and-relative-entropy}

`MeasuredSpace` 提供 `integrate_reference`，對其參考測度積分純量可觀測量（observable）。請對同一參考測度呼叫一次 `Shared.new(space)`，並將該控制代碼的複本傳遞給各個密度函式。`ProbabilityMeasure.new(density, reference)` 要求密度函式型別為 `fn(Float) -> NonNegative`，其中 `NonNegative` 來自 `core.math.constants`。此建構子會檢查積分後的總質量與 1 的差異不超過 `1e-12`。`measure.expect(&observable)` 會以密度對可觀測量加權；密度為零的點貢獻為零，即使可觀測量在該處為無窮大亦然。

例如，給予點 0 與點 1 參考權重 2 與 1，則密度 `p = (1/8, 3/4)` 與 `q = (1/4, 1/2)` 會得出機率 `(1/4, 3/4)` 與 `(1/2, 1/2)`；`p` 的平均值為 0.75。以自然對數計算時，`kl_divergence(&p, &q)` 約為 0.130812，反向則約為 0.143841；若在 `q` 為零處存在正的 `p` 質量，結果為正無窮大。`RadonNikodym.new(q, p)` 給出 `p` 相對於 `q` 的密度，此處在點 0 為 0.5，在點 1 為 1.5；建構子會拒絕在 `q`-零測集上具有正 `p` 質量的情況，而其導數在共同零測點上取零值。

Dirac 測度會在其所在點對可觀測量求值；請使用 `giry_unit(reference, point)` 建構，或對密度測度使用 `measure.into_giry()`。`giry_map(mu, f, target)` 透過將可觀測量與 `f` 複合來計算期望值；`giry_bind(mu, kernel)` 則對 `mu` 積分核（kernel）的條件期望值。使用 `MarkovKernel.new(source, target, conditional)` 建構核，並與 `mu` 共用相同的共享來源；若要複合兩個核，請將第一個核的目標與第二個核的來源共享。

`core.math.quantum_logic.axiom_antitone(a, b)` 與 `axiom_orthomodular_law(a, b)` 接受實作 `PartialEq` 的 `OrthomodularLattice`。兩者皆由 `a.meet(b).eq(a)` 推導序關係；當 `a ≤ b` 時，前者檢查 `b⊥ ≤ a⊥`，後者檢查 `a ∨ (a⊥ ∧ b) = b`。當 `a ≤ b` 為假時，兩個蘊涵皆成立。`core.math.examples` 中的 `Bool2` 與 `Pow2` 提供了此相等性實作。

在 `core.math.day_convolution` 中，`Presheaf<C>` 針對基底範疇 `C: Category<Int, Int>` 攜帶截面集合控制代碼、限制與函子性函式。呼叫 `day_conv(base, f, g)` 可將該範疇上的兩個預層配對。`convolve` 的五個引數分別為：借用的摺積物件、實作 `SmcFull<C>` 的借用見證、目標物件，以及兩個列舉 `f` 與 `g` 在某物件處截面的函式。對於每個從 `a ⊗ b` 指向目標的箭頭，結果會為每對截面包含一個 `FactorizationTriple`，其公開欄位為 `obj_a`、`obj_b`、`mor`、`fa` 與 `gb`；此列表為餘端（coend）的自由表示法，計算餘端本身則需沿態射進行重索引商化（quotienting）。[Day 摺積宣告](https://github.com/verum-lang/verum/blob/main/core/math/day_convolution.vr)

`cohesive_topos_data<H, M>` 接受實作 `CohesiveStructure<H>` 的模型，並將其基底拓樸斯、四個函子、三個複合模態（modalities）與三個伴隨見證收集於 `CohesiveToposData<H>` 記錄中。`differentially_cohesive_data<H, M>` 接受 `DifferentiallyCohesive<H>` 模型，並在 `DifferentiallyCohesiveData<H>` 中包含其三個無窮小模態與另外兩個伴隨。兩者皆要求 `H: InfinityTopos`；模型需提供作用於整數物件控制代碼上的同步函式。

`composed_apply<H>(&modality, &handle)` 會執行一次內部函式並將其結果傳遞給外部函式；該模態保留其宣告的環境拓樸斯 `H`。當內部函式加四且外部函式將結果乘以三倍時，複合形狀模態會將控制代碼 `5` 映射至 `27`。[凝聚宣告](https://github.com/verum-lang/verum/blob/main/core/math/cohesive.vr)

建構經轉換的物件並為酬載證明凝聚定律，需要具體的環境模型與經驗證的比較映射；`sdg` 中的模態包裝層會公開其底層數值。[SDG 宣告](https://github.com/verum-lang/verum/blob/main/core/math/sdg.vr)

#### 有限 Čech 覆蓋 {#finite-čech-covers}

`core.math.infinity_topos.compute_cech_nerve(&cover, target, max_level)` 回傳 `Result<CechNerve, CechNerveError>`。在層級 `k`，一個分量由覆蓋中的 `k + 1` 個有序位置組成；此索引表示層級 0 至 5，且在所請求的層級間最多接受 `MAX_CECH_COMPONENTS`（1,000,000）個分量。它會在配置覆蓋複本前先檢查計數，並依請求計算個別元組（tuples）。

`component_count(level)` 給出元組數量；`component(level, ordinal)` 依字典序位置回傳成員控制代碼；`face(level, ordinal, position)` 移除一個位置，而 `degeneracy(level, ordinal, position)` 重複一個位置，這些運算皆回傳 `Maybe`。位於不同位置的相等控制代碼保留各自的序數；對於覆蓋 `[1001, -12]`，層級 1 的序數 2 表示 `[-12, 1001]`，其面（faces）具有序數 0 與 1。

`check_descent(&restrictions, &local_sections, &nerve, candidate)` 檢查有限集合值預層之提議全域整數截面。請提供一個 `CechRestrictions` 實作，其 `to_member` 將候選截面限制至覆蓋成員，而 `from_first` 與 `from_second` 將兩個局部截面限制至相同的有序重疊區。非空覆蓋需要層級 1。此檢查會精確比對所有局部截面與每個有序重疊區；失敗時會指出遺漏資料或第一個不一致處。成功即驗證該候選截面；但對每個相容族存在截面、唯一性以及高階下降（higher descent）則需要額外的數學證據。

呼叫端應先提供限制映射並處理 `compute_cech_nerve` 回傳的 `Result`，再檢查候選截面。[有限 Čech 宣告](https://github.com/verum-lang/verum/blob/main/core/math/infinity_topos.vr)

### 其他 {#miscellaneous}

- **`complex`** — 複數（`Complex<T>`）。
- **`category_finite`** — 有限範疇表示法：物件、態射、恆等與複合表格。
- **`bitvec`** — 用於已驗證硬體與密碼學的固定寬度位元向量。
- **`observational`** — 觀察型別論（observational type theory：`OttType`、`OttValue`、`OttEqResult`）。
- **`examples`** — 涵蓋代數、範疇、單純與拓樸層的實作參考範例。
- **`internal`** — `core.math.bytecode.FunctionBody` 匯出用於純量算術、位元計數與張量中繼資料的直線型 VBC；`core.math.mlir.MLIRBuilder` 匯出純量 MLIR。`emit` 會推斷結果型別，而 `emit_typed` 會檢查請求的型別；兩個建構器在附加指令前皆會檢查運算元型別與所有權。使用 `finish` 可在不執行產生程式碼的情況下匯出位元組或模組文字。

  在 `core.math.internal` 中，`ffi_symbol` 會在您提供的 `FFIExport` 項目中查找精確的程式庫與符號配對；遺漏或重複的匹配會回傳錯誤。`ffi_call_raw` 在呼叫已註冊的配接器前會檢查引數個數（arity）；該配接器接受零至三個 `USize` 引數並回傳一個 `USize`。查找絕不會載入程式庫，也不會將整數視為函式位址。

  `copy_bytes` 與 `fill_bytes` 在寫入前會驗證整個範圍；若要處理單一可變位元組切片內的重疊範圍，請使用 `copy_bytes_within`。`compare_bytes` 函式比較無號位元組（包含零值）；無效範圍會回傳 `Result.Err(ByteSpanError)`。

  `Value.from_int(n)` 回傳一個 `IntegerValue`：有號 48 位元整數可容納於單一 VBC 字組中，超出此範圍時該值會擁有一個 `I64` 酬載；呼叫 `to_int()` 可還原原始數字。VM 表格索引作為行內字組（inline word）是無效的。

- **`simple` / `advanced`** — 便利 API / 細粒度 API。
  `core.math.advanced.Workspace.from_buffer(&mut bytes, first, length)` 會借用既有 `List<Byte>` 的一段範圍；當該範圍符合已初始化列表且其位元組佔據連續位址時回傳 `Maybe.Some(workspace)`。空範圍有效；超出範圍的位置以及字組大小位元組槽的非空區間則會回傳 `Maybe.None`。工作區使用所提供的主機可定址儲存區。

  `workspace.alloc(size, alignment)` 會回傳長度正好為 `size` 位元組的可變切片；對齊（alignment）須為二的冪次方正數，並以包含子切片起始位置在內的實際儲存位址量測。空間不足或無效對齊會回傳 `Maybe.None` 且保留游標；零位元組請求仍可能消耗對齊填充。無位元組位址的空儲存區僅支援對齊值 1。`capacity()` 回報原始長度、`used()` 包含填充，而 `remaining()` 回報仍可用的空間。在回傳切片最後一次使用之後，`reset()` 會使整個緩衝區再次可用並保留其內容。

  若要進行連續保留配置，請將工作區傳遞給接受 `&mut Workspace` 的函式；對從 `Maybe.Some` 取出的區域工作區直接進行第二次 `alloc`，即使在第一個切片最後一次使用之後，仍可能回報 `E312`。
- **`tactics`** — 用於證明自動化的策略（tactic）程式庫。

---

## 基礎與框架套件 {#foundational-and-framework-packages}

除了科學計算與純數學層之外，`core.math` 還收錄了四個子目錄與一組頂層 MSFS 及 Diakrisis 模組，支援形式化後設分類、證明邊界稽核以及跨框架互通。

:::info{title="區分已證明定理與 @framework 公理"}
此分支中的模組結合了兩種不同性質的宣告：

- **已證明的 `theorem` 宣告**由 Verum 的驗證堆疊（`proof by auto`、`proof by cubical` 等）負責消解，除了其所引用的符號外，不會引入任何新的外部假設。
- **`@framework(<corpus>, "<citation>")` `axiom` 宣告**是顯式的信任邊界公設，引用自外部數學文獻的結果。每項對 `@framework` 公理的遞移相依性都會記錄於證明憑證中，並由 `verum audit --framework-axioms` 列舉。
:::

### `core/math/` 下的子目錄 {#subdirectories-under-core-math}

| 子目錄 | 環層級 | 內容 | 已證明定理 vs `@framework` 公理 |
| --- | --- | --- | --- |
| `frameworks/` | Ring 5（`frameworks.msfs.key_symbols` 位於 Ring 2） | 外部引用套件：`lurie_htt`、`schreiber_dcct`、`connes_reconstruction`、`petz_classification`、`arnold_catastrophe`、`baez_dolan`、`diakrisis`（後設分類器）、`diakrisis_biadjunction`、`diakrisis_stack_model`、`diakrisis_extensions`、`diakrisis_acts`；巢狀子目錄 `owl2_fs/`（涵蓋 `types`、`count`、`object_property`、`data_range`、`class_expr`、`class_axiom`、`object_property_axiom`、`data_property_axiom`、`datatype_definition`、`key`、`assertion` 的 W3C OWL 2 Direct Semantics）、`msfs/`（`baseline`、`key_symbols`、`self_containment`、`strcat`、`axis_surface`）、`bounded_arithmetic/`（`v_0`、`v_1`、`s_2_1`、`v_np`、`v_ph`、`i_delta_0`）；以及執行期目錄 `registry`（`FrameworkClass`、`FrameworkRecord`、`FrameworkRegistry`、`populate_canonical_standard`、`populate_diakrisis_extensions`、`populate_msfs_catalogue`、`populate_bounded_arithmetic_family`、`populate_full_canonical`、`registry_meta_classifier_unique`）。 | 幾乎全數為 `@framework` 公理搭配純執行期登錄輔助函式（`registry.vr`）。 |
| `foundations/` | Ring 5 | `self_recognition` — 以見證參數化的 Verum 核心規則鏡像（`k_refine_depth_strict_comprehension`、`k_univ_predicative_hierarchy`、`k_pos_strict_positivity_blocks_berardi`、`k_norm_strong_normalisation_under_prop_axioms`、`k_fwax_prop_only_admission`、`k_adj_unit_identity`、`k_adj_counit_identity`、`ladder_nu_strict_monotonicity`、`articulation_hygiene_no_overlap`）。 | 僅含 `@framework(diakrisis, ...)` 公理（無已證明 `theorem` 宣告）。 |
| `rich_s/` | Ring 2 | 合理豐富後設理論（Reasonable Rich-Metatheory）`(R1)`–`(R5)` 載體（`conditions`：`RichS`、`RobinsonQInterpretation`、`ModelInU2`、`GodelCoding`、`AccessibilityWitness`、`LambekScottAdjunction`）、標準成員（`examples`：ZFC、NBG、MLTT、CIC、HoTT、Cubical HoTT、linear+!、Eff、Lurie ∞-topos、cohesive、NCG、motivic），以及獨立性反見證（`non_examples`）。 | 僅含 `@framework(msfs, ...)` 公理。 |
| `s_definable/` | Ring 2 | 具備 S-可定義結構的類別 `S_S`（`class_s_s`：`SSMembership`、`RefinedSSMembership`）、引理 3.4 公理與載體（`axioms`、`lemma_3_4`：`FormallySDefinable`），以及 `theorems`。 | 混合：`class_s_s` 與 `axioms` 宣告 `@framework(msfs, ...)` 公理；`lemma_3_4.vr` 重新匯出這些公理並證明 `msfs_lemma_3_4_outputs_in_s_s_global`；`theorems.vr` 證明 `msfs_ss_local_implies_global`、`msfs_ss_either_flag_implies_global` 與 `msfs_refined_ss_depth_nonneg`。 |

### 頂層 Diakrisis 與 MSFS 模組 {#top-level-diakrisis-and-msfs-modules}

| 模組 | 環層級 | 關鍵型別與可執行載體 | 已證明 `theorem` vs `@framework` `axiom` 邊界 |
| --- | --- | --- | --- |
| `core.math.strata` | Ring 2 | `MathObject`、`Stratum`（`L_Fnd`、`L_Cls`、`L_Cls_top`、`L_Abs`）、`math_stratum_tag`、構造性見證（`StratumDefinabilityWitness`、`StratumMembershipWitness`、`StratumExclusionWitness`、`EmptyStratumRefutation`、`NonCollapseWitness`、`StrictInclusionWitness`、`ConcreteStrictInclusionWitness`、`infty_cosmoi_no_max1_witness`、`strata_non_vacuity_witness`） | 僅含 `@framework(msfs, ...)` 公理（命題 2.2 / 2.3 與 `L_Abs = ∅` 反駁） |
| `core.math.stack_model` | Ring 3 | `Universe`、`universe_as_text`、`universe_eq`、`universe_lt`、`StackArticulation` | 僅含 `@framework(diakrisis, ...)` 公理（宇宙上升 `κ_1 → κ_2`、Drake 反射、不可表示性、緊湊 2-不可達基數上界） |
| `core.math.meta_cls` 與 `core.math.meta_cls_theorems` | Ring 2 | `MetaClsWitness`、`MetaClsTopWitness`、`CanonicalMaxClassifierWitness`、`CanonicalPhiFWitness`、`EssentialSurjectivityPhiFWitness`、`FullFaithfulPhiFWitness`、`WhiteheadLiftWitness`、`MetaCategoricityWitness`、`StructuralMultiplicityWitness` | 拆分：`meta_cls.vr` 宣告 `@framework(msfs, ...)` 步驟公理；`meta_cls_theorems.vr` 將 `msfs_theorem_9_3_meta_categoricity_full`、`msfs_theorem_9_4_structural_multiplicity_full` 與 `msfs_theorem_9_6_meta_classification_stabilization_full` 證明為基於這些見證的 `theorem` |
| `core.math.syn_mod_axioms` 與 `core.math.syn_mod` | Ring 2 | `Syn(F)` / `Mod(F)` 範疇載體與可達性橋接 | 拆分：`syn_mod_axioms.vr` 宣告 `@framework(msfs, ...)` 公理；`syn_mod.vr` 將 `msfs_definition_3_3_o2_via_accessibility` 與 `syn_mod_lemma_3_4_steps_2_3` 證明為 `theorem` |
| `core.math.absolute_layer` | Ring 2 | `FSWitness`、`Pi4Witness`、`Pi3MaxWitness`、`RefinedLAbsWitness`、`sample_fs_non_vacuity_witness` | 僅含 `@framework(msfs, ...)` 公理（定義 4.4 與 AFN-T 步驟橋接） |
| `core.math.dual_absolute_layer` 與 `core.math.dual_absolute_layer_theorems` | Ring 2 | `DualConditionFS`、`DualConditionPi4`、`DualConditionPi3Max`、`DualLAbsCandidate`、`AcOcMoritaDualityWitness` 與見證步驟協定 | 拆分：`dual_absolute_layer.vr` 宣告 `@framework(msfs, ...)` 公理；`dual_absolute_layer_theorems.vr` 將 `msfs_theorem_10_4_ac_oc_morita_duality_full` 證明為 `theorem` |
| `core.math.diakrisis_primitive` | Ring 2 | `DiakrisisPrimitive`、`RefinedDiakrisisPrimitive`、`CanonicalDiakrisisPrimitive`、`canonical_diakrisis_primitive`、`canonical_refined_diakrisis_primitive` | 已證明 `theorem`（`diakrisis_refined_t_alpha_rank_nonneg`）；零個 `axiom` 宣告 |
| `core.math.open_question` | Ring 2 | `OpenQuestionStatus`（`OqClosed`、`OqOpen`、`OqClosedByLP`）、`OpenQuestion`、`ConcreteOpenQuestion`、`open_question_is_closed_status`、`open_question_is_open_status`、`msfs_open_question_q1`..`q5`、`msfs_open_questions_registry` | 已證明 `theorem`（`open_question_status_dichotomy`）；零個 `axiom` 宣告 |

---

## 另請參閱 {#see-also}

- **[simd](/zh-tw/docs/stdlib/simd)** — `math.tensor` 底層使用的 SIMD 向量。
- **[intrinsics](/zh-tw/docs/stdlib/intrinsics)** — 原始 CPU/GPU 原語。
- **[theory_interop](/zh-tw/docs/stdlib/theory-interop)** — 理論登錄、翻譯、一致性稽核與 MSFS 座標，使用 `math.infinity_topos`、`math.kan_extension` 與 `math.giry`。
- **[action](/zh-tw/docs/stdlib/action)** — 與 `core.math` 配對的 DC 側實施（enactments）與 Kleisli 單子目錄。
- **[architecture](/zh-tw/docs/stdlib/architecture)** — `@arch_module` 基礎與 MSFS 階層註記。
- **[proof](/zh-tw/docs/stdlib/proof)** — 用於驗證數學模組義務（obligations）的證明憑證。
- **[驗證 → 立方與 HoTT](/zh-tw/docs/verification/cubical-hott)** — `math.hott` 與 `math.hott_theorems` 所建模的立方路徑型別。
- **[驗證 → 框架公理](/zh-tw/docs/verification/framework-axioms)** — 稽核 `core.math.frameworks` 中的 `@framework` 公設。
