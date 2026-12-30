---
sidebar_position: 4
title: "mem（記憶體）"
description: "CBGR（基於權能與世代的參考）— Heap、Shared、配置器與底層操作。"
status: partial
status_detail: "CBGR ThinRef/FatRef 配置、權能遮罩、世代 arena、危險指標（hazard pointer）、epoch 回收機制與配置器大小分類在 core-tests/mem/* 中具備直譯器與原生的 partial 涵蓋率。"
locale: "zh-tw"
canonicalId: "stdlib/mem"
canonicalSha256: "d59bc1d85e947cf5"
slug: "/zh-tw/docs/stdlib/mem"
---

# `core.mem` — 記憶體管理 {#core-mem-memory-management}

`core.mem` 是 **Ring 1（`platform`）** 記憶體管理層，實作 CBGR（基於權能與世代的參考，Capability-Based Generational References）、三層級參考表示法（`ThinRef`、`FatRef`）、權能縮減、epoch 與危險指標回收、世代推進式（bump）arena，以及 Mimalloc 風格的配置器堆疊（`Segment`、73 個大小分類、執行緒區域 `LocalHeap`）。

- **掛載路徑：** `mount core.mem.{...};`（用於根層級重新匯出）或明確子模組，例如 `core.mem.hazard`、`core.mem.capability`、`core.mem.allocator` 與 `core.mem.arena`。
- **何時使用 `core.mem` 與 `core.base`：** 應用程式碼通常透過 [`core.base`](/zh-tw/docs/stdlib/base)（位於 `core.prelude`）中的 `Heap<T>`、`Shared<T>`、`Weak<T>`、`Cow<T>` 及具型別參考進行配置。當需要撰寫自訂配置器、作用域 arena、無鎖（lock-free）危險指標保護的讀取端、權能縮減邏輯或執行期診斷時，請使用 `core.mem`。

## 選擇配置策略 {#choosing-an-allocation-strategy}

| 需求 | 型別 / 模組 | 適用範圍與開銷 |
|---|---|---|
| 單一堆積擁有的值 | `Heap<T>`（`core.base` / prelude） | 唯一擁有者、決定性釋放（drop）、受 CBGR 追蹤 |
| 跨任務共享所有權 | `Shared<T>` / `Weak<T>`（`core.base` / prelude） | 原子參考計數 + 打破循環參照的弱參考 |
| 成批配置並於請求／框架結束時一併釋放 | `GenerationalArena`（`core.mem.arena`） | 快速指標推進式配置 + 整個 arena 的 `reset()` |
| 無鎖並行讀取搭配延遲釋放 | `HazardPointer` / `EpochManager`（`core.mem.{hazard, epoch}`） | 無需全域鎖的安全無鎖回收機制 |
| 縮減原始指標的讀／寫／委派權限 | `CAP_*`、`delegate_capability`（`core.mem.capability`） | 明確的權能位元遮罩檢查 |
| 自訂 slab / 大小分類配置 | `LocalHeap`、`Segment`（`core.mem.allocator`） | 供執行期內部使用的 73 種 Mimalloc 風格大小分類 |

## 快速入門 {#quick-start}

```verum
mount core.mem.{
    GenerationalArena, ArenaConfig,
    CAP_OWNED, CAP_READ_ONLY, delegate_capability, validate_read, validate_write,
};

fn main() {
    let mut arena = GenerationalArena.with_config(ArenaConfig.default());
    let addr = arena.alloc(64);
    assert(addr != 0 && arena.contains_ptr(addr));

    let read_only = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(validate_read(read_only) && !validate_write(read_only));

    arena.reset();
    arena.destroy();
}
```

## 模組狀態 {#module-status}

每個 `core.mem` 原始碼模組在原始碼中都帶有一個 `@arch_module(..., lifecycle: Lifecycle.Definition)` 宣告，並於 `core-tests/mem/` 下配有對應的一致性涵蓋測試。下表記錄各子模組所宣告的生命週期狀態，以及目前在 Tier 0（`--interp`）與 Tier 1（`--aot`）的執行期一致性涵蓋狀況。

| 維度 | 符號 | 意義 |
|---|---|---|
| **Tier** | `--interp` ✓ / `--aot` ✓ | 兩個層級皆有測試該模組的公開介面；`--interp` 為必要條件，`--aot` 則追蹤原生對等性。 |
| **測試涵蓋率** | full / partial / none | 「full」表示 `core-tests/<x>/<y>/` 下已具備單元、性質、整合與迴歸測試套件。 |

### `core.mem` 各模組狀態 {#core-mem-per-module-status}

下表反映每個原始檔中所宣告的 `@arch_module` 生命週期，以及 `core-tests/mem/` 中的測試涵蓋狀態。

| 檔案 | 生命週期 | Tier | 測試 | 備註 |
|---|---|---|---|---|
| `capability.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/capability/` — 權能位元、遮罩與權限縮減（attenuation）定律 |
| `header.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/header/` — 32 位元組 `AllocationHeader` 佈局與世代／epoch 存取器 |
| `size_class.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/size_class/` — 大小分類查找、對齊與分頁標頭大小計算 |
| `thin_ref.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/thin_ref/` — 建構函式欄位來回測試、`.message()` 與 `.eq()` 已於直譯器下涵蓋 |
| `fat_ref.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/fat_ref/` — 32 位元組胖參考（fat reference）佈局與中繼資料存取器 |
| `hazard.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/hazard/` — 即時 `hazard_stats()`、`force_reclaim_all()` 與 `cleanup_thread_hazards()` 於直譯器下通過 |
| `epoch.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/epoch/` — 已涵蓋讀取與寫入介面；epoch 推進與 `current_epoch` 及重設輔助函式共用相同的純量儲存格與原子操作 |
| `allocator.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/allocator/` — 透過 `Heap<T>` / `Shared<T>` 測試靜態結構與即時 `cbgr_alloc` 來回操作；跨邊界 `realloc`、上下文配置器與完整 AOT 掃描仍屬部分涵蓋 |
| `arena.vr` | Definition | partial | full | `core-tests/mem/arena/` — 常數、`ArenaConfig` 建構函式（`default`、`fixed`、`custom`）、`ArenaError` 變體酬載，以及即時分塊增長、快照／還原與重設生命週期 |
| `segment.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/segment/` — Mimalloc 風格的 32 MiB 區塊 |
| `heap.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/heap/` — 執行緒區域快速路徑、即時 `Heap.new`、`HeapError` 變體、`HeapStats` 欄位、`From<SegmentError>` 轉換，以及 OS 熵來源指標編碼金鑰（`init_encoding_keys`、`encoding_keys_are_seeded`） |
| `diagnostics.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/diagnostics/` — 唯讀觀測介面 |
| `cap_audit.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/cap_audit/` — 權能轉換事件 |
| `cap_audit_ring.vr` | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/cap_audit_ring/` — 無鎖（lock-free）SPMC 環狀緩衝區 |
| `mem_raw.vr`（位於 `core.intrinsics.runtime`） | Definition | `--interp` ✓ · `--aot` ✓ | full | `memcpy_addr`/`memmove_addr`/`memset_addr`/`memcmp_addr`/`strlen`/`strcmp` 與原始載入／儲存原語 — 見 `core-tests/intrinsics/` |
| `mod.vr`（模組根目錄） | Definition | `--interp` ✓ · `--aot` pending | full | `core-tests/mem/mod/` — 模組根型別（`UseAfterFreeError`、`RevocationError`、`CbgrTier`）、執行層級存取器，以及透過 `mount core.mem.{Name}` 提供的傘狀重新匯出（包含 `init_encoding_keys` 與 `encoding_keys_are_seeded`） |

當單元、性質、整合與迴歸測試套件在兩個層級上皆通過時，模組即會晉升為 `--interp` ✓ · `--aot` ✓。

### 涵蓋率邊界 {#coverage-boundaries}

聚焦的迭代器控制項在直譯器與原生環境下具有相符的結果：

```verum
let mut s: Int = 0;
for x in xs.iter() { s = s + *x; }
```

這並不代表已涵蓋所有迭代器配接器或建構函式路徑。參考層級、`Heap<T>`、arena 與 epoch 介面具備直譯器一致性測試套件；至於原生環境的涵蓋範圍，仍須針對所使用的特定 API 加以確認。確切範圍請參閱 `core-tests/mem/` 下各模組的一致性測試套件。

## 依檔案劃分的 API 介面 {#file-by-file-api-surface}

| 檔案 | 內容說明 |
|---|---|
| `allocator.vr` | `Allocator` 協定、`cbgr_alloc`/`cbgr_dealloc`/`cbgr_realloc`、`Layout`、`AllocError` |
| `header.vr` | `AllocationHeader`（32 位元組 CBGR 中繼資料）、`MemValidationError` / `ValidationError` 別名、FLAG_* 位元 |
| `thin_ref.vr` | `ThinRef<T>`（16 位元組）、`ThinRefGuard<T>`、`deref_thin` |
| `fat_ref.vr` | `FatRef<T>`（32 位元組） |
| `hazard.vr` | `HazardGuard`、`HazardDomain`、`GLOBAL_HAZARD_DOMAIN`、`HazardStats`、`acquire_hazard`、`retire_hazard`、`retire_cbgr_raw`、`retire_cbgr_with_drop`、`force_reclaim_all`、`cleanup_thread_hazards` |
| `epoch.vr` | `EpochManager` — epoch 追蹤與失效回呼 |
| `capability.vr` | `MemCapability` + `CAP_*` 位元、包含／縮減／委派／撤銷／驗證輔助函式、`pack_epoch_caps` / `unpack_epoch` / `unpack_caps` |
| `arena.vr` | `GenerationalArena`、`ArenaConfig`、`ArenaSnapshot`、`ArenaError` — 具備分塊固定增長與 $O(1)$ 世代失效的位元組推進式（bump）arena |
| `segment.vr` | `Segment` — 32 MiB 虛擬記憶體區域，Mimalloc 風格 |
| `size_class.vr` | 73 個區間（bin）的大小分類表（Mimalloc 風格）；`size_to_bin` / `bin_to_size` / `aligned_size` |
| `heap.vr` | `LocalHeap` — 執行緒區域配置；`init_encoding_keys` / `encoding_keys_are_seeded` 可用串列（freelist）指標編碼金鑰 |
| `diagnostics.vr` | 唯讀 `MemHeaderView` 觀測介面；`live_allocations` |
| `cap_audit.vr` | `CapEvent` 權能轉換事件型別 |
| `cap_audit_ring.vr` | 供 `CapEvent` 使用的無鎖 SPMC 環狀緩衝區；`record_revoke` / `record_attenuate` / `record_ref_*` / `record_gen_bump` |
| `mem_raw.vr`（位於 `core.intrinsics.runtime`，非 `core.mem`） | `memcpy_addr`、`memmove_addr`、`memset_addr`、`memcmp_addr`、`strlen`、`strcmp` — 全部皆接收記憶體位址 |

---

## 參考 — 三層級架構 {#references-three-tiers}

### `ThinRef<T>` — 16 位元組 {#thinref-16-bytes}

```verum
@repr(C, size(16), align(8))
public type ThinRef<T> is {
    ptr: &unsafe T,
    generation: UInt32,
    epoch_and_caps: UInt32,   // 位元 0-15：權能旗標；位元 16-31：epoch
};
```

當 `T: Sized` 時用於 `&T`。`generation` 與 `epoch_and_caps` 在建立參考時即固定；CBGR 檢查會在驗證期間將它們與該配置的 `AllocationHeader` 進行比對。原生驗證會在配置登錄表的儲存桶鎖（bucket lock）保護下檢查存活配置成員資格，然後才讀取非零世代、epoch 以及快照與目前權能的交集 — 即使配置器已釋放作業系統分頁，也能防止存取錯誤。透過 `ThinRef<T>.try_deref(&self)` 或 `deref_thin` 進行受檢解參考時，會傳回一個具有作用域限制的 `affine` `ThinRefGuard<T>`，在釋放（drop）之前於所有讀取操作期間保留其已發布的危險指標插槽（hazard slot）。

此參考採用**權能在低位、epoch 在高位**的封裝方式：`pack_epoch_caps`（`capability.vr`）為 `((epoch as UInt32) << 16) | (caps as UInt32)`。請使用 `unpack_epoch` / `unpack_caps`，或參考上的 `.epoch()` / `.capabilities()` 存取器來讀取它們，不要手動進行位元平移。

### `FatRef<T>` — 32 位元組 {#fatref-32-bytes}

```verum
@repr(C, size(32), align(8))
public type FatRef<T> is {
    ptr: &unsafe Byte,        // 抹除為 Byte；元素型別保留於 `T` 中
    generation: UInt32,
    epoch_and_caps: UInt32,   // 位元 0-15：權能；位元 16-31：epoch
    metadata: Int,            // 切片長度、dyn-協定 vtable 指標等
    offset_from_base: UInt32, // 內部參考時為非零值
    reserved: UInt32,         // 切片儲存格式
};
```

切片快照會儲存其元素數量與相對於原始配置的位元組偏移量。其儲存格式記錄元素在記憶體中的間隔距離：零代表八位元組值插槽（value slot），`1`、`2`、`4` 與 `8` 代表緊湊封裝（packed）的整數，而 `0x84` 與 `0x88` 則代表緊湊封裝的浮點數。協定物件（protocol object）的中繼資料則保存其 vtable 指標。切片操作接受 `FatRef<[T]>`。

對於存活的 CBGR 配置，不安全的 `fat_ref_from_heap` 建構函式會從配置標頭讀取世代、epoch 與目前的權限。呼叫端需提供已初始化的元素數量、請求的權限以及實際的儲存格式。`slice_view` 與 `split_at` 會保留該識別資訊並以位元組為單位計算偏移量，巢狀切片亦同。

存取元素時請傳入原始的具型別後備儲存（backing）。`read_element` 會複製實作 `Copy` 的型別值。兩個存取訪客（visitor）皆接收一個單元素切片，`with_element` 為共享借用，`with_element_mut` 為獨佔借用。在此範例中，寫入操作會作用於原始後備儲存的索引 3。

```verum
mount core.mem.UseAfterFreeError;
mount core.mem.fat_ref.{FatRef, read_element, slice_view, with_element_mut};

fn set_in_subslice(
    snapshot: &FatRef<[Byte]>, backing: &mut [Byte],
) -> Result<Byte, UseAfterFreeError> {
    let part = slice_view(snapshot, 2, 3)?;
    with_element_mut(&part, backing, 1, |cell: &mut [Byte]| { cell[0] = 42_u8; })?;
    read_element(&part, backing, 1)
}
```

撤銷（revocation）同樣會借用原始後備儲存。若具備撤銷權限，`snapshot.revoke(backing)` 會使該世代的每個複本與子切片全部失效。重複撤銷則會傳回錯誤。

實體載體（carrier）具有上述的記憶體佈局。諸如 `FatRef<[Int]>.size` 之類的位元組碼查詢需要此 C 表示法的目標佈局證據；缺乏該證據的映像會回報 `unresolved declared type layout`。

### `AllocationHeader` — 32 位元組，快取線對齊 {#allocationheader-32-bytes-cache-aligned}

```verum
@repr(C, align(32))
public type AllocationHeader is {
    size:           UInt32,   // 偏移  0 — 酬載位元組數，不含標頭
    alignment:      UInt16,   // 偏移  4 — 請求的對齊（驗證 <= 4096）
    base_offset:    UInt16,   // 偏移  6 — 標頭位址 - malloc 基底位址
    generation:     UInt32,   // 偏移  8 — 原子；釋放時遞增（高頻熱區）
    epoch_and_caps: UInt32,   // 偏移 12 — 原子；epoch 在低位，caps 在高位
    type_id:        UInt32,   // 偏移 16
    flags:          UInt32,   // 偏移 20
    ref_count:      UInt32,   // 偏移 24 — 原子；配置起始值為 1
    total:          UInt32,   // 偏移 28 — 前置鬆弛區 + 標頭 + 酬載
};
```

精確為 32 位元組、32 位元組對齊，且欄位順序即為位元組順序 — 在小端序（little-endian）目標平台上，`ALLOCATION_HEADER_EPOCH_OFFSET`（12）與 `_CAPABILITIES_OFFSET`（14）會直接索引至標頭的 `epoch_and_caps`。此配置標頭的表示法與參考快照不同。請透過 `load_epoch()` 與 `load_capabilities()` 讀取標頭欄位；參考的封裝／解封輔助函式僅適用於 ThinRef 與 FatRef 快照。

每個受 CBGR 追蹤的配置前端都會附帶此標頭。標頭位於與物件相同的快取線中（或相鄰），因此 CBGR 檢查通常會命中熱 L1 快取。

### 參考驗證 {#reference-validation}

安全存取要求配置中繼資料在整個驗證與後續記憶體存取期間保持存活。對於存活的配置，檢查會比對參考的非零世代與 epoch 與配置標頭是否相符，接著將參考的權能與擁有者目前的權能取交集。讀取需要 Read 權能；修改則同時需要 Write 權能。已撤銷的權能無法透過從較舊快照建立欄位參考來恢復。

在 Tier 1 原生 AOT 中，CBGR 驗證（`verum_cbgr_validate_ref`、`verum_cbgr_check`、`verum_cbgr_check_write`、`verum_cbgr_check_fat`）與撤銷（`verum_cbgr_invalidate`）會在讀取世代、epoch 或權能欄位之前，先於配置登錄表的儲存桶鎖下驗證存活配置成員資格。在鎖定下檢查成員資格可防止在已解除映射或已釋放的配置（包括大型由 OS 解除映射的分頁）上發生錯誤，並消除並行淘汰時的 TOCTOU 競爭，且無需訊號遮罩或未受檢的驗證後標頭讀取。直譯器同樣會在讀取橋接配置（bridge-allocation）標頭前檢查其配置登錄表。

執行期設計目標是將單次 CBGR 檢查控制在 15 ns 以下。這是一項效能預算目標，並非對所有後端的保證，亦非記憶體安全性的形式化證明。

---

## `Heap<T>` — 獨佔擁有的配置 {#heap-unique-owned-allocation}

`Heap<T>` 與 `Shared<T>` 宣告於 `core.base.memory`，而非 `core.mem` — 請從 `core.base` 引入它們（`mount core.base.{Heap, Shared};`）。此處一併說明是因為它們的佈局採用 CBGR 三元組（`ptr`、`generation`、`epoch`），且對它們執行的每項操作都會經過 `core.mem` 的配置器。

```verum
Heap.new(value) -> Heap<T>                      // 記憶體不足時觸發 panic
Heap.new_default() -> Heap<T>                   // T: Default
Heap.new_zeroed() -> Heap<T>
Heap.try_new(value) -> Result<Heap<T>, AllocError>
Heap.from_raw(ptr: &unsafe mut T) -> Heap<T>    // 不安全（unsafe）
```

### 所有權 {#ownership}

`Heap<T>` 具有仿射（affine）擁有者。傳值引數會轉移該所有權；以 `&Heap<T>` 或 `&mut Heap<T>` 借用時，所有權仍保留於呼叫端。諸如 `let item = Heap.new(value)` 之類的推斷繫結，與明確標註型別的繫結具備相同的所有權契約。

`into_raw` 會將配置的所有權轉移給呼叫端。若要回收它，請將該完全相同的指標以原始元素型別恰好傳給 `Heap.from_raw` 一次。

Heap 可以擁有函式或閉包。其儲存的簽章包含參數與回傳型別、所需的上下文，以及該函式是否可暫停（suspend）。期望不同簽章的操作會在儲存的回呼釋放之前失敗。閉包會維持其捕捉值的存活，直到最後一個擁有者將其釋放為止。

`List<Heap<T>>` 擁有插入其中的每個配置。將具名的 heap 值傳給 `push` 會轉移釋放該配置的責任，即使在串列被讀取前提交函式就已返回亦然。

### 內省 {#introspection}

```verum
h.as_ref() -> &T                   h.as_mut() -> &mut T
h.into_inner() -> T                h.into_raw() -> &unsafe mut T
h.leak() -> &mut T                 // 刻意洩漏；傳回靜態生命週期的可變參考
h.generation() -> UInt32
h.epoch() -> UInt16
h.capabilities() -> UInt16
h.is_valid() -> Bool
h.is_allocated() / h.is_freed() -> Bool
h.header_generation() / h.header_epoch() / h.header_size()
h.current_epoch() -> UInt16        // 標頭的 epoch，而非參考的 epoch
```

### 實作協定 {#implements}

`Deref`、`DerefMut`、`Drop`、`Clone`（若 `T: Clone`）、`Debug`、`Display`（兩者皆於 `T` 實作時提供）、`Eq`、`Ord`、`Hash`、`Default`（若 `T: Default`）。

已宣告的 `Heap<T>.clone()` 實作會配置一個新的 `Heap`，其中包含 `T.clone()` 的結果。這個新配置並不會使該結果具備遞迴獨立性：巢狀參考與 `Shared` 控制代碼仍保留各自複製契約所指定的共享語意。參閱[複製深度](/zh-tw/docs/language/memory-model#copy-depth)；單靠 `T: Clone` 並不能保證深層隔離的快照，也不代表每個後端皆支援。

直譯器會以載體佈局診斷訊息拒絕在其原生 CBGR 配置上明確呼叫 `Heap.clone()`；原生 CBGR 配置在直譯器中不支援 `Heap.clone()`。
[直譯器載體檢查](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/src/interpreter/dispatch_table/handlers/method_dispatch.rs)。

---

## `Shared<T>` — 原子參考計數 {#shared-atomically-ref-counted}

每次成功呼叫 `Shared.new(value)` 都會建立一個獨立的配置。複製控制代碼會為同一個配置增加一個強擁有者。若 `s` 起初為唯一擁有者，對於 `let copy = s.clone();`，`s.ptr_eq(&copy)` 會傳回 `true`。強計數（strong count）會從一升至二，並在 `copy` 離開作用域時降回一。

若某模組宣告了自訂的 `Shared<T>`，可以使用 `mount core.base.memory.Shared as SharedAllocation;` 來匯入標準型別。在該模組中，`SharedAllocation.new(37)` 會呼叫標準建構函式，而 `Shared.new(36)` 則會呼叫區域宣告的建構函式。

```verum
Shared.new(value) -> Shared<T>
Shared.try_new(value) -> Result<Shared<T>, AllocError>
Shared.new_default() -> Shared<T>               // T: Default

s.clone() -> Shared<T>              // 遞增參考計數
s.downgrade() -> Weak<T>            // 不會遞增強計數
s.strong_count() -> Int
s.weak_count() -> Int
s.is_unique() -> Bool               // strong == 1；不代表 weak 的狀態
s.get_mut() -> Maybe<&mut T>        // 當 strong == 1 且 weak == 0 時傳回 Some
s.make_unique() -> &mut T           // 寫入時複製（clone-on-write）；T: Clone
s.try_unwrap() -> Result<T, Shared<T>>          // 唯一時傳回 Ok
s.ptr_eq(&other) -> Bool            // 相同配置，而非相同值
s.borrow() -> &T                    s.borrow_mut() -> &mut T
s.generation() -> UInt32            s.epoch() -> UInt16
```

這兩個條件有所不同：在呼叫一次 `downgrade()` 之後，`is_unique()` 仍為 `true`（強計數依然為 1），而 `get_mut()` 則會傳回 `Maybe.None`，因為此時存在一個弱參考（weak）觀察者。

`Weak<T>` 帶有相同的三元組，且不會維持值的存活：

```verum
Weak.from(&shared) -> Weak<T>
w.upgrade() -> Maybe<Shared<T>>     // 目標仍存活時傳回 Some
w.is_alive() -> Bool
w.strong_count() -> Int             w.weak_count() -> Int
```

複製弱參考控制代碼會使 `weak_count()` 加一；釋放該複本則會減少一個觀察者。在最後一個強擁有者釋放之後，該配置仍可供其他觀察者檢查狀態，此時 `upgrade()` 會傳回 `Maybe.None`。

---

## 配置器協定 {#allocator-protocol}

```verum
type Allocator is protocol {
    fn alloc(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    fn alloc_zeroed(&self, size: Int, align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
    unsafe fn dealloc(&self, ptr: &unsafe Byte) -> Result<(), AllocError>;
    unsafe fn realloc(&self, ptr: &unsafe Byte, old_size: Int, new_size: Int,
               align: Int)
        -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>;
};
```

這個簽章有兩個關鍵設計：

* 協定**分開接收 `size` 與 `align`**，而非接收 `Layout` — `Layout` 是供容器程式碼使用的輔助型別，並不屬於此協定的一部分；
* `alloc` 傳回一個**三元組** `(ptr, generation, epoch)`，而非單純的裸指標。這些正是直接根據配置器的回應建構已驗證之 `ThinRef` 所需的指標、世代（generation）與 epoch 元件，而無須再回頭讀取標頭。

`GlobalAllocator` 是預設實作；它會轉發給下方的 `cbgr_alloc` 等函式。

### `Layout` {#layout}

```verum
type Layout is {
    public size_:  Int,   // 位元組數
    public align_: Int,   // 位元組數（2 的冪次）
};

implement Layout {
    fn new<T>() -> Layout                                   // T.size, T.alignment
    fn from_size_align(size: Int, align: Int) -> Layout     // 輸入無效時觸發 panic
    fn try_from_size_align(size: Int, align: Int)
        -> Result<Layout, AllocError>                        // 可失敗版本
    fn from_size(size: Int) -> Layout                       // 自然對齊
    fn size(&self) -> Int
    fn align(&self) -> Int
    fn repeat(&self, n: Int) -> Layout                      // [T; N] 佈局
    fn try_repeat(&self, n: Int) -> Result<Layout, AllocError>
    fn extend(&self, other: Layout) -> Layout               // 循序佈局
    fn try_extend(&self, other: Layout) -> Result<Layout, AllocError>
}
```

當對齊無效（非正數或非 2 的冪次）或大小為負數時，`from_size_align` 會觸發 panic — 在任何信任邊界（FFI、反序列化輸入）請改用 `try_from_size_align`。

### `AllocError` {#allocerror}

```verum
type AllocError is
    | OutOfMemory        { public requested: Int }
    | InvalidSize        { public size: Int }
    | InvalidAlignment   { public alignment: Int }
    | MmapFailed         { public code: Int }
    | MunmapFailed       { public code: Int }
    | PageExhausted
    | InvalidPointer
    | CapacityOverflow   { public requested: Int }
    | UnsupportedOs      { public op: Text }
    | AllocationTooLarge { public requested: Int, public max_size: Int }
    ;

e.message() -> Text          // 人類可讀訊息
```

實作了 `Display`（透過 `.message()` 路由）、`Debug` 與 `Eq`（逐變體比較；帶有酬載的變體會比較其酬載）。

### 預設配置器 — `cbgr_alloc` {#default-allocator-cbgralloc}

```verum
fn cbgr_alloc(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
fn cbgr_alloc_zeroed(size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
unsafe fn cbgr_dealloc(ptr: &unsafe Byte) -> Result<(), AllocError>
unsafe fn cbgr_realloc(ptr: &unsafe Byte, old_size: Int, new_size: Int, align: Int)
    -> Result<(&unsafe mut Byte, UInt32, UInt16), AllocError>
```

原始釋放與調整大小需要 `unsafe` 作用域。呼叫端必須獨佔擁有該存活區塊、在調整大小時提供其原始大小，並在成功後結束對舊位址的所有使用。調整大小失敗時會保留原有配置可用。`cbgr_dealloc` 會從配置標頭讀取大小。

### 上下文作用域配置器 {#context-scoped-allocator}

函式透過宣告 `using [AllocationContext]` 來使用呼叫端的配置器，並以 `provide AllocationContext = AllocationProvider.new(&allocator as &dyn Allocator);` 繫結實例。巢狀作用域可以提供自己的實例；離開該作用域時會恢復外層的提供者。

`alloc`、`alloc_zeroed` 與 `realloc` 會傳回一個可寫的原始指標、配置世代與 epoch。請將該指標傳回給同一個配置器。對於 `MemStackAllocator`，`reset()` 會使已保留的位元組可供重複使用，而 `shutdown()` 則會釋放後備區塊；請先完成對所有未結指標的使用。該 arena 僅有一個擁有者，釋放（drop）它即會釋放後備區塊。

```verum
mount core.base.result.Result;
mount core.intrinsics.runtime.mem_raw.{load_byte, store_byte};
mount core.mem.allocator.{AllocationContext, AllocationProvider, Allocator, AllocError, GlobalAllocator};

fn write_byte() -> Result<Int, AllocError> using [AllocationContext] {
    let (ptr, _, _) = AllocationContext.alloc_zeroed(8, 8)?;
    store_byte(ptr as Int, 73);
    let value = load_byte(ptr as Int);
    unsafe { AllocationContext.dealloc(ptr) }?;
    Result.Ok(value)
}

fn with_global_allocator() -> Result<Int, AllocError> {
    let global: GlobalAllocator = GlobalAllocator;
    provide AllocationContext = AllocationProvider.new(&global as &dyn Allocator);
    write_byte()
}
```

固定寬度的原始儲存操作（`store_byte`、`store_i32`、`store_i64` 與原始 `*ptr = value`）在 Tier 1 AOT 與 Tier 0 中皆會原生追蹤區域插槽寫入授權，拒絕透過衍生自唯讀借用的指標進行寫入，同時在跨越 `retain_copy` 時保留已持有的配置寫入授權。

### Slab 堆積統計資料 {#slab-heap-statistics}

`AllocatorLocalHeap.new(thread_id)` 會建立一個明確的堆積（與 `TieredAllocator`、`SimpleAllocator` 及 `MemStackAllocator` 並列）。其 `stats() -> AllocStats` 快照會統計成功的配置次數、釋放次數、直接大型映射次數、累計請求位元組數以及目前映射的 slab 分頁數。整個行程範圍的 `mapped_slab_pages()` 則統計跨這些堆積的 slab 映射數。空的分頁可以保持映射以供重複使用；在擁有者上呼叫 `release_empty_pages()` 可收集歸還的插槽並解除空分頁的映射，成功時傳回已釋放的分頁數。

對於直接從 `cbgr_alloc` 或 `cbgr_realloc` 取得的存活區塊，不安全的 `get_header_from_ptr` 可讀取其內嵌的 CBGR 標頭。

---

## 對齊 {#alignment}

```verum
fn align_up(value: Int, align: Int) -> Int      // core.mem.allocator
fn align_down(value: Int, align: Int) -> Int    // core.mem.allocator
fn aligned_size(size: Int, align: Int) -> Int   // core.mem.size_class
```

目前沒有 `is_aligned(value, align)` — 請以 `align_down(value, align) == value` 測試。指標層級的述詞位於 `core.intrinsics.memory`（`ptr_is_aligned`、`ptr_is_aligned_to`）。

---

## 危險指標 {#hazard-pointers}

讀取端呼叫 `acquire_hazard(ptr)`，重新檢查提供該指標的共享來源，並在整個存取期間維持所傳回的 `HazardGuard` 存活。每個執行緒最多可持有八個 guard。釋放（drop）guard 會立即空出其插槽供重複使用，且不限順序；消費型方法 `guard.release()` 則可明確結束保護，而 `guard.release_in_place()` 則會以冪等（idempotent）方式清除發布狀態（由 `ThinRefGuard<T>` 等包裝器的 `Drop` 實作使用）。

擁有端執行緒在恰好呼叫一次 `unsafe { retire_hazard(ptr, size); }` 之前，會先將該配置從共享發布處移除。傳入的區塊必須是從 `core.mem.allocator.cbgr_alloc` 或低階內建函式 `core.intrinsics.runtime.cbgr.cbgr_allocate` 取得，並搭配其原始正數大小。在最後一個保護該位址的 guard 釋放後，掃描程序就會釋放底層的 CBGR 儲存空間。`force_reclaim_all()` 會掃描所有執行緒中待處理的淘汰項目；`cleanup_thread_hazards()` 會釋放呼叫端執行緒的登錄資訊，而仍存活的 guard 會繼續保護其對應的配置。

透過 `ThinRef<T>.try_deref(&self) -> Result<ThinRefGuard<T>, UseAfterFreeError>` 或 `deref_thin<T>(thin: &ThinRef<T>) -> Result<ThinRefGuard<T>, UseAfterFreeError>` 進行受檢解參考時，會傳回作用域受限的 `affine` `ThinRefGuard<T>`（實作 `Deref<Target = T>`、`as_ref`、`as_ptr`、`release` 與 `Drop`）。在拒絕空指標與缺乏讀取權能的情況後，`try_deref` 會先以 `SeqCst` 順序發布一個危險指標，接著在包含 AOT 在內的每個執行層級上執行完整的世代與 epoch 驗證（不會有僅檢查非空的繞過路徑），並在 `ThinRefGuard<T>` 釋放前於所有讀取期間保留該已發布的危險指標插槽。透過 `*guard` 或 `guard.as_ref()` 衍生的借用會靜態繫結於 guard 的作用域（`E312` 會拒絕逃逸的借用）。`Heap<T>.drop` 與 `cbgr_dealloc` 會透過 `core.mem.hazard` 協調淘汰流程：世代會立即遭到撤銷，而酬載解構與實體記憶體釋放則會延遲至所有作用中的危險指標 guard 釋放為止，並在最後一個保護 guard 釋放時確定性地完成回收。

### 危險指標網域、防護控制代碼與 CBGR 淘汰 API {#hazard-domain-guard-and-cbgr-retirement-api}

`HazardGuard`、`HazardStats`、`acquire_hazard`、`retire_hazard`、`hazard_stats` 與 `force_reclaim_all` 於 `core.mem` 重新匯出。`HazardDomain`、`GLOBAL_HAZARD_DOMAIN`、`hazard_domain_active`、`retire_cbgr_raw`、`retire_cbgr_with_drop`、`cleanup_thread_hazards` 以及微調常數則直接從 `core.mem.hazard` 掛載。

```verum
// 全行程危險指標網域控制代碼（從 core.mem.hazard 掛載）
public type HazardDomain is {};
public const GLOBAL_HAZARD_DOMAIN: HazardDomain = HazardDomain {};

implement HazardDomain {
    public fn advance_epoch(&self) -> Int;   // AcqRel fetch-add；傳回先前的 epoch
    public fn current_epoch(&self) -> Int;   // Acquire 載入
}

// 快速路徑檢查：一旦有任何執行緒發布危險指標即為 true
public fn hazard_domain_active() -> Bool;

// 仿射單插槽發布防護控制代碼
public type affine HazardGuard is { ... };

implement HazardGuard {
    public fn ptr(&self) -> &unsafe Byte;
    public fn is_protecting(&self, ptr: &unsafe Byte) -> Bool;
    public fn release(self);
    public fn release_in_place(&mut self);   // 具冪等性；若有待處理的淘汰項目則觸發回收
}

// 取得、淘汰、回收與執行緒清理
public fn acquire_hazard(ptr: &unsafe Byte) -> HazardGuard;
public unsafe fn retire_hazard(ptr: &unsafe Byte, size: Int);
public unsafe fn retire_cbgr_raw(ptr: &unsafe Byte);
public unsafe fn retire_cbgr_with_drop(ptr: &unsafe mut Byte, drop_fn: async fn(&unsafe mut Byte));
public fn force_reclaim_all();
public fn cleanup_thread_hazards();
```

| 函式 | 行為 |
|---|---|
| `retire_hazard(ptr, size)` | 使 CBGR 世代失效並將 `ptr`（來自 `cbgr_alloc` 或 `core.intrinsics.runtime.cbgr.cbgr_allocate`）加入延遲的 `cbgr_deallocate` 佇列；一旦達到 `RETIRED_THRESHOLD` 即觸發 `force_reclaim_all()`。若 `ptr` 為空指標或 `size <= 0` 則觸發 panic。 |
| `retire_cbgr_raw(ptr)` | 由 `cbgr_dealloc` 使用。當沒有啟用的危險指標網域時會直接走快速路徑呼叫 `cbgr_deallocate`；否則先撤銷世代（`SeqCst`），若未受保護則立即釋放，若有任一存活的 `HazardGuard` 釘住 `ptr` 則排入佇列。 |
| `retire_cbgr_with_drop(ptr, drop_fn)` | 由 `Heap<T>.drop` 使用。先撤銷世代（`SeqCst`），接著在未受保護時立即執行 `drop_fn(ptr)` 與 `cbgr_deallocate`，或延遲酬載解構與記憶體釋放直到最後一個保護 guard 釋放為止。 |
| `GLOBAL_HAZARD_DOMAIN.advance_epoch()` / `current_epoch()` | 以原子方式推進或讀取危險指標網域的 epoch 計數器（`AcqRel` / `Acquire`）。 |

### 可觀測性 — `HazardStats` {#observability-hazardstats}

```verum
type HazardStats is {
    protected_count: Int,    // 跨所有執行緒受保護的不重複非空位址數量
    retired_count:   Int,    // 跨所有執行緒待處理的淘汰項目數量
    thread_count:    Int,    // 已登錄的執行緒數量
};

fn hazard_stats() -> HazardStats;

implement HazardStats {
    fn needs_reclaim(&self) -> Bool {
        self.retired_count >= RETIRED_THRESHOLD
    }
    fn estimated_retired_bytes(&self, avg_size: Int) -> Int {
        self.retired_count * avg_size
    }
}
```

### 常數 {#constants}

```verum
const HAZARD_POINTERS_PER_THREAD: Int = 8;      // 每個執行緒的插槽數量
const RETIRED_THRESHOLD:          Int = 64;     // 攤平掃描成本
const MAX_THREADS:                Int = 256;    // 全域上限
```

---

## Epoch 管理器 {#epoch-manager}

全域僅有一個管理器，透過靜態變數 `GLOBAL_EPOCH` 存取，而非透過 `global()` 建構函式：

```verum
static mut GLOBAL_EPOCH: EpochManager;

implement EpochManager {
    fn current_epoch(&self) -> UInt64;
    fn increment_epoch(&mut self) -> UInt64;
    fn wraparound_count(&self) -> Int;
    fn register_callback(&mut self, callback: EpochCallback) -> Int;
    fn unregister_callback(&mut self, id: Int) -> Bool;
    fn register_revocation_callback(&mut self, cb: RevocationCallback) -> Int;
    fn unregister_revocation_callback(&mut self, id: Int) -> Bool;
}

// 針對同一靜態變數的模組層級包裝函式 — 建議優先使用這些函式。
fn current_epoch() -> UInt64
fn wraparound_count() -> Int
fn register_epoch_callback(callback: EpochCallback) -> Int
fn unregister_epoch_callback(id: Int) -> Bool
fn register_revocation_callback(callback: RevocationCallback) -> Int
fn unregister_revocation_callback(id: Int) -> Bool

type EpochCallback is fn(UInt64);
type RevocationCallback is fn(&unsafe Byte, UInt32, UInt32, UInt16);
```

全域 epoch 與迴繞（wraparound）計數器皆從記錄世代變更的同一個管理器讀取。推進（advance）會先更新計數器，再呼叫已註冊的回呼。管理器會在鎖定下拍攝回呼清單的快照，並在呼叫回呼前釋放鎖定。移除回呼可防止其加入後續的快照。

`MemHeaderView.from_header(&header)` 會在建立快照時擷取配置旗標。即使標頭之後有所變更，在該快照上呼叫 `flags()` 仍會傳回所擷取的值。

Epoch 比對是快照驗證的另一個獨立環節。直譯器橋接配置器與原生 CBGR 配置器皆使用有界世代簽發器：配置會在耗盡時拒絕配置而非迴繞，而淘汰配置則會將其世代設為零。明確請求世代同樣使用此簽發器，並在耗盡時引發執行期失敗；它不會撤銷現有配置。這些規則並不會使已釋放的中繼資料變得可以安全存取。

關於標準程式庫的 epoch 管理器：

* 計數器為 **`UInt64`**，但僅有其低 16 位元會進入參考中 — 這就是 `epoch_and_caps` 中 `EPOCH_MAX: UInt16 = 0xFFFF` 的那一半；
* 它僅在有程式碼呼叫 `increment_epoch()` 時才會推進，而非依賴計時器。`DEFAULT_SYNC_INTERVAL = 1000` 指的是每個執行緒的 `EpochCache` 在重新載入之間所經過的**檢查次數**，而非毫秒數。

```verum
type EpochCache is { cached_epoch: UInt64, checks_since_sync: Int,
                     sync_interval: Int };

fn get_thread_epoch_cache() -> &mut EpochCache;
fn cached_epoch() -> UInt64;
fn invalidate_epoch_cache();

// 僅供測試使用的確定性 epoch 控制
fn reset_for_tests();
fn increment_epoch_for_tests() -> UInt64;
```

---

## 權能 {#capabilities}

`core.mem.capability`（於 `core.mem` 完整重新匯出）定義了每個 `ThinRef` 與 `FatRef` 低 16 位元所攜帶的單調權能格（monotonic capability lattice）。權能僅能被縮減（限縮）——一旦移除，若未從更高權限的擁有者建立新參考，便無法恢復該權限。

```verum
// 原始位元旗標，每個權能各佔一位元。
const CAP_READ:      UInt16 = 1 << 0;
const CAP_WRITE:     UInt16 = 1 << 1;
const CAP_EXECUTE:   UInt16 = 1 << 2;
const CAP_DELEGATE:  UInt16 = 1 << 3;
const CAP_REVOKE:    UInt16 = 1 << 4;
const CAP_BORROWED:  UInt16 = 1 << 5;
const CAP_MUTABLE:   UInt16 = 1 << 6;
const CAP_NO_ESCAPE: UInt16 = 1 << 7;
const CAP_ALL:       UInt16 = 0x00FF;   // 位元 8..15 未指派

// 具名組合，以上述位元定義。
const CAP_READ_ONLY:     UInt16 = CAP_READ;
const CAP_READ_WRITE:    UInt16 = CAP_READ | CAP_WRITE;
const CAP_OWNED:         UInt16 = CAP_READ | CAP_WRITE | CAP_DELEGATE
                                | CAP_REVOKE | CAP_MUTABLE;
const CAP_BORROW_SHARED: UInt16 = CAP_READ | CAP_BORROWED;
const CAP_BORROW_MUT:    UInt16 = CAP_READ | CAP_WRITE | CAP_BORROWED
                                | CAP_MUTABLE;
const CAP_EXECUTABLE:    UInt16 = CAP_READ | CAP_EXECUTE;

// 涵蓋八個記憶體權能位元的型別安全包裝。
public type MemCapability is
    | Read | Write | Execute | Delegate
    | Revoke | Borrowed | Mutable | NoEscape
    ;

implement MemCapability {
    public fn to_bit(&self) -> UInt16;
    public fn is_present(&self, flags: UInt16) -> Bool;
}
```

### 權能輔助函式（`core.mem.capability`） {#capability-helpers-core-mem-capability}

以下所有輔助函式皆自 `core.mem` 重新匯出：

| 類別 | 函式 | 語意 |
|---|---|---|
| **包含檢查** | `has_capability(flags: UInt16, cap: UInt16) -> Bool` | 當 `(flags & cap) != 0` 時為 `true`。 |
| **包含檢查** | `has_all_capabilities(flags: UInt16, required: UInt16) -> Bool` | 當 `required` 中的每個位元皆存在於 `flags` 時為 `true`。 |
| **權限縮減** | `attenuate(flags: UInt16, mask: UInt16) -> UInt16` | 僅保留 `flags & mask` 中的位元（單調限縮）。 |
| **權限縮減** | `remove_capability(flags: UInt16, to_remove: UInt16) -> UInt16` | 清除指定位元（`flags & !to_remove`）。 |
| **述詞** | `can_delegate(flags: UInt16) -> Bool` | 測試 `CAP_DELEGATE`。 |
| **述詞** | `can_revoke(flags: UInt16) -> Bool` | 測試 `CAP_REVOKE`。 |
| **述詞** | `is_borrowed(flags: UInt16) -> Bool` | 測試 `CAP_BORROWED`。 |
| **述詞** | `can_mutate(flags: UInt16) -> Bool` | 需要**同時**具備 `CAP_MUTABLE` 與 `CAP_WRITE`。 |
| **述詞** | `can_execute(flags: UInt16) -> Bool` | 測試 `CAP_EXECUTE`。 |
| **委派** | `delegate_capability(parent_caps: UInt16, requested: UInt16) -> Maybe<UInt16>` | 當且僅當 `can_delegate(parent_caps)` 且 `has_all_capabilities(parent_caps, requested)` 時傳回 `Maybe.Some(requested)`；否則傳回 `Maybe.None`。 |
| **撤銷** | `revoke_capability(caps: UInt16, to_revoke: UInt16) -> Maybe<UInt16>` | 當且僅當 `can_revoke(caps)` 時傳回 `Maybe.Some(caps & !to_revoke)`；否則傳回 `Maybe.None`。 |
| **預設組合** | `owned_capabilities() -> UInt16` | 傳回 `CAP_OWNED`。 |
| **預設組合** | `shared_borrow_capabilities() -> UInt16` | 傳回 `CAP_BORROW_SHARED`。 |
| **預設組合** | `mutable_borrow_capabilities() -> UInt16` | 傳回 `CAP_BORROW_MUT`。 |
| **驗證** | `validate_read(flags: UInt16) -> Bool` | 需要 `CAP_READ`。 |
| **驗證** | `validate_write(flags: UInt16) -> Bool` | 需要同時具備 `CAP_WRITE` 與 `CAP_MUTABLE`。 |
| **驗證** | `validate_execute(flags: UInt16) -> Bool` | 需要 `CAP_EXECUTE`。 |
| **封裝** | `pack_epoch_caps(epoch: UInt16, capabilities: UInt16) -> UInt32` | 將 epoch 封裝於位元 16..31，並將權能封裝於位元 0..15。 |
| **解封** | `unpack_epoch(epoch_and_caps: UInt32) -> UInt16` | 從參考字組擷取高 16 位元的 epoch。 |
| **解封** | `unpack_caps(epoch_and_caps: UInt32) -> UInt16` | 從參考字組擷取低 16 位元的權能。 |

```verum
mount core.mem.{
    MemCapability, CAP_OWNED, CAP_READ_ONLY, CAP_WRITE,
    delegate_capability, revoke_capability, pack_epoch_caps, unpack_epoch, unpack_caps,
};

fn main() {
    let sub = delegate_capability(CAP_OWNED, CAP_READ_ONLY).unwrap();
    assert(MemCapability.Read.is_present(sub));
    assert(!MemCapability.Write.is_present(sub));
    assert(delegate_capability(sub, CAP_READ_ONLY).is_none()); // 無 CAP_DELEGATE

    let ro_owner = revoke_capability(CAP_OWNED, CAP_WRITE).unwrap();
    let packed = pack_epoch_caps(7_u16, ro_owner);
    assert_eq(unpack_epoch(packed), 7_u16);
    assert_eq(unpack_caps(packed), ro_owner);
}
```

權能嵌於參考 `epoch_and_caps` 欄位的**低** 16 位元中 — `unpack_caps` 即為 `(epoch_and_caps & 0xFFFF) as UInt16`。`Database with [Read]` 會編譯為僅設定 `CAP_READ` 的參考；嘗試呼叫寫入方法時，會在編譯期檢查該方法所需的權能集合並遭到攔截。

---

## `GenerationalArena` {#generationalarena}

這是一個**基於位元組的推進式（bump）arena**，而非插槽映射表（slotmap）：它不是泛型、回傳的是原始位址（`Int`）而非具型別控制代碼，而且沒有 `ArenaHandle`、`insert`、`get` 或 `remove`。內部物件不會個別釋放 — `reset()` 會釋放所有已淘汰的分塊、重複使用作用中的緩衝區，並遞增一個共享的世代計數器，一次使所有指向該 arena 的未結參考全部失效。

```verum
type GenerationalArena is { ... };

GenerationalArena.new(capacity: Int) -> GenerationalArena
GenerationalArena.with_config(config: ArenaConfig) -> GenerationalArena

a.alloc(size: Int) -> Int                        // 位址；失敗時為 0
a.alloc_aligned(size: Int, alignment: Int) -> Int // 此路徑不會自動增長
a.reset()                     // 釋放已淘汰分塊、重用作用中緩衝區、遞增世代
a.destroy()                   // 釋放所有分塊並將 arena 標記為已銷毀

a.generation() -> Int         a.used() -> Int        a.capacity() -> Int
a.remaining() -> Int          a.alloc_count() -> Int a.reset_count() -> Int
a.is_destroyed() -> Bool      a.contains_ptr(ptr: Int) -> Bool

// 在單一世代內跨分塊儲存並回滾推進位置。
type ArenaSnapshot is { ... };
a.snapshot() -> ArenaSnapshot
a.restore(snap: ArenaSnapshot) -> Bool     // 若快照過期或中間曾呼叫 reset() 則傳回 false
```

### 分塊固定增長 {#chunked-pinning-growth}

`GenerationalArena.new(capacity)` 會透過 `ArenaConfig.fixed(capacity)` 建立固定大小的 arena。當使用可增長的 `ArenaConfig`（例如 `ArenaConfig.default()` 或 `ArenaConfig.custom(initial, max, growth)`）建構時，`alloc(size)` 會採用**分塊固定增長（chunked pinning growth）**：當作用中分塊無法滿足請求時，arena 會配置一個新的零初始化分塊，並將先前的分塊原地固定（pin），而非搬移或釋放先前的記憶體。因此，現有的原始指標與內部 `ArenaRegion` 控制代碼在其確切位址上會保持有效，直到透過 `restore()` 回捲、透過 `reset()` 失效，或透過 `destroy()` 釋放為止。

- `alloc(size)` 會在所有存活分塊總和內增長至 `config.max_capacity`；在 `ArenaConfig.custom` 中將 `max_capacity == 0` 設為代表**無上限增長**（僅受作業系統配置與整數邊界限制）。
- `alloc_aligned(size, alignment)` **不會**觸發自動增長 — 當對齊後的配置超出作用中分塊的容量（或 `alignment` 非正數或非 2 的冪次）時，會傳回 `0`。當配置需要大於 `ARENA_ALIGNMENT` 的對齊時，請預先規劃初始容量。
- `used()` 與 `capacity()` 回報的是**所有存活分塊**（作用中加上已淘汰但固定的分塊）的總計。
- `remaining()` 回報的是**作用中分塊**在增長前的剩餘位元組數（`active_capacity - active_used`）。
- `contains_ptr(ptr)` 會同時檢查作用中分塊與所有已淘汰固定分塊中的位址包含關係（僅檢查位址；不會驗證世代）。

### 快照、重設與拆解 {#snapshots-reset-and-teardown}

`snapshot()` 會擷取 arena 跨分塊的位置（總已用位元組數、作用中分塊索引、作用中分塊偏移量、配置計數、世代與回捲修訂號）。當 arena 在拍攝快照後曾進行增長時，`restore(snap)` 會跨分塊邊界回捲：它會釋放作用中分塊與任何較新的已淘汰分塊，將快照當時的分塊恢復為作用中分塊，並回滾其推進指標與 `alloc_count`。若快照已過期（來自不同的 arena、中間曾呼叫 `reset()` 或 `destroy()`，或是來自已捨棄回捲分支的快照），`restore` 會傳回 `false`。

`restore` 會在**不遞增世代**的情況下回捲，因此指向已回滾區段的原始參考會變成位址無效（且已釋放的分塊會被解除映射），而不會觸發 CBGR 世代檢查失敗；內部的 `ArenaRegion` 控制代碼也會記錄回捲修訂號，確保已捨棄的配置絕不會被復活。`reset()` 則是會推進世代以便讓 CBGR 偵測過期參考的操作：它會釋放所有已淘汰分塊、將已淘汰分塊的統計歸零、將作用中緩衝區的推進指標與 `alloc_count` 重設為 `0` 同時保留該作用中緩衝區的映射以供重複使用，並遞增 `generation` 與 `reset_count`。

`GenerationalArena` 沒有實作 `Drop`：請明確呼叫 `destroy()` 來同時釋放已淘汰分塊與作用中緩衝區，並將 arena 標記為已銷毀（`is_destroyed() == true`）。

`GenerationalArena` **並未**實作 `Allocator` — 若要在作用域中安裝推進式配置器，請使用 `MemStackAllocator`（參閱[上下文作用域配置器](#context-scoped-allocator)）。

Arena 是以下情境的慣用選擇：
- AST 語法樹（剖析器生命週期）
- 遊戲引擎物件（影格作用域）
- 請求作用域資料（Web 伺服器任務）

### 組態 — `ArenaConfig` {#configuration-arenaconfig}

```verum
type ArenaConfig is {
    initial_capacity: Int,    // 位元組數
    max_capacity:     Int,    // 位元組數；0 = 無上限增長
    growth_factor:    Int,    // 百分比；200 = 增長時加倍
};
```

| 建構函式 | 初始值 / 上限 / 增長率 |
|---|---|
| `ArenaConfig.default()` | 64 KiB / 256 MiB / 200%（2 倍） |
| `ArenaConfig.fixed(capacity: Int)` | `capacity` / `capacity` / 100%（不增長） |
| `ArenaConfig.custom(initial, max, growth)` | 明確指定位元組數；`max == 0` 允許無上限增長 |

### 錯誤 — `ArenaError` {#errors-arenaerror}

```verum
type ArenaError is
    | OutOfMemory       { requested: Int, available: Int }
    | ExceedsMaxCapacity { requested: Int, max: Int }
    | InvalidAlignment   { alignment: Int }
    | AlreadyDestroyed
    ;

e.message() -> Text                  // 人類可讀的格式器
```

實作了 `Display`（透過 `.message()` 路由）、`Debug`（呈現變體與酬載大括號）、`PartialEq` 與 `Eq`。

### 常數 {#constants-1}

```verum
const DEFAULT_ARENA_CAPACITY: Int = 65_536;       // 64 KiB
const MAX_ARENA_CAPACITY:     Int = 268_435_456;  // 256 MiB
const DEFAULT_GROWTH_FACTOR:  Int = 200;          // 200% = 加倍
const ARENA_ALIGNMENT:        Int = 8;            // 64 位元字組
const ARENA_GEN_INITIAL:      Int = 1;            // 符合 CBGR GEN_INITIAL
```

---

## 區段配置器（內部） {#segment-allocator-internal}

```verum
// 分割常數
const SEGMENT_SIZE:           Int = 32 * 1024 * 1024;   // 32 MiB
const SLICE_SIZE:             Int = 64 * 1024;          // 64 KiB
const SLICES_PER_SEGMENT:     Int = 512;                // 32 MiB ÷ 64 KiB
const SEGMENT_ALIGN:          Int = SEGMENT_SIZE;
const SMALL_PAGE_SIZE:        Int = SLICE_SIZE;
const MEDIUM_PAGE_SIZE:       Int = 8 * SLICE_SIZE;     // 512 KiB
const LARGE_PAGE_THRESHOLD:   Int = MEDIUM_PAGE_SIZE;

// 切片狀態位元組
const SLICE_FREE:             UInt8 = 0;
const SLICE_USED:             UInt8 = 1;
const SLICE_SPAN_START:       UInt8 = 2;
const SLICE_SPAN_CONTINUE:    UInt8 = 3;

// 區段種類
const SEGMENT_NORMAL:         UInt8 = 0;
const SEGMENT_HUGE:           UInt8 = 1;

type Segment is MemSegment;             // 別名
type SegmentError is
    | MmapFailed   { code: Int }
    | MunmapFailed { code: Int }
    | OutOfMemory
    | UnsupportedOs { op: Text }
    ;

fn segment_alloc(thread_id: UInt64) -> Result<&mut MemSegment, SegmentError>;
fn segment_free(seg: &mut MemSegment);
fn segment_abandon(seg: &mut MemSegment);
fn ptr_to_segment(ptr: &unsafe Byte) -> &MemSegment;
fn get_segment_stats() -> SegmentStats;   // 與逐切片 SliceInfo 並列
```

配置會歸類為 `BIN_COUNT`（73）個以約 12.5% 間隔分布的大小分類（`size_class.vr` 中的 `SIZE_CLASSES`、`BIN_HUGE`、`BIN_FULL`、`QUEUE_COUNT`、`SMALL_SIZE_MAX`、`MEDIUM_SIZE_MAX`、`LARGE_SIZE_MAX`、`HUGE_SIZE_THRESHOLD`、`PageKind`、`SizeClassStats`，以及輔助函式 `size_to_bin`、`bin_to_size`、`slices_for_bin`、`page_size_for_bin`、`blocks_per_page`、`aligned_size`、`is_small_size`、`is_medium_size`、`is_large_size`、`is_huge_size`、`page_kind_for_bin`、`optimal_bin`、`fragmentation_percent`）。小型物件透過 `segment_alloc` 從執行緒區域區段取得；中型／大型配置則另外記帳管理。

---

## `LocalHeap` {#localheap}

```verum
type LocalHeap is { ... };

// 生命週期
init_thread_heap() -> Result<(), HeapError>
shutdown_thread_heap()
unsafe fn get_heap() -> Result<&mut LocalHeap, HeapError>;

// 可用串列指標編碼金鑰（自 `core.mem` 重新匯出）
init_encoding_keys()
encoding_keys_are_seeded() -> Bool

// 配置（Tier-0：應透過 CBGR `cbgr_alloc` 而非直接呼叫）
heap_alloc(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_alloc_zeroed(size: Int) -> Result<(&unsafe Byte, UInt32, UInt16), HeapError>
heap_free(ptr: &unsafe Byte) -> Result<(), HeapError>
heap_free_validated(ptr: &unsafe Byte, gen: UInt32, epoch: UInt16)
    -> Result<(), HeapError>

// 可觀測性
get_heap_stats() -> HeapStats
```

`heap_alloc` 傳回 `(ptr, generation, epoch)`。對於 slab 配置，世代為該分頁的基底世代加上其插槽計數器；專用的巨型（huge）配置則從區段標頭取得這兩個值。請將儲存的世代與 epoch 傳給 `heap_free_validated`。每個堆積操作都會在呼叫期間借用目前執行緒的堆積。使用 `get_heap` 取得可變參考的呼叫端，必須在下一次堆積操作或關閉前釋放該參考。第一次配置會向作業系統取得目前執行緒 ID；若無法取得 ID，會產生 `ThreadIdUnavailable`。讀取統計資料不會更動尚未初始化的堆積。

`init_encoding_keys()` 會透過 `core.sys.common.random_bytes` 從作業系統熵來源為行程堆積指標編碼金鑰（`ENCODE_KEY`）播種，執行有界的 2 次非零重試，並以原子比較與交換（`AcqRel`/`Acquire`）安裝該金鑰。此呼叫具冪等性，且每個已初始化的 slab 分頁都擁有其所選金鑰，因此重試熵來源不會使現有的可用串列（freelist）連結失效。`encoding_keys_are_seeded() -> Bool` 是一個 1 位元狀態述詞，在不洩漏任何金鑰位元的情況下回報行程堆積指標編碼金鑰是否已完成播種。兩個函式皆從 `core.mem` 重新匯出。

### `HeapStats` {#heapstats}

```verum
type HeapStats is {
    alloc_count:     UInt64,
    dealloc_count:   UInt64,
    bytes_allocated: UInt64,
    bytes_freed:     UInt64,
    live_count:      UInt64,
    live_bytes:      UInt64,
    pages_in_use:    UInt32,
    segments_owned:  UInt32,
};

HeapStats.new() -> HeapStats   // 所有欄位皆為零 — 啟動初始化器
```

### 錯誤 — `HeapError` {#errors-heaperror}

```verum
type HeapError is
    | OutOfMemory
    | PageExhausted
    | ThreadIdUnavailable
    | InvalidPointer
    | InvalidSize        { size: Int }
    | InvalidAlignment   { alignment: Int }
    | SegmentError       { inner: SegmentError }    // From<SegmentError>
    | UseAfterFree
    ;
```

| | |
|---|---|
| `e.message() -> Text` | 人類可讀訊息 |
| `HeapError.from(seg_err: SegmentError) -> HeapError` | `From` 實作 |

實作了 `Display`（透過 `.message()` 路由）、`Debug` 與 `Eq`（逐變體比較；帶有酬載的變體會比較其酬載）。

### 常數 {#constants-2}

```verum
const DIRECT_LOOKUP_SIZE:        Int    = 129;   // wsize 0..128（無鎖快速路徑）
const PAGE_HEADER_SIZE:          Int    = 128;   // 宣告於 size_class.vr，
                                                 // blocks_per_page 會用到它

const PAGE_FLAG_IN_FULL_QUEUE:   UInt16 = 0x0001;
const PAGE_FLAG_HAS_ALIGNED:     UInt16 = 0x0002;
const PAGE_FLAG_ZERO_INIT:       UInt16 = 0x0004;
```

每個執行緒各自擁有其堆積。跨執行緒釋放會將歸還的區塊加入其所屬分頁的原子串列中。

每個 slab 分頁會保留 128 位元組（`PAGE_HEADER_SIZE`）供其 `HeapPageHeader` 使用，其連續的區塊儲存空間之後會接著每個區塊一位元組的世代欄位。`blocks_per_page(bin)` 會同時計入這兩個區域；一個 64 KiB 分頁可容納 7,267 個 8 位元組區塊。

`PageQueue.peek()` 會傳回最前端分頁的映射位址。不安全方法 `push_front`、`push_back` 與 `remove` 需要獨佔擁有的佇列。已連結的分頁在移除前必須維持映射於相同的位址。移除屬於另一個佇列的分頁會傳回 `false`，並保持兩個佇列原封不動。

---

## CBGR 錯誤型別 {#cbgr-error-types}

參考驗證介面會傳回兩種錯誤型別：`UseAfterFreeError` 記錄型別與 4 變體的 `RevocationError` 和型別。

### `UseAfterFreeError` — 記錄型別 {#useafterfreeerror-record-type}

```verum
public type UseAfterFreeError is {
    expected_gen:   UInt32,
    expected_epoch: UInt16,
    actual:         Maybe<(UInt32, UInt16)>,
    type_name:      Text,
    description:    Text,
};

implement UseAfterFreeError {
    public fn new(
        expected_gen: UInt32, actual_gen: UInt32,
        expected_epoch: UInt16, actual_epoch: UInt16,
        type_name: Text,
    ) -> UseAfterFreeError;
    public fn null_pointer(type_name: Text) -> UseAfterFreeError;
    public fn capability_violation(capability: Text, type_name: Text) -> UseAfterFreeError;

    public fn expected_snapshot(&self) -> (UInt32, UInt16);
    public fn actual_snapshot(&self) -> Maybe<(UInt32, UInt16)>;
    public fn type_name(&self) -> &Text;
    public fn message(&self) -> Text;
}
```

`expected_snapshot()` 傳回儲存於參考中的世代與 epoch。當檢查同時觀測到這兩個值時，`actual_snapshot()` 會傳回 `Maybe.Some((generation, epoch))`；若是空指標參考、權能拒絕、擁有者不符，或僅傳回布林值的配置檢查，則會傳回 `Maybe.None`。`type_name()` 識別值的型別，而 `message()` 則描述拒絕的原因。實作 `Display`、`Debug`、`PartialEq` 與 `Eq`。

```verum
mount core.base.memory.Heap;
mount core.mem.capability.CAP_READ;
mount core.mem.thin_ref.thin_ref_from_heap;

fn set_value(slot: &mut Int) { *slot = 53; }

fn main() {
    let (mut owner, snapshot) = unsafe { thin_ref_from_heap(Heap.new(41), CAP_READ) };
    let err = snapshot.try_with_mut(&mut owner, set_value).unwrap_err();
    assert(err.actual_snapshot().is_none());
    assert(err.message().contains(&"write"));
    assert(*owner.as_ref() == 41);
}
```

當兩個觀測值皆可用時，請使用 `UseAfterFreeError.new(expected_gen, actual_gen, expected_epoch, actual_epoch, type_name)`。`null_pointer(type_name)` 與 `capability_violation(capability, type_name)` 則分別建構對應的診斷錯誤。`Display` 與 `Debug` 皆包含該訊息。

### `RevocationError` — 4 變體和型別 {#revocationerror-4-variant-sum}

```verum
public type RevocationError is
    | NullPointer          { type_name: Text }
    | CapabilityViolation  { type_name: Text }
    | AlreadyRevoked       { type_name: Text }
    | Internal             { type_name: Text, reason: Text }
    ;

implement RevocationError {
    public fn null_pointer(type_name: Text) -> RevocationError;
    public fn capability_violation(type_name: Text) -> RevocationError;
    public fn already_revoked(type_name: Text) -> RevocationError;
    public fn internal_error(type_name: Text, reason: Text) -> RevocationError;
    public fn message(&self) -> Text;
}
```

實作 `Display`、`Debug`、`PartialEq` 與 `Eq`。

---

## 權能稽核環狀緩衝區 {#capability-audit-ring}

CBGR 系統會將每次權能狀態轉換記錄為一個 `CapEvent`，並提交至一個無鎖單一生產者／多重消費者環狀緩衝區（`cap_audit_ring.vr`）。觀測者 — panic 事後分析處理常式、執行期監視器與除錯器 UI — 可透過 `recent(n)` 讀取近期的事件。

### `CapEventKind` — 6 變體標籤 {#capeventkind-6-variant-tag}

```verum
type CapEventKind is
    | Revoke         // 權能已撤銷（例如：write→read）
    | Attenuate      // 權能已縮減（僅保留子集）
    | RefIncr        // 參考計數遞增
    | RefDecr        // 參考計數遞減
    | GenBump        // 世代欄位遞增（釋放路徑）
    | EpochAdvance   // 防止迴繞的 epoch 推進
    ;
```

### `CapEvent` — 8 欄位記錄型別 {#capevent-8-field-record}

```verum
type CapEvent is {
    kind:                CapEventKind,
    seq:                 UInt64,    // 提交時由環狀緩衝區指派；0 = 尚未提交
    ptr_id:              UInt64,    // CBGR 使用者指標位址，作為穩定識別碼
    generation_before:   UInt32,
    generation_after:    UInt32,    // 當事件未遞增世代時兩者相等
    capabilities_before: UInt16,
    capabilities_after:  UInt16,    // 當事件未觸及權能時兩者相等
    timestamp_ns:        UInt64,    // 單調時鐘；不支援時為 0
};
```

最後一個欄位是**時間戳記**，而非 epoch — 環狀緩衝區記錄的是轉換發生的時間點，epoch 並非事件的一部分。

| | |
|---|---|
| `CapEvent.new(kind, ptr_id, gen_before, gen_after, caps_before, caps_after, timestamp_ns) -> CapEvent` | 傳回 `seq=0` |
| `event.bumped_generation() -> Bool` | 於 `Revoke` + `GenBump` 時為 true |


`bumped_generation()` 是**依種類驅動**（kind-driven），而非依差異驅動（diff-driven）：當且僅當種類為 `Revoke` 或 `GenBump` 時，無論前後世代數值是否恰好不同，它皆會傳回 `true`。這種基於意圖的語意符合文件註解契約，並已固定於稽核測試套件中。

### 環狀緩衝區 API {#ring-api}

```verum
const CAP_AUDIT_RING_CAPACITY: Int = 256;       // 2 的冪次，便於高效取模

is_enabled() -> Bool
enable()                                         // 具冪等性
disable()
count() -> UInt64                                // 自重設以來保留的最新序號
recent(n: Int) -> List<CapEvent>                 // 上限為 min(n, 環狀緩衝區已填入數)

// 每個寫入函式僅接收其自身種類所能改變的欄位，且各自
// 傳回提交序號（當環狀緩衝區停用時傳回 0）。
record_revoke(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
              caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_attenuate(ptr_id: UInt64, generation: UInt32,
                 caps_before: UInt16, caps_after: UInt16,
                 timestamp_ns: UInt64) -> UInt64
record_ref_incr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_ref_decr(ptr_id: UInt64, generation: UInt32, caps: UInt16,
                timestamp_ns: UInt64) -> UInt64
record_gen_bump(ptr_id: UInt64, gen_before: UInt32, gen_after: UInt32,
                caps: UInt16, timestamp_ns: UInt64) -> UInt64
record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16,
                     timestamp_ns: UInt64) -> UInt64   // 全域；ptr_id = 0

commit(event: CapEvent) -> UInt64                // 所有寫入端共用的尾部提交函式
```

`count()` 會傳回最新保留的序號。當讀取該計數器時，寫入端可能仍在發布該事件。停用記錄功能會保留計數器與現有項目。

`recent(n)` 最多會檢查 256 個插槽，並依序號遞增順序傳回事件。非正數的請求會傳回空串列。讀取端會在複製酬載時佔用插槽，並略過已佔用或已覆寫的插槽。每個傳回的事件皆為獨立快照，因此後續的提交與測試重設均會保留已傳回的內容。

在傘狀根模組 `core.mem` 中，不帶前綴的環狀緩衝區輔助函式會重新匯出為 `commit_cap_event`、`recent_cap_events`、`cap_event_count`、`enable_cap_audit`、`disable_cap_audit` 與 `cap_audit_is_enabled`。

---

## 唯讀診斷 {#read-only-diagnostics}

`core.mem.diagnostics` 是內省介面 — 不包含任何可變操作。供 panic 事後分析處理常式、執行期監視器與除錯器整合使用。

### `MemHeaderView` — 配置標頭快照 {#memheaderview-snapshot-of-an-allocation-header}

```verum
type MemHeaderView is {
    generation:   UInt32,
    epoch:        UInt16,   // 標頭 epoch_and_caps 的低 16 位元
    capabilities: UInt16,   // 同一個字組的高 16 位元
    size:         UInt32,
    alignment:    UInt32,
    type_id:      UInt32,
    flags:        UInt32,
    ref_count:    UInt32,
};

MemHeaderView.from_header(header: &AllocationHeader) -> MemHeaderView
```

### `CallFrame` — 堆疊追蹤項目 {#callframe-stack-trace-entry}

```verum
type CallFrame is {
    function:            Text,   // 符號化失敗時為空字串
    file:                Text,   // 原始碼映射遺失時為空字串
    line:                Int,    // 1 起算；0 = 未知
    column:              Int,    // 1 起算；0 = 未知
    instruction_pointer: UInt64, // 0 為「無框架」哨兵值
};

implement CallFrame {
    fn from_ip(ip: UInt64) -> CallFrame;   // 未符號化的框架
}
```

### 函式 {#functions}

```verum
header_view_of(header: &AllocationHeader) -> MemHeaderView
live_allocations() -> List<MemHeaderView>
live_allocation_count() -> Int
current_call_stack(skip: Int) -> List<CallFrame>
```

生產端的接線（在每次 `cbgr_alloc` 時從配置器寫入 `MemHeaderView` 快照、從 VBC 除錯資訊填入呼叫堆疊）由 CBGR 配置器與直譯器除錯器負責 — 這些部分另行獨立測試。

---

## 原始記憶體操作 {#raw-memory-operations}

共有兩個函式家族，且兩者不可互換。

`core.intrinsics.memory` — 接收參考，降階為同名的 LLVM 內建函式（intrinsic）：

```verum
fn memcpy(dst: &mut Byte, src: &Byte, count: USize)
fn memmove(dst: &mut Byte, src: &Byte, count: USize)   // 重疊安全
fn memset(dst: &mut Byte, val: Byte, count: USize)
fn memcmp(a: &Byte, b: &Byte, count: USize) -> Int
```

`core.intrinsics.runtime.mem_raw` — 接收**位址**，並配有以 Verum 編寫的直譯器後備實作，供持有原始位址而非參考的程式碼使用：

```verum
fn memcpy_addr(dst: Int, src: Int, n: Int) -> Int
fn memmove_addr(dst: Int, src: Int, n: Int) -> Int      // 重疊安全
fn memset_addr(dst: Int, value: Int, n: Int) -> Int
fn memcmp_addr(a: Int, b: Int, n: Int) -> Int
fn strlen(s: Int) -> Int                                // 以 NUL 結尾
fn strcmp(a: Int, b: Int) -> Int
```

兩者皆會繞過 CBGR。僅應在配置器實作、FFI 邊界，或你能以其他方式證明安全性時使用。

當 8 位元組原始字組操作（`ptr_read`、`ptr_write`）存取從 `List<Int>.as_ptr()` / `as_mut_ptr()` 或 `Deque<Int>` 值插槽堆積後備儲存匯出的指標時，執行期會在 Tier 0 與 Tier 1 之間追蹤該匯出的後備儲存範圍（保留 Verum 的 Value 插槽編碼／解碼，並在後備儲存釋放前撤銷投影），同時不改變原始 `cbgr_alloc` 記憶體、緊湊封裝的 `List<Byte>` 或外部緩衝區的一般機器字組語意。

`core.base.memory.zero(&mut first, count)` 需要 `unsafe` 作用域。呼叫端必須提供涵蓋 `count` 個連續值的獨佔可寫配置，並保證全零位元組對每個值而言都是有效的表示法。數量必須為非負數，且總位元組數必須能容納於 `Int` 中。此操作會覆寫先前的數值，且不會執行其解構函式。

---

## 常數 {#constants-3}

```verum
// AllocationHeader 佈局與旗標（core.mem.header）
const HEADER_SIZE:     Int    = 32;
const HEADER_ALIGN:    Int    = 32;
const GEN_INITIAL:     UInt32 = 1;
const GEN_MAX:         UInt32 = 0xFFFF_FFFE;
const GEN_UNALLOCATED: UInt32 = 0;

// AllocationFlags 位元常數
const FLAG_PINNED:      UInt32 = 1 << 0;
const FLAG_LEAKED:      UInt32 = 1 << 1;
const FLAG_SHARED:      UInt32 = 1 << 2;
const FLAG_WEAK:        UInt32 = 1 << 3;
const FLAG_CAPABILITY:  UInt32 = 1 << 4;
const FLAG_ARENA:       UInt32 = 1 << 5;
const FLAG_NUMA_PINNED: UInt32 = 1 << 6;
const FLAG_LARGE:       UInt32 = 1 << 7;
const FLAG_BORROWED:    UInt32 = 1 << 8;

const EPOCH_MAX:       UInt16 = 0xFFFF;       // core.mem.epoch
const DEFAULT_SYNC_INTERVAL: Int = 1000;      // epoch 快取重新同步週期

const SSO_CAPACITY:    Int = 23;              // core.text — 內聯容量
const PAGE_SIZE:       Int = 65536;           // core.mem.allocator — 64 KiB，
                                              // 即 16 個 4 KiB 的作業系統分頁
```

此處的 `PAGE_SIZE` 指的是**配置器的**分頁，而非作業系統分頁；4096 位元組的作業系統分頁位於 `core.sys.common.PAGE_SIZE`（型別為 `USize`）。

---

## 錯誤 {#errors}

這三種錯誤型別已各自於上方宣告過一次：`UseAfterFreeError` 與 `RevocationError` 見[CBGR 錯誤型別](#cbgr-error-types)，`AllocError` 見[配置器協定](#allocerror)。

發生 CBGR 違規時，執行期會：
1. 建構帶有完整診斷上下文的 `UseAfterFreeError`。
2. 呼叫已安裝的 panic 處理常式（預設：中止並輸出堆疊追蹤）。

---

## CBGR 執行層級 {#cbgr-execution-tiers}

`core.mem` 自身的選擇器為 `CbgrTier` — 共有四個變體，而非兩個，且沒有 `ExecutionMode` 或 `current_mode()`：

```verum
type CbgrTier is
    | Interpreter    // 完整驗證
    | BaselineJit
    | OptimizingJit
    | Aot            // 最小驗證
    ;

fn get_execution_tier() -> CbgrTier;
fn set_execution_tier(tier: CbgrTier);
```

執行期探測函式位於 `core.intrinsics.runtime.tier`：

```verum
fn is_interpreted() -> Bool    // 僅在 VBC 直譯器下為 true
fn get_tier() -> UInt8         // 0 = VBC，1 = JIT baseline，
                               // 2 = JIT optimized，3 = AOT
```

在 AOT 下兩者皆為編譯期常數。執行層級影響的是 CBGR 檢查的產生方式，而非是否執行：

- **直譯器**：透過 VBC 的 `Deref` / `DerefMut` 操作碼在每次解參考時執行軟體檢查 — 這是預設安全的路徑，因為不論參考的靜態 CBGR 層級為何，直譯器都會驗證每一個參考。
- **AOT**：每個 CBGR 層級會在 LLVM IR 中降階為不同的程式碼序列。Tier-0 參考會發出載入-比較-分支（load-compare-branch）模式；經逃逸分析證明安全的 Tier-1 參考會省略檢查，降階為直接載入（0 ns）；Tier-2 `&unsafe T` 參考則會編譯為不帶檢查的直接載入。

兩者之間並沒有 JIT 層級；Verum 程式要不是在直譯器中執行，就是編譯為 AOT 原生程式碼執行。`CbgrTier.BaselineJit`、`CbgrTier.OptimizingJit` 與 `get_tier` 的 `1` / `2` 皆為保留名稱，既不會被選取也不會被傳回 — 請將非零層級視為「已編譯」，而非「JIT 編譯」。

---

## 另請參閱 {#cross-references}

- **[語言 → 記憶體模型](/zh-tw/docs/language/memory-model)** — 使用者層級的整體說明。
- **[語言 → 參考](/zh-tw/docs/language/references)** — `&T` / `&checked T` / `&unsafe T`。
- **[語言 → CBGR](/zh-tw/docs/language/cbgr)** — 概念模型。
- **[架構 → CBGR 內部實作](/zh-tw/docs/architecture/cbgr-internals)** — 資料結構與演算法。
- **[intrinsics](/zh-tw/docs/stdlib/intrinsics)** — `ptr_read`、`ptr_write`、`volatile_load/store`。
- **[sys](/zh-tw/docs/stdlib/sys)** — 區段配置器底層的作業系統級 `os_alloc` / `os_free`。
