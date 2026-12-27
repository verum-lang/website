---
sidebar_position: 20
title: "內建函式、值複製與 ABI 合約"
description: "規範 VBC（Verum 位元組碼）內建函式分派、回傳參考、值複製、FFI 位元組緩衝區、跨目標降階與有界堆疊走訪的編譯器與執行時期不變量。"
locale: "zh-tw"
canonicalId: "architecture/intrinsic-and-abi-contracts"
canonicalSha256: "44e952af6d32c4d2"
slug: "/zh-tw/docs/architecture/intrinsic-and-abi-contracts"
---

# 內建函式、值複製與 ABI 合約 {#intrinsic-value-copy-abi-contracts}

Verum 透過單一的中間表示法——[VBC（Verum 位元組碼）](/zh-tw/docs/architecture/vbc-bytecode)——來執行每一個程式，並由 Tier 0 直譯器與 Tier 1 LLVM AOT 後端共同消費。由於兩個階層必須在沒有隱藏執行時期墊片（shim）的情況下觀察到完全一致的語意，語言宣告、VBC 操作碼、記憶體配置與外部 ABI 之間的邊界受到六項嚴格的架構合約所規範：

1. **VBC 優先的內建函式分派（VBC-First Intrinsic Dispatch）**——單一登錄表掌握原語（primitive）的識別；任何階層皆不存在專案自行撰寫的 C/C++ 中介層。
2. **有界走訪與禁止堆疊增長法則（Bounded Traversal & No-Stack-Growing Law）**——編譯器與執行時期階段在一般的作業系統執行緒堆疊上使用明確的有界工作清單。
3. **回傳參考合約（`&T`）**——實際選定的原生產生者與呼叫端收據決定暫存器承載的是位址還是預先載入的值。
4. **值複製合約（Value-Copy Contract）**——`CloneTyped` 依據已解析的宣告，在七個語法複製邊界上複製所有權儲存空間。
5. **FFI 位元組緩衝區合約（FFI Byte-Buffer Contract）**——緊密排列的 `[Byte; N]` 緩衝區、保留步幅的 `FatRef<T>` 切片與目標感知的 `sockaddr` 配置可乾淨地跨越 C ABI。
6. **跨目標降階不變量（Cross-Target Lowering Invariant）**——每項跨平台程式碼生成決策皆讀取 LLVM 模組的目標三元組（target triple），絕不讀取編譯器主機的作業系統或架構。

```mermaid
flowchart LR
    Src["Verum 原始碼 (.vr)"] --> VBC["VBC 位元組碼 + TypeRef"]
    Reg["內建函式登錄表<br/>(verum_vbc::intrinsics)"] -. "識別與參數個數" .-> VBC
    VBC --> T0["Tier 0：VBC 直譯器<br/>直接操作碼處理函式"]
    VBC --> T1["Tier 1：LLVM AOT 降階<br/>target_triple.rs + 原生收據"]
    T0 --> OS["已記錄的作業系統 ABI<br/>(syscalls / libSystem / Win32)"]
    T1 --> OS
```

---

## 快速開始 {#quick-start}

在可執行的程式碼片段中驗證跨越記錄（record）邊界的借用欄位讀取與明確值複製：

```verum
/// Value-copy and returned-reference discipline: reading through `&Record` never aliases a stale slot.
type PacketHeader is { version: Int, length: Int };

fn header_version(h: &PacketHeader) -> Int {
    h.version
}

fn main() {
    let hdr = PacketHeader { version: 2, length: 128 };
    let copy_hdr = PacketHeader { version: hdr.version, length: hdr.length };
    assert_eq(header_version(&hdr), 2);
    assert_eq(copy_hdr.length, 128);
    print(f"abi-contracts header v{header_version(&hdr)} len={copy_hdr.length}");
}
```

## 1. VBC 優先的內建函式分派合約 {#vbc-intrinsic-dispatch}

### 心智模型 {#mental-model}

語言與標準程式庫的原語皆為 **VBC 內建函式（VBC intrinsics）**。內建函式登錄表（`crates/verum_vbc/src/intrinsics/`）掌握每個操作的標準識別與參數個數（arity）。Tier 0 直譯器直接執行該 VBC 指令；Tier 1 後端則將相同的 VBC 指令降階為目標機器指令或 LLVM IR。

:::caution{title="禁止自行撰寫 C/C++ 中介層"}
任何執行階層都不得透過呼叫專案自行撰寫的 C 或 C++ 程式碼、將 C 墊片編譯為位元組碼或靜態封存檔，或以不透明的主機端 Rust 捷徑替代，來實作 Verum 原語。編譯器主機對 LLVM、LLD 與 TableGen 的繫結，以及位於平台邊界且已記錄的作業系統 ABI（參見[無 libc 架構](/zh-tw/docs/architecture/no-libc-architecture)），皆與 Verum 操作降階有所區別。
:::

標準程式庫以兩種合法形式宣告內建函式：

```verum
// 形式 1：使用 @intrinsic(...) 呼叫形式的具函式體包裝器
// (core/intrinsics/bitwise.vr)
public fn rotl<T>(x: T, n: UInt32) -> T {
    @intrinsic("rotate_left", x, n)
}

// 形式 2：攜帶 LLVM 標準內建函式名稱的無函式體宣告
// (core/math/bits.vr)
@inline(always)
@intrinsic("llvm.ctlz.i64")
public fn clz(x: UInt64) -> UInt32;
```

### 函式體 `@intrinsic` 與登錄表權威的比較 {#body-intrinsic-vs-table-authority}

每一個函式體為單一 `@intrinsic("...", args)` 呼叫的公開標準程式庫函式，**不得**同時預先登錄於 `register_stdlib_intrinsics`（`crates/verum_vbc/src/codegen/mod.rs`）。

- 原始碼函式體中的 `@intrinsic(...)` 呼叫為單一分派權威。
- 預先登錄表專供不具函式體的方法別名（例如 `Duration`、`Instant`、`Stopwatch`、`PerfCounter` 與 `DeadlineTimer` 執行時期方法）使用，這些方法沒有對應的 Verum 函式體。
- 可呼叫識別來自 `intrinsic_name`，而可執行原始碼所有權則來自 `has_source_body`。直接呼叫與透過一級函式值的呼叫皆保有相同的識別、參數個數與權能檢查。
- 原生實作嚴格透過標準登錄表識別與經檢查的 ABI 進行繫結——單靠符號名稱相符並不會授予任何內建函式繫結，且不支援的內建函式宣告將明確失敗，而非捏造預設的 `Unit` 值。

### LLVM 標準別名需求 {#llvm-canonical-alias-requirement}

`core/` 中的每一個無函式體 `@intrinsic("llvm.<name>.<width>")` 宣告，都必須在 `crates/verum_vbc/src/intrinsics/mod.rs::lookup_intrinsic` 中具備對應的別名。缺少該對映時，呼叫降階將無法攔截該宣告，並會落入回傳 `Unit` 的空無函式體呼叫。

| LLVM 標準屬性 | 標準登錄表項目 |
|---|---|
| `llvm.ctlz.i64`、`llvm.ctlz.i32`、`ctlz` | `clz` |
| `llvm.cttz.i64`、`llvm.cttz.i32`、`cttz` | `ctz` |
| `llvm.ctpop.i64`、`llvm.ctpop.i32`、`ctpop` | `popcnt` |
| `llvm.bswap.i64`、`llvm.bswap.i32`、`llvm.bswap.i16` | `bswap` |
| `llvm.bitreverse.i64`、`llvm.bitreverse.i32` | `bitreverse` |
| `llvm.x86.rdtscp` | `rdtscp` |

### 呼叫端參數個數紀律 {#call-site-arity-discipline}

每一個 `@intrinsic("...", args)` 呼叫端都必須傳入與登錄表項目的 `param_count` 相等的引數數量。例如，雙運算元旋轉（`rotl`、`rotr`）會分派至 `@intrinsic("rotate_left", x, n)` 與 `@intrinsic("rotate_right", x, n)`，而三運算元漏斗移位（`fshl`、`fshr`）則會傳入全部三個運算元（`@intrinsic("fshl", a, b, c)`）。嚴禁靜默以零暫存器填補或截斷運算元。

### `static mut` 支援單元架構 {#static-mut-backing-cell-architecture}

普通的 `static` 宣告在整個程式生命週期中擁有一個穩定的支援單元（backing cell）；`@thread_local static` 則為每個原生作業系統執行緒各擁有一個穩定的支援單元。對具名靜態變數取用原始位址時，會直接降階為單元位址操作碼，而非製造出編碼於暫存器中的參考位元模式：

- `MemSubOpcode::StaticMutAddr`（`0x40`）——編碼目標暫存器與一個 16 位元的重定位宣告槽。
- `MemSubOpcode::StaticMutAddrSized`（`0x41`）——為較寬的扁平配置額外加入行內位元組寬度。

```verum
static mut AUDIT_FLAGS: UInt8 = 0_u8;

@thread_local
static mut WORKER_EPOCH: UInt64 = 0_u64;

public unsafe fn raw_audit_ptr() -> *mut UInt8 {
    // 降階為指向穩定支援單元的 StaticMutAddr (0x40)。
    &mut AUDIT_FLAGS as *mut UInt8
}
```

兩個執行階層皆維護相同的儲存不變量：

- 受管載入、指派、借用參考（`StaticSlotRef`）與原始指標轉型，皆以宣告寬度觀察完全相同的對齊支援單元——完整保留窄幅有號整數、`Bool` 位元組編碼與 IEEE `Float32`/`Float64` 位元模式。
- 程式啟動時會在執行時期初始化完成後，依宣告順序執行靜態建構函式；每個原生執行緒會在首次進入時延遲執行其專屬的 `@thread_local` 初始化式。已完成的初始化式在重新進入時會保留其值，而失敗的初始化式則可在堆疊展開（unwinding）後重試。
- 彼此獨立的直譯器實例擁有各自獨立的靜態單元。

### CBGR 參考標記與三階層分派 {#cbgr-reference-tagging-three-tier-dispatch}

Verum 的[三階層參考模型](/zh-tw/docs/architecture/cbgr-internals)依據逃逸分析與安全性證明保證來降階借用：

| 階層 | 語法 | 目標負荷 | 強制機制 |
|---|---|---|---|
| Tier 0 | `&T`、`&mut T` | `< 15 ns` | 執行時期世代 + 紀元 + 權能檢查 |
| Tier 1 | `&checked T`、`&checked mut T` | `0 ns` | 編譯器證明的逃逸安全性 |
| Tier 2 | `&unsafe T`、`&unsafe mut T` | `0 ns` | 明確的 `unsafe` 證明義務 |

在 Tier 0 中，直譯器以三種不同的執行時期形態來表示參考——外加可撤銷的堆積槽投射（`RefField`、`RefFieldNamed`、`RefListElement`）：

1. **區分式 CBGR 暫存器參考（`Value::cbgr_regref`）**——為堆疊框架暫存器的借用（`&x`）所發出。封裝於 `TAG_UNIT`（`0x3`）中，以酬載位元 47 作為區分標記、位元 46 作為可變性、位元 24–45 作為 22 位元世代計數器，以及位元 0–23 作為 24 位元絕對暫存器索引（`crates/verum_vbc/src/value.rs`）。由於將位元 47 設為 1 的 `TAG_UNIT` 與 `TAG_INTEGER` 及 `Value::unit()`（酬載為 0）皆完全互斥，任何使用者整數——無論正負或大小——皆不可能與暫存器參考碰撞或偽造之。每次查找皆會同時驗證作用中暫存器框架邊界（`registers.is_live_slot`）與世代相等性（`crates/verum_vbc/src/interpreter/dispatch_table/handlers/cbgr_helpers.rs`）。
2. **堆積內部指標 / 槽投射**——在借用記錄欄位或容器元素（`&record.field`、`&xs[i]`）時發出。受管欄位投射會簽發可撤銷的堆積憑證，記錄確切的擁有者、欄位範圍、世代、紀元與權能；釋放擁有者會立即撤銷所有未結清的憑證。
3. **`ThinRef<T>`**——16 位元組的堆積/CBGR 結構（`ptr`、`generation`、`epoch_and_caps`）。

每一個直譯器解包點（`resolve_arg_value`、方法分派、索引）都必須對稱地處理所有參考形態，使借用的純量、借用的欄位與借用的切片元素表現完全一致。

### 標準切片鍵值與表示對稱性 {#canonical-slice-keys-representation-symmetry}

兩項相輔相成的分派不變量可防止跨階層的分歧：

- **標準切片分派鍵值（`Slice`）**：`core/collections/slice.vr` 中的 `implement<T> [T]` 會將所有切片方法登錄於 `Slice` 前綴之下（`Slice.len`、`Slice.is_empty`、`Slice.iter`、…）。每一個方法解析層——VBC 程式碼生成、Tier 0 分派與 Tier 1 `lower_call_method`——皆會將 `[T]`、`&[T]`、`&mut [T]`、`&checked [T]` 與 `&unsafe [T]` 正規化為 `Slice`，同時讓固定長度陣列 `[T; N]` 保持獨立。可達性分析同樣會保留 `Slice.*` 方法，即使切片是由 `RefSlice` 而非 `New`/`NewG` 所建立。
- **建構函式與方法配置所有權**：任何以自訂堆積配置替代標準程式庫型別的執行時期攔截，都必須在單一述詞（`WellKnownType::has_builtin_constructor_intercept`）下**同時**擁有建構與方法讀取，否則兩者皆不擁有。諸如 `Channel<T>` 與 `Once` 等型別，在沒有單一統一配置攔截涵蓋全部操作時，會端對端執行其宣告的標準程式庫函式體。

---

## 2. 有界走訪與禁止堆疊增長法則 {#bounded-traversal}

遞迴 AST、巢狀泛型實體化、循環型別定義以及深層值圖形（value graph），絕不能威脅主機呼叫堆疊而導致溢位。

:::warning{title="禁止堆疊增長變通方案"}
整個編譯器、預編譯器與執行時期皆禁止使用 `stacker`、動態堆疊切換、分段堆疊（segmented stacks）以及提高作業系統執行緒堆疊大小。遞迴式的主機堆疊放大必須替換為明確的堆積支援工作佇列與結構上有界的操作。
:::

每個遞迴領域皆遵循三條規則：

1. **明確的迭代工作清單**：型別合一（type unification）、值複製規劃（`copy_plan`）、CFG 資料流分析與序列化，皆透過明確的有界堆疊或佇列進行走訪，而非在原生呼叫堆疊上遞迴。
2. **有限的資源預算**：每個有界階段皆定義明確的上限，資源耗盡時將產生清晰的診斷訊息或保守退回方案——絕不會產生未定義行為或堆疊錯誤。
3. **一般堆疊驗證**：深層巢狀的有效輸入與資源上限拒絕路徑，皆在預設的作業系統執行緒堆疊上進行測試（包含獨立的 `verum_stdlib_precompiler` 背景工作執行緒）。

| 子系統 | 有界結構 | 明確限制 | 耗盡行為 |
|---|---|---|---|
| 具型別值複製（`verum_vbc::copy_plan`） | 明確工作堆疊 + 交易帳本 | `CopyLimits`：`max_work = 1 << 20`、`max_allocation_bytes = 64 MiB`（酬載/支援儲存） | 確定性的 `CopyFailure::WorkLimit` 或 `AllocationLimit` + 完整回復（rollback） |
| 原生發射收據（`verum_codegen`） | 精簡的每編譯呼叫點/函式體表 | `131,072` 個呼叫點、`524,288` 個引數字組、`1,024` 個引數/呼叫點、`262,144` 條指令/函式體 | 乾淨地捨棄證據；保守退回 |
| 原生投射分析（`verum_codegen`） | 有序 CFG 工作清單 + 預先配置的符號樹 | `512` 個符號節點（深度 `16`）、`4,096` 個作用中事實節點、`256` 個暫存器、`64` 個全新物件、`64` 個待處理 CFG 狀態、`16,384` 條指令/函式體、`32` 個作用中遞迴函式體、總計 `2,000,000` 條指令 | 產生 `Unknown`（不發出推測性載入） |

---

## 3. 回傳參考合約（`&T`） {#returned-reference-contract}

### 心智模型 {#mental-model-1}

考慮一個回傳指向其接收者所擁有儲存空間之參考的標準存取器：

```verum
type Path is {
    inner: Text,
};

implement Path {
    public fn as_str(&self) -> &Text {
        &self.inner
    }
}
```

在執行時期，光憑表層型別 `&Text` 並無法告知 Tier 1 原生後端呼叫端目標暫存器中存放的是哪種實體 64 位元字組（word）：

- **槽位址（Slot ADDRESS）慣例**：暫存器持有存放 `Text` 控制代碼（handle）的儲存槽位址；欄位讀取器或方法消費者在套用配置之前必須先執行一次載入，而 `*r` 或繼續將 `r` 往外回傳時則直接使用該位址。
- **預載入值（Pre-loaded VALUE）慣例**：暫存器已持有載入完成的元素值（標記為 `InteriorReference::LoadedElement`）；欄位讀取器會直接從該值讀取，若多做一次載入將會把使用者資料當成指標進行解參考。

### 四種原生產生者 {#the-four-native-producers}

由於光看語法無法唯一判定借用所發出的 VBC 操作碼，本合約依據 VBC 指令將參考產生者分類如下：

| 原始碼形式 | VBC 指令 | Tier 0 暫存器表示 | Tier 1 原生表示 |
|---|---|---|---|
| `&self.field` | `CbgrExtended::RefField`（`0x0C`） | 可撤銷的堆積槽憑證 | 槽 **ADDRESS** |
| `unsafe { &(*ptr).field }` | `FfiExtended::StructFieldAddr`（`0x4F`） | 受管槽或外部 ABI 位元組 **ADDRESS** | 欄位 **ADDRESS** |
| `&self.items[i]`（共享） | `CbgrExtended::RefListElement`（`0x0B`，存取 `1`） | 經檢查的可撤銷元素參考 | 預載入的元素 **VALUE**（`LoadedElement`） |
| `&mut self.items[i]`（可寫） | `CbgrExtended::RefListElement`（`0x0B`，存取 `2`） | 經檢查的可寫入元素參考 | 儲存空間 **ADDRESS** + 實體元素寬度 |
| `unsafe { &*p.offset(i) }` | `MemExtended::DerefValue`（`0x1E`） | 預載入的元素 **VALUE** | 儲存空間 **ADDRESS** |

:::note{title="為何 DerefValue 在各階層有所不同"}
`DerefValue`（`0x1E`）表示不可變的原始指標指向單一 Verum `Value` 槽（而非行內的 C 配置記錄陣列）。在 Tier 0 中，通用 `Deref` 無法區分帶整數標籤的位址與整數值，因此 `DerefValue` 會在產生者端執行載入。在 Tier 1 中，`Deref` 已經透過原始位址進行載入，因此 `DerefValue` 會保留該位址以避免雙重解參考。可變借用（`&mut *p`）在兩個階層中一律保留其位址，以確保寫入能送達底層支援儲存空間。
:::

### 為何光靠宣告的 `&T` 並非權威 {#why-declared-t-alone-is-not-authority}

原生降階不能依賴宣告的 `&T` 簽章——甚至不能單獨憑藉讀取 VBC 函式體——來決定是否要發出載入指令：

1. **相同拼寫、不同承載體**：`SliceIter.next`（`RefListElement`）與原始指標迭代器（`RefRawAddr` / `0x0D`）皆宣告 `-> Maybe<&T>`，卻可能承載相反意義的酬載字組。
2. **包裝的參考（`Maybe<&T>`）**：當參考透過和型別酬載跨越回傳邊界時（`GetVariantData` / `GetVariantDataRef`），擷取權威必須限定於確切的和型別擁有者、變體標籤與欄位。若對 `Result<&T, E>` 無條件剝除（peel），將會毀損同佔欄位 0 的 `Err`；而剝除 `Maybe<&mut T>` 則會遺失可直寫（write-through）的儲存空間。
3. **執行時期替換會使 VBC 函式體假設失效**：若原生降階將呼叫重新導向至內建函式或執行時期輔助函式而非原始 VBC 函式體，讀取未執行的 VBC 函式體將會對純量結果錯誤推論出槽位址。

### 共享的原生呼叫收據（`Call`、`CallG`、`CallM`） {#shared-native-call-receipts-call-callg-callm}

靜態解析的方法會降階為 `Call { func_id }`，泛型呼叫會降階為 `CallG`，而動態/協定方法呼叫會降階為 `CallM`。這三條發射路徑會共同記錄一份共享的**原生發射收據（native emission receipt）**，代表實際發射出去的呼叫：

```mermaid
flowchart TD
    Emit["Call / CallG / CallM 發射"] --> Receipt["原生發射收據<br/>• 已密封的 LLVM 被呼叫端函式體<br/>• 適配後的引數位置<br/>• 正規化後的結果承載體"]
    Receipt --> Check{"函式體已密封且<br/>產生者已證明？"}
    Check -- "否（已替換 / 不透明 / 循環 / 觸及預算上限）" --> Noop["Unknown → 不發出推測性載入"]
    Check -- "SlotAddress + 呼叫端需要內容" --> Load["在呼叫端發出單次載入"]
    Check -- "SlotAddress + 呼叫端解參考 / 寫入 / 回傳" --> Pass["保留槽位址"]
    Check -- "LoadedElement" --> Mark["記錄 InteriorReference::LoadedElement"]
```

- **非對稱走訪的嚴謹度**：被呼叫端從 `Ret` 反向回溯的走訪必須是**可靠（sound）的**——任何無法讀取的指令、不透明替換或混合回傳都會作為屏障並產生 `Unknown`（偽陽性將會解參考非指標）。呼叫端向前追蹤去向（fate walk）則在互斥的控制流程分支之間採用**非消去（non-killing）**策略，使回傳的可變借用（例如 `MapEntry.or_insert_with`）絕不會被誤判為區域性的內容讀取。
- **作為引數傳遞的欄位參考**：原生 `RefField` 降階可為區域讀取器保留已載入的欄位值，同時維護一份個別名（per-alias）的執行時期輔助紀錄以保存原始欄位位址（覆寫時清除、`Mov` 時傳播）。純量參考、不安全參考與唯寫可變參數會接收原始欄位位址，使原地替換（`swap`、`replace`）能直接更新擁有者記錄的欄位。
- **泛型適配器與窄步幅**：單一多型適配器（如 `EnumerateIter.next` 或 `SkipIter.next`）會針對異質的內部迭代器（具備 8 位元組槽的 `List<Int>` 與具備 1 位元組步幅的 `&[Byte]`）進行動態分派。任何靜態呼叫端規則都無法跨越任意深度的適配器復原已抹除的窄步幅；窄元素參考的傳遞需要承載體層級的寬度中繼資料，而非呼叫端的猜測。

---

## 4. 值複製合約 {#value-copy-contract}

### 心智模型 {#mental-model-2}

在 Verum 中，複製一個值會保留來源端，並授予目標端對每一個擁有（owned）元件的獨立所有權。所有權邊界完全由**已解析的型別宣告**（由 `CloneTyped` 帶入 `verum_vbc::copy_plan` 的 `TypeRef`）決定，絕不從簡短型別名稱、堆積標頭或原始指標形態進行推論。

```verum
type Document is {
    title: Text,
    tags: List<Text>,
    owner: Shared<Text>,
};

fn duplicate_doc(src: Document) -> (Document, Document) {
    let independent = src;                  // 位置複製 -> CloneTyped：
                                            //   title 與 tags 皆進行深層複製；
                                            //   owner 保留相同的 Shared<Text> 配置。
    let fresh = Document {                  // 新建立的暫時值 -> 直接移動，無額外複製。
        title: "Draft",
        tags: ["spec"],
        owner: src.owner,                   // 對 Shared<Text> 的位置複製 -> 原子性保留 (+1)。
    };
    (independent, fresh)
}
```

### 核心複製規則 {#core-copy-rules}

1. **位置複製、暫時值轉移**：具名繫結（包含 `self`）與明確解參考（`*r`）在其型別允許複製時會進行複製；新建立的暫時值則直接移動至其目標。仿射（affine）與線性（linear）擁有者會轉移其義務，而非呼叫 `CloneTyped`。
2. **擁有元件依宣告型別複製**：記錄、元組、作用中的和型別酬載、固定陣列、`Text`、`List<T>`、`Deque<T>` 與 `Map<K, V>` 會配置獨立的擁有儲存空間，並透過 `copy_plan` 遞迴複製每一個擁有的子項目。
3. **共享所有權維持共享**：複製 `Shared<T>` 會透過 `RetainCopy` 保留現有配置（原子遞增 1）。複製 `Weak<T>` 會增加一名觀察者（原子遞增 2，以保留在酬載銷毀期間使用的強群組低位聲明位元）。即使在最後一個強控制代碼卸除之後，`Weak<T>` 仍可被複製，且一律升級為 `Maybe.None`。
4. **參考維持為參考**：複製 `&T`、`&checked T` 或 `&unsafe T` 只會複製參考描述元及其限定詞，不會複製或延長所指對象的生命週期。
5. **權限優先於複製**：仿射或線性資源、可變參考、未解析的型別宣告，或捕捉了非擁有環境的閉包，絕不會因其執行時期表示而獲得複製權限。一般的值複製絕不會呼叫使用者自訂的 `Clone` 方法。

### 七個語法複製位置 {#the-seven-syntactic-copy-positions}

VBC 程式碼生成會在七個語法邊界發出攜帶宣告的 `CloneTyped`（外加當沒有使用者方法覆寫適用時，經過檢查的結構性 `.clone()` 呼叫）：

| # | 複製位置 | Verum 範例 | 語意 |
|---|---|---|---|
| 1 | 區域繫結 | `let b = a;` | 複製位置 `a`；轉移新建立的暫時值 |
| 2 | 指派 | `b = a;` | 將位置 `a` 複製至目標槽 `b` |
| 3 | 記錄欄位 / 簡寫 | `Holder { value }` | 將具名位置複製至擁有的欄位儲存空間 |
| 4 | 和型別酬載 / 變體欄位 | `Choice.Value(value)` | 將酬載複製至作用中的變體儲存空間 |
| 5 | 急切傳值呼叫引數 | `fn consume(v: Holder)` / `async fn` / `CallM` | 在呼叫邊界複製可複製的位置；被呼叫端清點並清理值參數 |
| 6 | 投射的參數結果 | `fn take_item(h: Holder) -> Item { h.item }` | 在外層參數清理執行前，複製投射出來的欄位/元素 |
| 7 | 泛型擁有交接與陣列重複 | `[seed; count]`（`count > 1`）或泛型 `T` 位置 | 在具體型別見證（witness）下複製每個槽；單一元素重複則直接移動 |

區塊尾部交接由 `ResultDemand` 控制：當外層運算式消費區塊的尾部值且該尾部命名了一個區域繫結時，該繫結會轉移至結果暫存器而不會觸發過早的詞法 `DropRef`；當區塊的值被丟棄時（例如運算式陳述句或迴圈主體），該區域變數仍保留正常的範疇清理。

### 儲存操作與交易保證 {#storage-operations-transactional-guarantees}

| 宣告形態 | `CloneTyped` 儲存操作 |
|---|---|
| 純量或立即值 `Text` 編碼 | 不需堆積配置，直接保留承載體值 |
| 堆積 `Text` 記錄 | 為已初始化前綴配置獨立的記錄與位元組緩衝區（省略剩餘容量）；由產生者儲存收據驗證 |
| 參考（`&T`、`&checked T`、`&unsafe T`） | 保留參考與限定詞，不走訪所指對象 |
| 可呼叫物件（`fn(...) -> ...`） | 在保留承載體前，驗證確切的空環境產生者與語意簽章；拒絕未擁有的捕捉 |
| 記錄或元組 | 配置獨立儲存空間並複製每一個擁有的欄位 |
| 和型別 | 將作用中且已宣告的變體酬載複製至獨立儲存空間 |
| 固定陣列 `[T; N]` | 依據元素宣告複製確切 `N` 個元素（檢查讀取授權、作用中範圍、格式與確切長度） |
| 已登錄的 `List<T>` 或 `Deque<T>` | 配置獨立的支援儲存空間並複製已初始化的元素 |
| 已登錄的 `Map<K, V>` | 配置獨立的表並複製已佔用的鍵與值 |
| 已登錄的 `Shared<T>` / `Weak<T>` | 配置淺層控制代碼包裝器，並透過 `RetainCopy` 原子性地保留計數器（跨原生降階保留槽寫入授權） |

每一次 `CloneTyped` 執行皆具備**交易性（transactional）**：

- 儲存驗證與所有新的酬載配置都會在任何共享控制代碼保留遞增執行**之前**完成。
- 結果僅在每次保留皆成功後才公開；若發生任何失敗，新配置的儲存空間會被釋放，且僅回復當前交易的保留遞增。
- 重複出現的擁有子項目會獨立複製；經由擁有儲存空間的循環會被拒絕（`CopyFailure::OwnedCycle`），而經由 `Shared<T>` 或參考的循環則不會被走訪。
- 失敗代碼（`InvalidStorage`、`OwnedCycle`、`WorkLimit`、`AllocationLimit`、`AllocationFailure`、`RetainRefused`、`RollbackFailure`）絕不會退回至淺層別名（shallow aliasing）。
- 固定寬度的原始記憶體寫入（`store_byte`、`store_i32`、`store_i64` 與原始 `*ptr = v`）會追蹤所尋址槽的去向，並在 Tier 1 AOT 與 Tier 0 中原生強制執行區域唯讀借用授權，拒絕透過衍生自不可變借用的指標進行寫入。

---

## 5. FFI 位元組緩衝區合約 {#ffi-byte-buffer-contract}

### 心智模型 {#mental-model-3}

外部 C 與作業系統 API 預期連續的原始位元組（`void*`、`const uint8_t*`），而泛型 Verum 容器儲存的則是經過 NaN 封裝的 8 位元組 `Value` 槽。要安全地跨越 FFI 邊界，必須依賴**緊密排列的位元組陣列（packed byte arrays）**、**保留步幅的切片（reserved-stride slices）**以及**接受切片的包裝器簽章**。

```verum
@ffi("libSystem.B.dylib")
extern {
    fn read(fd: Int32, buf: &unsafe Byte, count: Int) -> Int;
}

// 規則：FFI 包裝器接受 &[Byte] / &mut [Byte]，並在內部擷取原始指標。
public fn safe_read(fd: Int32, buf: &mut [Byte]) -> Int {
    read(fd, buf.as_mut_ptr() as &unsafe Byte, buf.len())
}

public fn read_chunk(fd: Int32) -> Int {
    // 規則：明確標註 [Byte; N] 以配置緊密排列的 TypeId::U8 儲存空間。
    let mut scratch: [Byte; 1024] = [0_u8; 1024];
    safe_read(fd, &mut scratch[..])
}
```

### 緊密排列的 `[Byte; N]` 與 NaN 封裝的 `List<Byte>` {#packed-byte-n-vs-nan-boxed-list}

| 形式 | 支援表示 | 元素步幅 | 是否可安全作為 C `void*`？ |
|---|---|---|---|
| `let mut b: [Byte; N] = [0_u8; N];` | 緊密排列的 `NewByteArray`（`0x30`、`TypeId::U8`） | `1 byte` 連續 | **是** |
| `let mut b = [0_u8; N];`（未標註） | 泛型 `List`（`TypeId::LIST`） | `8 bytes`（NaN 封裝的 `Value` 槽） | **否**（會破壞 AOT；需要封送處理 marshalling） |

Tier 0 與 Tier 1 在緊密陣列周圍放置配置中繼資料的方式也有所不同：

- **Tier 0 直譯器**：`heap.alloc` 會在前方加上 `ObjectHeader`；物件參考指向標頭基底，而連續的位元組酬載則始於 `base + OBJECT_HEADER_SIZE`。
- **Tier 1 LLVM AOT**：`verum_cbgr_allocate` 會將 32 位元組的 `AllocationHeader` 置於回傳的使用者指標**後方**（`user_ptr - 32`）。從使用者指標往正偏移讀取即可直接取得酬載位元組，且 `[T; N]` 的編譯時期長度 `N` 會在 `.len()`、`is_empty()`、`len(x)`、`&a[..]`、`a[..]` 與 `&a` 等處由前端折疊（fold）。

### 保留步幅的 `FatRef<T>` 配置 {#reserved-stride-fatref-layout}

未定尺寸（unsized）的切片會以 32 位元組的 `FatRef<T>` 描述元（`core/mem/fat_ref.vr`，`@repr(C, size(32), align(8))`）在 VBC 之間傳遞：

```text
Offset   Size   Field              Meaning
------   ----   -----              -------
0x00     8 B    ptr                連續資料指標（base + header 或支援資料）
0x08     4 B    generation         預期的 CBGR 配置世代
0x0C     4 B    epoch_and_caps     位元 0..15：權能 | 位元 16..31：紀元
0x10     8 B    metadata           元素計數（切片）或 vtable 指標（dyn）
0x18     4 B    offset_from_base   從配置基底算起的位元組偏移（子切片）
0x1C     4 B    reserved           儲存格式：0 = Value 槽、1/2/4/8 = 緊密整數、
                                   0x84/0x88 = 緊密 Float32/Float64
```

`RefSlice` 與切片消費者（`Unslice`、`SliceLen`、`Subslice`、`SplitAt`、`SliceGet`）皆查詢同一個統一容器分類器（`emit_container_view`），涵蓋標準 24 位元組切片單元（`{data@0, len@8, elem@16}`）、標記為 `BYTE_SLICE` 的封裝（由 `Text.as_bytes()` 產生）以及 `List` 物件，同時只要陣列型別在靜態上已知，就會遵守前端發射的靜態元素步幅。

### 指標擷取、去尺寸化與記錄借用 {#pointer-extraction-unsizing-and-record-borrowing}

- **子切片強制轉型**：對任何 `[T; N]` 使用單純的 `&arr` / `&mut arr`，會透過 `RefSlice` 去尺寸化（unsize）為與 `&arr[..]` / `&mut arr[..]` 完全相同的帶步幅標籤 `FatRef`。在 FFI 邊界上撰寫 `&buf[..]` / `&mut buf[..]` 仍是最清晰的寫法。
- **`.as_ptr()` / `.as_mut_ptr()`**：在 `&[Byte]` / `&mut [Byte]` 子切片與緊密排列的 `[Byte; N]` 陣列上，皆會回傳連續的第一個元素資料指標。
- **絕不可對切片進行 `transmute`**：`transmute(slice)` 會重新詮釋 32 位元組 `FatRef` 描述元的位元，而非擷取 `slice.ptr`，進而導致 C 端寫入毀損描述元本身而非緩衝區。
- **安全包裝器應接受切片，絕不接受原始指標**：安全的 FFI 輔助函式應接收 `&[Byte]` / `&mut [Byte]`，並在包裝器內部呼叫 `.as_ptr()` / `.as_mut_ptr()`。
- **純量與記錄並非無型別的位元組緩衝區**：絕不可為了原始 `void*` 酬載而將 `&scalar as &unsafe Byte` 或 `&record as &unsafe Byte` 進行轉型——請將無型別位元組序列化至緊密排列的 `[Byte; N]` 中。對於具型別的 C 結構，請宣告 `@repr(C)`：指標欄位存取 `(*p).field` 會使用目標 ABI 的位元組偏移，而借用由布林值與整數欄位構成的具體 `@repr(C)` 記錄之固定簽章外部呼叫，則會將其 Verum 字組槽封裝至對齊的 C 暫存結構中，並在回傳時將可變欄位複製回原處。
- **原始指標別名的可變輸出參數（out-parameter）**：對型別為原始指標別名（例如 `type Handle is *mut Byte;` 或 `PthreadT`）的可變區域變數或參數取用 `&mut handle as *mut Handle` 時，所尋址的是該繫結的堆疊槽而非儲存於其中的指標值，使 C 輸出參數（`*mut Handle`）能在兩個階層中乾淨地將控制代碼寫回，同時保留對 `&ptr` 的不可變借用檢查。

### 跨平台 `sockaddr` 配置 {#per-platform-sockaddr-layout}

Socket 位址序列化（`core/net/udp.vr` 與 `core/net/tcp.vr` 中的 `serialize_socket_addr` 與 `deserialize_socket_addr`）必須符合目標核心的位元組配置：

| 偏移量 | BSD / macOS（`sockaddr_in`） | Linux / Windows（`sockaddr_in`） |
|---|---|---|
| `0` | `sin_len`（IPv4 為 `16`，IPv6 為 `28`） | `sin_family` 低位元組（`AF_INET` / `AF_INET6`） |
| `1` | `sin_family`（`AF_INET` / `AF_INET6`） | `sin_family` 高位元組（`0`） |
| `2..3` | `sin_port`（大端序 big-endian） | `sin_port`（大端序 big-endian） |
| `4..7` | `sin_addr`（4 個 IPv4 八位元組） | `sin_addr`（4 個 IPv4 八位元組） |
| `8..15` | `sin_zero`（8 個零位元組） | `sin_zero`（8 個零位元組） |

在 macOS 上讀取位元組 `0` 會得到 `sin_len`（`16`）而非 `AF_INET`；透過受平台條件閘控的 `@cfg(target_os = ...)` 分支可確保序列化與反序列化皆與核心一致。

---

## 6. 跨目標降階不變量（`target_triple.rs`） {#cross-target-lowering}

LLVM IR 發射中的每一項跨平台決策——系統呼叫編號、`sockaddr` 配置、socket 選項常數、`errno` 存取器、futex 原語與指標合理性堆積下限（heap floor）——**都必須檢視 LLVM 模組的目標三元組（target triple）**，絕不可使用編譯器主機端 Rust 的 `#[cfg(target_os = "...")]` 或 `#[cfg(target_arch = "...")]` 閘控。

:::warning{title="主機端 #[cfg] 閘控會破壞交叉編譯"}
主機端的 `#[cfg(target_os = "...")]` 是在編譯 `verum_codegen` 本身時繫結的，而非在降階使用者程式時繫結。若以 macOS 編譯器為 Linux aarch64 產生目標碼，將會錯誤發出 Darwin 的 `libSystem` 呼叫與 Darwin `CLOCK_MONOTONIC` 常數，而非 Linux 的 `svc #0` 系統呼叫（aarch64 上為 `SYS_clock_gettime = 113`，x86_64 上為 `228`）；而以 Linux 編譯器為 Darwin 產生目標碼時，則會將原始 Linux 核心陷阱（trap）發射至 Mach-O 二進位檔中。
:::

`crates/verum_codegen/src/llvm/target_triple.rs` 是唯一的標準檢視 API：

| 輔助 API | 範疇 | 選取內容 |
|---|---|---|
| `target_is_linux(module)` | LLVM `Module` | 直接 `syscall` / `svc #0` 的無 libc 降階 |
| `target_is_darwin(module)` | LLVM `Module` | Apple `libSystem.B.dylib` ABI（`macos`、`ios`、`tvos`、`watchos`） |
| `target_is_windows(module)` | LLVM `Module` | `kernel32.dll` + `ntdll.dll` ABI |
| `target_is_freebsd(module)` / `target_is_bsd(module)` | LLVM `Module` | BSD ABI 家族（`freebsd`、`openbsd`、`netbsd`、`dragonfly`） |
| `target_is_x86_64(module)` / `target_is_aarch64(module)` | LLVM `Module` | 架構專屬的系統呼叫表與指令降階 |
| `target_supports_native_futex(module)` | LLVM `Module` | Darwin `__ulock_wait`/`__ulock_wake` 或 Linux x86_64/aarch64 `SYS_futex` |
| `heap_floor(module)` | LLVM `Module` | 指標合理性下限（Darwin 上為 `0x1_0000_0000`；其餘平台為 `0x1_0000`） |
| `triple_str_is_*` / `triple_str_os_family(triple)` | 原始三元組字串 | 模組前連結器旗標與執行時期選取 |

---

## 延伸閱讀 {#see-also}

- [VBC 位元組碼](/zh-tw/docs/architecture/vbc-bytecode)——指令編碼、擴充操作碼表與位元組碼傳輸格式。
- [CBGR 內部機制](/zh-tw/docs/architecture/cbgr-internals)——`AllocationHeader`、`ThinRef<T>`、`FatRef<T>` 與世代檢查機制。
- [程式碼生成](/zh-tw/docs/architecture/codegen)——Tier 1 VBC 至 LLVM 降階管線。
- [無 libc 架構](/zh-tw/docs/architecture/no-libc-architecture)——嚴格的產生程式作業系統邊界與驗證工作流程。
- [標準程式庫環狀架構](/zh-tw/docs/architecture/stdlib-ring-architecture)——`core/` 的九環分層與 `.vbca` 預編譯。
