---
sidebar_position: 5
title: CBGR 內部實作
description: "Verum 文件：CBGR 內部實作。"
locale: "zh-tw"
canonicalId: "architecture/cbgr-internals"
canonicalSha256: "f143a7102b3349dc"
slug: "/zh-tw/docs/architecture/cbgr-internals"
---

# CBGR 內部實作 {#cbgr-internals}

本頁涵蓋 CBGR（基於權能與世代的參考，Counter-Based Generation References）背後的執行期記憶體配置、驗證序列與編譯期升級分析。若要了解面向使用者的模型，請參閱[語言 → CBGR](/zh-tw/docs/language/cbgr)。

## 快速開始 {#quick-start}

跨越函式邊界傳遞受管共享借用（`&SlotCounter`）與可變借用（`&mut SlotCounter`），直接觀察 CBGR 參考語意：

```verum
/// Managed CBGR reference (`&T`) and mutable borrow (`&mut T`) checked across function boundaries.
type SlotCounter is { value: Int };

fn read_count(c: &SlotCounter) -> Int {
    c.value
}

fn bump(c: &mut SlotCounter, delta: Int) {
    c.value = c.value + delta;
}

fn main() {
    let mut c = SlotCounter { value: 10 };
    bump(&mut c, 5);
    assert_eq(read_count(&c), 15);
    print(f"cbgr counter value={read_count(&c)}");
}
```

## 資料結構 {#data-structures}

### AllocationHeader {#allocationheader}

32 位元組，緊接在每個受 CBGR 追蹤的堆積負載（payload）之前，並以 32 位元組對齊（在 x86_64 與 aarch64 上相當於 **64 位元組快取線的一半**）。Tier 0 直譯器與 Tier 1 AOT 執行期共享這份單一的規範配置，其宣告於 `core/mem/header.vr`，並由 `crates/verum_common/src/layout.rs` 中的 `ALLOCATION_HEADER_*` 偏移量常數固定。

```verum
// core/mem/header.vr
@repr(C, align(32))
public type AllocationHeader is {
    size: UInt32,            // 偏移量  0 (4 B) — 負載大小（位元組，不含標頭）
    alignment: UInt16,       // 偏移量  4 (2 B) — 請求的使用者對齊（已驗證 ≤ 4096）
    base_offset: UInt16,     // 偏移量  6 (2 B) — 標頭位址 − malloc 基底位址（前部鬆弛空間）
    generation: UInt32,      // 偏移量  8 (4 B) — CBGR 世代計數器（原子性）
    epoch_and_caps: UInt32,  // 偏移量 12 (4 B) — 緊密封裝：紀元（低 16 位元）+ 權能（高 16 位元）
    type_id: UInt32,         // 偏移量 16 (4 B) — 執行期型別識別碼
    flags: UInt32,           // 偏移量 20 (4 B) — 配置狀態旗標
    ref_count: UInt32,       // 偏移量 24 (4 B) — 原子性參考計數（初始為 1）
    total: UInt32,           // 偏移量 28 (4 B) — 完整 malloc 範圍（前部鬆弛空間 + 32 + 使用者大小）
};
```

`generation`（偏移量 8）與 `epoch_and_caps`（偏移量 12）相鄰位於 8 位元組邊界上，因此 `load_generation_epoch_combined()` 可以在熱路徑上以單次 64 位元 `Acquire` 原子載入同時讀取兩者。釋放配置（deallocation）與撤銷（revocation）會以 `Release`/`AcqRel` 記憶體序更新標頭，以在不額外插入完整記憶體屏障（full fence）的情況下保證讀取端的可見性。

### ThinRef\<T\> {#thinref}

16 位元組（可放入兩個 64 位元暫存器）。用於 Tier 0（`&T`）與 Tier 1（`&checked T`）的具大小型別 `T`；Tier 2（`&unsafe T`）則會降階為 8 位元組的原始指標。

```verum
// core/mem/thin_ref.vr
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,          // 偏移量  0 (8 B) — 指向使用者負載的指標（標頭位於 ptr - 32）
    generation: UInt32,      // 偏移量  8 (4 B) — 預期的世代計數器
    epoch_and_caps: UInt32,  // 偏移量 12 (4 B) — 權能（位元 0–15）+ 紀元（位元 16–31）
};
```

### FatRef\<T\> {#fatref}

32 位元組（64 位元組快取線的一半）。用於無大小型別 `T`（切片、`dyn` 協定物件），或是用於攜帶相對於基底配置位元組偏移量的子切片視圖（subslice view）。

```verum
// core/mem/fat_ref.vr
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,         // 偏移量  0 (8 B) — 指向使用者負載的指標
    generation: UInt32,        // 偏移量  8 (4 B) — 預期的世代計數器
    epoch_and_caps: UInt32,    // 偏移量 12 (4 B) — 權能（位元 0–15）+ 紀元（位元 16–31）
    metadata: Int,             // 偏移量 16 (8 B) — 切片長度或 dyn vtable 指標
    offset_from_base: UInt32,  // 偏移量 24 (4 B) — 相對於基底配置的位元組偏移量（用於子切片）
    reserved: UInt32,          // 偏移量 28 (4 B) — 切片儲存格式（0 = 值槽，1/2/4/8 = 緊密整數，0x84/0x88 = 緊密浮點數）
};
```

## 檢查序列 {#check-sequence}

由於使用者負載從 `AllocationHeader` 之後 32 位元組處開始（`HEADER_SIZE = 32`），且 `generation` 位於標頭內的偏移量 `+8`，因此 `header.generation` 位於 **`user_ptr - 24`**（`-32 + 8`）。

```verum
// 與 core/mem/header.vr 相符的概念性快速路徑檢查
unsafe fn validate_thin_ref<T>(r: ThinRef<T>) -> &unsafe T {
    let header = AllocationHeader.from_user_ptr(r.ptr as &unsafe Byte);
    if header.load_generation() != r.generation {
        panic("use-after-free detected: CBGR generation mismatch");
    }
    r.ptr
}
```

在 x86_64 上，世代檢查快速路徑會降階為：

```asm
    mov    rax, [rdi]                 ; 載入 r.ptr（使用者負載，位於 AllocationHeader 之後 32 位元組）
    mov    ecx, [rax - 24]            ; 載入 header.generation（32 位元組標頭內的偏移量 +8）
    cmp    ecx, [rdi + 8]             ; 與 r.generation 比較
    jne    .uaf_handler
    ret
```

CBGR 驗證快速路徑的設計目標為每次 Tier 0 解參考的延遲預算 **`< 15 ns`**（且在 AOT 下，Tier 1 `&checked T` 與 Tier 2 `&unsafe T` 的檢查開銷為 `0 ns`）。

## 配置器 {#allocator}

標準程式庫的記憶體層（`core/mem/segment.vr`、`core/mem/size_class.vr`、`core/mem/allocator.vr`）採用類似 Mimalloc 的分段堆積設計：

- **區段**（`MemSegment`）：32 MiB 的虛擬記憶體區域，劃分為 64 KiB 切片並延遲提交（lazily committed）。
- **分頁**（Page）：區段內的 64 KiB slab 分頁；每個分頁服務單一大小等級（size class）。
- **大小等級**（`core/mem/size_class.vr`）：73 個貯體（`BIN_COUNT = 73`），從 8 位元組到 5 MiB 以約 12.5% 的間隔分佈，並以第 73 號貯體處理超大直接配置。
- **每執行緒本地堆積**（`AllocatorLocalHeap`）：用於無鎖快速路徑配置與遠端釋放排空（remote-free draining）的執行緒本地快取。

釋放物件的流程：
1. 原子性地撤銷 `header.generation`（將其遞增，並透過推進紀元處理迴繞）。
2. 透過 `core/mem/hazard.vr` 協調回收（retirement）：
   - `Heap<T>.drop` 會檢查快速路徑謂詞 `hazard_domain_active()`（`TABLE != 0`）。當沒有任何執行緒發布險象指標（hazard pointer）時，它會直接執行 `@intrinsic("heap_slot_drop", self.ptr)` 與 `cbgr_dealloc`；當險象網域處於作用中時，則會委派給 `retire_cbgr_with_drop(ptr, drop_fn)`，撤銷世代（`cbgr_invalidate`、`SeqCst`），並在仍有任何存活的 `HazardGuard` / `ThinRefGuard<T>` 保護 `ptr` 時延後執行負載解構與實體記憶體釋放。
   - `cbgr_dealloc` 透過 `retire_cbgr_raw(ptr)` 路由：當沒有作用中的險象網域時走快速路徑直接進入 `cbgr_deallocate`；否則撤銷世代（`cbgr_invalidate`），並在 `ptr` 仍受險象指標保護時延後實體釋放。
   - 若在 `ptr` 受保護期間因記憶體不足（OOM）導致無法配置 `RetiredNode`，`retire_cbgr_raw` 與 `retire_cbgr_with_drop` 皆會維持該配置處於已撤銷且洩漏的狀態，而不會從 `Drop` 展開（unwind）或釋放受保護的區塊。

全程序範圍的險象網域（`GLOBAL_HAZARD_DOMAIN` / `HazardDomain`）維護最多 `MAX_THREADS = 256` 個以快取線對齊的執行緒列，每列包含 `HAZARD_POINTERS_PER_THREAD = 8` 個原子指標槽，以及一個在達到 `RETIRED_THRESHOLD = 64` 時批次掃描的無鎖回收串列（或透過 `force_reclaim_all()` 與 `cleanup_thread_hazards()` 隨需回收）。讀取端可以透過 `acquire_hazard` 明確發布 CBGR 配置、重新檢查其來源，並保留 `affine` 的 `HazardGuard`（`ptr`、`is_protecting`、`release`、`release_in_place`、`Drop`）直到最後一次存取；而從共享發布位置移除配置的擁有者則將其傳遞給 `retire_hazard(ptr, size)`。受保護的讀取端與進行回收的擁有者都必須遵循此協定。

透過 `ThinRef<T>.try_deref` 與 `deref_thin` 進行的受檢查解參考，會在所有執行分層（包含 AOT）上於執行完整的世代與紀元驗證前先發布 `SeqCst` 險象指標，並回傳一個具作用域限制的 `affine` `ThinRefGuard<T>`（實作 `Deref<Target = T>`、`as_ref`、`as_ptr`、`release` 與 `Drop`）。卸除（drop）`ThinRefGuard<T>` 會呼叫 `HazardGuard.release_in_place()`，清除險象槽（`SeqCst`），並在 `RETIRED_COUNT != 0` 時執行 `force_reclaim_all()`，使延後的負載解構與實體釋放在最後一個保護守衛釋放時具確定性地完成回收，同時衍生出的借用（derived borrows）在靜態上仍受限於該守衛的作用域。

## 世代計數迴繞 {#generation-wraparound}

世代為 32 位元（`GEN_INITIAL = 1` 至 `GEN_MAX = 0xFFFF_FFFE`，保留 `0` 作為 `GEN_UNALLOCATED`），在同一槽位經過約 42.9 億次配置後可能會發生迴繞。

**解決方案**：16 位元紀元（`UInt16`），儲存於 `AllocationHeader.epoch_and_caps`（偏移量 12）的低 16 位元，並鏡像於 `ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps` 的高 16 位元。當 `AllocationHeader.increment_generation` 達到 `GEN_MAX` 時，它會：

1. 透過對 `epoch_and_caps` 執行 CAS 迴圈原子性地遞增 16 位元紀元（保留高 16 位元的權能遮罩，並在 `UInt16` 於 `0xFFFF` 溢位時直接觸發 panic，而非靜默迴繞並造成 ABA 別名問題）。
2. 透過 CAS 將 `generation` 重設回 `GEN_INITIAL`。
3. 通知全域紀元管理器（`core/mem/epoch.vr` 中的 `core.mem.epoch.notify_generation_wraparound`）。

任何攜帶先前記元的過時參考（stale reference），即使 32 位元世代計數器再次達到相同數值，在其下一次解參考時仍會驗證失敗。

## 權能位元 {#capability-bits}

16 位元 `capabilities` 欄位的低 8 位元（位於 `AllocationHeader.epoch_and_caps` 的高 16 位元，以及 `ThinRef.epoch_and_caps` / `FatRef.epoch_and_caps` 的低 16 位元）編碼了一個單調衰減的記憶體權能集合（定義於 `core/mem/capability.vr` 的 `MemCapability`）：

| 位元 | 名稱 | 意義 |
|-----|------|------|
| 0 | `CAP_READ` | 允許讀取（對於存活參考永遠設定） |
| 1 | `CAP_WRITE` | 允許寫入 |
| 2 | `CAP_EXECUTE` | 目標可被呼叫（函式指標） |
| 3 | `CAP_DELEGATE` | 此參考可建立子參考 |
| 4 | `CAP_REVOKE` | 持有者可撤銷流通中的副本 |
| 5 | `CAP_BORROWED` | 此為借用，而非擁有者 |
| 6 | `CAP_MUTABLE` | `&mut` 語意（獨占存取） |
| 7 | `CAP_NO_ESCAPE` | 最佳化提示：不會逃逸出函式 |

**單調衰減（Monotonic attenuation）**：當參考四處傳遞時，權能只能被*移除*——例如 `Database.readonly()` 轉換會清除一次 `CAP_WRITE`，而其結果永遠無法重新取得寫入權能。編譯器會在每個轉換點強制執行此規則，而執行期標頭衰減（`AllocationHeader.attenuate_capabilities`）則套用原子 `fetch_and` 遮罩，使並行執行緒無法恢復已移除的位元。

受寫入保護的分派會檢查所需位元：

```verum
assert(has_capability(caps, CAP_WRITE));
```

此檢查會降階為單一個位元 AND 運算與條件分支指令。

## 編譯期分析套件 {#compile-time-analysis-suite}

讓編譯器得以發出 `&checked T` 而非預設 Tier 0 `&T` 的分層決策，來自 `verum_cbgr` 中的一系列分析：

| 模組 | 角色 |
|-----|------|
| `tier_analysis.rs`          | 統一 API — 將下列結果組合成每個參考的分層決策 |
| `escape_analysis.rs`        | 前向資料流分析；四種狀態：`NoEscape`、`MayEscape`、`Escapes`、`Unknown` |
| `escape_categories.rs`      | 以來源（provenance）資料細化 `Escapes`，用於 SBGL 決策 |
| `ownership_analysis.rs`     | 追蹤每個參考的移動（move）/ 借用（borrow）/ 消耗（consume） |
| `concurrency_analysis.rs`   | 由 `Send`/`Sync` 驅動的資料競爭偵測 |
| `lifetime_analysis.rs`      | 傳統借用檢查 |
| `nll_analysis.rs`           | 非詞法生命週期（細粒度區域推導） |
| `polonius_analysis.rs`      | 針對困難情境的 Polonius 風格來源追蹤 |
| `dominance_analysis.rs`     | 基於支配樹（dominator）的升級分析 |
| `points_to_analysis.rs`     | Andersen 風格的指向圖（points-to graph） |
| `smt_alias_verification.rs` | 當其他分析無法確定時，由 SMT 支援的別名證明 |

管線會將參考依序送經各項分析，產生記錄每個 `RefId` 決策的 `TierAnalysisResult`，以及用於最佳化器分層分佈報告的統計資料。

### 升級規則 {#promotion-rule}

只有被歸類為 `NoEscape` 的參考才有資格進行 SBGL（stack-backed generation-less，堆疊支援無世代）升級。`MayEscape` 與 `Escapes` 仍維持在 Tier 0。當純語法分析無法得出結論時，`smt_alias_verification.rs` 會詢問 SMT 求解器兩個參考是否可能構成別名——任何無法證明為非別名的情況都會退回至 Tier 0。

## 延遲預算 {#latency-budgets}

CBGR 圍繞著嚴格的使用者可見延遲與記憶體預算進行工程設計：

| 操作 | 設計預算 | 備註 |
|-----|---------|------|
| Tier 0 `&T` 解參考檢查 | `< 15 ns` | 針對 `[ptr - 24]` 的 `header.generation` 執行單次載入-比較-分支（或對 `generation` + `epoch_and_caps` 執行合併的 64 位元載入）。 |
| Tier 1 `&checked T` 解參考 | `0 ns` 檢查開銷 | 經編譯期逃逸/支配分析升級後的直接載入。 |
| Tier 2 `&unsafe T` 解參考 | `0 ns` 檢查開銷 | 在 `unsafe` 內進行原始 8 位元組指標載入。 |
| 記憶體開銷 | `< 5%` 目標 | 32 位元組 `AllocationHeader`（半條快取線）+ 16 位元組 `ThinRef<T>`。 |
| 配置 / 釋放快速路徑 | 每執行緒無鎖 | 由 `AllocatorLocalHeap` 64 KiB 分頁提供服務，並在釋放時以原子方式遞增 `generation`。 |

## VBC 分層操作碼 {#vbc-tier-opcodes}

每個分層皆對應獨立的 VBC 指令，因此分層決策會一路貫穿至位元組碼——Tier 0 直譯器與 Tier 1 AOT 降階管線讀取的是同一組操作碼：

| 操作碼 | 助記碼 | 意義 |
|-------|-------|------|
| 0x70 | `Ref`           | Tier 0 不可變借用 |
| 0x71 | `RefMut`        | Tier 0 可變借用 |
| 0x72 | `Deref`         | 附帶 CBGR 驗證的解參考 |
| 0x73 | `DerefMut`      | 附帶驗證的可變解參考 |
| 0x74 | `ChkRef`        | 明確的驗證檢查（守衛） |
| 0x75 | `RefChecked`    | Tier 1 — 編譯器證明安全，在 AOT 下為 0 ns 檢查開銷 |
| 0x76 | `RefUnsafe`     | Tier 2 — 不安全，在 AOT 下為 0 ns 檢查開銷 |
| 0x77 | `DropRef`       | 卸除參考（僅作記帳） |
| 0x7A | `RefLocal`      | 具型別的堆疊區域純量參考（AOT 中的 alloca 位址） |
| 0x7B | `RefObj`        | 具型別的堆積物件參考（AOT 中的指標透傳） |
| 0x7C | `RefCheckedMut` | Tier 1 可變參考 |
| 0x7D | `RefUnsafeMut`  | Tier 2 可變參考 |

### 各執行模式下的分層行為 {#tier-behaviour-across-execution-modes}

| 模式 | Tier 0 解參考 | Tier 1 解參考 | Tier 2 解參考 |
|-----|--------------|--------------|--------------|
| Tier 0 直譯器 | 完整檢查 | 完整檢查（安全優先） | 完整檢查（安全優先） |
| Tier 1 AOT（LLVM，debug） | 完整檢查 | 直接載入 | 直接載入 |
| Tier 1 AOT（LLVM，release） | 完整檢查，若逃逸分析證明安全則予以消除 | 直接載入 | 直接載入 |

直譯器刻意對*每一次*解參考進行驗證，無論其分層為何——它是預設安全（safe-by-default）的執行器。Tier 1 與 Tier 2 在 Tier 1 LLVM AOT 下提供 0 ns 檢查消除效益，此時檢查已在靜態上被證明為可省略。正式環境執行使用這兩個分層（Tier 0 VBC 直譯器與 Tier 1 LLVM AOT，以及用於 GPU 核心的 MLIR AOT）；`verum_compiler` 與 `verum_codegen::mlir::jit` 中存在實驗性的 JIT 進入點，用於互動式開發而非作為正式環境執行分層。

### MLIR 降階 {#mlir-lowering}

`verum` MLIR 方言（dialect）對應於 VBC CBGR 操作（`crates/verum_codegen/src/mlir/dialect/cbgr.rs`）：

```
verum.cbgr_alloc         / verum.cbgr_realloc
verum.cbgr_check         / verum.cbgr_get_gen     / verum.cbgr_inc_gen
verum.cbgr_deref         / verum.cbgr_deref_unchecked
verum.cbgr_store         / verum.cbgr_drop
verum.cbgr_borrow_scope  / verum.cbgr_borrow_yield
verum.cbgr_promote       / verum.cbgr_demote      / verum.cbgr_escape_annotate
```

在 LLVM 降階（`crates/verum_codegen/src/llvm/vbc_lowering.rs`）中，每個 `verum_vbc::types::CbgrTier` 會映射至對應的 `RefTier`：

- `CbgrTier::Tier0`（`RefTier::Tier0`）— 受管參考；發出針對 `core/mem` 標頭契約的完整驗證。
- `CbgrTier::Tier1`（`RefTier::Tier1`）— 編譯器證明安全的 `&checked T`；降階為不帶世代檢查的直接載入。
- `CbgrTier::Tier2`（`RefTier::Tier2`）— 程式設計師證明的 `&unsafe T`；降階為未經檢查的原始載入。

## 執行緒與並行 {#threads-and-concurrency}

CBGR 旨在使快速路徑保持無鎖：

- 每執行緒本地堆積可避免競爭。
- 世代採用原子載入（在 x86_64 TSO 上無需記憶體屏障）。
- 險象指標（`core/mem/hazard.vr`）保護並行讀取端免於過早回收。

在弱序架構（aarch64）上，解參考時的 `Acquire` 記憶體序與釋放/撤銷時的 `Release`/`AcqRel` 記憶體序提供了所需的跨執行緒可見性。

## 分析組態旋鈕 {#analysis-configuration-knobs}

CBGR 在每個靜態分析 pass 中提供一致的組態介面。**下方列出的每個閘門皆由消費端程式碼實際遵循**，並由對應分析器模組內的單元測試固定——對使用者的契約即為「設定欄位，觀察差異」。

這些組態共享一致的結構：

* 每個 `*Config` 皆附帶適用於正式環境的預設值。
* 當同一組態具備多種立場（積極 vs 保守 vs 停用）時，會透過工廠建構函式公開。
* 若存在結果結構體，它會透過 `*()` 存取子（accessor）鏡像組態的布林值，使診斷建構器無需重新讀取分析器的內部狀態。
* `min_confidence` 類型的閾值欄位會以相同方式過濾每個警告類別（每個偵測器執行一次集中套用的過濾 pass）。
* 預設為 `0` 的 `max_*` 上限欄位表示「無限制」；任何正值皆會以可能遺漏被截斷尾端條目為代價來限制分析成本（已於分析器原始碼中就地記錄）。

### `LifetimeAnalysisConfig` {#lifetimeanalysisconfig}

| 欄位 | 預設值 | 所閘控的行為 |
|-----|-------|------------|
| `infer_lifetimes` | `true` | 第 1 階段（為每個參考建立生命週期）。當為 `false` 時，分析器完全跳過第 1 階段；下游階段會看到空的 `ref_lifetimes` 映射。供從上游 IR 匯入生命週期 ID 的嵌入端使用。 |
| `check_outlives` | `true` | 第 4 階段（約束求解）。當為 `false` 時，仍會輸出約束向量（自行驅動求解器的呼叫端可消費它），但 `violations` 保持為空且 `stats.constraints_solved == 0`。 |
| `detailed_diagnostics` | `true` | 透過 `LifetimeAnalysisResult.detailed_diagnostics()` 公開。診斷建構器會查閱此旗標以決定採用詳盡模式（span / 區域 / 鏈結細節）或精簡模式（單行摘要）進行呈現。 |
| `max_iterations` | `1000` | 活躍性（liveness）定點迴圈的上限。防止病態 CFG 導致無止盡的分析時間。 |

### `NllConfig` {#nllconfig}

| 欄位 | 預設值 | 所閘控的行為 |
|-----|-------|------------|
| `two_phase_borrows` | `true` | 透過 `NllAnalysisResult.two_phase_borrows_enabled()` 公開。診斷建構器在解釋單階段借用拒絕時會查閱此旗標——當為 `false` 時，訊息可建議啟用兩階段借用作為修正；當為 `true` 時，該拒絕屬於結構性問題。 |
| `polonius_mode` | `false` | 透過 `NllAnalysisResult.polonius_mode()` 公開。為結果加上標記，以供下游 Polonius 來源追蹤消費。 |
| `max_iterations` | `1000` | 活躍性與約束求解器兩者定點迴圈的上限。 |
| `detailed_diagnostics` | `true` | 透過 `NllAnalysisResult.detailed_diagnostics()` 公開，用於選擇詳盡或精簡呈現。 |

### `OwnershipAnalysisConfig` {#ownershipanalysisconfig}

| 欄位 | 預設值 | 所閘控的行為 |
|-----|-------|------------|
| `track_stack` | `false` | 當為 `false` 時，`AllocationKind::Stack` 配置會從分析中略過（堆疊生命週期是結構性的，而非堆積風格）。 |
| `track_temporaries` | `false` | 與 `track_stack` 相同形式，針對 `AllocationKind::Temporary`（運算式結果配置）。需要追蹤它們的嵌入端可選擇開啟。 |
| `detect_leaks` | `true` | 洩漏偵測 pass。當為 `false` 時，無論分析狀態為何，洩漏警告清單皆為空。 |
| `min_confidence` | `0.5` | 過濾所有 `confidence` 低於閾值的警告類別（重複釋放、釋放後使用、洩漏）。 |
| `max_blocks` | `0`（無限制） | 限制 `extract_allocation_sites` 中的 CFG 區塊走訪上限。權衡：以可能遺漏被截斷尾端中的配置為代價，換取有界的分析成本。 |

### `PoloniusConfig` {#poloniusconfig}

| 欄位 | 預設值 | 所閘控的行為 |
|-----|-------|------------|
| `max_iterations` | `1000` | `compute_output_facts` 中 Datalog 風格定點迴圈的上限。 |
| `location_sensitive` | `true` | 透過 `PoloniusAnalysisResult.is_location_sensitive()` 公開。診斷建構器在解釋借用（loan）拒絕時會查閱此旗標——當為 `false` 時，訊息可建議啟用位置敏感分析作為修正；當為 `true` 時，該拒絕屬於結構性問題。 |
| `check_moves` | `true` | 透過 `PoloniusAnalysisResult.check_moves_enabled()` 公開。將分析器與 `MoveTracker` 整合包裝的下游消費端在查閱追蹤器前會先檢查此旗標——`false` 會將移動錯誤類別從診斷介面中抑制。 |

### `EscapeAnalysisConfig` {#escapeanalysisconfig}

| 欄位 | 預設值 | 所閘控的行為 |
|-----|-------|------------|
| `enable_interprocedural` | `true` | 跨函式逃逸分析。停用時會退回至單函式保守結果。 |
| `max_iterations` | `100` | 跨程序定點迴圈的上限。 |

### `AbstractionConfig`（路徑敏感謂詞抽象） {#abstractionconfig-path-sensitive-predicate-abstraction}

| 欄位 | 預設值 | 所閘控的行為 |
|-----|-------|------------|
| `max_abstraction_level` | `4` | 限制 `abstract_predicate` 所請求的抽象層級上限。數值越高 → 越積極（精確度越低）。 |
| `path_threshold` | `50` | 當路徑數量低於此值時，`merge_similar_paths` 會略過合併作業。 |
| `use_z3_equivalence` | `true` | 閘控 `check_equivalence_z3`。當為 `false` 時，該方法不呼叫 SMT 層即回傳保守的「不可證明等價」答案（統計計數器仍會遞增）。透過 `z3_equivalence_enabled()` 公開。 |
| `use_subsumption` | `true` | 對稱地閘控 `check_subsumption_z3`。透過 `subsumption_enabled()` 公開。 |
| `use_widening` | `true` | `abstract_level3` 的主開關。當為 `false` 時，第 3 層退回至第 2 層（不執行拓寬，widening）——以深層巢狀迴圈收斂較慢為代價保留精確度。透過 `widening_enabled()` 公開。 |
| `widening_threshold` | `3` | 當啟用拓寬時：在同一個謂詞雜湊上經過此疊代次數後進行拓寬。 |
| `max_cache_size` | `10000` | 限制抽象 / 等價 / 包含（subsumption）快取的大小上限，以限制長時間執行時的記憶體成長。 |
| `incremental_merging` | `true` | 透過 `incremental_merging_enabled()` 公開。產生路徑清單的外部列舉器會查閱此旗標，以決定是在產生路徑時即時摺疊進合併器（遞增模式），或是累積完整清單後於結尾一次合併。 |

### `PromotionConfig` {#promotionconfig}

| 欄位 | 預設值 | 所閘控的行為 |
|-----|-------|------------|
| `enable_promotion` | `true` | 主開關。當為 `false` 時，無論分析結果為何，所有參考皆退回至 `KeepManagedConservative`。 |
| `extra_conservative` | `false` | 為升級判定加入跨 async/await 與例外路徑的安全檢查。`aggressive()` 會清除此旗標；`conservative()` 則會設定之。 |
| `allow_heap_promotion` | `false` | 當為 `false`（預設）時，即使支配分析與逃逸分析皆核准，`is_stack_allocated == false` 的參考仍會退回至 `KeepManagedConservative`。這是安全的預設值——以堆積為根（heap-rooted）的升級需要分析器尚未針對該參考產生的額外活躍性分析。`PromotionConfig::aggressive()` 會將其翻轉為 `true`。 |
| `confidence_threshold` | `0.95` | 記錄於升級組態上的資訊性信心閾值。 |

便利建構函式：

| 建構函式 | 效果 |
|---------|------|
| `default()` | 啟用，並採用安全的堆積預設值（不允許堆積升級）。 |
| `aggressive()` | 啟用、允許堆積升級、較低的信心閾值（0.80）。 |
| `conservative()` | 啟用、設定 `extra_conservative` 以及嚴格的信心閾值（0.99）。 |
| `disabled()` | 主開關關閉——所有參考皆維持受管理狀態。 |

### `ConcurrencyAnalysisConfig` {#concurrencyanalysisconfig}

| 欄位 | 預設值 | 所閘控的行為 |
|-----|-------|------------|
| `detect_data_races` | `true` | 競爭偵測 pass。`false` 會回傳空的資料競爭警告清單。 |
| `detect_deadlocks` | `true` | 鎖循環偵測。`false` 會回傳空的死結警告清單。 |
| `check_thread_safety` | `true` | Send/Sync 介面掃描。 |
| `min_confidence` | `0.5` | 過濾所有 `confidence` 低於閾值的警告。 |
| `max_accesses` | `0`（無限制） | 限制分析器的記憶體存取清單上限。一旦達到上限，`extract_accesses` 即提早返回。 |

### `EnhancedContextConfig`（上下文敏感分析） {#enhancedcontextconfig-context-sensitive-analysis}

| 欄位 | 預設值 | 所閘控的行為 |
|-----|-------|------------|
| `flow_sensitive` | `false` | 透過 `ContextSensitiveAnalyzer.flow_sensitive_enabled()` 公開。維護每流（per-flow）狀態的下游分析會查閱此旗標，以決定安裝或略過流狀態映射。 |
| `adaptive_depth` | `false` | 當為 `true` 時，`with_config` 會安裝 `AdaptiveDepthPolicy::new(default_depth, max_depth)`，使相依槽位發揮作用。透過 `adaptive_depth_enabled()` 公開。 |
| `compression` | `false` | 當為 `true` 時，若尚未設定壓縮器，`with_config` 會安裝一個新的 `ContextCompressor`；先前存在的自訂壓縮器則會保留。透過 `compression_enabled()` 公開。 |
| `default_depth` | `3` | 當 `adaptive_depth == false` 時使用的預設分析深度。透過 `default_depth()` 公開。 |
| `max_depth` | `10` | 上下文深度的硬性上限（安全檢查）。透過 `max_depth()` 公開。 |

便利建構函式 `EnhancedContextConfig::all_enabled()` 會將三個布林值翻轉為 `true` 並保留深度預設值（`3` / `10`）。在全新的 `ContextSensitiveAnalyzer::new()` 上呼叫 `with_config(EnhancedContextConfig::all_enabled())`，會產生與 `with_all_enhancements()` 建構函式相同的有效形態——自動安裝 `depth_policy` 與壓縮器。

### `ParallelConfig`（上下文敏感並行分析） {#parallelconfig-context-sensitive-parallel-analysis}

| 欄位 | 預設值 | 所閘控的行為 |
|-----|-------|------------|
| `threshold` | `10` | 只有當輸入大小達到此值時，`should_parallelize` 才會回傳 `true`。低於閾值時，`analyze_parallel` 會循序執行。 |
| `max_threads` | `0`（rayon 預設） | 當 `> 0` 時，`analyze_parallel` 會在呼叫期間安裝一個受限於該數量工作執行緒的自訂 `rayon::ThreadPool`。若執行緒池建置失敗，則退回至全域執行緒池。 |
| `work_stealing` | `true` | 文件化的立場。Rayon 的底層排程器始終採用工作竊取（work-stealing）；`work_stealing_enabled()` 存取子存在於此，供呈現所宣告立場的診斷工具使用。 |

### `ValueTrackingConfig`（用於逃逸細化的具體數值追蹤） {#valuetrackingconfig-concrete-value-tracking-for-escape-refinement}

| 欄位 | 預設值 | 所閘控的行為 |
|-----|-------|------------|
| `enable_constant_propagation` | `true` | `propagate_constant` 中的具體數值寫入、`propagate_binop` 內的常數快速路徑，以及 `propagate_phi` 中的合併為具體數值路徑。當為 `false` 時，不記錄具體狀態；下游常數摺疊不會看到任何結果。 |
| `enable_range_analysis` | `true` | `propagate_binop` 內的範圍細化分支。當為 `false` 時，完全略過範圍計算。 |
| `enable_symbolic_execution` | `true` | `propagate_constant`、`propagate_binop` 與 `propagate_phi` 中的符號鏡像寫入。當為 `false` 時，不建構 `SymbolicValue`。 |
| `max_iterations` | `100` | `track_concrete_values_with_config` 中的工作清單疊代上限。限制病態 CFG 的分析成本；一旦超過，傳播即停止並保留目前為止所記錄的區塊狀態（盡力而為的部分結果）。 |

這三個領域閘門彼此獨立——選擇退出常數追蹤仍會保持符號與範圍追蹤處於啟用狀態（反之亦然），讓呼叫端能建置精確的每項分析成本 / 精確度設定檔。此組態會在建構 `ValuePropagator` 或驅動增強型逃逸分析器時傳入；兩者皆遵循相同的 `ValueTrackingConfig` 結構，並透過其工作清單統一傳遞這些閘門。

### `DiagnosticsConfig` {#diagnosticsconfig}

| 欄位 | 預設值 | 所閘控的行為 |
|-----|-------|------------|
| `file_name` | `<source>` | 呈現診斷訊息時使用的 span 來源檔名。 |
| `include_tier_reasons` | `true` | 將 Tier 0 原因（逃逸種類、支配狀態等）作為附註附上。 |
| `confidence_threshold` | `0.7` | 抑制 `confidence` 低於閾值的警告。 |
| `include_help` | `true` | 附上規範的修正建議（fix-it suggestion）。 |
| `include_doc_urls` | `true` | 附上 `verum-lang.org/errors/<code>` URL。 |

### 接線測試（效果證明） {#wire-up-tests-proof-of-effect}

上方列出的每個閘門，在其所屬的分析器模組中皆有對應的單元測試，用以斷言該欄位所記載的效果：

| 模組 | 接線測試 |
|-----|---------|
| `lifetime_analysis`    | `infer_lifetimes_false_skips_phase_1`、`check_outlives_false_returns_empty_violation_list`、`detailed_diagnostics_flows_to_result` |
| `nll_analysis`         | `nll_config_flows_to_result`（涵蓋三個布林值的 8 格真值表） |
| `ownership_analysis`   | `min_confidence_filters_low_confidence_warnings`、`max_blocks_caps_extraction_walk` |
| `concurrency_analysis` | `min_confidence_filters_low_confidence_warnings`、`max_accesses_caps_extraction` |
| `polonius_analysis`    | `polonius_config_flows_to_result`（涵蓋兩個布林值的 4 格真值表） |
| `predicate_abstraction`| `config_accessors_mirror_construction_values`（涵蓋四個布林值的 16 格真值表，位於 `tests/predicate_abstraction_integration_tests.rs`） |
| `context_enhancements` | `enhanced_context_config_drives_dependencies`、`parallel_config_max_threads_round_trips_through_accessor` |
| `promotion_decision`   | `allow_heap_promotion_default_vs_aggressive` |

在本機使用以下指令執行此測試清單：

```bash
cargo test -p verum_cbgr --lib analysis
```

## 另請參閱 {#see-also}

- **[標準程式庫 → mem](/zh-tw/docs/stdlib/mem)** — 面向使用者的 API。
- **[語言 → CBGR](/zh-tw/docs/language/cbgr)** — 程式設計師模型。
- **[執行期分層](/zh-tw/docs/architecture/runtime-tiers)** — 直譯器 / AOT 下的 CBGR。
