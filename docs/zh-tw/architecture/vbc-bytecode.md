---
sidebar_position: 3
title: VBC 位元組碼
description: "Verum 文件：VBC 位元組碼。"
locale: "zh-tw"
canonicalId: "architecture/vbc-bytecode"
canonicalSha256: "35dc723d304792f8"
slug: "/zh-tw/docs/architecture/vbc-bytecode"
---

# VBC — Verum 位元組碼 {#vbc-verum-bytecode}

VBC（Verum 位元組碼）是 Verum 的統一中介表示。
每個程式都會降階為 VBC；從這裡開始，
直譯器可直接執行它（Tier 0），或由 AOT 後端將其降階為
LLVM IR（Tier 1）。相同的模組格式也承載經由 MLIR
降階至 PTX / HSACO / SPIR-V / Metal 的 GPU 核心。

## 快速開始 {#quick-start}

透過 Tier 0（`verum run --interp`）執行一個精簡的迴圈與分支核心，或使用 `verum build --emit-vbc` 檢視其降階後的暫存器位元組碼：

```verum
/// Small loop and branch sequence ideal for inspecting with `verum build --emit-vbc` or `verum run --interp`.
fn collatz_steps(mut n: Int) -> Int {
    let mut steps = 0;
    while n > 1 {
        if n % 2 == 0 {
            n = n / 2;
        } else {
            n = 3 * n + 1;
        }
        steps = steps + 1;
    }
    steps
}

fn main() {
    let steps = collatz_steps(6);
    assert_eq(steps, 8);
    print(f"vbc collatz_steps(6) = {steps}");
}
```

## 設計目標 {#design-goals}

1. **單一 IR** — VBC 同時作為位元組碼與降階目標；
   主管線中沒有獨立的 MIR。
2. **具型別資訊** — 每個值與暫存器皆帶有可供驗證器檢查的
   型別。
3. **CBGR（基於權能與世代的參考）感知** — 世代／紀元／權能
   檢查皆為明確的操作碼（`Ref`、`Deref`、`ChkRef`、
   `RefChecked`、`RefUnsafe`、`DropRef`），
   因此層級決策會一路保留至後端。
4. **立方型別感知（Cubical-aware）** — 路徑型別與傳輸具有
   專屬操作碼，程式碼生成會在發行建置中將其抹除為恆等操作。
5. **可攜性** — 可序列化以利分發（編譯後的 `.vbca` 封存檔
   承載 VBC + 中繼資料 + 選用的證明憑證）。

## 實務上檢視 VBC {#inspecting-vbc}

| 目標 | 命令 | 備註 |
|---|---|---|
| 直接於 Tier 0 VBC 直譯器執行 | `verum run --interp src/main.vr` | 略過 LLVM 程式碼生成，達成亞秒級編輯與執行循環 |
| 檢查編譯器的 VBC 格式版本與封存檔相容性 | `verum vbc-version <ARCHIVE>` | 印出 `.vbca` 封存檔的 VBC 結構描述／格式版本 |
| 量測各編譯階段耗時（包含 VBC 降階） | `verum build --timings` | 細分剖析、型別檢查、VBC 降階與 LLVM 程式碼生成時間 |
| 檢視 CBGR 參考層級提升決策 | `verum analyze --escape` | 顯示哪些 `&T` 參考從 `Ref` 提升至 `RefChecked` |

## 操作碼對映表 {#opcode-map}

VBC 宣告了 **249 個主要操作碼**與分布在 **20 個擴充表**中的 **973 個子操作碼**（`crates/verum_vbc/src/instruction.rs`）。
這些數字包含保留項目。

主要操作碼表中的位元組 `0x82` 已保留。不能只靠快取槽位來決定要呼叫的函式。

| 範圍           | 家族                          | 代表性操作碼 |
|----------------|-------------------------------|--------------|
| 0x00 – 0x0F    | 載入／移動／轉換              | `Mov`, `LoadK`, `LoadI`, `LoadF`, `LoadTrue`, `LoadSmallI`, `Nop`, `CvtIF`, `CvtFI`, `CvtIC` |
| 0x10 – 0x1F    | 整數算術與擴充                | `AddI`, `SubI`, `MulI`, `DivI`, `ModI`, `NegI`, `AbsI`, `PowI`, `Inc`, `Dec`, `CvtToI`, `UDivI`, `UModI`, `Extended` (0x1F) |
| 0x20 – 0x2F    | 浮點數算術與擴充              | `AddF`, `SubF`, `MulF`, `DivF`, `NegF`, `PowF`, `MathExtended` (0x29), `SimdExtended` (0x2A), `CharExtended` (0x2B) |
| 0x30 – 0x3F    | 位元運算 + 泛型算術           | `Band`, `Bor`, `Bxor`, `Bnot`, `Shl`, `Shr`, `Ushr`, `AddG`, `SubG`, `MulG`, `DivG` |
| 0x40 – 0x4F    | 比較                          | `EqI`/`NeI`/`LtI`/`LeI`/`GtI`/`GeI`, `EqF`/`NeF`/`LtF`/`LeF`/`GtF`/`GeF`, `EqG`, `CmpG`, `EqRef`, `CmpExtended` (0x4F) |
| 0x50 – 0x5F    | 控制流                        | `Jmp`, `JmpIf`, `JmpNot`, `JmpEq`/`Ne`/`Lt`/`Le`/`Gt`/`Ge`, `Ret`, `RetV`, `Call`, `TailCall`, `CallM`, `CallClosure`, `CallR` |
| 0x60 – 0x6F    | 物件／集合                    | `New`, `NewG`, `GetF`, `SetF`, `GetE`, `SetE`, `Len`, `NewArray`, `NewList`, `ListPush`, `ListPop`, `NewMap`, `MapGet`, `MapSet`, `MapContains`, `Clone` |
| **0x70 – 0x77**| **CBGR 參考**                 | **`Ref`, `RefMut`, `Deref`, `DerefMut`, `ChkRef`, `RefChecked`, `RefUnsafe`, `DropRef`** |
| 0x78 – 0x7F    | CBGR／文字／具型別參考        | `CbgrExtended` (0x78), `TextExtended` (0x79), `RefLocal` (0x7A), `RefObj` (0x7B), `RefCheckedMut` (0x7C), `RefUnsafeMut` (0x7D) |
| 0x80 – 0x8F    | 泛型分派                      | `CallG`, `CallV`, `MakeVariant`, `SetVariantData`, `GetVariantData`, `GetTag`, `NewClosure`, `GetVariantDataRef`, `TypeOf`, `MakePi`, `MakeSigma`, `MakeWitness` |
| 0x90 – 0x9F    | 模式比對與邏輯                | `IsVar`, `AsVar`, `Unpack`, `Pack`, `Switch`, `MatchGuard`, `And`, `Or`, `Xor`, `Not`, `IsType` |
| 0xA0 – 0xAF    | 非同步／結構化並行            | `Spawn`, `Await`, `Yield`, `Select`, `Join`, `FutureReady`, `FutureGet`, `AsyncNext`, `NurseryInit`/`Spawn`/`Await`/`Cancel`/`Config`/`Error`, `AsyncYield` |
| 0xB0 – 0xBF    | 上下文／權能／後設操作        | `CtxGet`, `CtxProvide`, `CtxEnd`, `PushContext`, `PopContext`, `Attenuate`, `HasCapability`, `RequireCapability`, `MetaEval`, `MetaQuote`, `MetaSplice`, `MetaReflect`, `FfiExtended` (0xBC), `ArithExtended` (0xBD), `LogExtended` (0xBE), `MemExtended` (0xBF) |
| 0xC0 – 0xCF    | 迭代／文字／集合（Set）       | `IterNew`, `IterNext`, `GenCreate`, `GenNext`, `GenHasNext`, `ToString`, `Concat`, `NewSet`, `SetInsert`, `SetContains`, `SetRemove`, `CharToStr`, `NewRange`, `NewDeque`, `Push`, `Pop` |
| 0xD0 – 0xDF    | 例外／契約／立方型別／通道    | `Throw`, `TryBegin`, `TryEnd`, `GetException`, `Spec`, `Guard`, `Assert`, `Panic`, `Unreachable`, `DebugPrint`, `Requires`, `Ensures`, `Invariant`, `NewChannel`, **`CubicalExtended` (0xDE)**, `DebugDF` (0xDF) |
| 0xE0 – 0xEF    | 系統呼叫／原子操作／自動微分  | `SyscallLinux`, `Mmap`, `Munmap`, `AtomicLoad`, `AtomicStore`, `AtomicCas`, `AtomicFence`, `IoSubmit`, `IoPoll`, `TlsGet`, `TlsSet`, `GradBegin`, `GradEnd`, `GradCheckpoint`, `GradAccumulate`, `GradStop` |
| 0xF0 – 0xF3    | 系統／時間／Mach／同步        | `TimeExtended` (0xF0), `SysExtended` (0xF1), `MachExtended` (0xF2), `SyncExtended` (0xF3) |
| 0xF8 – 0xFD    | GPU／張量／機器學習           | `GpuExtended` (0xF8), `GpuSync`, `GpuMemcpy`, `GpuAlloc`, `TensorExtended` (0xFC), `MlExtended` (0xFD) |

操作碼槽位 `0xF4–0xF7` 與 `0xFE–0xFF` 目前尚未指派。
舊有的頂層張量操作碼已整合進 `TensorExtended`（`0xFC`），
藉此釋出 `0xF0–0xF3` 供平台時間、作業系統／執行時期、Mach VM
與同步擴充使用。

### 擴充操作碼表 {#extended-opcode-tables}

主要前綴操作碼會分派至第二位元組的子操作碼表：

- **`TimeExtended` (0xF0)** — 單調時鐘、即時時鐘、原始單調時鐘、
  執行緒／處理程序 CPU 時鐘、奈秒／毫秒休眠，以及
  `Rdtscp`（`TimeSubOpcode`，8 項操作）。
- **`SysExtended` (0xF1)** — PID/TID、`Mmap`/`Munmap`/`Madvise`、
  熵源與亂數產生器、Linux 訊號監看、執行層級查詢、
  堆疊回溯訊框、環境變數／argv、上下文槽位操作，以及
  I/O 就緒等待（`SysSubOpcode`，32 項操作）。
- **`MachExtended` (0xF2)** — Darwin Mach VM（`VmAllocate`、
  `VmDeallocate`、`VmProtect`）、Mach 號誌、錯誤字串與
  `SleepUntil`（`MachSubOpcode`，9 項操作）。
- **`SyncExtended` (0xF3)** — futex 等待／喚醒、自旋鎖、
  park/unpark、waitgroup、原子 RMW、執行緒／編譯器記憶體屏障，
  以及 TLS 槽位存取（`SyncSubOpcode`，23 項操作）。
- **`TensorExtended` (0xFC)** — 統一的張量指令命名空間，
  由 `TensorSubOpcode`（152 項操作：矩陣乘法、批次矩陣乘法、
  卷積、愛因斯坦求和（einsum）、softmax、layer norm、batch norm、
  歸約、索引、正規表示式／幾何輔助函式）與溢位表
  `TensorExtSubOpcode`（17 項操作：`RmsNorm`、`FlashAttention`、
  `Fft`、`Scatter`、連續視圖、權限掛鉤）所支撐。
- **`GpuExtended` (0xF8)** — 核心啟動、同步、記憶體複製、
  串流與事件管理、裝置配置（`GpuSubOpcode`，97 項操作）。
- **`CubicalExtended` (0xDE)** — 路徑／區間／單價性（univalence）
  （`CubicalSubOpcode`，19 項操作）：`PathRefl`、`PathLambda`、
  `PathApp`、`PathSym`、`PathTrans`、`PathAp`、`Transport`、
  `Hcomp`、`IntervalI0`、`IntervalI1`、`IntervalMeet`、
  `IntervalJoin`、`IntervalRev`、`Ua`、`UaInv`、`EquivFwd`、
  `EquivBwd`、`GlueEmpty`、`Unglue`。
- **`SimdExtended` (0x2A)** — 67 項 SIMD 操作，包括
  `VecSplat`、`VecLoad`、`VecAdd`、`VecFma`、`VecShuffle`、
  `VecReduce`、gather／scatter。變體數量由針對
  `SimdSubOpcode::ALL` 的 `simd_meta_count_pinned_at_sixty_seven`
  迴歸測試固定鎖定。
- **`MathExtended` (0x29)**、**`LogExtended` (0xBE)**、
  **`FfiExtended` (0xBC)**、**`MemExtended` (0xBF)**、
  **`ArithExtended` (0xBD)**、**`CharExtended` (0x2B)**、
  **`TextExtended` (0x79)**、**`CbgrExtended` (0x78)**、
  **`CmpExtended` (0x4F)**、**`MlExtended` (0xFD)** —
  各家族專屬的擴充表。
- **`Extended` (0x1F)** — 通用擴充位元組，用於不屬於任何單一家族
  命名空間的一等指令（`ExtendedSubOpcode`，109 項操作）。
  線上格式為 `[0x1F] [sub_op:u8] [operands...]`。子操作碼
  `0x00` 保留作為向前相容錨點；編碼器不會發出它，解碼器則將其視為
  空操作（no-op）。

#### 擴充運算元長度前綴 {#extended-operand-length-prefix}

採用長度前綴的家族包括算術、FFI、記憶體、CBGR、張量與
GPU 操作。其線上配置如下：

```text
[opcode:u8] [sub_op:u8] [varint(operand_byte_count)] [operand bytes]
```

此位元組計數可讓結構解碼器在僅需複製酬載的情況下，
依然能定位下一條指令。通用 `Extended` 操作碼採用不同的格式，
由其子操作碼直接決定運算元配置。

在執行期，每個暫存器、整數與浮點數運算元都必須落在
目前函式的範圍內。遭到截斷的運算元會在該指令的起始
程式計數器位置引發 `InvalidBytecode`，即使模組中緊接著
存在另一個函式亦然。

### 切片操作碼（`CbgrExtended` 0x00–0x0A） {#slice-opcodes-cbgrextended-0x00-0x0a}

VBC 中的切片是 `FatRef` 值，其在 `reserved` 欄位中攜帶
`(ptr, len, elem_size)` 中繼資料（`0 = NaN-boxed Value`、
`1/2/4/8 = 原始整數步幅`、`0x84/0x88 = 緊湊浮點數`）。
對應的子操作碼如下：

| 子操作碼           | 代碼  | 格式                                     | 說明 |
|--------------------|-------|------------------------------------------|------|
| `RefSlice`         | 0x00  | `dst, src, start, len`                   | 來自陣列／串列的子參考；會從來源 `ObjectHeader` 推斷步幅。 |
| `RefInterior`      | 0x01  | `dst, base, field_offset:u32`            | 結構內部參考。 |
| `RefArrayElement`  | 0x02  | `dst, base, index`                       | 陣列元素參考。 |
| `RefTrait`         | 0x03  | `dst, src, vtable_id:u32`                | 特徵物件（trait-object）胖指標。 |
| `Unslice`          | 0x04  | `dst, slice_ref`                         | 擷取原始指標。 |
| `SliceLen`         | 0x05  | `dst, slice_ref`                         | 從 `FatRef` 讀取 `metadata`。 |
| `SliceGet`         | 0x06  | `dst, slice_ref, index`                  | 步幅感知存取（遵循 `reserved` 欄位）。 |
| `SliceGetUnchecked`| 0x07  | `dst, slice_ref, index`                  | 同上，但不進行邊界檢查。 |
| `SliceSubslice`    | 0x08  | `dst, src, start, end`                   | 步幅感知子切片建立。 |
| `SliceSplitAt`     | 0x09  | `dst1, dst2, src, mid`                   | 產生兩個 `FatRef` `[0..mid)` / `[mid..len)`。 |
| `RefSliceRaw`      | 0x0A  | `dst, ptr, len, stride:u8`               | 從原始指標起建構指定元素步幅（1、2、4 或 8 位元組）的 `FatRef`。 |

`TextSubOpcode::AsBytes`（`0x34`，位於 `TextExtended` 0x79 之下）
是 `text.as_bytes()` 的分派目標，無論該值是 NaN-boxed 小字串
還是堆積配置的 `Text` 皆然。它會具象化一個 `elem_size = 1` 的
位元組切片 `FatRef`，並將小字串內嵌的六個位元組複製到新的
堆積緩衝區中，使傳回的參考具有穩定的記憶體位址。

規模最大的操作碼表分別為 `TensorSubOpcode` (152)、
`ExtendedSubOpcode` (109)、`GpuSubOpcode` (97)、
`MathSubOpcode` (84)、`MlSubOpcode` (70)、`MemSubOpcode` (67)、
`SimdSubOpcode` (67)、`ArithSubOpcode` (64) 與
`CbgrSubOpcode` (60)。

## 模組格式 {#module-format}

VBC 模組採用自我描述的配置：

```
header:
  magic:        "VBC1"
  version:      (major, minor)
  flags:        bitfield
  module_name_offset: string-table offset
string_table:   unique UTF-8 strings, with the empty string at offset 0
type_table:     list of interned types
const_table:    list of interned constants
function_table: list of function definitions
  each function:
    name, signature, local types, bytecode, debug info
proof_certificates:  optional — for @verify(certified)
metadata:            module-level attributes
```

模組位元組碼支援 LZ4 與 Zstd 壓縮。載入時會建構解碼後的表與
位元組碼；該格式並不保證零複製（zero-copy）反序列化。

### 封存相容性與欄位可見性 {#archive-compatibility-and-field-visibility}

目前的 VBC 二進位模組格式為 **`2.157`**
（`crates/verum_vbc/src/format.rs` 中的 `VERSION_MAJOR = 2`、
`VERSION_MINOR = 157`）。外層 `.vbca` 封存容器則攜帶自己的版本
**`1.2`**（`crates/verum_vbc/src/archive.rs` 中的
`ARCHIVE_VERSION_MAJOR = 1`、`ARCHIVE_VERSION_MINOR = 2`），
其中加入了具可逆位元組預測差值行程編碼（delta runs）的壓縮共用
常數／型別位元組範圍分頁（`ArchiveFlags::SHARED_BASE`，透過
`crates/verum_vbc/src/archive/compact.rs` 解碼），讓封存檔內的
各模組能夠重複使用共通的表前綴，而不需重複儲存相同位元組。

編譯器中繼資料旁車檔（sidecar）採用分片且依需求載入的
**`VRMETA2`** 格式（`b"VRMETA2\0"`，結構描述 **v51**，即
`crates/verum_types/src/core_metadata.rs` 與
`core_metadata_index.rs` 中的 `CORE_METADATA_VERSION = 51`）。
一個 64 位元組的標頭會公開 O(1) 的 BLAKE3 內容雜湊，其後接續
經過 zstd 壓縮的中繼資料目錄與各模組的 zstd 分片；這些分片會
在首次存取時依各自的 BLAKE3 摘要進行驗證並延遲解碼。
結構描述版本與取用端編譯器不相符的中繼資料快取會遭到拒絕，
必須從原始碼重新產生。

字串偏移量零永遠識別空字串。非空名稱具有互異的偏移量；
模組標頭透過 `module_name_offset` 識別其名稱。字串項目擁有
唯一且連續的位元組偏移量。載入器會拒絕缺少空字串項目、
包含重複字串或偏移量不一致的表，而不會猜測某個偏移量原本意圖
命名哪個宣告。請使用目前的工具鏈從原始碼重建受影響的封存檔；
僅修改版本標頭無法修復模糊的身分識別。

自 VBC 2.25 起，欄位描述子會攜帶完整宣告的可見性，包含對
`cog` 或模組作用域的限制。VBC 2.25 之前的模組在解碼時不含
此宣告原則；缺少原則會維持為未知狀態，因為較舊的粗粒度可見性
旗標無法將其重建。因此，通過格式相容性檢查並不代表已具備編譯器
所需的欄位存取原則。

如果編譯器回報封存可見性或宣告可見性未知，並要求重建該宣告所屬的
`cog`，請使用
[`verum cog precompile`](/zh-tw/docs/reference/cli-commands#verum-cog-precompile)
搭配目前的工具鏈從原始碼重建該 `cog`。重建會在新的封存檔中保留
原始碼宣告的原則；修改封存檔的版本標頭無法補齊缺失的中繼資料。

### 可呼叫宣告與環境 {#callable-declarations-and-environments}

原始碼中繼資料會區分可呼叫要求 `F: fn(A) -> B` 與精確型別等式
`where F = fn(A) -> B`。可呼叫要求檢查的是引數是否滿足宣告的
呼叫契約；它不會將該引數的身分替換為該簽章。VBC 會在保留的函式、
型別與實作宣告中維持此項區分（於 VBC 2.64 引入並延續至 2.155）。
無法確立此區分的較舊承載格式會遭到拒絕；無關且無歧義的宣告則不
需要該較新的原始碼表示。

閉包建立會攜帶其宣告的擷取型別、詞法型別引數，以及明確的環境
所有權契約（於 VBC 2.63 新增）。僅靠函式簽章不足以確立誰擁有其
擷取變數。直譯器會透過共用的具型別複製交易（typed-copy
transaction）複製不可變擷取，並在可呼叫物件的複製過程中保留
產生的環境；最終擁有者負責銷毀其擷取。證據缺失、不一致或
不支援時將予以拒絕。關於原生與可變擷取的邊界，請參閱
[閉包](/zh-tw/docs/language/functions#closures)。

### 具作用域的多型函式型別 {#scoped-polymorphic-function-types}

Rank-2 型別參數具有明確的詞法作用域。在引入 `N` 個參數的
繫結器（binder）之下，小於 `N` 的 ID 參照本地參數；ID `N + k`
則參照外圍作用域的參數 `k`。巢狀繫結器套用相同規則。替換
（substitution）會保留局部全稱量化的參數，並在跨越繫結器時平移
自由參數，使外層型別無法擷取局部參數。

自 VBC 2.35 起，型別標籤 `0x0C` 同時在模組簽章與指令運算元中
編碼此表示法。較早期的 rank-2 標籤（模組表中的 `0x09` 與指令中的
`0x08`）會遭到拒絕，因為它們無法區分這些作用域。修改標頭無法修復
缺失的區分資訊：請使用相匹配的編譯器從原始碼重建 `cog` 與
標準程式庫產物。其他受支援的舊版型別編碼仍保留其原有語意。

JSON 型別承載格式使用 `ScopedRank2Function`；舊名稱
`Rank2Function` 會遭到拒絕。未版本化的二進位 serde 編碼無法區分
這兩種語意，因此在 rank-2 型別上會被拒絕。二進位工具必須使用
版本化的 VBC 編解碼器。原始碼使用簽章封緘（signature seal）
亦採用該標準型別編碼與專用雜湊網域；較早的封緘無法授權變更後的
作用域語意。

### 原始碼主體存在性 {#source-body-presence}

自 VBC 2.24 起，函式描述子使用旗標位元 3 來記錄原始碼宣告是否
具有主體。空區塊視為具有主體；前置宣告（forward declaration）
則否。合成描述子與較舊格式版本的模組無法確立此事實。讀取器不會
從非空的位元組碼來推論這一點：前置宣告中也可能包含系統產生的
回傳指令。

封存載入會保留此資訊以供數值方法選擇使用。它僅識別是否存在
已宣告的原始碼主體，而不確立其回傳儲存配置、所有權行為或正確性。
請參閱[數值方法分派](/zh-tw/docs/stdlib/base#method-dispatch-surface)。

## 模組載入信任邊界 {#module-load-trust-boundary}

載入 `.vbc` 模組會跨越信任邊界：位元組可能來自此處理程序自身的
編譯器（可信），也可能來自磁碟、網路或共用的 `cog` 封存檔
（不可信）。執行時期公開了**兩個載入層級**，讓每個呼叫點都能
明確宣告其信任假設。

### 寬鬆載入（可信來源） {#lenient-load-trusted-source}

寬鬆層級只執行結構解碼加上 V-LLSI「是否可直譯？」旗標檢查，
不做其他處理。當位元組碼來自目前正在執行的編譯器時使用此層級 —
例如 `verum run` 在處理程序內建置程式後，直接將剛產生的位元組碼
交給直譯器執行。對來源已可信的位元組碼執行驗證器只是浪費資源。

### 已驗證載入（不可信來源） {#validated-load-untrusted-source}

已驗證層級會在模組獲准執行前依序執行四道階段（pass）：

1. **結構解碼** — 與寬鬆層級相同。
2. **內容雜湊驗證。** 標頭攜帶一個涵蓋標頭之後所有位元組的
   BLAKE3 指紋。載入時執行時期會重新計算指紋，任何不符都會遭拒。
   這能偵測磁碟產物上的單一位元竄改。此檢查會**在解壓縮之前**
   執行，因為雜湊涵蓋的是原始線上位元組 — 無須先付出解壓縮成本
   即可攔截竄改。
3. **相依性雜湊驗證。** 這是針對 `cog` 分發相依圖的獨立指紋
   （對串接後的相依雜湊計算 BLAKE3）。讓建置快取、可重現性
   檢查器或 `cog` 解析器能在 `O(1)` 時間內比較兩個模組的相依樹，
   而不必走訪完整的相依性表。
4. **逐指令位元組碼驗證。** 走訪每個函式的位元組碼並拒絕以下情況：
   - `Call` / `TailCall` / `CallG` / `NewClosure` 中超出範圍的
     函式參考。
   - **呼叫元數（arity）不符** — 每個呼叫點的引數數量必須與
     目標宣告的參數數量相符。
   - 超出函式所宣告暫存器檔案大小的暫存器參考。
   - 落在函式位元組碼區域之外，或落在另一條指令運算元串流中段的
     分支偏移量（`Jmp` / `JmpIf` / `JmpNot` / `JmpCmp` /
     `Switch` / `TryBegin`）。
   - 超出範圍的常數池、字串表或型別表參考。
   - 串流中段解碼失敗（函式的位元組碼位元組數過小，無法容納
     編碼的指令序列）。

當驗證器發現多項缺陷時，診斷訊息會呈現為編號清單 —
提供完整的鑑識細節，而非僅顯示數量摘要。

只要位元組碼來自此處理程序中的編譯器以外的任何地方（從磁碟載入的
封存檔、從 `cog` 登錄檔拉取的模組、命令列傳入的檔案、透過網路載入的
位元組碼或 IPC 共用模組），就應使用已驗證層級。其成本為總位元組數的
`O(N)`（雜湊）加上指令數的 `O(M)`，僅於載入時支付一次。執行期間
則會針對作用中函式檢查每個運算元。

### 編碼層防禦 {#encoding-layer-defenses}

上述的四階段已驗證載入運作於已解碼的位元組之上。更深一層的防禦
位於其下方 — 即位元組解碼器與封存讀取器本身：

#### 全寬度可變長度整數 {#full-width-variable-length-integers}

一個無號 VBC 整數最多使用十個位元組。前九個位元組各貢獻七個
酬載位元。若存在第十個位元組，其唯一合法的值為 `0x00` 與 `0x01`。
更大的酬載將會超過 64 位元，而接續位元則會需要第十一個位元組。
九個 `0xff` 位元組後接一個 `0x01` 編碼為 `u64::MAX`。當指令需要
ZigZag 有號整數時，相同的位元組編碼為 `i64::MIN`。

封存檔與直譯器皆會強制執行此寬度規則。較短的值仍可能擁有較長的
編碼（例如 `00` 與 `80 00` 都會解碼為零）。需要唯一位元組表示法的
系統應使用編碼器的最短形式。

#### 惡意大小配置防護 {#hostile-size-allocation-guards}

從位元組碼運算元建構配置 `Layout` 的直譯器分派處理常式
（`ffi_extended.rs` 中的 `CbgrAlloc`；`gpu.rs` 中的
`GpuAlloc`、`MallocManaged`、`GpuMemAlloc`、`Free`）會在接近
`isize::MAX` 的惡意大小下進行處理，而不會發生 panic 或靜默降級為
較小的配置：

- **配置路徑** 在配置佈局失敗時傳回空指標（標準的配置失敗契約）。
- **釋放路徑** 拒絕以不相符的配置呼叫 `dealloc`，並在無法重建
  配置佈局時安全地回退。

#### 封存記憶體放大上限 {#archive-memory-amplification-bounds}

磁碟上編譯好的 `.vbca` 封存檔是一個模組項目的目錄；標頭攜帶
`module_count`，而每個索引項目則宣告了 `name_len`、`dep_count`
與 `data_size`。若沒有上限約束，這些由攻擊者控制的大小可能會在
尚未讀取酬載前，就把一個 32 位元組的惡意標頭變成高達數 TB 的
配置請求。

[`verum cog precompile`](/zh-tw/docs/reference/cli-commands#verum-cog-precompile)
會產生編譯後的 `.vbca` 封存檔。
[`verum package publish`](/zh-tw/docs/tooling/cog-packages#source-archive)
則使用另一種發布格式傳送壓縮後的原始碼 tarball。

反序列化器會在**進行任何記憶體配置之前**強制執行架構層級的上限
（`crates/verum_vbc/src/archive.rs`）：

- **`MAX_MODULES_PER_ARCHIVE = 65 536`** — 超過此模組數量的
  封存檔（包括宣稱 `u32::MAX` 的標頭）會在標頭閘門處遭到拒絕。
- **`MAX_MODULE_NAME_BYTES   = 16 KB`** — 模組名稱是以點分隔的
  路徑；16 KB 約可容納 1,000 個區段。
- **`MAX_DEPS_PER_MODULE     = 4 096`** — 拒絕不合理的單一模組
  相依性數量。
- **`MAX_MODULE_DATA_BYTES   = 1 GB`** — 超過 1 GB 的單一模組
  位元組碼將遭到拒絕。

每個拒絕錯誤都會指出違規的欄位名稱，以便立即進行問題排查。

#### 模組表記憶體放大上限 {#module-table-memory-amplification-bounds}

每個模組的反序列化器在下一層強制執行同等級的防禦
（`crates/verum_vbc/src/deserialize.rs`）：模組標頭宣告了四個
`*_count` 欄位 — `type_table_count`、`function_table_count`、
`constant_pool_count` 與 `specialization_table_count` —
在配置任何表緩衝區之前，每個欄位皆以 **`1 048 576`**
（`MAX_*_ENTRIES = 1 << 20`）為上限。違規時會傳回具型別的
`TableTooLarge { field, count, max }` 錯誤。

#### 描述子層級記憶體放大上限 {#descriptor-level-memory-amplification-bounds}

每個型別、函式與特化描述子都攜帶以 varint 編碼的計數，這些計數
在配置任何每個描述子的集合之前都會受到上限約束：

- **`MAX_TYPE_PARAMS_PER_DESCRIPTOR     = 64`** — 與前端遞迴上限一致。
- **`MAX_FIELDS_PER_DESCRIPTOR          = 4 096`**
- **`MAX_VARIANTS_PER_DESCRIPTOR        = 4 096`**
- **`MAX_METHODS_PER_PROTOCOL_IMPL      = 4 096`**
- **`MAX_ASSOC_TYPES_PER_PROTOCOL_IMPL  = 256`**

巢狀的每個參數、每個變體與每個型別參考計數則套用更嚴格的上限：

- **`MAX_BOUNDS_PER_TYPE_PARAM       = 64`** — 型別參數上的
  協定約束（`fn f<T: P + Q>`）。
- **`MAX_FIELDS_PER_VARIANT          = 1 024`** — 每個變體的
  結構欄位（`Some { a, b, c }`）。
- **`MAX_TYPE_REF_INSTANTIATION_ARGS = 64`** — 泛型具現化元數
  （`MyType<Int, Text, …>`）。
- **`MAX_FN_TYPE_REF_PARAMS          = 256`** — 函式型別簽章的
  參數數量。
- **`MAX_FN_TYPE_REF_CONTEXTS        = 32`** — 函式型別上下文清單
  （`using [Logger, Database, …]`）。

#### 位元組碼區段上限 {#bytecode-section-bounds}

壓縮的位元組碼區段會在進行解壓縮配置之前，先對
`uncompressed_size` 設限：

- **`MAX_DECOMPRESSED_BYTECODE_BYTES = 1 GB`** — 在保留解壓縮
  緩衝區之前，拒絕膨脹的長度標頭。

大小為零的位元組碼區段會在入口處遭拒，且區段偏移量算術全程使用
已檢查加法（checked addition）。

### 實作介面（Rust） {#implementation-surface-rust}

此信任邊界在 `verum_vbc` crate 上以寬鬆／已驗證成對介面公開
（`deserialize_module` / `deserialize_module_validated` 與
`Interpreter::try_new` / `try_new_validated`），而
`VbcArchive::load_module` 則會無條件呼叫
`deserialize_archive_member_validated`。驗證失敗會以
`InterpreterError::ValidationFailed { module_name, reason }` 呈現，
其中 `reason` 攜帶格式化後的缺陷清單。

### 程式碼生成期驗證 {#codegen-time-validation}

除了載入期驗證外，程式碼生成管線在將每個剛建構的模組傳回給
呼叫端之前，也會對其執行相同的結構驗證器。該閘門為
`CodegenConfig.validate`，預設為 `true`，使正式建置永遠具備
安全網：

| 欄位 | 預設值 | 功用 |
|------|--------|------|
| `validate` | `true` | 在 `build_module()` 從累積的程式碼生成狀態建構出最終 `VbcModule` 後，`finalize_module` 會呼叫 `validate::validate_module(&module)`（嚴格模式）。驗證器失敗會以 `CodegenError::internal` 呈現，並在訊息中嵌入模組名稱與底層診斷內容。 |

僅當呼叫端已經在上游完成驗證時（例如重複使用先前已驗證模組的
增量重建），才透過 `config.validate = false` 關閉此設定。驗證器以
`O(module-size)` 時間執行。

## 直譯器 {#interpreter}

位元組碼直譯器（`verum_vbc::interpreter`）透過分派表執行分派，
該表拆分於 `crates/verum_vbc/src/interpreter/dispatch_table/handlers/`
下的 **89 個處理常式檔案**（包含 `mod.rs` 在內的 75 個頂層檔案，
外加分布於 `arith_extended/`、`extended/`、`memory_collections/`、
`scalar_leaf/` 與 `scalar_run/` 中的 14 個巢狀檔案），依家族分組如下：

- `cbgr.rs` + `cbgr_helpers.rs` — `Ref` / `Deref` / 層級檢查與
  `CbgrExtended`（`0x78`）。
- `cubical.rs` — `0xDE` 子操作（於 AOT 程式碼生成時抹除；
  在直譯器／REPL 中直接執行）。
- `time_extended.rs`、`sys_extended.rs`、`mach_extended.rs`、
  `sync_extended.rs` — `0xF0–0xF3` 計時、作業系統／執行時期、
  Mach VM 與同步子操作碼。
- `tensor_extended.rs` — `0xFC` 統一張量子操作碼
  （`TensorSubOpcode` 與 `TensorExtSubOpcode`）。
- `ml_extended.rs` — `0xFD` 機器學習子操作碼。
- `gpu.rs` — `0xF8–0xFB` GPU 分派（在直譯器中透過 CPU 模擬器執行）。
- `method_dispatch.rs` + `object_dispatch.rs` — 協定與物件方法解析。
- `async_nursery.rs` + `async_runtime.rs` — `0xA0–0xAF` 結構化並行。
- `context.rs` + `ctx_runtime.rs` — `0xB0–0xB7` 權能與上下文堆疊。
- `meta.rs` — `0xB8–0xBB` 編譯期反射與引用（quoting）。
- 其餘各家族處理常式涵蓋整數／浮點數／泛型算術、位元運算、比較、
  控制流、呼叫、具型別複製／保留、集合（`list_storage.rs`、
  `deque_storage.rs`、`text_storage.rs`）、迭代器、產生器、
  例外處理，以及檔案／網路／處理程序／標準輸出入／環境變數／路徑
  執行時期橋接與 SIMD。

執行狀態存放在 `interpreter::state` 中 — 包含暫存器檔案、呼叫堆疊、
CBGR 堆積以及上下文堆疊。

## AOT 降階 {#aot-lowering}

`verum_codegen::llvm::vbc_lowering` 會走訪 VBC 並發出等價的
LLVM IR。具層級感知的 CBGR 降階會根據參考的操作碼（`Ref` 與
`RefChecked` 與 `RefUnsafe`），將 `verum_vbc::types::CbgrTier`
（`Tier0` / `Tier1` / `Tier2`）映射至 `RefTier`（`Tier0` / `Tier1` / `Tier2`）。
立方型別操作碼會降階為恆等／直通操作（證明抹除）。

陣列呼叫繫結在實體儲存配置確立前，會保留泛型元素存取。LLVM
降階會從所選的可執行產生器推導該儲存配置，而非從宣告的陣列形狀或
原始碼主體旗標推導。其有界分析會區分串列與緊湊結果，並拒絕不支援的
參數或控制流情況；請參閱
[陣列呼叫結果的儲存配置](/zh-tw/docs/architecture/codegen#storage-of-array-call-results)。

## GPU 降階 {#gpu-lowering}

`@device(gpu)` 函式會經由 `verum_codegen::mlir` 而非 LLVM 進行路由 —
諸如 `BatchMatmul`、`Conv` 與 `FlashAttention` 等
`TensorExtended`（`0xFC`）操作會透過 `verum.tensor` → `linalg` →
`gpu` 方言降階為 PTX / HSACO / SPIR-V / Metal。請參閱
**[程式碼生成 → MLIR 後端](/zh-tw/docs/architecture/codegen#mlir-backend)**。

## 攜帶證明的程式碼 {#proof-carrying-code}

當設定 `@verify(certified)` 時，VBC 會包含證明憑證：

```
certificate:
  obligation:   SMT obligation hash
  proof_term:   serialised proof (size varies)
  verifier:     "backend-a" | "backend-b" | "portfolio" | "manual"
  signed_by:    build identity
```

下游取用端可以信任憑證並跳過驗證、透過 `verum_proof` 離線重新檢查
證明，或以全新的求解器執行重新驗證。

## 檢視 {#inspection}

在建置過程中產生人類可讀的 VBC 傾印檔：

```bash
verum build --emit-vbc
```

該傾印檔會以 `<input>.vbc.txt`（`input.with_extension("vbc.txt")`）
寫入至輸入檔案旁。若要取得各階段的時間明細，請加上 `--timings`。

## 另請參閱 {#see-also}

- **[編譯管線](/zh-tw/docs/architecture/compilation-pipeline)**
  — VBC 於第 5 階段產生。
- **[程式碼生成](/zh-tw/docs/architecture/codegen)** — VBC → LLVM / MLIR。
- **[執行時期層級](/zh-tw/docs/architecture/runtime-tiers)** — Tier 0
  直譯執行與 Tier 1 AOT 比較。
- **[CBGR 內部實作](/zh-tw/docs/architecture/cbgr-internals#vbc-tier-opcodes)**
  — 詳細介紹 0x70–0x77（以及具型別參考 0x7A–0x7D）操作碼。
