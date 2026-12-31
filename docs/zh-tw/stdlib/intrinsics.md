---
sidebar_position: 5
title: "內建函式 (intrinsics)"
description: "編譯器內建函式 — 算術、位元運算、浮點數、記憶體、原子操作、張量、GPU、執行期與低階硬體操作。"
status: partial
status_detail: "直譯器與原生一致性測試涵蓋 arithmetic、bitwise、conversion、float、memory、atomic、control、type_info、simd、tensor 與 gpu 內建函式，各子模組已記錄的 Tier-1 AOT 落差則於 INVENTORY.md 中追蹤。"
locale: "zh-tw"
canonicalId: "stdlib/intrinsics"
canonicalSha256: "af8bf169e8a6ea88"
slug: "/zh-tw/docs/stdlib/intrinsics"
---

# `core.intrinsics` — 編譯器內建函式 {#core-intrinsics-compiler-intrinsics}

由編譯器提供、銜接 Verum 程式碼與 CPU／執行期操作的橋樑。高階標準程式庫模組會將這些操作封裝為安全 API；本頁面為執行期開發者、驅動程式撰寫者與微最佳化專家列舉底層的原始介面。

## 優先使用高階標準程式庫 API {#prefer-high-level-apis}

大多數應用程式碼應掛載安全的高階封裝，而非直接呼叫 `core.intrinsics.*`：

| 內建函式領域 | 請改用此高階模組 |
|---|---|
| `arithmetic` / `bitwise` / `conversion` | 位於 [`core.base`](./base) 中 `Int`、`Float`、`UInt*`、`Int*` 的固有方法 |
| `float`（基本三角函式、指數、平方根、捨入） | [`core.math`](./math) |
| `atomic`（載入、儲存、CAS、記憶體柵欄） | 位於 [`core.sync`](./sync) 中的 `AtomicInt`、`AtomicBool`、`AtomicPtr`、`MemoryOrdering` |
| `memory`（配置、複製、未初始化記憶體） | 位於 [`core.base`](./base) 與 [`core.mem`](./mem) 中的 `Heap<T>`、`Shared<T>`、`MaybeUninit<T>` |
| `simd` / `tensor` / `gpu` | [`core.simd`](./simd)、`core.math.tensor` 與 [`core.math`](./math) |
| `lowlevel` / `platform` / `runtime.*` | [`core.sys`](./sys) 與 [`core.runtime`](./runtime) |

## 選擇內建函式群組 {#choosing-an-intrinsic-group}

當實作無法透過高階標準程式庫封裝表達的低階執行期、配置器或核心原語時，請使用此決策表：

| 任務 | 內建函式子模組 | 環層級 | 備註 |
| --- | --- | --- | --- |
| 已檢查、迴繞、飽和或擴展寬度整數運算 | `core.intrinsics.arithmetic` | Ring 0 | 支撐 `Int`/`UInt*` 固有操作的精確位寬原語 |
| 移位、旋轉、漏斗移位、`clz`/`ctz`/`popcnt`、位元組交換 | `core.intrinsics.bitwise` | Ring 0 | 於 Tier 0 與 Tier 1 皆具確定性 |
| IEEE 754 捨入、FMA/FMS、分類、位元重新詮釋 | `core.intrinsics.float`、`core.intrinsics.conversion` | Ring 0 | 可移植純量數學請優先使用 `core.math` |
| 無鎖載入、儲存、CAS、RMW 操作、記憶體／編譯器柵欄 | `core.intrinsics.atomic` | Ring 0 | 請優先使用 `core.sync`（`AtomicInt`、`AtomicBool`、`AtomicPtr`） |
| 原始指標複製、`uninit`/`zeroed`、volatile 區塊、切片原始操作 | `core.intrinsics.memory` | Ring 0 | 保留配置見證；請優先使用 `core.mem` 安全封裝 |
| 編譯期型別配置（`size`、`alignment`、`stride`、`needs_drop`） | `core.intrinsics.type_info` | Ring 0 | 由宣告擁有的配置屬性 |
| 分支提示、陷阱、`catch_unwind`、目標中繼資料、`spin_hint` | `core.intrinsics.control`、`core.intrinsics.platform` | Ring 0 | OS 亂數產生器與堆疊展開邊界 |
| 向量通道、不透明張量操作與 GPU 裝置／串流核心 | `core.intrinsics.simd`、`core.intrinsics.tensor`、`core.intrinsics.gpu` | Ring 0 | 請優先使用 `core.simd` 與 `core.math.tensor` |
| 直接執行期 ABI 掛勾（非同步、CBGR、原始記憶體、同步、TLS、指令碼） | `core.intrinsics.runtime.*` | Ring 0 | 內部執行期邊界；請使用 `core.async`/`core.runtime`/`core.sys` |
| 架構專屬暫存器、CPU 功能、核心與 MMIO 操作 | `core.intrinsics.lowlevel.*` | Ring 1 | `x86_64`、`aarch64` 與 `kernel` 為 `@llvm_only`；`mmio` 於雙層皆可執行 |

## 快速開始 {#quick-start}

直接呼叫已檢查算術、精確位寬的位元計數以及由型別宣告擁有的型別配置屬性：

```verum
mount core.intrinsics.arithmetic.{checked_add, saturating_sub};
mount core.intrinsics.bitwise.{clz_u32, popcnt_u32};

fn main() {
    assert_eq(checked_add(40_i32, 2_i32), Maybe.Some(42_i32));
    assert_eq(saturating_sub(3_u8, 10_u8), 0_u8);
    assert_eq(clz_u32(1_u32), 31);
    assert_eq(popcnt_u32(0b1011_u32), 3);
    assert_eq(Int64.size, 8);
    assert_eq(Int64.alignment, 8);
}
```

### 環層級分層：Ring 0 與 Ring 1 {#ring-layering-ring-0-vs-ring-1}

| 子樹 | 環層級 | 原因 |
|---|---|---|
| `core.intrinsics`（`arithmetic`、`bitwise`、`float`、`atomic`、`memory`、`type_info`、`conversion`、`control`、`platform`、`simd`、`tensor`、`gpu`、`runtime.*`） | **Ring 0（`primitive`，內聚）** | 由編譯器辨識的核心原語，與 `core.base`（`Maybe`、`Result`）及 `core.types` 相互相依。 |
| `core.intrinsics.lowlevel`（`x86_64`、`aarch64`、`kernel`、`mmio`） | **Ring 1（`platform`，內聚）** | 硬體功能探測（`lowlevel.aarch64`）會讀取 `core.sys.linux.auxv`，且 `core.sys` 直接建構於這些內建函式之上。 |

| 類別 | 模組 / 檔案 | 角色 |
|---|---|---|
| [算術運算](#arithmetic) | `arithmetic.vr` | 已檢查、迴繞、飽和、溢位回報與擴展寬度的整數／數值算術 |
| [位元運算](#bitwise) | `bitwise.vr` | 位元操作、移位、旋轉、漏斗移位（funnel shifts）、位元計數／零計數、位元組／位元交換 |
| [浮點數運算](#float) | `float.vr` | 基本數學函式、捨入、FMA/FMS、IEEE 754 分類與位元重新詮釋 |
| [原子操作](#atomic) | `atomic.vr` | 泛型與指定位寬的原子載入、儲存、CAS、RMW 操作，以及記憶體／編譯器柵欄 |
| [記憶體](#memory) | `memory.vr` | 批次／型別化複製、原始指標、切片、`uninit`/`zeroed`、`list_storage_move`、volatile 區塊操作 |
| [型別資訊](#type-info) | `type_info.vr` | 編譯期配置屬性（`size`、`alignment`、`stride`、`bits`、`id`、`name`）、`needs_drop`、`min_align` |
| [型別與位元轉換](#conversion) | `conversion.vr` | 數值轉型、`bitcast`、端序位元組轉換、IEEE 754 位元編解碼器 |
| [控制流程](#control) | `control.vr` | 分支提示（`likely`/`unlikely`/`expect`）、`trap`/`abort`/`panic`、`catch_unwind`、OS 亂數產生器 |
| [平台查詢](#platform) | `platform.vr` | 目標查詢（`is_debug`、`target_os`/`arch`、`target_has_atomic`/`feature`）、`rdtsc`/`rdtscp`、`spin_hint` |
| [SIMD](#simd) | `simd.vr` | 通道層級的向量擴散（splat）、擷取／插入、洗牌（shuffle）、算術、歸約與遮罩 |
| [張量（Tensor）](#tensor) | `tensor.vr` | 不透明控制代碼的張量建立、形狀、線性代數、歸約、卷積與正規化 |
| [GPU](#gpu) | `gpu.vr` | 裝置管理、記憶體配置、資料傳輸、串流、事件、計算圖擷取與核心啟動 |
| [執行期（Runtime）](#runtime) | `runtime/*.vr` | 供非同步操作、CBGR、I/O 引擎、原始記憶體、OS 系統呼叫、指令碼、同步、文字、執行層級、時間與 TLS 使用的執行期 ABI |
| [低階操作](#low-level) | `lowlevel/*.vr` | Ring 1 架構專屬的硬體內建函式（`x86_64`、`aarch64`、`kernel`、`mmio`） |

你在內建函式宣告上會看到的註記（Annotation）：
- `@intrinsic("…")` — 將宣告繫結至已註冊的 VBC 內建函式鍵。
- `@llvm_only` — 僅在降階至 LLVM 時可用（在 VBC 直譯器中不可用）。
- `@inline(always)` — 編譯器一律內嵌展開。
- `@target_feature(enable = "…")` — 需要特定的目標 CPU 功能。

---

## 未註冊的內建函式鍵 {#unimplemented-intrinsic-keys}

以未註冊的 `@intrinsic` 鍵宣告的函式會採取失敗關閉（fail-closed）策略：編譯使用者程式碼時會針對未知鍵發出警告，而呼叫該函式時會觸發執行期陷阱並指出缺少的鍵名稱，而不是回傳佔位值。

所有宣告於 `core/` 下的具命名空間 `verum.*` 內建函式鍵（`verum.io.write_stderr`、`verum.process.exit` 與 `verum.x25519.scalar_mult`）均已註冊於 VBC 註冊表中，使標準程式庫中不存在未實作的 `verum.*` 鍵。密碼學原語（SHA-2、SHA-3/SHAKE、BLAKE3、Ed25519、NIST P-256 與後量子方案）、TLS 1.3、QUIC、HTTP/3、確定性 IEEE 754 浮點運算（`core.math.ieee754_deterministic`）、SPIFFE 身分識別、Kubernetes 以及秘密儲存客戶端（`core.security.secrets`）均直接以純 Verum 實作於已註冊的 VBC 原語之上，而非依賴未實作的主機內建函式。

語言與標準程式庫原語皆直接作為已註冊的 VBC 內建函式實作，並由直譯器與原生 LLVM 後端進行降階，完全沒有任何專案自行撰寫的 C/C++ 墊片（shim）。目標選擇與層級限制仍適用（例如 `@llvm_only` 硬體內建函式在 VBC 直譯器中無法使用）。[CLI 工具鏈](/zh-tw/docs/tooling/cli) 會針對所選目標回報建置專屬的內建函式診斷資訊。

## 各子模組一致性狀態 {#conformance-status-by-submodule}

狀態遵循[狀態慣例](./status-convention.md)，一致性測試套件位於 `core-tests/intrinsics/<module>/`。

| 子模組 | 狀態 | 一致性測試套件與備註 |
|---|---|---|
| `arithmetic` | `partial` | [`core-tests/intrinsics/arithmetic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/arithmetic) — 泛型已檢查與飽和整數操作遵循所宣告的運算元位寬；其他運算族則需要另行驗證。 |
| `bitwise` | `partial` | [`core-tests/intrinsics/bitwise`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/bitwise) — 核心移位、旋轉、位元計數與交換已獲覆蓋；子集迴歸項目仍在追蹤中。 |
| `float` | `partial` | [`core-tests/intrinsics/float`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/float) — 基本數學函式、捨入（透過 `RoundEvenF64` 實作的 `roundeven`/`rint`/`nearbyint`）、極值（`minimum`/`maximum`）與分類輔助函式均已在雙層獲得覆蓋；多型浮點取負（`fneg`/`fms`）在 AOT 降階中仍有限制。 |
| `memory` | `partial` | [`core-tests/intrinsics/memory`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/memory) — 值層級操作與原始指標橋接；`uninit<T>()` 與 `zeroed<T>()` 在雙層跨泛型實例化時保留所宣告的儲存配置中繼資料（`InitMemory`）。 |
| `atomic` | `partial` | [`core-tests/intrinsics/atomic`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/atomic) — 直譯器套件驗證載入／儲存／RMW／CAS／柵欄；AOT 的 compare-and-swap `(observed, succeeded)` 元組處理以及由 `List` 支援的原始指標原子儲存仍為部分支援。 |
| `type_info` | `partial` | [`core-tests/intrinsics/type_info`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/type_info) — 型別屬性在雙層皆保留宣告見證；`needs_drop<T>()` 會讀取所宣告的銷毀計畫並拒絕不完整的見證。 |
| `conversion` | `partial` | [`core-tests/intrinsics/conversion`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/conversion) — 請參閱[位元組轉換限制](#byte-conversion-limitations)；Float32 位元重新詮釋亦有 AOT 限制。 |
| `control` | `partial` | [`core-tests/intrinsics/control`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/control) — 分支提示、空操作與 OS 亂數輔助函式於直譯器下通過；`catch_unwind` panic 承載復原與算術運算下泛型 `expect<T>` 的拆箱仍有限制。 |
| `platform` | `partial` | [`core-tests/intrinsics/platform`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/platform) — 目標中繼資料、原子能力、CPU 功能查詢、`rdtsc`/`rdtscp`、`spin_hint`。 |
| `tensor` | `partial` | [`core-tests/intrinsics/tensor`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/tensor) — 直譯器執行完整 CPU 核心；AOT 降階核心群組並於不支援的操作觸發明確陷阱。 |
| `simd` / `gpu` | `partial` | [`core-tests/intrinsics/simd`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/simd) · [`core-tests/intrinsics/gpu`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/gpu) — `simd` 目前降階為單通道純量後備實作；`gpu` 缺乏完整的後端一致性覆蓋。 |
| `lowlevel/*` | `partial` | [`core-tests/intrinsics/lowlevel/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/lowlevel/mod) — `lowlevel.mmio` 於雙層皆可運作；`x86_64`、`aarch64` 與 `kernel` 屬於特權／`@llvm_only` 且於直譯器中不可用。 |
| `runtime/tier,time,mem_raw,cbgr,sync,tls` | `partial` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — 涵蓋層級查詢、時鐘、原始記憶體、CBGR、futex/spinlock/記憶體屏障/waitgroup 與 TLS 槽位的執行期橋接測試套件在直譯器下通過。 |
| `runtime/text` | `partial` | [`core-tests/intrinsics/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/text) — 低階 UTF-8 與文字編碼執行期橋接於直譯器下通過單元／屬性測試套件；特定整合路徑仍為部分支援。 |
| `runtime/io,os` | `unverified` | [`core-tests/intrinsics/runtime`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime) — 低階 I/O 引擎與 OS 系統呼叫內建橋接仍未驗證。 |
| `runtime/scripting` | `partial` | [`core-tests/intrinsics/runtime/scripting`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/scripting) — 直譯器涵蓋結果分類、`last_error_kind`、全域變數、沙盒燃料與 `List` 封送處理；無編譯器掛勾的 AOT 會回報錯誤種類 `4`。 |
| `runtime/async_ops` / `runtime/syscall` | `unverified` | [`core-tests/intrinsics/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/async_ops) · [`core-tests/intrinsics/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/syscall) — 原始 ABI 宣告；建議優先使用 `core.async` 與 `core.sys` 中的型別化包裝層。 |
| `mod` 總覽模組 | `partial` | [`core-tests/intrinsics/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/mod) · [`core-tests/intrinsics/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/intrinsics/runtime/mod) — 建議優先使用明確的重新匯出清單，而非萬用字元大括號掛載。 |

跨模組的開放性限制包括：Tier 0 檢查下的原始指標解參考、萬用字元總覽大括號掛載的非確定性解析、算術套件以外的特定預編譯泛型內建函式主體、預編譯自由函式中裸 `Int` 字面值對 `USize`/`ISize` 參數的強制轉型、`const` 項目上的 `@cfg` 後備選擇，以及高並行直譯器測試執行下的跨測試狀態隔離。

---

## 算術運算 {#arithmetic}

針對未約束的 `<T>` 或 `<T: Integer>` 的泛型算術運算，涵蓋已檢查（checked）、迴繞（wrapping）、飽和（saturating）與溢位回報（overflowing）等多種語意。

對於相同型別的整數引數，若精確結果超出該型別的範圍，`checked_add`、`checked_sub` 與 `checked_mul` 會回傳 `None`。對應的 `saturating_add`、`saturating_sub` 與 `saturating_mul` 則會將結果鉗制（clamp）至最接近的邊界值。例如，以 `UInt8` 相加 250 與 10 時，已檢查加法會得到 `None`，而飽和加法會得到 255；若改用 `Int64` 運算元，相同的呼叫則會分別回傳 `Some(260)` 與 260。

```verum
// 基本運算
add<T>(a: T, b: T) -> T         sub<T>(a, b) -> T        mul<T>(a, b) -> T
div<T>(a, b) -> T                rem<T>(a, b) -> T        neg<T>(a) -> T
abs<T>(a) -> T                   signum<T>(a) -> T

// 已檢查 — 回傳 Maybe<T>；溢位時回傳 None
checked_add<T>(a, b) -> Maybe<T>    checked_sub / checked_mul / checked_div
checked_rem / checked_neg / checked_abs / checked_shl / checked_shr

// 溢位回報 — 回傳 (result, overflowed: Bool)
overflowing_add<T>(a, b) -> (T, Bool)
overflowing_sub / overflowing_mul / overflowing_neg
overflowing_shl / overflowing_shr
add_overflow<T>(a, b) -> (T, Bool)  sub_overflow / mul_overflow

// 迴繞 — 模算術（modular arithmetic），不發生溢位
wrapping_add<T: Integer>(a, b) -> T       wrapping_sub / wrapping_mul
wrapping_div / wrapping_rem / wrapping_neg / wrapping_abs / wrapping_shl / wrapping_shr

// 飽和 — 鉗制於 T.MIN / T.MAX
saturating_add<T>(a, b) -> T      saturating_sub / saturating_mul
saturating_div<T: Integer>(a, b) -> T
saturating_neg / saturating_abs

// 比較
eq<T>(a, b) -> Bool        ne / lt / le / gt / ge
min<T>(a, b) -> T          max<T>(a, b) -> T        clamp<T>(x, lo, hi) -> T

// 寬度算術
widening_mul<T: Integer>(a, b) -> (T, T)          // low, high
widening_mul_signed<T: Integer>(a, b) -> (T, T)
carrying_add<T: Integer>(a, b, carry: Bool) -> (T, Bool)
borrowing_sub<T: Integer>(a, b, borrow: Bool) -> (T, Bool)

// 工具函式
leading_sign_bits<T>(a) -> Int
ilog2<T>(a) -> Int                       ilog10<T>(a) -> Int
is_power_of_two<T: Integer>(a) -> Bool
checked_next_power_of_two<T: Integer>(a) -> Maybe<T>
wrapping_next_power_of_two<T: Integer>(a) -> T
```

`widening_mul` 會回傳無號乘積在宣告整數位寬下的低半部與高半部。`widening_mul_signed` 則將兩個運算元視為該位寬的有號二補數值。`carrying_add` 與 `borrowing_sub` 會在相同位寬下回傳無號的進位或借位，即使引數為有號型別亦同。例如，將兩個 `255_u8` 值相乘會產生 `(1_u8, 254_u8)`。字組（word）操作透過 `core.base.protocols.Integer` 接受基本整數及其透明別名。當 `T: Integer` 時，使用 `as T` 轉換 `UInt128` 值會採用目的地的位寬與有號性。例如，`254_u128` 在 `Int8` 下會成為 `-2_i8`，而在 `UInt8` 下則為 `254_u8`。使用者定義的記錄型別可透過 `Mul` 等運算子協定提供算術運算。

同時也提供了特定位寬的變體（例如 `wrapping_add_u32`、`saturating_mul_u8`），以避免在熱路徑中觸發泛型實例化。

### 陷阱形式（trapping forms）的 panic 條件 {#panic-conditions-on-the-trapping-forms}

非 `checked`／非 `wrapping`／非 `saturating` 的操作在遇到下列輸入時會觸發 panic。若需在不 panic 的情況下復原，請使用 `checked_*` 系列。

| 操作 | 觸發 panic 條件（有號整數 T） | 浮點數行為 |
|----|-------------------------------|-----------------|
| `add` / `sub` / `mul` | 上溢 / 下溢 | IEEE 754 — 飽和至 `±inf` |
| `div` | `b == 0`；**以及** `T.MIN / -1`（數學結果無法表示） | `x / 0.0 = ±inf`；`0.0 / 0.0 = NaN` |
| `rem` | `b == 0`；`T.MIN % -1` | IEEE 754 |
| `neg` / `abs` | `T.MIN`（數學結果 `\|T.MIN\|` 無法表示） | 反轉正負號 / `abs(NaN) = NaN`, `abs(±inf) = +inf` |
| `wrapping_div` / `wrapping_rem` | `b == 0`（`T.MIN / -1` 配對改為迴繞而非 panic） | 不適用 |

`signum` 為全函式（total）：對整數回傳 `-1` / `0` / `1`；對浮點數 NaN 則回傳 NaN。針對無號型別 T 的 `add` / `sub` / `mul` 屬於位寬上的一般模運算，永遠不會因溢位而 panic。

### 一致性狀態 — arithmetic（部分支援） {#conformance-status-arithmetic-partial}

測試套件：`core-tests/intrinsics/arithmetic/`。

**`--interp` 涵蓋範圍：** `add`、`sub`、`mul`、`div`、`rem`、`neg`、`abs`、`abs_signed`、`signum`；`checked_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`（含 `_u64`）；`add_overflow`、`sub_overflow`、`mul_overflow` 及 `overflowing_add`/`sub`/`mul`/`neg`/`shl`/`shr`；`wrapping_add`/`sub`/`mul`/`div`/`rem`/`neg`/`abs`/`shl`/`shr`（`Int`）及特定位寬 `wrapping_*_u8`/`_i8`/`_u32`；`saturating_add`/`sub`/`mul`/`div`/`neg`/`abs` 及 `saturating_*_u8`/`_i8`/`_u16`/`_i16`/`_u32`/`_i32`/`_i64`；`widening_mul`、`widening_mul_signed`、`carrying_add`、`borrowing_sub`；比較包裝函式（`eq`/`ne`/`lt`/`le`/`gt`/`ge`）；以及整數工具函式（`leading_sign_bits`、`ilog2`、`ilog10`、`is_power_of_two`、`checked_next_power_of_two`、`wrapping_next_power_of_two`）。沒有專用 VBC 操作碼的操作（`checked_rem`、`checked_shl`/`shr`、`overflowing_neg`/`shl`/`shr`、`saturating_div`、`widening_mul[_signed]`、`carrying_add`、`borrowing_sub`、`leading_sign_bits`、`ilog10`、`is_power_of_two`、`checked_next_power_of_two`、`wrapping_next_power_of_two`）皆在 `core/intrinsics/arithmetic.vr` 中直接以純 Verum 主體實作。明確的 `mount X.{name}` 宣告會直接繫結所掛載的內建函式名稱，而不會與未掛載的重載發生衝突。泛型自由函式 `min`、`max` 與 `clamp` 會透過泛型比較內建函式（`le`／`ge`）降階，在整數與浮點數型別上皆能提供精確排序（與 `x.min(y)`、`x.max(y)` 與 `x.clamp(lo, hi)` 相同）。

**已知限制：**

- **巢狀呼叫分派：** 巢狀泛型內建函式呼叫（例如 `mul(a, add(b, c))`）可能會錯誤分派外層呼叫。在巢狀泛型運算式中，請優先使用運算子形式（`==`、`<`、`+`、`*` …）與特定位寬的內建函式（`saturating_add_u32` …）。

---

## 位元運算 {#bitwise}

```verum
bitand<T>(a, b) -> T        bitor / bitxor
bitnot<T>(a) -> T

shl<T>(a, n: UInt32) -> T   shr (arith)  lshr (logical)  ashr (arith)
rotl<T>(a, n: UInt32) -> T  rotr<T>(a, n: UInt32) -> T
fshl<T>(a, b, n: UInt32) -> T  fshr<T>(a, b, n: UInt32) -> T  // funnel shift

clz<T>(a) -> Int            // 計算前導零位元數
ctz<T>(a) -> Int            // 計算尾隨零位元數
popcnt<T>(a) -> Int         // 計算 1 的位元數（population count）
leading_ones<T>(a) -> Int   trailing_ones<T>(a) -> Int

bswap<T>(a) -> T            bitreverse<T>(a) -> T
byte_swap_bits<T>(a) -> T
```

特定大小變體：`clz_u32`、`ctz_u64`、`popcnt_u64` 等。

所有泛型形式皆在 **64 位元寬度** 上運作（VBC 整數 Value 在執行期為 i64 — 與[算術運算](#arithmetic)相同模型）。`_u32` 計數變體則對位寬進行正確處理：`clz_u32` 會減去 32 位元載體的冗餘寬度（`clz64(x) - 32`），而 `ctz_u32` 會設定保護位元（`ctz64(x | 1<<32)`），使全零字組回傳 `32` 而非 `64`。

`byte_swap_bits` 會反轉每個位元組*內部*的位元順序（位元組位置維持不變）— 即恆等式 `byte_swap_bits = bswap ∘ bitreverse`。`ashr` 進行符號擴展；`lshr` 補零；未帶前綴的 `shr` 則為算術右移。

### 一致性狀態 — bitwise（部分支援） {#conformance-status-bitwise-complete}

測試套件：`core-tests/intrinsics/bitwise/`。`verum test --interp` 與 `verum test --aot` 皆會驗證公開的位元運算介面，包含布林代數定律（交換律、結合律、笛摩根定律、分配律、冪等律）、位元操作不變量（對合性、popcnt 保留、旋轉反函數）、位寬精確的 `clz_u32`/`ctz_u32`、邏輯與算術右移（`lshr`/`ashr`）以及 `byte_swap_bits`。選定的迴歸測試仍於一致性清冊中追蹤。

在一般 AOT 建置模式下，標準程式庫 `core` cog 會由內嵌的預編譯封存檔提供，使原生程式碼生成僅編譯可達函式。

---

## 浮點數運算 {#float}

```verum
// 基本運算
sqrt<T>(x) -> T            cbrt / exp / expm1 / exp2 / exp10
log<T>(x) -> T             log1p / log10 / log2
pow<T>(x, y) -> T          powi<T>(x, n: Int32) -> T
hypot<T>(x, y) -> T

// 捨入
floor<T>(x) -> T           ceil / round / roundeven / trunc / nearbyint / rint

// 融合運算
fma<T>(a, b, c) -> T       // 單次捨入 a*b+c
fms<T>(a, b, c) -> T       // a*b-c

// 符號 / 大小
copysign<T>(mag, sign) -> T
minnum / maxnum            // 處理 NaN 的 IEEE 754 語意
minimum / maximum          // 感知帶號零（signed-zero）
fmod / remquo              fabs / fneg

// 三角函式
sin / cos / tan / asin / acos / atan / atan2 / sincos

// 雙曲函式
sinh / cosh / tanh / asinh / acosh / atanh

// 分類判斷
is_nan / is_inf / is_finite / is_normal / is_subnormal
is_sign_negative / is_sign_positive / is_infinite
```

對於 `Float32` 與 `Float64`，`exp10(x)` 會計算 10 的 `x` 次方。正零與負零皆會得到 1。負無窮大會得到正零，而正無窮大則得到正無窮大。

`remquo(x, y)` 回傳 IEEE 餘數與一個 `Int`。它會將商數四捨五入至最接近的整數，平手時向偶數整數進位。整數結果會保留商數大小的低七個位元以及商數的正負號。零餘數會保留 `x` 的正負號。NaN 輸入、無窮大被除數或零除數會產生 `(NaN, 0)`。對於有限被除數與無窮大除數，結果為 `(x, 0)`。

### IEEE 754 位元運算 {#ieee-754-bit-operations}

```verum
f32_to_bits(f: Float32) -> UInt32          f32_from_bits(b: UInt32) -> Float32
f64_to_bits(f: Float64) -> UInt64          f64_from_bits(b: UInt64) -> Float64

f32_infinity() / f32_neg_infinity() / f32_nan()
f64_infinity() / f64_neg_infinity() / f64_nan()

infinity() -> Float       nan() -> Float        epsilon() -> Float
min_positive() -> Float   max_float() -> Float
```

執行期模型：VBC 浮點數為 IEEE **f64**（Float32 在執行期會擴展為 f64）；泛型形式以 f64 為原生寬度，而 `_f32`/`_f64` 則攜帶其各自位寬。大多數函式透過 `MathExtended` 操作碼分派（約 2 ns）。

### 一致性狀態 — float（部分支援） {#conformance-status-float-partial}

測試套件：`core-tests/intrinsics/float/`。雙層皆註冊並降階基本數學函式、偶數捨入（透過 `MathSubOpcode::RoundEvenF64` 實作的 `roundeven`、`rint`、`nearbyint`）、`trunc`（透過 `trunc_f64`）、極值（`minimum`、`maximum`）、分類述詞（`is_subnormal`、`is_sign_negative`、`is_sign_positive`）、`expm1`、`log1p`、`hypot`、`cbrt`、`powi` 與 IEEE-754 常數（`epsilon`、`min_positive`、`max_float`）。

**已知限制 — 僅限 AOT（直譯器通過）：** 多型浮點取負（`fneg`/`fms`）在 AOT 降階中無法對浮點數正確取負。

---

## 原子操作 {#atomic}

`MemoryOrder` 具備五個變體：`Relaxed`、`Acquire`、`Release`、`AcqRel` 與 `SeqCst`。每個操作皆須明確指定記憶體序（ordering）。

| 操作 | 泛型約束 | 儲存與結果 |
|---|---|---|
| `atomic_load` | `T: Atomic` | 讀取 `&T`，回傳 `T` |
| `atomic_store` | `T: Atomic` | 將值寫入 `&mut T` |
| `atomic_xchg` | `T: Atomic` | 透過 `&mut T` 交換值，回傳舊值 |
| `atomic_cmpxchg`, `atomic_cmpxchg_weak` | `T: Atomic` | 透過 `&mut T` 比較並交換，回傳 `(T, Bool)` |
| `atomic_add`, `atomic_sub` | `T: Atomic + Integer` | 透過 `&mut T` 更新，回傳舊值 |
| `atomic_max`, `atomic_min` | `T: Atomic + Integer` | 使用有號比較並回傳舊值 |
| `atomic_umax`, `atomic_umin` | `T: Atomic + Integer` | 使用無號比較並回傳舊值 |
| `atomic_and`, `atomic_nand`, `atomic_or`, `atomic_xor` | `T: Atomic + Integer` | 執行位元更新並回傳舊值 |

比較並交換（compare-and-exchange）接受獨立的成功與失敗記憶體序參數；weak 變體可能會發生偽失敗（spuriously fail）。`atomic_fence(order)` 與 `compiler_fence(order)` 提供不帶儲存運算元的記憶體柵欄。

`Atomic` 與 `Integer` 為彼此獨立的能力：整數算術涵蓋至 128 位元值，而標準原子操作實作僅支援最高至 64 位元的純量寬度。`target_has_atomic<T>()` 會檢查所選目標的支援度；單憑協定實作並不能保證目標支援或無鎖（lock-free）保證。

11 個泛型 RMW 操作（`atomic_xchg`、`atomic_add`、`atomic_sub`、`atomic_and`、`atomic_nand`、`atomic_or`、`atomic_xor`、`atomic_max`、`atomic_min`、`atomic_umax`、`atomic_umin`）具有直接保留位寬的註冊表項目（`DeclaredAtomicRmw`）；`atomic_load`、`atomic_store`、`atomic_cmpxchg` 與 `atomic_cmpxchg_weak` 仍別名為 64 位元 VBC 操作，因此對於較窄的儲存空間，請使用明確指定位寬的原語。當檢查器正在建立已儲存參考的來源（provenance）時，泛型轉發函式也可能會因 `E312` 而遭拒絕。這些限制存在於泛型包裝路徑中，與目標能力查詢無關。詳情請參閱[內建函式分派實作](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/intrinsics/mod.rs)。

### VBC 直接對應的指定位寬原語 {#vbc-direct-width-specific-primitives}

```verum
atomic_load_u8/u16/u32/u64/i32/i64/ptr(ptr, order: UInt8) -> T
atomic_store_u8/u16/u32/u64/i32/i64/ptr(ptr, value, order: UInt8)
atomic_cas_u8/u16/u32/u64/i32/i64/ptr(ptr, expected, desired, success_order: UInt8, failure_order: UInt8) -> (T, Bool)
atomic_fetch_add_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_sub_u8/u16/u32/u64/i64(ptr, delta, order: UInt8) -> T
atomic_fetch_and_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_or_u8/u16/u32/u64(ptr, mask, order: UInt8) -> T
atomic_fetch_xor_u8/u32/u64(ptr, mask, order: UInt8) -> T
atomic_exchange_u8/u16/u32/u64/i32/i64(ptr, new, order: UInt8) -> T
```

### Int 大小（平台指標位寬） {#int-sized-platform-pointer-width}

```verum
atomic_load_int / atomic_store_int
atomic_cmpxchg_int / atomic_fetch_add_int
```

每個 `atomic_cas_*` 內建函式皆回傳 `(T, Bool)` — `(observed_value, succeeded)`：成功時 `observed == expected` 且 `desired` 會被寫入（`succeeded == true`）；失敗時 `observed` 為目前儲存格的值且儲存格保持不變（`succeeded == false`）。`ORDERING_*` 常數為指定位寬型別化內建函式所消耗的 `UInt8` 強度階梯（`Relaxed` = `0` … `SeqCst` = `4`）；`MemoryOrder` 代數資料型別（ADT）則是其上的型別化介面。

### 一致性狀態 — atomic（部分支援） {#conformance-status-atomic-partial}

測試套件：`core-tests/intrinsics/atomic/`。單執行緒一致性測試在直譯器下驗證了 load/store、`fetch_add`/`sub`/`and`/`or`/`xor`、`exchange`、compare-and-swap 以及柵欄的值語意（讀改寫結果與回傳的先前值）。原子載入、儲存、比較交換與 RMW 操作亦可在 Tier 0 與 Tier 1 上跨呼叫邊界一致運作於已暴露的區域純量暫存器與記錄欄位上，同時在記憶體存取前能明確拒絕不相容的載體（受管堆積物件標頭、不匹配的純量位寬、已退役的暴露暫存器位址、非整數運算元以及透過唯讀借用進行的寫入）。

**已知限制 — 僅限 AOT：** 透過 `List.as_mut_ptr()` 取得原始指標來驅動原子操作的功能性測試在 AOT 下會失敗（包含單純的 `store` 與 `load`），其原因在於 AOT 中由 `List` 支援的原始指標儲存路徑，而非原子指令本身。`MemoryOrder` 型別、`ORDERING_*` 常數與柵欄在雙層皆通過。跨執行緒記憶體序語意屬於並行測試套件的範疇（此處不列入）。

---

## 記憶體 {#memory}

```verum
// 批次操作
memmove(dst: &mut Byte, src: &Byte, count: USize)
memcpy(dst: &mut Byte, src: &Byte, count: USize)
memset(dst: &mut Byte, val: Byte, count: USize)
memcmp(a: &Byte, b: &Byte, count: USize) -> Int32

// 型別化操作
copy<T>(src: &T, dst: &mut T)
copy_nonoverlapping<T>(src: &T, dst: &mut T, count: USize) // 若重疊則為未定義行為（UB）
swap<T>(a: &mut T, b: &mut T)
replace<T>(dst: &mut T, value: T) -> T
forget<T>(value: T)                                // 洩漏，不執行 drop
transmute<S, D>(value: S) -> D                    // 重新詮釋位元

// 指標操作
ptr_read<T>(p: *const T) -> T
ptr_read_unaligned<T>(p: *const T) -> T
ptr_read_volatile<T>(p: *const T) -> T
ptr_write<T>(p: *mut T, v: T)
ptr_write_unaligned<T>(p: *mut T, v: T)
ptr_write_volatile<T>(p: *mut T, v: T)
ptr_write_bytes<T>(p: *mut T, byte: Byte, count: USize)
ptr_offset<T>(p: *const T, count: ISize) -> *const T
ptr_offset_mut<T>(p: *mut T, count: ISize) -> *mut T
ptr_add<T>(p, count) / ptr_sub<T>(p, count)
null_ptr<T>() -> *const T          null_ptr_mut<T>() -> *mut T
ptr_is_null<T>(p) -> Bool
ptr_is_aligned<T>(p) -> Bool       ptr_is_aligned_to<T>(p, align: USize) -> Bool
drop_in_place<T>(p: *mut T)

// 切片操作（unsafe）
slice_from_raw_parts<T>(p: *const T, len: USize) -> &[T]
slice_from_raw_parts_mut<T>(p: *mut T, len: USize) -> &mut [T]
slice_len<T>(s: &[T]) -> USize
slice_as_ptr<T>(s: &[T]) -> *const T
slice_as_mut_ptr<T>(s: &mut [T]) -> *mut T
slice_get_unchecked<T>(s: &[T], i: USize) -> &T
slice_get_unchecked_mut<T>(s: &mut [T], i: USize) -> &mut T
slice_subslice<T>(s: &[T], start: USize, end: USize) -> &[T]
slice_subslice_mut<T>(s: &mut [T], start: USize, end: USize) -> &mut [T]
slice_split_at<T>(s: &[T], at: USize) -> (&[T], &[T])
slice_split_at_mut<T>(s: &mut [T], at: USize) -> (&mut [T], &mut [T])

// 原始初始化
public unsafe fn uninit<T>() -> T
public unsafe fn zeroed<T>() -> T

// 來自 core.intrinsics.lowlevel.mmio 的單暫存器操作
volatile_load<T: Copy>(ptr: *volatile T) -> T
volatile_store<T: Copy>(ptr: *volatile mut T, value: T)
volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T
volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T)

// 來自 core.intrinsics.memory 的 unsafe 區塊與列表儲存操作
public unsafe fn list_storage_move<T>(list: &mut List<T>, source: Int, target: Int, count: Int) -> ()
// 同族輔助函式：list_storage_stride, list_storage_read, list_storage_write, list_storage_resize
volatile_copy<T>(src: *const T, dst: *mut T, count: USize)
volatile_set<T>(dst: *mut T, val: T, count: USize)

// 參考轉換
ptr_to_ref<T>(p: *const T) -> &T                   // 若為 null 則為未定義行為（UB）
ptr_to_mut_ref<T>(p: *mut T) -> &mut T
```

基於 `*const Byte` 的原始切片會從提供的位址開始讀取連續位元組。若要原地寫入位元組，請將 `*mut Byte` 傳入 `slice_from_raw_parts_mut`。長度以元素個數計算。當擁有者為 `List<Byte>` 時，請使用其 `as_slice()` 或 `as_mut_slice()` 方法，使檢視保留列表的儲存配置。

`list_storage_move` 會在單一獨佔借用的列表內搬移 `count` 個元素槽位並回傳 `()`。兩個區間皆須位於列表容量內且可以重疊。此操作不會改變列表長度，也不會執行元素的複製（clone）或釋放（drop）。呼叫端必須自行追蹤哪些槽位維持在已初始化狀態，並確保每個存活值恰好被釋放一次。在槽位之間搬移參考會保留其原始生命週期。

直接呼叫 `@intrinsic("replace", slot, replacement)` 會遵循與 `core.base.memory.replace` 相同的已檢查槽位寫入合約：型別檢查器會驗證參數個數、要求獨佔可變槽位參考、檢查替代值的型別、強制執行呼叫借用（call-loan）與仿射消費（affine consumption）規則、拒絕受檢參考（checked-reference）逃逸、在回傳值上保留舊承載的起源追蹤，並在目的槽位上保留已儲存借用的寫入來源（provenance）。

### 追蹤初始化狀態 {#tracking-initialization}

當你需要檢查某個槽位是否持有值時，請使用 `Maybe<T>`。`is_some()` 會在不讀取原始儲存空間的情況下檢查變體。`replace(value)` 會寫入 `Some(value)` 並回傳先前的選項。`take()` 會回傳目前的選項並留下 `None`。零亦為有效的承載值。

```verum
fn main() {
    let mut slot: Maybe<Int> = Maybe.None;
    assert(!slot.is_some());
    let previous = slot.replace(0);
    assert(previous.is_none());
    assert(slot.is_some());
    let value = slot.take();
    assert(value == Maybe.Some(0));
    assert(slot.is_none());
}
```

在 `core.intrinsics.memory` 中，`unsafe` 函式 `uninit<T>()` 與 `zeroed<T>()` 會直接回傳 `T`，並在兩個執行層級跨泛型實例化時保留 `T` 所宣告的儲存配置（`InitMemory`）。請先初始化來自 `uninit<T>()` 的儲存空間，再讀取或釋放它。僅當全零位元模式對 `T` 有效時，才可將 `zeroed<T>()` 的結果作為值使用。

若要手動管理初始化，`core.base.memory.MaybeUninit<T>` 會包裝單一的 `T` 而不附帶初始化標籤。請自行追蹤成功的寫入操作，包含透過 `as_mut_ptr()` 進行的寫入。僅當確立該槽位確實包含有效的 `T` 後，才可呼叫 `assume_init()`、`assume_init_ref()` 或 `assume_init_mut()`；單憑原始參考無法確立該事實。

該包裝器的 `write(value)` 會覆寫槽位而不釋放舊承載。釋放該包裝器時也會略過承載的解構子。在重複使用或釋放儲存空間之前，請恰好移出或釋放任何存活值一次。

### 原始記憶體與對齊 {#raw-memory-and-alignment}

使用 `ptr_is_aligned<T>` 依 `T.alignment` 檢查位址。此檢查不會讀取該值，也不會確認該位址是否存活。當值位於可能不具備 `T` 自然對齊的位址時，請使用 `ptr_read_unaligned<T>` 或 `ptr_write_unaligned<T>`。呼叫端必須確保存在一個涵蓋完整值的存活、可讀或可寫區域。從儲存空間讀取的值必須具有符合其宣告型別的有效表示法。請在 `unsafe` 區塊中呼叫 `volatile_copy` 與 `volatile_set`。計數單位為元素個數。請傳入位寬為 8、16、32 或 64 位元的具體整數、`Float32`、`Float64`、`Bool` 或 `Char`。開放型別參數或相同大小的記錄型別無法確立元素型別。

對於非零計數，請提供已對齊的指標與足夠的可寫目的空間。複製操作亦需要已初始化且可讀的來源元素。允許重疊區間。自我複製會執行每一次 volatile 讀取與寫入。零計數允許傳入空指標。Volatile 存取不提供原子性或同步保證。

原始寫入會轉移其引數的所有權並略過先前內容的解構子。請先釋放任何先前的擁有者。在讀回仿射值之後，請消費該擁有者一次，並將舊位元組視為未初始化。擁有多個欄位的記錄型別會佔據完整的 Verum 值槽位。對於外部連線格式（wire format），請逐一讀取純量欄位並明確處理位元組序。

---

## 型別資訊 {#type-info}

使用型別屬性取得儲存配置與識別資訊。它們在泛型呼叫與儲存的位元組碼中會保留精確的型別引數。

| 屬性 | 結果 | 意義 |
|----------|--------|---------|
| `T.size` | `Int` | 所宣告的儲存大小（位元組） |
| `T.alignment` | `Int` | 所需的儲存對齊 |
| `T.stride` | `Int` | 對齊後的陣列元素跨距（stride） |
| `T.bits` | `Int` | 所宣告的儲存大小（位元） |
| `T.id` | `UInt64` | 單一已連結程式內的受檢識別碼 |
| `T.name` | `Text` | 完整型別的診斷名稱 |

大小來自解析後的宣告，包含別名與泛型引數；型別的拼寫形式並不能決定其配置。缺少配置中繼資料會導致錯誤，而不會產生預設的機器字組大小。

`T.id` 識別單一已連結程式內完整解析的型別。別名與其目標共用識別碼；具名宣告（nominal declaration）與泛型引數則保持彼此區別。實作會在接受精簡識別碼前先檢查完整鍵值。缺少見證或發生碰撞時會產生錯誤。這些數值並非跨建置或持久性的結構描述識別碼。請參閱[型別屬性](/zh-tw/docs/language/type-properties#names-and-identifiers)。

`T.name` 會解析別名並包含具名擁有者與泛型引數。它僅作為診斷文字使用，既非唯一鍵值，也不構成轉型值的授權。當可呼叫型別的完整計算合約對 VBC 不可用，或遇到未解析的投影（projection）時，系統會直接拒絕而非指派被抹除的名稱。

`core.intrinsics.type_info` 額外匯出兩個查詢函式：

- `needs_drop<T>() -> Bool` 回報由實際宣告擁有的銷毀計畫是否會執行清理工作。缺少欄位或解構子證據會產生錯誤。即使所有欄位皆為純量，擁有型別的記錄仍可能需要清理。
- `min_align() -> USize` 從所宣告的位元組配置中取得最小原始對齊值。


---

## 型別與位元轉換 {#conversion}

```verum
// 整數 ↔ 浮點數
int_to_float<I, F>(x: I) -> F        uint_to_float<U, F>(x: U) -> F
float_to_int<F, I>(x: F) -> I        float_to_uint<F, U>(x: F) -> U

// 精度轉換
fpext<S, D>(x: S) -> D               fptrunc<S, D>(x: S) -> D
sext<S, D>(x: S) -> D                zext<S, D>(x: S) -> D
itrunc<S, D>(x: S) -> D

// 位元層級重新詮釋
unsafe fn bitcast<S, D>(x: S) -> D   // 等寬數值純量

// 位元組配置
to_le_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_be_bytes<T, const N: USize>(x: T) -> [Byte; N]
to_ne_bytes<T, const N: USize>(x: T) -> [Byte; N]
from_le_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_be_bytes<T, const N: USize>(bytes: [Byte; N]) -> T
from_ne_bytes<T, const N: USize>(bytes: [Byte; N]) -> T

// 指定位寬：Int 輸入／輸出，搭配 2、4 或 8 位元組陣列
to_le_bytes_2 / _4 / _8
to_be_bytes_2 / _4 / _8
from_le_bytes_2 / _4 / _8
from_be_bytes_2 / _4 / _8

// 位元組序（Endianness）
to_le<T>(x) / to_be<T>(x) / from_le<T>(x) / from_be<T>(x)

// 便利函式
int_to_bytes<T, const N: USize>(x: T) -> [Byte; N]
f32_to_bits(f) -> UInt32             f32_from_bits(b) -> Float32
f64_to_bits(f) -> UInt64             f64_from_bits(b) -> Float64
```

在 `unsafe` 區塊中使用 `bitcast` 以重新詮釋整數或 IEEE 浮點值的位元。兩個型別引數都必須解析為相同位元寬度的數值純量。參考、記錄型別或控制代碼（handle）不能僅因其儲存大小相同而作為數值純量使用。

對於固定寬度的 IEEE 配對，請使用 `f32_to_bits`、`f32_from_bits`、`f64_to_bits` 與 `f64_from_bits`。直譯器會拒絕與其值標籤（value tags）衝突的 binary64 NaN 位元模式。在小端序目標上，`to_le` 與 `from_le` 會保留位元組順序，而 `to_be` 與 `from_be` 則會反轉順序。

### 一致性狀態 — conversion（部分支援） {#conformance-status-conversion-partial}

測試套件：`core-tests/intrinsics/conversion/`。

位元組轉換支援取決於所選的數值宣告與執行後端。[`core/intrinsics/conversion.vr`](https://github.com/verum-lang/verum/blob/main/core/intrinsics/conversion.vr) 中的宣告指定了結果形狀；所選的產生器也會決定其實際儲存配置。

### 位元組轉換限制 {#byte-conversion-limitations}

在 macOS arm64 上的一般直譯器檢查已針對以下形式驗證了每個輸出位元組：

| 呼叫與結果繫結 | 直譯器 |
|---|---|
| `UInt64.to_be_bytes()`，推論結果型別 | 預期位元組皆通過，包含在迴圈中進行索引讀取。 |
| `UInt64.to_be_bytes()` 或 `UInt64.to_le_bytes()`，明確指定 `[Byte; 8]` 結果 | 預期位元組皆通過。 |
| 具型別的 `[Byte; 8]` 字面值 | 預期位元組皆通過。 |
| `UInt16.to_be_bytes()` 搭配 `[Byte; 2]`，或 `UInt32.to_be_bytes()` 搭配 `[Byte; 4]` | 預期位元組皆通過。 |

AOT 驗證則維持獨立。聚焦的 LLVM/JIT 控制測試涵蓋了特定數值主體與陣列呼叫結果儲存，但尚不足以證明完整的 AOT 程式、反向轉換或任意函式邊界上的使用。若原生端消費者遇到未證實的儲存配置，將維持[已記錄的編譯拒絕項目](/zh-tw/docs/architecture/codegen#storage-of-array-call-results)。

固定大小的位元組陣列並不具備單一通用的儲存配置。具有相同陣列簽章的特定函式可能會回傳緊密打包（packed）或由列表支援（list-backed）的值。將結果繫結至 `[Byte; N]` 本身並不會將其複製進連續的位元組緩衝區。不論是已宣告的回傳型別或通過元素檢查，都不足以確立可用於 FFI 的安全原始位元組指標。請依循目標後端實際產生器與消費者所對應的[位元組緩衝區合約](https://github.com/verum-lang/verum/blob/main/docs/architecture/ffi-byte-buffer-contract.md)。

[`Sha256.digest`](/zh-tw/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests) 透過一般直譯器針對已知答案輸入亦會回傳預期的摘要值，包含其內部的大端序長度轉換。其他雜湊演算法與原生摘要執行仍須各自驗證。

Float32 位元重新詮釋另有一項 AOT 限制：`f32_to_bits` 與 `f32_from_bits` 可能會回傳 `0` 而非預期的位元模式。

---

## 控制流程 {#control}

```verum
trap() -> !                         // 中止 — 「不應執行到此處」
unsafe fn unreachable() -> !         // 未定義行為提示
debugtrap()                          // 中斷點
nop()                                 // 空操作佔位符
unsafe fn assume(cond: Bool)          // 最佳化器提示
likely(cond: Bool) -> Bool            // 分支預測提示
unlikely(cond: Bool) -> Bool
expect<T>(value: T, expected: T) -> T

prefetch_read<T>(p: *const T, locality: UInt32)
prefetch_write<T>(p: *mut T, locality: UInt32)

panic(msg: Text) -> !
abort() -> !                          // 立即中止；無堆疊展開（unwinding）
debug_assert(cond, msg)
unsafe fn unreachable_unchecked() -> !
panic_impl(message: Text, file: Text, line: Int, column: Int) -> !

catch_unwind<T>(f: fn() -> T) -> Result<T, IntrinsicPanicInfo>

random_float() -> Float               // 作業系統亂數產生器（OS RNG）
random_u64() -> UInt64
```

`core.intrinsics.control.catch_unwind` 會執行一個同步回呼函式並將其值包裝於 `Result.Ok` 中回傳。若捕捉到 panic，錯誤值將為 `IntrinsicPanicInfo`。呼叫 `message()` 可借用其訊息文字，呼叫 `location()` 可取得選擇性的借用 `IntrinsicSourceLocation`。透過 `file()`、`line()`、`column()` 與 `offset()` 可讀取該位置資訊。`panic_impl` 進入點會提供檔案名稱、行號與欄號，並記錄零位移量。[Panic 承載測試](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/catch_unwind_payload.rs)

### 一致性狀態 — control（未驗證） {#conformance-status-control-value-surface-both-tiers}

測試套件：`core-tests/intrinsics/control/`（`verum test --interp` 與 `--aot`）。

**分支提示（branch-hint）** 內建函式在語意上是透明的 — 它們在引導最佳化器的同時會原封不動回傳主要運算元：`likely(c)` / `unlikely(c)` 回傳 `c`，而 `expect<T>(v, hint)` 回傳 `v`（提示僅供參考）。

`likely`、`unlikely` 與 `expect` 均透過已註冊的 `expect` 內建函式降階；該函式會原封不動回傳第一個引數，並在雙執行層級上將提示運算元僅視為建議資訊。

涵蓋操作包含分支提示恆等性（`Int` / `Bool` / `Text`）、`nop()` / `assume(true)` / `debug_assert(true)`、`random_float()` ∈ `[0.0, 1.0)`、`random_u64()` 以及嵌入控制流程中的提示。

**已知限制：** 泛型 `expect<T>` 可能會回傳裝箱（boxed）的值表示法，當其用於算術運算（`acc + expect(i * i, 0)`）時會產生錯誤結果；非泛型的 `likely` 與 `unlikely` 提示則不受影響。

Panic 承載測試涵蓋了正常回呼完成，以及直譯器中（包含從序列化位元組碼執行）對帶有位置資訊的 panic 進行復原。發散操作與預取（prefetch）操作的覆蓋範圍仍屬部分支援。

---

## 平台查詢 {#platform}

目標與建置模式常數會採用所選的編譯組態。`is_debug()` 依循其除錯斷言旗標；`is_release()` 為其補集。這些查詢描述的是目標環境，而非執行編譯器的主機機器。

```verum
is_debug() -> Bool          is_release() -> Bool

target_os() -> UInt8           // 精簡編碼，詳見 platform.vr
target_arch() -> UInt8
target_pointer_width() -> UInt32
target_is_little_endian() -> Bool

rdtsc() -> UInt64                         // x86_64
rdtscp() -> (UInt64, UInt32)              // x86_64
spin_hint()                                // pause / yield 指令
```

在 x86_64 上，`rdtscp()` 會同時讀取時間戳記計數器（time-stamp counter）與 `IA32_TSC_AUX`。作業系統會決定輔助值的內容，其意義未必等同於處理器識別碼。執行此操作需要具備使用 CPUID 與讀取計數器的權限，且在未支援 RDTSCP 的 CPU 上會失敗。此操作並不提供跨核心的完整記憶體柵欄或同步。

`target_has_atomic<T>()` 會回報針對已宣告的整數、布林或指標型別（包含別名）的原子儲存支援度。它會結合所選後端的原子位寬限制與 VBC 所實作的位寬。大小相等並不會讓記錄型別成為原子型別；未解析的型別引數會遭拒絕。泛型位元組碼會保留型別見證，並依據執行目標進行求值。

`target_has_feature(feature: Text)` 會依精確名稱查詢所選 CPU 的功能目錄。已停用與未知的名稱會回傳 `false`；若目標中繼資料不可用則會產生錯誤。CPU 與功能選項同時控管查詢與原生程式碼生成。無效的 CPU 名稱與功能切換旗標將會被拒絕。

原子儲存支援遵循目標的執行模型；它並不保證具備共享記憶體多執行緒能力。例如，WebAssembly 可在其單執行緒模型中支援原子儲存操作，而不需具備 `atomics` CPU 功能。當此區別至關重要時，請使用功能查詢。這些函式不會擴充受支援的 `@cfg` 述詞。獨立的 VBC 嵌入式整合端必須明確提供目標能力；缺少能力時絕不會猜測回傳答案。

---

## SIMD {#simd}

通道層級（lane-level）原語（`core/intrinsics/simd.vr`）。高階 API 位於 [`simd`](/zh-tw/docs/stdlib/simd)。

```verum
simd_splat<V, T>(val: T) -> V
simd_extract<V, T>(vec: V, idx: UInt32) -> T
simd_insert<V, T>(vec: V, idx: UInt32, val: T) -> V
simd_shuffle<V, M>(a: V, b: V, mask: M) -> V

// 水平歸約
simd_reduce_add<V, T>(vec: V) -> T
simd_reduce_mul<V, T>(vec: V) -> T
simd_reduce_min<V, T>(vec: V) -> T
simd_reduce_max<V, T>(vec: V) -> T
simd_reduce_and<V, T>(vec: V) -> T
simd_reduce_or<V, T>(vec: V) -> T
simd_reduce_xor<V, T>(vec: V) -> T

// 逐元素算術運算
simd_add<V>(a: V, b: V) -> V      simd_sub<V>(a: V, b: V) -> V
simd_mul<V>(a: V, b: V) -> V      simd_div<V>(a: V, b: V) -> V
simd_neg<V>(a: V) -> V            simd_abs<V>(a: V) -> V
simd_sqrt<V>(a: V) -> V           simd_fma<V>(a: V, b: V, c: V) -> V
simd_min<V>(a: V, b: V) -> V      simd_max<V>(a: V, b: V) -> V

// 比較與遮罩選擇
simd_cmp_eq<V, M>(a: V, b: V) -> M   simd_cmp_ne<V, M>(a: V, b: V) -> M
simd_cmp_lt<V, M>(a: V, b: V) -> M   simd_cmp_le<V, M>(a: V, b: V) -> M
simd_cmp_gt<V, M>(a: V, b: V) -> M   simd_cmp_ge<V, M>(a: V, b: V) -> M
simd_select<M, V>(mask: M, a: V, b: V) -> V

// 位元與位移運算
simd_bitwise_and<V>(a: V, b: V) -> V  simd_bitwise_or<V>(a: V, b: V) -> V
simd_bitwise_xor<V>(a: V, b: V) -> V  simd_bitwise_not<V>(a: V) -> V
simd_shift_left<V, S>(a: V, amount: S) -> V
simd_shift_right<V, S>(a: V, amount: S) -> V
```

---

## 張量（Tensor） {#tensor}

基於**不透明控制代碼**（介面層為 `Int`）的執行期張量運算。支撐 `math.tensor` 與自動微分（autodiff）堆疊。直譯器會執行 CPU 核心（`crates/verum_vbc/src/interpreter/tensor.rs`，包含 SVD/QR/eig/einsum/conv2d）；Tier 1 則直接降階為 LLVM IR，不需任何 C/C++ 墊片。

**連線合約與子操作碼編碼。** 每個張量內建函式皆會發出 `Opcode::TensorExtended`（`0xFC`），其運算元為 `[dst][mode?][arg-registers…]` — 所有值皆透過暫存器傳遞，絕不作為內嵌立即值（inline immediate），且由運算元位元組封裝（而非分支臂的讀取行為）來推進指令串流。這是發射器、直譯器分支臂與 AOT 降階所共用的單一權威規範。在 `TensorSubOpcode` 中：

- `TensorSubOpcode::BatchNorm` 被指派為子操作碼 **`0xB9`**。
- 子操作碼位元組 **`0xFF`** 永久保留作為 `TENSOR_EXT_ESCAPE_SUB_OP`，用於擴展的 `TensorExtSubOpcode` 跳脫封裝（`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`）。`TensorSubOpcode::from_byte(0xFF)` 永久為 `None`，確保 `BatchNorm` 運算元不會與跳脫封裝衝突。

### 元素資料型別（`DTYPE_*` 常數） {#element-dtypes-dtype-constants}

將這些常數傳遞給 `tensor_new` / `tensor_fill` / `tensor_from_slice` / `tensor_cast` — 它們對應執行期 `DType` 的位元組編碼：

| 常數 | 編號 | | 常數 | 編號 |
|---|---|---|---|---|
| `DTYPE_F32` | 0 | | `DTYPE_U64` | 8 |
| `DTYPE_F64` | 1 | | `DTYPE_U32` | 9 |
| `DTYPE_F16` | 2 | | `DTYPE_U16` | 10 |
| `DTYPE_BF16` | 3 | | `DTYPE_U8` | 11 |
| `DTYPE_I64` | 4 | | `DTYPE_BOOL` | 12 |
| `DTYPE_I32` | 5 | | `DTYPE_COMPLEX64` | 13 |
| `DTYPE_I16` | 6 | | `DTYPE_COMPLEX128` | 14 |
| `DTYPE_I8` | 7 | | | |

讀取（`tensor_get_scalar → Float`）與寫入（`tensor_set_scalar`、填充、`from_slice` 複製）在雙向上皆會進行**資料型別轉換**，包含 F32 與整數張量。原生張量配置、切片初始化與釋放（`verum_tensor_free`）皆會根據張量標頭中儲存的 `u8` `dtype` 計算底層緩衝區位元組大小（`DTYPE_COMPLEX128` 為每元素 `16` 位元組，純量資料型別為每元素 `8` 位元組），使配置與釋放寬度始終一致。

### 操作碼對照表 {#op-code-tables}

| `tensor_unop` op | | op | | op |
|---|---|---|---|---|
| 0 neg | | 5 sin | | 10 relu |
| 1 abs | | 6 cos | | 11 gelu |
| 2 sqrt | | 7 tan | | 12 silu |
| 3 exp | | 8 tanh | | 13 floor |
| 4 log | | 9 sigmoid | | 14 ceil |

`tensor_binop`：0 add · 1 sub · 2 mul · 3 div · 4 pow · 5 mod · 6 min · 7 max。
`tensor_cmp`：0 eq · 1 ne · 2 lt · 3 le · 4 gt · 5 ge（Bool 張量）。
`tensor_reduce`：0 sum · 1 **prod** · 2 max · 3 min · 4 **mean** · 5 var（axis &lt; 0 時對全部元素歸約）。
`tensor_cumulative`：0 sum · 1 prod · 2 max · 3 min。

位元組數值由 VBC 指令定義中的 `TensorUnaryOp`、`TensorBinaryOp`、`TensorReduceOp` 與 `CompareOp` 所定義。

### 分組介面總覽 {#surface-by-group}

```verum
// 建立                            // 工廠函式
tensor_new(shape, dtype)           tensor_arange(start, end, step)
tensor_fill(shape, value, dtype)   tensor_linspace(start, end, steps)
tensor_from_slice(data, shape, d)  tensor_eye(n)
tensor_from_array(data)            tensor_rand(shape) / tensor_randn(shape)
tensor_clone(t)                    tensor_randint(low, high, shape)

// 形狀                            // 索引
tensor_reshape(t, shape)           tensor_slice(t, ranges)
tensor_transpose(t)                tensor_index(t, indices)
tensor_permute(t, perm)            tensor_index_select(t, dim, idx)
tensor_squeeze(t)                  tensor_gather(t, dim, indices)
tensor_unsqueeze(t, dim)           tensor_concat(tensors, dim)  // 控制代碼列表
tensor_repeat(t, times)            tensor_stack(tensors, dim)   // 控制代碼列表
tensor_contiguous(t)               tensor_split(t, chunks, dim) // → List
tensor_broadcast(t, shape)

// 逐元素運算                      // 線性代數
tensor_binop(a, b, op)             tensor_matmul / tensor_mm / tensor_mv
tensor_unop(t, op)                 tensor_bmm(a, b)   tensor_dot(a, b)
tensor_cmp(a, b, op)               tensor_outer(a, b)
tensor_where(cond, a, b)           tensor_einsum(expr, tensors)
tensor_clamp(t, lo, hi)            tensor_solve(a, b) tensor_tri_solve(a, b)
tensor_cast(t, dtype)              tensor_inverse(t)  tensor_det(t) → Float
tensor_masked_fill(t, mask, v)     tensor_trace(t) → Float  tensor_cholesky(t)
tensor_lerp(a, b, w)

// 歸約                            // 正規化
tensor_reduce(t, op, axis)         tensor_softmax(t, axis)      // 逐通道（per-lane）
tensor_reduce_all(t, op)           tensor_log_softmax(t, axis)  // 數值穩定 LSE
tensor_argmax(t, axis)  // → I64 索引張量（axis<0 ⇒ 扁平全域）
tensor_topk(t, k, axis) // → 數值張量，降冪排序
tensor_cumulative(t, op, axis)     tensor_layer_norm(t, ns, w, b)
                                   tensor_batch_norm(t, mean, var, w, b)
tensor_norm(t, p, dim)             tensor_rms_norm(t, w)

// 卷積（valid 填充、步長 1）
tensor_conv(input, kernel)     // 一維運算元自動包裝為 NCHW
tensor_conv2d(input, kernel)   // NCHW 輸入、OIHW 核心

// 進階運算
tensor_scatter(t, dim, indices, src)   tensor_nonzero(t)
tensor_one_hot(indices, classes)       tensor_fft(t)
tensor_flash_attention(q, k, v)        // softmax(Q·Kᵀ/√dₖ)·V
```

### 單一輸出合約 {#single-output-contracts}

`.vr` 介面僅回傳單一控制代碼，因此每個分解函式會回傳其文件中記載的**主要因子**：`tensor_qr → Q`、`tensor_svd → singular values`、`tensor_lu → U`、`tensor_eig`/`tensor_eigh → eigenvalues`、`tensor_topk → values`、`tensor_split → handle`（回傳分割後列表的控制代碼）。多因子回傳元組並未透過此原始控制代碼介面公開；當需要所有因子時，請使用 `core.math.linalg` 分解函式。

### 執行層級合約 {#tier-contract}

* **直譯器（Tier 0）** — 完整介面、CPU 核心；一致性測試：`core-tests/intrinsics/tensor`。
* **AOT（Tier 1）** — 核心群組（`new`/`fill`/`from_slice`/元素存取/`binop`/`unop`/`matmul`/`reduce`/`reshape`/`transpose`/`softmax`/`clone`）會降階為原生 IR 主體；其餘所有操作皆會降階為指出不支援操作名稱的執行期陷阱，而非成為未定義的外部符號，因此不支援的操作會在呼叫點失敗，而非於連結時期失敗。依軸執行（axis-honoring）的歸約與 softmax 屬於尚無 Tier 1 降階的操作之列。

### 已知限制 {#open-defects}

| 限制 | 對使用者的影響 |
|---|---|
| 針對矩陣進行列磚（row-tile）廣播時無回傳結果 | 請在操作前明確展開運算元。 |
| `det` 與 `trace` 透過錯誤的值通道回傳結果 | 其結果不可用；請改由因式分解自行計算。 |
| 提前編譯（AOT）時歸約與 softmax 會忽略 `axis` | 它們會對全部元素進行歸約；在直譯器下則會遵守 `axis`。 |
| 張量缺乏自動回收與 `Display` 格式化 | 原生張量雖儲存了用於配置與 `verum_tensor_free` 的內部 `dtype`/shape 標頭中繼資料，但張量不會跨長迴圈自動回收，且在 f-string 中會呈現為原始控制代碼。 |
| 元素存取會忽略檢視（view）的跨距（stride） | 請透過基底張量讀取，而非透過檢視讀取。 |

---

## GPU {#gpu}

供 `math.gpu` 與 `@kernel` 使用的低階編排內建函式（`core/intrinsics/gpu.vr`）。此原始層級中的每個函式皆為非泛型，並交換不透明的 `Int` 控制代碼／狀態碼：

```verum
// 裝置管理
gpu_get_device() -> Int
gpu_set_device(device: Int) -> Int
gpu_device_reset() -> Int
gpu_mem_info(device: Int) -> Int
gpu_can_peer(dev_a: Int, dev_b: Int) -> Int
gpu_enable_peer(dev_a: Int, dev_b: Int) -> Int
gpu_disable_peer(dev_a: Int, dev_b: Int) -> Int

// 記憶體配置
gpu_malloc(size: Int, memory_space: Int) -> Int
gpu_malloc_managed(size: Int, flags: Int) -> Int
gpu_free(ptr: Int) -> Int
gpu_pin_memory(ptr: Int, size: Int) -> Int / gpu_unpin_memory(ptr: Int) -> Int
gpu_prefetch(ptr: Int, size: Int, device: Int) -> Int

// 資料傳輸
gpu_memcpy(dst: Int, src: Int, size: Int) -> Int
gpu_memcpy_async(dst: Int, src: Int, size: Int, stream: Int) -> Int
gpu_memcpy_h2d / d2h / d2d
gpu_memset(ptr: Int, value: Int, size: Int) -> Int
gpu_memset_async(ptr: Int, value: Int, size: Int, stream: Int) -> Int

// 串流與事件
gpu_stream_create() -> Int                   gpu_stream_create_prio(priority: Int) -> Int
gpu_stream_destroy(stream: Int) -> Int       gpu_stream_query(stream: Int) -> Int
gpu_stream_wait_event(stream: Int, event: Int) -> Int
gpu_sync(stream: Int) -> Int / gpu_sync_all() -> Int

gpu_event_create() -> Int                    gpu_event_create_f(flags: Int) -> Int
gpu_event_destroy(event: Int) -> Int         gpu_event_record(event: Int, stream: Int) -> Int
gpu_event_sync(event: Int) -> Int            gpu_event_query(event: Int) -> Int
gpu_event_elapsed(start: Int, stop: Int) -> Int

// 核心啟動（6 個引數：kernel_id、grid、block、shared_mem、stream、args）
gpu_launch(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int
gpu_launch_coop(kernel_id: Int, grid: Int, block: Int, shared_mem: Int, stream: Int, args: Int) -> Int

// 圖形 API（擷取與重播）
gpu_graph_create() -> Int / gpu_graph_destroy(graph: Int) -> Int
gpu_graph_begin(stream: Int) -> Int / gpu_graph_end(stream: Int) -> Int
gpu_graph_inst(graph: Int) -> Int
gpu_graph_launch(exec: Int, stream: Int) -> Int

// 裝置列舉
gpu_enumerate_cuda() -> Int
gpu_enumerate_metal() -> Int
gpu_enumerate_rocm() -> Int / gpu_enumerate_vulkan() -> Int

// 效能剖析
gpu_marker_push(name: Int) -> Int
gpu_marker_pop() -> Int
```

---

## 執行期（Runtime） {#runtime}

位於 `core/intrinsics/runtime/` 底下、支撐使用中執行期功能的執行期層級內建函式。關於已組態的組別，請參閱 [`runtime`](/zh-tw/docs/stdlib/runtime)。

### 非同步操作（`runtime/async_ops.vr`） {#async-runtime-asyncops-vr}

此模組宣告了原始的執行期 ABI。其不透明控制代碼並未實作 `Future`，且單憑宣告本身並不代表後端支援。

具型別的單次輪詢函式為 `core.async.intrinsics.future_poll_sync<F: Future>(future: &mut F, cx: &mut Context) -> Maybe<F.Output>`。它會以呼叫端的 `&mut Context` 呼叫所選的 `Future.poll` 實作一次，對於 `Poll.Ready(value)` 回傳 `Some(value)`，對於 `Poll.Pending` 則回傳 `None`。處於等待中的 future 可以複製傳入的喚醒器（waker）供後續通知，而就緒值會保留由 future 或上下文所提供的任何參考生命週期。它並不會驅動執行器（executor）。

原始的 `@intrinsic("future_poll_sync")` 與 `@intrinsic("exec_with_recovery")` 操作目前沒有實作。呼叫這些宣告會遭 VM 拒絕；AOT 降階也會拒絕可達的不支援宣告。絕不能從這些原始操作推論出待決結果或成功復原。請改用型別化的 Future 介面進行輪詢；復原 API 則需要各自獨立的實作與驗證。

其他從 `core.intrinsics` 重新匯出的原始宣告包含 `spawn_with_env`、`executor_spawn`、`executor_block_on`、`default_executor`、`default_io_driver`、`global_allocator`、`middleware_chain_empty`、`single_thread_block_on`、`async_sleep_ms`、`async_sleep_ns`、`spawn_supervised`、`supervisor_log_escalation` 與 `supervisor_set_parent`，以及 `RecoveryError`（自 `RawRecoveryError` 重新匯出）和不透明控制代碼包裝器 `RawJoinHandleOpaque`、`RawExecutorHandle`、`RawFutureHandle`、`RawSupervisorHandleOpaque`、`RawChildSpecOpaque`、`RawExecutionEnvOpaque`、`RawRecoveryContextOpaque`、`RawCircuitBreakerOpaque`、`RawIODriverHandle`、`RawMiddlewareChainOpaque` 與 `RawSingleThreadExecutorOpaque`。關於型別化 API 及其限制，請參閱[非同步（async）](/zh-tw/docs/stdlib/async)與 [`runtime`](/zh-tw/docs/stdlib/runtime)。

### 執行緒區域儲存（TLS，`runtime/tls.vr`） {#tls-runtime-tls-vr}

```verum
tls_get_base() -> *mut Byte
tls_slot_get(slot: UInt8) -> *const Byte   tls_slot_set(slot: UInt8, value: *const Byte)
tls_slot_clear(slot)               tls_slot_has(slot) -> Bool
tls_frame_push() -> *const Byte    tls_frame_pop()

unsafe fn tls_read_ptr<T>(offset: Int) -> *const T    unsafe fn tls_write_ptr<T>(offset: Int, ptr: *const T)
unsafe fn tls_read_i32(offset: Int) -> Int32          unsafe fn tls_write_i32(offset: Int, v: Int32)
unsafe fn tls_read_usize(offset: Int) -> USize        unsafe fn tls_write_usize(offset: Int, v: USize)
```

### 系統呼叫（`runtime/syscall.vr`） {#syscalls-runtime-syscall-vr}

```verum
syscall0(num) -> Int
syscall1(num, a0) -> Int
syscall2(num, a0, a1) -> Int
syscall3(num, a0, a1, a2) -> Int
syscall4(num, a0..a3) -> Int
syscall5(num, a0..a4) -> Int
syscall6(num, a0..a5) -> Int
```

### 時間與系統資訊（`runtime/time.vr`） {#time-runtime-time-vr}

```verum
monotonic_nanos() -> UInt64
realtime_secs() -> Int64       realtime_nanos() -> UInt64
num_cpus() -> Int
sleep_ms(ms) / sleep_ns(ns)
```

`num_cpus()` 會在執行期查詢執行主機。AOT 降階為 Linux 與 macOS 提供實作；不支援的目標將會被拒絕。作業系統查詢失敗時會回報為錯誤，而非捏造一個處理器數量。

### 原始記憶體（`runtime/mem_raw.vr`） {#raw-memory-runtime-memraw-vr}

原始位址（`Int` 指標）記憶體操作 — 位於 `core/intrinsics/memory.vr` 型別化指標之下的位元組粒度層。位址為一般整數（可從 `cbgr_allocate` 或 FFI 取得）；所有位移量單位皆為位元組。

```verum
memcpy_addr(dst: Int, src: Int, n: Int) -> Int      // 不可重疊（@intrinsic("memcpy")）
memmove_addr(dst: Int, src: Int, n: Int) -> Int     // 重疊安全（@intrinsic("memmove")）
memset_addr(dst: Int, value: Int, n: Int) -> Int    // 填入 value % 256（@intrinsic("memset")）
memzero(dst: Int, n: Int) -> Int                    // memset_addr(dst, 0, n) 之包裝層
memcmp_addr(a: Int, b: Int, n: Int) -> Int          // 0 / <0 / >0（@intrinsic("memcmp")）

strlen(s: Int) -> Int                               // 計算至第一個 NUL
strcmp(a: Int, b: Int) -> Int

load_byte(addr: Int) -> Int      store_byte(addr: Int, value: Int) -> Int
load_i32(addr: Int) -> Int       store_i32(addr: Int, value: Int) -> Int
load_i64(addr: Int) -> Int       store_i64(addr: Int, value: Int) -> Int
```

`memcpy_addr`、`memmove_addr`、`memset_addr` 與 `memcmp_addr` 上的 `_addr` 後綴用於區分這些 `Int` 位址函式與 `core.intrinsics.memory` 中的型別化指標宣告 `memcpy`、`memmove`、`memset` 及 `memcmp`。

### 作業系統系統呼叫（`runtime/os.vr`） {#os-syscalls-runtime-os-vr}

集中式的核心邊界內建函式，支撐 `core.sys`、`core.io`、`core.net` 與 `core.base.panic`。宣告保留 `__*_raw` 命名慣例；Tier 0 透過 VBC 執行期處理常式分派，而 Tier 1 則發出依據目標三元組（target-triple）決定的 LLVM IR（Linux 上為 `syscall`/`svc #0`、macOS 上為 `libSystem`、Windows 上為 `kernel32`/`ntdll`）。

| 群組 | 函式 |
|---|---|
| **檔案 I/O** | `__file_open_raw(path, flags, mode)`、`__file_close_raw(fd)`、`__file_read_raw(fd, buf, len)`、`__file_write_raw(fd, buf, len)`、`__file_seek_raw(fd, offset, whence)`、`__file_size_raw(fd)`、`__file_delete_raw(path)`、`__mkdir_raw(path, mode)`、`__file_read_to_string_raw(path)`、`__file_write_string_raw(path, content)`、`__file_write_text_raw(fd, content)` |
| **TCP / UDP** | `__tcp_connect_raw`、`__tcp_listen_raw`、`__tcp_listen_v2_raw(host, port, backlog, flags)`（`TCP_LISTEN_FLAG_REUSEPORT = 1`）、`__tcp_local_port_raw`、`__tcp_accept_raw`、`__tcp_send_raw`、`__tcp_recv_raw`、`__tcp_close_raw`、`__udp_bind_raw`、`__udp_send_raw`、`__udp_recv_raw`、`__udp_close_raw` |
| **Reactor 逾時 I/O** | `__io_wait_readable_raw(fd, timeout_ms)`、`__io_wait_writable_raw(fd, timeout_ms)`、`__tcp_accept_timeout_raw`、`__tcp_send_timeout_raw`、`__tcp_recv_timeout_raw`、`__tcp_connect_timeout_raw`、`__udp_recv_timeout_raw`（狀態：`>0` 有進度、`0` 空／無資料、`-1` EOF、`-2` 逾時、`-3` reactor 錯誤、`-4` I/O 錯誤） |
| **時間與原始配置** | `__time_monotonic_nanos_raw`、`__time_sleep_nanos_raw`、`__time_now_ms_raw`、`__alloc_raw(size, align)`、`__alloc_zeroed_raw(size, align)`、`__dealloc_raw(ptr, size, align)` |
| **程序與環境** | `__process_spawn_raw(program, args, capture_stdout, capture_stderr)`、`__process_wait_raw(pid)`、`__fd_read_all_raw(fd)`、`__fd_close_raw(fd)`、`__ptr_read_i64(ptr, index)`、`__ptr_free(ptr)`、`__args_count_raw()`、`__arg_bytes_raw(index) -> &[Byte]`、`__environment_bytes_raw() -> List<Byte>` |
| **上下文、defer 與同步** | `__ctx_get_raw`、`__ctx_provide_raw`、`__ctx_end_raw`、`__defer_push_raw`、`__defer_pop_raw`、`__defer_run_to_raw`、`__defer_depth_raw`、`__mutex_{new,lock,unlock,trylock}_raw`、`__cond_{new,wait,timedwait,signal,broadcast}_raw`、`__gen_close_raw` |
| **Stderr 與結束程式** | `write_stderr(s: &Text)`（`@intrinsic("verum.io.write_stderr")`）、`exit_process(code: Int) -> !`（`@intrinsic("verum.process.exit")`） |

### I/O 引擎與 Socket（`runtime/io.vr`） {#i-o-engine-and-sockets-runtime-io-vr}

支撐 `core.io.engine` 的低階就緒多工器與 Socket 選項內建函式（Linux 上為 `epoll`、macOS 上為 `kqueue`、Windows 上為 IOCP + WinSock）：

```verum
// 就緒多工器
__io_engine_new_raw(capacity: Int) -> Int
__io_engine_destroy_raw(engine: Int) -> Int
__io_submit_raw(engine: Int, fd: Int, events: Int) -> Int
__io_poll_raw(engine: Int, max: Int, timeout_ns: Int) -> Int
__io_remove_raw(engine: Int, fd: Int) -> Int
__io_modify_raw(engine: Int, fd: Int, events: Int) -> Int
__io_is_ready_raw(engine: Int, fd: Int, events: Int) -> Int
__io_take_ready_raw(engine: Int, fd: Int, events: Int) -> Int

// Socket 選項
__socket_set_nonblocking_raw(fd: Int) -> Int
__socket_set_blocking_raw(fd: Int) -> Int
__socket_set_reuseaddr_raw(fd: Int) -> Int
__socket_set_nodelay_raw(fd: Int) -> Int
__socket_set_keepalive_raw(fd: Int) -> Int
__socket_get_error_raw(fd: Int) -> Int

// 由引擎中介的非同步 Socket I/O
__async_accept_raw(engine: Int, listen_fd: Int, timeout_ns: Int) -> Int
__async_read_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
__async_write_raw(engine: Int, fd: Int, buf: Int, len: Int, timeout_ns: Int) -> Int
```

### 內嵌指令碼（`runtime/scripting.vr`） {#embedded-scripting-runtime-scripting-vr}

位於符合人體工學的 [`core.script`](/zh-tw/docs/stdlib/script) API 底下的宿主至指令碼 VBC 直譯器繫結。應用程式碼應優先使用 `core.script`；僅在建置自訂宿主繫結時才使用這些內建函式。原始碼編譯需要已安裝的編譯器掛勾（於 CLI 與 REPL 中可用）；不具編譯器掛勾的精簡 AOT 執行檔會回報錯誤種類 `4`（`compiler-unavailable`）。

| 群組 | 型別 / 函式 |
|---|---|
| **不透明控制代碼** | `RawScriptEngine`（`(Int)`）、`RawScriptOutcome`（`(*const Byte)`）、`RawScriptSession`（`(*const Byte)`）、`RawScriptWorld`（`(*const Byte)`） |
| **引擎與沙盒** | `script_engine_new()`、`script_engine_new_sandboxed(memory_limit: USize, instruction_limit: UInt64, time_limit_ms: UInt64)`、`script_engine_free(engine)` |
| **求值與已連結工作階段** | `script_engine_eval(engine, source)`、`script_engine_call(engine, source, fn_name)`、`script_engine_call_args<T>(engine, source, fn_name, args)`、`script_engine_link2(engine, a, b)`、`script_engine_link(engine, sources)`、`script_session_call(session, fn_name)`、`script_session_free(session)`、`script_engine_stdout`、`script_engine_last_error`、`script_engine_last_error_kind`（`0` 無、`1` 編譯、`2` 執行期、`3` 找不到進入點、`4` 編譯器不可用、`5` 內部錯誤） |
| **結果檢視** | `script_outcome_is_ok`、`script_outcome_kind`（`0` Nil、`1` Bool、`2` Int、`3` Float、`4` Text、`5` List、`6` Map、`7` 不透明）、`script_outcome_as_{int,float,bool,text}`、`script_outcome_error`、`script_outcome_stdout`、`script_outcome_free` |
| **集合封送處理** | `script_outcome_list_{len,elem_kind,elem_int,elem_float,elem_bool,elem_text,elem_sub}`、`script_outcome_map_{len,key_kind,value_kind,key_*,value_*,key_sub,value_sub}` |
| **全域變數與回呼** | 宿主側：`script_engine_set_global_{int,text,bool,float,value}`、`script_engine_register(engine, name, f: fn(Int) -> Int)`。指令碼側：`script_global_{kind,int,text,bool,float,list,map}`、`script_host_call_int(name, arg)` |
| **共用世界** | `script_world_new()`、`script_world_eval(world, source)`、`script_world_free(world)`、`script_set_{int,text,bool,float,list,map}` |

### 同步原語（`runtime/sync.vr`） {#sync-runtime-sync-vr}

```verum
futex_wait(addr: *const UInt32, expected: UInt32, timeout_ns: UInt64) -> Int32
futex_wake(addr: *const UInt32, count: UInt32) -> Int32
futex_wake_one(addr: *const UInt32) -> Int32 / futex_wake_all(addr: *const UInt32) -> Int32

spinlock_try_lock(uaddr) -> Bool
spinlock_lock(uaddr)                        spinlock_unlock(uaddr)
spinlock_is_locked(uaddr) -> Bool

spin_hint()  spin_loop_hint()
memory_fence(order)  compiler_fence(order)

// 原始 WaitGroup 原語：
// __waitgroup_new_raw, __waitgroup_add_raw, __waitgroup_done_raw,
// __waitgroup_wait_raw, __waitgroup_try_wait_raw, __waitgroup_destroy_raw
```

### CBGR（`runtime/cbgr.vr`） {#cbgr-runtime-cbgr-vr}

```verum
// 驗證 — 不觸發陷阱（回傳判定結果；ChkRef 風格的陷阱屬於
// 解參考點的檢查，而非此 API）
cbgr_validate<T>(reference: &T) -> Bool
cbgr_current_epoch() -> UInt64
cbgr_advance_epoch()
unsafe fn cbgr_get_generation(ptr: *const Byte) -> UInt32

// 公開配置橋接 — 基於 32 位元組 AllocationHeader 模型的使用者指標 API
//（size@0、align@4、generation@8、epoch@12、flags@20）。
// 雙層共用相同配置：AOT 透過 verum_cbgr_* 執行期，直譯器透過位元完全一致的實作。
// 對齊支援至 32（2 的冪次）；0 表示失敗。
unsafe fn cbgr_allocate(size: Int, align: Int) -> Int
unsafe fn cbgr_deallocate(user_ptr: Int)            // 傳入 0 時為空操作
unsafe fn cbgr_realloc(user_ptr: Int, new_size: Int) -> Int  // 保留 min(old,new)

// 其他執行期生命週期與檢查原語：
// cbgr_validate_ref, cbgr_invalidate, cbgr_epoch_begin, cbgr_new_generation,
// cbgr_revoke, cbgr_register_root, cbgr_check, cbgr_check_fat,
// cbgr_check_write, cbgr_ref_count, cbgr_ref_release
```

### 文字處理（`runtime/text.vr`） {#text-runtime-text-vr}

```verum
mount core.intrinsics.runtime.text.{text_copy, text_byte_len};

fn snapshot(source: &Text) -> (Text, Int) {
    (text_copy(source), text_byte_len(source))
}
```

複本會擁有其 UTF-8 位元組並保留內嵌的 NUL 字元。長度以位元組計算。兩個操作皆接受借用文字，包含在執行期建立的值。

| 操作 | 結果 |
| --- | --- |
| `text_capacity(&Text)` | 可用儲存容量（位元組） |
| `text_as_bytes(&Text)`, `text_adopt_owned`, `text_release_storage` | 原始位元組檢視與擁有儲存空間的生命週期輔助函式 |
| `text_parse_int(&Text)`, `text_parse_float(&Text)` | `Maybe<Int>` 與 `Maybe<Float>` |
| `int_to_text(Int)`, `float_to_text(Float)` | 擁有的 `Text` |
| `utf8_decode_char(bytes, byte_idx)`, `utf8_decode_char_len(bytes, byte_idx)` | 針對位元組切片的 `Char` 與 `(Char, Int)` |
| `char_encode_utf8(ch, buf)` | 寫入可變位元組切片的 UTF-8 位元組數 |
| `char_is_alphabetic`, `char_is_numeric`, `char_is_alphanumeric`, `char_is_whitespace`, `char_is_control`, `char_is_uppercase`, `char_is_lowercase` | Unicode 字元分類述詞（`Char -> Bool`） |
| `char_to_uppercase`, `char_to_lowercase`, `char_escape_debug`, `char_general_category` | 大小寫映射、除錯跳脫與 Unicode 一般分類查詢 |
| `panic(&Text)`, `debug_assert(Bool, &Text)` | 文字訊息執行期 panic 與除錯斷言掛勾 |


### 執行層級（`runtime/tier.vr`） {#execution-tier-runtime-tier-vr}

```verum
is_interpreted() -> Bool        // 在 VBC 直譯器（Tier 0）中為 true；在 AOT 中為 false
get_tier() -> UInt8             // 0 = VBC 直譯器，3 = LLVM AOT
tier_promote(func_id: UInt32)   // 層級提升提示
```

`get_tier()` 回報 VBC／AOT 執行層級（`0` 代表 VBC 直譯器，`3` 代表 LLVM AOT）；Verum 會編譯至 VBC 直譯器或原生 AOT，沒有 JIT。CBGR（基於權能與世代的參考）安全層級（`ExecutionTier`）是定義於 `core.runtime.env` 中的獨立型別。

---

## 低階操作（Ring 1，`@llvm_only`） {#low-level}

`core.intrinsics.lowlevel` 位於 **Ring 1（`platform`）**而非 Ring 0，因為硬體偵測會與 `core.sys` 互動（例如 `lowlevel.aarch64` 會檢視 `core.sys.linux.auxv`）。位於 `x86_64`、`aarch64` 與 `kernel` 中的架構專屬內建函式為 `@llvm_only`，在 VBC 直譯器中不可用；`lowlevel.mmio` 中的 volatile 暫存器原語則於雙層皆受支援。

### `lowlevel/mod.vr` {#lowlevel-mod-vr}

```verum
type CpuCapabilities is {
    has_128bit_simd: Bool,  has_256bit_simd: Bool,  has_512bit_simd: Bool,
    has_fma: Bool,           has_aes: Bool,          has_sha: Bool,
    has_crc32: Bool,         has_popcnt: Bool,       has_lzcnt: Bool,
    has_atomic_16b: Bool,
};
```

| 項目 | 簽章 / 型別 | 說明 |
|---|---|---|
| `detect_capabilities` | `fn detect_capabilities() -> CpuCapabilities` | 可攜式目標 CPU 能力快照。 |
| `MAX_SIMD_WIDTH` | `const MAX_SIMD_WIDTH: Int` | 目標支援的最大 SIMD 暫存器位寬（位元）。 |
| `PREFERRED_SIMD_WIDTH` | `const PREFERRED_SIMD_WIDTH: Int` | 目標偏好的 SIMD 暫存器位寬（位元）。 |

### `lowlevel/mmio.vr` {#lowlevel-mmio-vr}

由裸機驅動程式（`core.sys.mmio`）與低階同步原語共用的 volatile 記憶體映射 I/O 暫存器存取與記憶體屏障。直譯器與原生 AOT 皆會發出符合暫存器位寬的 volatile 存取（指標必須指向存活且自然對齊的儲存空間）。

```verum
// Volatile 暫存器載入與儲存
@intrinsic("volatile_load")
public fn volatile_load<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store")
public fn volatile_store<T: Copy>(ptr: *volatile mut T, value: T);

@intrinsic("volatile_load_acquire")
public fn volatile_load_acquire<T: Copy>(ptr: *volatile T) -> T;

@intrinsic("volatile_store_release")
public fn volatile_store_release<T: Copy>(ptr: *volatile mut T, value: T);

// 記憶體屏障（BarrierKind 由 core.sys.mmio 重新匯出）
public type BarrierKind is
    | Compiler    // 僅防止編譯器重排
    | Acquire     // 載入屏障
    | Release     // 儲存屏障
    | AcqRel      // Acquire + release
    | SeqCst;     // 完整循序一致性

public fn barrier(kind: BarrierKind);

@intrinsic("dsb")
public fn dsb();   // 資料同步屏障

@intrinsic("isb")
public fn isb();   // 指令同步屏障
```

在受託管目標（直譯器與 AOT）上，`barrier(kind)` 目前為空操作包裝層，而 `volatile_load_acquire` / `volatile_store_release` 與原子內建函式則攜帶顯式的順序語意；核心與嵌入式建置會將 `volatile_*` 與 `dsb()` 及 `isb()` 搭配使用。


### `lowlevel/x86_64.vr`（僅限 x86_64） {#lowlevel-x8664-vr-x8664-only}

```verum
public type X86CpuFeatures is {
    has_sse3: Bool,    has_ssse3: Bool,   has_sse41: Bool,   has_sse42: Bool,
    has_avx: Bool,     has_avx2: Bool,    has_avx512f: Bool, has_avx512dq: Bool,
    has_avx512bw: Bool, has_avx512vl: Bool, has_fma: Bool,   has_bmi1: Bool,
    has_bmi2: Bool,    has_popcnt: Bool,  has_lzcnt: Bool,   has_aes: Bool,
    has_pclmulqdq: Bool, has_sha: Bool,   has_cx16: Bool,
};
public type CpuFeatures is X86CpuFeatures;
cpu_features() -> X86CpuFeatures
cpuid(leaf, subleaf) -> (UInt32, UInt32, UInt32, UInt32)

// SSE/SSE2
sqrtps(v: Vec4f) -> Vec4f       rcpps(v) -> Vec4f       rsqrtps(v) -> Vec4f
dpps<MASK: meta UInt8>(a, b) -> Vec4f

// AVX/AVX2
haddps_256(a, b)    phaddd(a, b)    permd(a, indices)
gatherd_ps_256(base, indices, mask, scale: UInt8)
fmadd_ps_256(a, b, c)    fmsub_ps_256(a, b, c)

// AVX-512
add_ps_512_mask(src: Vec16f, mask, a, b)
fmadd_ps_512_mask(a, b, c, mask, rounding: UInt32)
compress_ps_512(a, mask) / expand_ps_512(src: Vec16f, mask, a)
conflict_d_512(a)

// 位元操作
tzcnt / lzcnt / popcnt / bextr / pdep / pext

// 密碼學指令
aesenc / aesenclast / aesdec
pclmulqdq<IMM: meta UInt8>(a, b)
sha256msg1 / sha256rnds2

// 特權與核心控制
rdmsr(reg) / wrmsr(reg, val)
read_cr0 / read_cr2 / read_cr3 / write_cr3 / read_cr4 / write_cr4 / read_cr8 / write_cr8 / invlpg
lidt / sidt / lgdt / sgdt / ltr / x86_str / lldt / sldt
cli / sti / hlt / iretq / swapgs / syscall_fast / sysretq
wbinvd / clflush / clflushopt / clwb

// 計時 / 序列化
rdtsc / rdtscp / mfence / lfence / sfence / pause

// 連接埠 I/O
inb(port) / outb(port, val) / inw / outw / inl / outl
```

### `lowlevel/aarch64.vr`（僅限 aarch64） {#lowlevel-aarch64-vr-aarch64-only}

```verum
// 所有能力欄位皆帶有 `has_` 前綴，包含先前於此縮寫的欄位；
// `sve_width` 為唯一的 UInt32。
type Aarch64CpuFeatures is {
    has_neon: Bool,
    has_sve: Bool, has_sve2: Bool, sve_width: UInt32,
    has_dotprod: Bool, has_fp16: Bool, has_bf16: Bool, has_i8mm: Bool,
    has_sha256: Bool, has_sha512: Bool, has_aes: Bool, has_crc32: Bool,
    has_lse: Bool, has_rdm: Bool,
};
type CpuFeatures is Aarch64CpuFeatures;      // 可攜別名
cpu_features() -> Aarch64CpuFeatures

// NEON 浮點數
vfmaq_f32(a, b, c) / vfmsq_f32(a, b, c)
vsqrtq_f32(v)  vrecpeq_f32(v)  vrsqrteq_f32(v)   vrecpsq_f32(a, b)
vpaddq_f32(a, b)   vmaxvq_f32(v) / vminvq_f32(v) / vaddvq_f32(v)

// NEON 整數
vpaddq_s16 / vmlal_s16 / vabdq_s8 / vqtbl1q_u8 / vrev32q_u8 / vrev64q_u8

// 點積（Dot-product）（累加：acc + dot(a, b)）
vdotq_s32(acc, a, b) / vdotq_u32(acc, a, b)

// 密碼學指令
vaeseq_u8 / vaesmcq_u8 / vaesdq_u8
vsha256hq_u32 / vsha256h2q_u32 / vsha256su0q_u32
vmull_p64

// LSE 原子操作
ldadd_i64 / swp_i64 / cas_i64

// 系統暫存器與例外處理
read_id_aa64isar0_el1 / isar1 / pfr0
read_cntvct_el0 / cntfrq_el0
read_tpidr_el0 / write_tpidr_el0
read/write_{ttbr0,ttbr1,sctlr,tcr,mair,vbar}_el1 / read_{esr,far}_el1
eret / hvc / smc

// 記憶體屏障
dmb_sy / dmb_ish / dmb_ishst / dmb_ishld
dsb_sy / isb

// 快取與 TLB
dc_cvac / dc_civac / dc_ivac / dc_cvau / ic_ivau / ic_iallu
tlbi_vmalle1 / tlbi_vaae1 / tlbi_vmalle1is

// 處理器提示
yield_cpu / wfi / wfe / sev
```

### `lowlevel/kernel.vr` {#lowlevel-kernel-vr}

```verum
// 啟動進入點
linux_x86_64_start()                 linux_aarch64_start()
baremetal_x86_64_start()             baremetal_aarch64_start()

// 中斷序言 / 結語與中斷控制
x86_64_interrupt_prologue() / epilogue / error_prologue
aarch64_exception_prologue() / epilogue
disable_interrupts() / restore_interrupts(flags) / enable_interrupts()
interrupts_enabled() -> Bool / save_and_disable_interrupts() -> UInt64
```

---

## 交叉參考 {#cross-references}

- **[simd](/zh-tw/docs/stdlib/simd)** — 封裝 SIMD 內建函式的高階介面。
- **[math](/zh-tw/docs/stdlib/math)** — 建構於這些內建函式之上的 libm、張量與 GPU 層。
- **[mem](/zh-tw/docs/stdlib/mem)** — CBGR（基於權能與世代的參考）使用原子與記憶體內建函式。
- **[sys](/zh-tw/docs/stdlib/sys)** — 系統呼叫內建函式驅動平台操作。
- **[語言參考 → 屬性](/zh-tw/docs/language/attributes)** — `@llvm_only`、`@intrinsic`、`@target_feature`。
