---
sidebar_position: 6
title: 程式碼生成
description: "Verum 文件：程式碼生成。"
locale: "zh-tw"
canonicalId: "architecture/codegen"
canonicalSha256: "2749d85b20fe941c"
slug: "/zh-tw/docs/architecture/codegen"
---

# 程式碼生成 {#code-generation}

`verum_codegen` 透過兩個 AOT 後端將 VBC（Verum 位元組碼）轉譯為原生機器碼：**LLVM** 用於 CPU 提前編譯（Tier 1），而 **MLIR** 則用於 GPU 路徑（`@device(gpu)` 函式與張量核心）。Verum 的兩個**正式環境執行分層**為 Tier 0 VBC 直譯器與 Tier 1 AOT 編譯的原生二進位檔。實驗性的 JIT 模式（透過 LLVM `ExecutionEngine` 執行的 `CompilationMode::Jit` 以及透過 MLIR `ExecutionEngine` 執行的 `CompilationMode::MlirJit`）僅供互動式開發與熱重載使用，不用於發行正式環境可執行檔。

## 快速開始 {#quick-start}

執行一個純數值迴圈，該迴圈會從 VBC 透過 Tier 0 直譯器與 Tier 1 LLVM 後端以完全相同的方式降階：

```verum
/// Pure numeric kernel lowered identically from VBC to Tier 0 interpreter and Tier 1 LLVM IR.
fn horner(coeffs: &List<Int>, x: Int) -> Int {
    let mut acc = 0;
    for c in coeffs {
        acc = acc * x + *c;
    }
    acc
}

fn main() {
    // 2*x^2 + 3*x + 5 at x = 4 => 32 + 12 + 5 = 49
    let coeffs = [2, 3, 5];
    let y = horner(&coeffs, 4);
    assert_eq(y, 49);
    print(f"codegen horner(4) = {y}");
}
```

## LLVM 後端 {#llvm-backend}

位於 `verum_codegen::llvm`。依職責劃分模組：指令降階（`instruction.rs` 與 `instruction/`）、VBC 轉譯（`vbc_lowering.rs`）、由生成階段擁有的內建函式繫結（`native_intrinsic.rs`）、執行期 IR 輔助函式（`runtime.rs`）、FFI 跳板函式（`ffi.rs`）、張量 / SIMD 內建函式映射（`tensor_ir.rs`、`simd.rs`）、平台專屬 IR（`platform_ir.rs`）、系統呼叫登錄表（`syscall_registry.rs`）以及目標三元組閘控（`target_triple.rs`）。

### VBC → LLVM IR {#vbc-llvm-ir}

`vbc_lowering.rs` 會走訪 VBC 函式並發出 LLVM IR：

- **數值**成為 SSA 暫存器。
- **控制流**映射至 LLVM 基本區塊與 `br` / `br-cond`。
- **函式呼叫**映射至 `call` / `invoke`（後者用於具例外傳播的上下文）。
- **CBGR 檢查**降階為針對 `[ptr - 24]` 之 `header.generation` 的載入-比較-分支序列，隨後由 LLVM 的最佳化 pass 進行最佳化。
- **立方（Cubical）操作碼**降階為恆等操作 / 空操作（證明擦除，proof erasure）。

### VBC 內建函式降階與 LLVM `.ll` 模組 {#vbc-intrinsic-lowering-and-llvm-ll-modules}

Verum 在所有執行分層中強制執行嚴格的原始碼邊界：**不得有任何專案撰寫的 C/C++ 墊片（shim）或編譯後的 C 仲介層**來實作 Verum 語言或標準程式庫原語。

- VBC 內建函式登錄表（`crates/verum_vbc/src/intrinsics/`）擁有每個原語的規範識別身份。
- Tier 0 直譯器透過其 VBC 分派處理常式直接執行每個原語。
- Tier 1 LLVM 後端將每個 VBC 操作直接降階為目標指令、以程式方式建構的 LLVM IR，或內嵌的 LLVM IR（`.ll`）內建函式模組。
- `crates/verum_codegen/src/llvm/native_intrinsic.rs`（`NativeIntrinsicImplementations`）將每個規範內建函式識別身份繫結至其發出的原生主體，同時強制要求精確的 LLVM 函式 ABI 匹配與單一擁有者唯一性。

受益於手寫 IR 的複雜底層執行期常式，作為內嵌 LLVM IR 模組存放於 `crates/verum_codegen/src/llvm/` 下，並直接連結至降階模組中：

| LLVM `.ll` 模組 | 用途 | 載入器模組 |
|-------------------|---------|---------------|
| `context_slots.ll` | VBC 執行期上下文槽查詢與框架繫結 | `platform_ir.rs` |
| `float_math.ll` | 浮點數數學內建函式 | `instruction/float_math.rs` |
| `x25519.ll` | X25519 橢圓曲線純量算術 | `instruction/x25519.rs` |
| `linux_signal.ll` | Linux 核心訊號監看處理常式膠水層（直接系統呼叫、原子計數器） | `linux_signal.rs` |
| `static_initialization.ll` | 模組靜態變數的單次初始化協調 | `static_initialization.rs` |
| `recording_guards.ll` | 自動微分梯度記錄守衛 | `recording_guards.rs` |
| `dense_hessian.ll` | 稠密 Hessian 自動微分輔助函式 | `dense_hessian.rs` |
| `reverse_tape.ll` | 純量反向模式自動微分帶記錄與 VJP 重播 | `dense_hessian.rs` |

完整的內建函式分派權威性、回傳參考載體規則與 FFI 位元組緩衝區契約，請參閱**[內建函式與 ABI 契約](/zh-tw/docs/architecture/intrinsic-and-abi-contracts)**。

### 目標三元組閘控（交叉編譯契約） {#target-triple-gating-cross-compilation-contract}

LLVM IR 發出階段中的每項跨平台決策——系統呼叫編號、`sockaddr` 配置、errno 函式名稱、socket 選項常數、原生 futex 降階以及堆積指標合理性下限——皆讀取 `module.get_triple()`（即**目標**三元組），**絕不使用**編譯主機的 `#[cfg(target_os = "...")]` 指示詞。主機 `cfg` 閘控在 `verum_codegen` 本身編譯時即已繫結，會靜默地錯誤編譯交叉建置（例如將 Darwin `libSystem` 呼叫發出至 Linux 二進位檔，或將 Linux `syscall` 指令發出至 macOS 二進位檔）。

規範的檢查 API 位於 `crates/verum_codegen/src/llvm/target_triple.rs`：

- **LLVM 模組謂詞**（讀取 `module.get_triple()`）：
  `target_is_linux`、`target_is_darwin`、`target_is_windows`、`target_is_freebsd`、`target_is_bsd`、`target_is_aarch64`、`target_is_x86_64`、`target_supports_native_futex` 與 `heap_floor`。
- **原始三元組字串謂詞**（用於模組前連結器與驅動器設定）：
  `triple_str_is_linux`、`triple_str_is_darwin`、`triple_str_is_windows`、`triple_str_is_freebsd`、`triple_str_is_bsd` 與 `triple_str_os_family`。

### 陣列呼叫結果的儲存方式 {#storage-of-array-call-results}

固定大小的結果型別 `[T; N]` 指定了其元素型別與長度。回傳值可以使用串列儲存或緊密數值儲存（packed numeric storage），取決於所選的產生者。推導型別與明確標註型別的呼叫繫結皆保留此區別：僅憑簽章本身不會選擇緊密載入或將結果複製到連續緩衝區中。

原生降階會檢查為該呼叫所選定的最終可執行主體。它能追蹤受支援的直線型配置與數值移動至回傳暫存器，即使兩個函式具有完全相同的陣列簽章，也能區分串列與緊密結果。索引、索引賦值與長度皆使用相同的儲存證據。宣告上的原始碼主體旗標僅能確定主體存在，並不能決定其實體結果配置。

此分析採保守策略。未知的產生者、轉傳自另一呼叫的結果、混合回傳路徑，以及對所選主體的模稜兩可所有權，皆無法提供儲存證明。若函式在具有泛型元素或長度存取以及不受支援的控制流（包含分支與迴圈）時出現緊密或未知的陣列結果，會導致原生編譯失敗。將固定陣列參數（包含其參考）與泛型元素或長度存取結合的函式，在確定其引數儲存方式之前亦會被拒絕。這些拒絕情況會回報 `Unproven native array storage`；絕不能以成功的零結果存根（zero-result stub）取代。

其實作位於 `crates/verum_vbc/src/codegen/statements.rs` 與 `crates/verum_codegen/src/llvm/array_storage.rs::selected_source_returns`。原始碼與已解碼位元組碼控制組涵蓋串列與緊密產生者下推導與明確的 `Byte`、`UInt32` 與 `Float` 結果繫結，包含索引、就地變更與長度。一般直譯器檢查亦涵蓋[位元組序轉換](/zh-tw/docs/stdlib/intrinsics#byte-conversion-limitations)與[已知答案的 SHA-256 輸入](/zh-tw/docs/stdlib/hash#core-hash-crypto-the-collision-resistant-digests)。這些結果並不代表建立了一般的呼叫邊界轉換或已部署的 AOT 可執行檔。將緊密陣列作為可成長串列回傳，仍屬於具備[自身限制的獨立轉換](/zh-tw/docs/language/types#returning-an-array-as-a-list)。

### 執行期支援 {#runtime-support}

`runtime.rs` 生成以下內容：
- CBGR 輔助函式（快速路徑以開放編碼內聯；慢速路徑作為 IR 輔助函式發出自同一模組）。
- `Heap.new(value)` 使用堆積配置器。其 OS 配置輔助函式為 `verum_os_alloc` 與 `verum_os_free`，兩者皆由 `platform_ir.rs` 針對 Unix 上的 `mmap` / `munmap` 以及 Windows 上的 `VirtualAlloc` / `VirtualFree` 發出。這些輔助函式實作了配置器的 OS 邊界；它們並不代表建立完整可執行檔的相依性集合——請參閱**[無 libc 架構](/zh-tw/docs/architecture/no-libc-architecture)**。
- 上下文堆疊原語（推入、彈出、查詢）。
- panic 與展開（unwind）機制。

### FFI 跳板函式 {#ffi-trampolines}

`ffi.rs` 為 `extern "C"` 函式發出跳板函式：
- 引數封送處理（Verum 型別 ↔ C 型別）。
- 回傳值處理。
- 例外轉換（C errno / 回傳碼 → Verum `Result`）。
- 對傳出指標進行 CBGR 守衛（包裝為 `&unsafe T`）。

### 張量與 SIMD {#tensor-and-simd}

`tensor_ir.rs` 與 `simd.rs` 將張量與 SIMD 操作碼映射至 LLVM IR 與平台內建函式——在 x86_64 上為 SSE / AVX / AVX-512，在 aarch64 上為 NEON，在其他目標上則為純量後備實作。具有融合目標形式的張量操作（flash attention、layer norm、RMS norm 等）會一路以單一 VBC 操作維持到底，以便直接發出目標內建函式，而不必從基本迴圈重新建構。

### GPU (Metal) {#gpu-metal}

`metal_ir.rs` 為 `@kernel` 函式發出 Metal 著色語言 IR。

### 內聯組合語言 {#inline-assembly}

`asm.rs` 將 Verum 的 `@asm(...)` 屬性與內聯組合語言呼叫直接降階為供核心與驅動程式使用的 LLVM 內聯組合語言，並將目標專屬的指令樣板與 `@cfg(target_arch = ...)` 及 `@llvm_only(...)` 搭配使用：

```verum
@inline(always)
@llvm_only(reason = "inline assembly")
@asm("mov {0}, cr0")
public unsafe fn read_cr0() -> UInt64;

fn spin_hint() {
    unsafe {
        @cfg(target_arch = "x86_64")  { @asm("pause"); }
        @cfg(target_arch = "aarch64") { @asm("yield"); }
    }
}
```

記憶體映射 I/O 的位元欄位配置由 `bitfield.rs` 處理，並搭配 `mmio.rs` 與 `interrupt.rs`。

## MLIR 後端 {#mlir-backend}

位於 `verum_codegen::mlir`。負責處理 GPU 路徑（`@device(gpu)` 函式與張量核心）。LLVM 後端負責 CPU AOT；MLIR 則主導 GPU 目標家族。

在正式環境的 AOT 建置（`verum build`）中，MLIR 嚴格採用提前編譯——GPU 核心會編譯為其目標 IR（PTX、HSACO、SPIR-V 或 Metal AIR），並內嵌至最終的可執行檔中。執行期依 ID 查找核心並啟動之，無需呼叫 MLIR。

### 方言堆疊 {#dialect-stack}

VBC 會沿著固定階梯的方言逐步降階：

```mermaid
flowchart TD
    VBC[["VBC TensorExtended / GPU 操作碼"]]
    VT["verum.tensor<br/><i>自訂 · 保留 Verum 語意</i>"]
    LINALG["linalg<br/><i>matmul · conv · reduce · ...</i>"]
    GPU[gpu]
    VEC[vector]
    SCF[scf]
    ARITH["arith / memref"]
    NVVM["nvvm<br/><i>PTX</i>"]
    ROCDL["rocdl<br/><i>HSACO</i>"]
    SPIRV["spirv<br/><i>SPIR-V</i>"]
    AIR["air<br/><i>Metal</i>"]

    VBC --> VT --> LINALG
    LINALG --> GPU
    LINALG --> VEC
    LINALG --> SCF
    LINALG --> ARITH
    GPU --> NVVM
    VEC --> ROCDL
    SCF --> SPIRV
    ARITH --> AIR
```

`passes/` 中的 pass 驅動每個降階步驟。標準方言（`arith`、`cf`、`math`、`memref`）負責基礎管線連接；`verum.tensor` 則將高階形狀資訊保留足夠長的時間，讓融合（fusion）pass 得以先執行，之後再降階至 `linalg`。

### VBC → 方言映射（節選） {#vbc-dialect-mapping-selected}

所有張量操作皆流經主操作碼 `TensorExtended`（`0xFC`），並依定義於 `crates/verum_vbc/src/instruction.rs` 的第二位元組 `TensorSubOpcode` 進行分派。`TensorExtSubOpcode` 中的溢位操作則在長度前綴封套（`[0xFC, 0xFF, varint(1 + payload_len), ext_sub_op, payload...]`，下方以操作碼前綴 `0xFC 0xFF <ext_sub_op>` 表示）中使用保留的跳脫位元組 `TENSOR_EXT_ESCAPE_SUB_OP = 0xFF`：

| VBC 子操作碼（`TensorExtended`，`0xFC`） | 編碼 | `verum.tensor` / MLIR 操作 | 目標降階 |
|-----------------------------------------|------|----------------------------|---------|
| `TensorSubOpcode::MatmulFromArgs` | `0xFC 0x15` | `linalg.matmul` | `nvvm.mma` / `gpu.wmma` |
| `TensorSubOpcode::Conv` | `0xFC 0xF5` | `linalg.conv_2d_nhwc` | 隱式 GEMM |
| `TensorSubOpcode::BatchMatmul` | `0xFC 0xF6` | `linalg.batch_matmul` | 批次 MMA / WMMA |
| `TensorSubOpcode::Einsum` | `0xFC 0xF7` | `linalg.generic` | 目標專屬縮並 |
| `TensorSubOpcode::Softmax` | `0xFC 0xFD` | `scf.for` + `arith` | 線上 softmax |
| `TensorSubOpcode::LayerNorm` | `0xFC 0xFE` | 自訂 | 融合核心 |
| `TensorSubOpcode::BatchNorm` | `0xFC 0xB9` | 自訂 | 融合核心 |
| `TensorExtSubOpcode::RmsNorm` | `0xFC 0xFF 0x00` | 自訂 | 融合核心 |
| `TensorExtSubOpcode::FlashAttention` | `0xFC 0xFF 0x01` | `verum.tensor.flash_attention` | 供應商內建函式 |

Flash attention（`TensorExtSubOpcode::FlashAttention`，`0xFC 0xFF 0x01`）會一路以單一 `verum.tensor.flash_attention` 操作維持到底——降階過程會直接發出供應商內建函式，而非從 `linalg` 重建該模式。

### GPU 目標 {#gpu-targets}

四個後端共用這條 MLIR 管線。規範的映射是 `crates/verum_codegen/src/mlir/vbc_lowering.rs` 中的 `GpuTarget` 列舉——下方每一列皆為該列舉的 `target_triple()` / `dialect()` / `memory_space()` 存取子的直接投影：

| 目標 | MLIR 目標三元組 | 主要方言 | memref 記憶體空間 |
|-----|---------------|---------|:-----------------:|
| CUDA (NVIDIA) | `nvptx64-nvidia-cuda` | `nvvm` | 1（裝置全域） |
| ROCm (AMD) | `amdgpu-amd-amdhsa` | `rocdl` | 1（裝置全域） |
| Vulkan | `spirv64-unknown-vulkan` | `spirv` | 0（主機共享） |
| Metal (Apple) | `air64-apple-macos` | `metal` | 0（主機共享） |

`GpuTarget` 介面上有兩種自然劃分：

* **裝置全域記憶體**（`memory_space == 1`）：CUDA + ROCm。這些目標帶有獨立的裝置位址空間；memref 屬性會將配置固定至裝置全域記憶體中。
* **主機共享記憶體**（`memory_space == 0`）：Vulkan + Metal。位址空間 0 為預設值；主機共享模型讓 CPU 與 GPU 能存取同一塊配置，而無需明確複製。在此軸線上的錯誤分類會靜默地錯誤編譯 memref 屬性——這點已由 `crates/verum_codegen/src/mlir/vbc_lowering.rs` 中的 `meta_pin_gpu_target_round_trip_unique_and_classification` 測試固定。

Matmul 圖塊（tile）大小是在 MLIR GPU 降階期間根據偵測到的裝置能力挑選，而非針對每個目標靜態宣告——具體數值會隨 CUDA SM 版本、ROCm CDNA 變體、Vulkan 驅動程式與 Metal GPU 家族而異，無法列舉為單一的每目標一列對應表。

### AOT 編譯 {#aot-compilation}

`aot/` 會執行完整的 pass 管線，並發出一個目的檔，與 LLVM 產生的主機程式碼一同連結。Verum 正式環境二進位檔中的每個 GPU 核心皆是以這種方式於 `verum build` 期間產生，絕非在執行期產生。輸出為目標專屬的二進位檔（PTX、HSACO、SPIR-V 或 Metal AIR），內嵌於可執行檔中，並於首次啟動核心時由執行期載入。

### 快取 {#caching}

已編譯的核心二進位檔會以 `(vbc_fingerprint, target, opt_level)` 作為鍵值進行快取，因此增量重建只會觸及 VBC 實際變更過的核心。首次建置的核心編譯成本僅需在每次編輯時支付一次，而非在每次執行程式時支付。

### 為何 JIT 不是正式環境執行分層 {#why-jit-is-not-a-production-execution-tier}

Verum 的兩個**正式環境**執行分層為 Tier 0 VBC 直譯器與 Tier 1 AOT 編譯的原生二進位檔。編譯器中存在實驗性的 JIT 模式——使用 LLVM `ExecutionEngine` 的 `CompilationMode::Jit`（`verum_compiler::pipeline::llvm_lowering::execute_llvm_jit`）以及使用 MLIR `ExecutionEngine` 的 `CompilationMode::MlirJit`（`crates/verum_codegen/src/mlir/jit/`）——旨在用於互動式熱重載與增量開發，*而非*用於發行正式環境程式碼。

不將 JIT 列入正式環境分層的考量如下：

* Tier 0 直譯器已能在數毫秒內啟動，並處理完整的 VBC 指令集（包含立方、HoTT 與自動微分操作碼）。
* Tier 1 AOT 路徑可產生具備完整 LLVM 最佳化且零暖機延遲的原生程式碼。
* 將 JIT 提升為第三個正式環境分層將會擴大後端驗證矩陣（直譯器 × JIT × AOT，各自擁有其 CBGR 分層降階），卻未服務現有兩個分層尚未涵蓋的正式環境工作負載。

實驗性的 JIT 進入點僅在明確選擇 `CompilationMode::Jit` 或 `CompilationMode::MlirJit` 時才可觸及；規範的 `verum run` 與 `verum build` 流程分別路由至 Tier 0 直譯器與 Tier 1 AOT 後端。

### GPU 二進位檔 {#gpu-binaries}

`crates/verum_codegen/src/mlir/gpu_binary.rs` 針對 GPU 降階管線所發出的 `gpu.binary` 與 `#gpu.object` 屬性，提供 MLIR 檢視與驗證公用程式（`GpuBinary`、`gpu_binaries`、`outlined_modules`、`verify_emission`），在原生連結之前檢查抽離（outlined）的裝置模組。

## 自動微分降階 {#autodiff-lowering}

自動微分具有獨立的編譯器與直譯器路徑。編譯器的 [`@differentiable` 階段](/zh-tw/docs/architecture/compilation-pipeline#phase-4a-autodiff-compilation)從原始碼 AST 建構導數宣告。純量直譯器記錄實作於 [`autodiff_record.rs`](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/autodiff_record.rs)，其中執行的算術運算會將操作貢獻至梯度帶（gradient tape）。

選定的數值原始碼方法使用一般直譯器呼叫，為[受支援的純量接收者與引數路徑](/zh-tw/docs/stdlib/math#scalar-gradients-in-the-interpreter)保留梯度連結。這與 MLIR GPU 降階彼此獨立。CPU AOT、張量梯度與 GPU 核心微分需要各自的驗證；純量直譯器控制組並不代表建立了融合或原生梯度支援。

## 連結 {#linking}

`link.rs` 驅動樹內（in-tree）的 LLD 包裝層（`verum_llvm_sys::lld`），並為各個平台定義**無 libc**（no-libc）連結組態。產生的 AOT 執行期所需邊界如下：

- **Linux**：`lld`（ELF 風格）。無 libc、無 libm、無 libpthread——執行期操作必須使用直接系統呼叫。
- **macOS**：`lld`（Mach-O 風格），僅連結 `libSystem.B.dylib`（Apple 所支援的系統邊界）。
- **Windows**：`lld-link`，僅連結 `ntdll.dll` + `kernel32.dll`——無 MSVC CRT、無 UCRT。
- **FreeBSD**：`lld`（ELF 風格），搭配直接系統呼叫。
- **交叉編譯**：每項跨平台程式碼生成決策皆透過 `target_triple.rs` 讀取**目標**三元組，絕不讀取主機的 `#[cfg(target_os)]`——請參閱[無 libc 架構](/zh-tw/docs/architecture/no-libc-architecture)以了解這能保證什麼以及仍有待解決的項目。`verum` **不會**隨附 sysroot 或交叉連結器；最終連結需要另行安裝目標平台自身的工具鏈。

編譯器驅動器後備路徑預設尚未啟用完整的無 libc 組態。部分產生的執行期操作仍保留了 libc 呼叫。請稽核最終的 AOT 可執行檔；`NoLibcConfig` 的存在並非每個連結皆符合規範的證明。主機 CLI/直譯器在其各自獨立的乾淨目標相容性要求下可使用 libc。

LTO 選項：
- `thin`（預設）：快速，具備良好的內聯效果。
- `full`：較慢，提供最大程度的跨模組最佳化。

完整的規則集與各平台連結稽核程序（`readelf` / `otool` / `dumpbin`），請參閱**[無 libc 架構](/zh-tw/docs/architecture/no-libc-architecture)**。

## 除錯資訊 {#debug-information}

- Linux / macOS 上為 **DWARF**。
- Windows 上為 **PDB**。
- 原始碼層級除錯：變數、型別、運算式。
- **CBGR 標頭感知**：除錯器可美觀列印（pretty-print）世代與紀元。

## 產出物配置 {#artefact-layout}

```
target/
├── debug/
│   └── <name>         （編譯後的原生可執行檔）
├── release/
│   └── <name>         （最佳化後的原生可執行檔）
└── cog-vbca/
    └── <name>.vbca    （來自 `verum cog precompile` 的預編譯 cog 封存檔）
```

文字格式 VBC 反組譯（`<input>.vbc.txt`）須透過
`verum build --emit-vbc` 主動啟用，而非在每次建置時無條件發出。
預編譯的 cog 封存檔（`.vbca`）會將 VBC 位元組碼與中繼資料打包，
以供跨模組重複使用。

## 另請參閱 {#see-also}

- **[內建函式與 ABI 契約](/zh-tw/docs/architecture/intrinsic-and-abi-contracts)** — VBC 內建函式分派權威性、零 C 墊片降階與 ABI 契約。
- **[VBC 位元組碼](/zh-tw/docs/architecture/vbc-bytecode)** — 程式碼生成的輸入。
- **[執行期分層](/zh-tw/docs/architecture/runtime-tiers)** — 各後端何時執行。
- **[無 libc 架構](/zh-tw/docs/architecture/no-libc-architecture)** — AOT 作業系統邊界與連結稽核。
- **[語言 → FFI](/zh-tw/docs/language/ffi)** — 面向使用者的 FFI 邊界。
