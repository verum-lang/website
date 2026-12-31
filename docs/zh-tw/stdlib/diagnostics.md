---
sidebar_position: 3
title: core.diagnostics
description: "唯讀的執行期內省總覽模組 — PanicReport、CBGR 配置檢視、權能稽核環形緩衝區、呼叫框架與非同步任務快照。"
status: partial
status_detail: "core-tests/diagnostics 在 PanicReport、Location 組合與 panic-context 格式化上具備部分直譯器涵蓋率；非同步 TaskInfo 與 MemHeaderView 執行期建構器仍在追蹤中。"
locale: "zh-tw"
canonicalId: "stdlib/diagnostics"
canonicalSha256: "4d9a0e270849fc1a"
slug: "/zh-tw/docs/stdlib/diagnostics"
---

# `core.diagnostics` {#core-diagnostics}

`core.diagnostics` 是 Verum 面向使用者的可觀測性總覽模組（Ring 4，`language-services`，定義於 `core/diagnostics.vr`）。它將三個較低層級的唯讀內省介面組合成單一穩定的匯入目標，並新增 `PanicReport` 用於組裝多層級的 panic 傾印資訊：

| 來源模組 | Ring | 由 `core.diagnostics` 重新匯出的介面 |
| --- | --- | --- |
| `core.base.panic` | 0 (`primitive`) | `PanicInfo`、`Location` |
| `core.mem.diagnostics` | 1 (`platform`) | `MemHeaderView`、`header_view_of`、`live_allocations`、`live_allocation_count`、`CallFrame`、`current_call_stack` |
| `core.mem.cap_audit` / `core.mem.cap_audit_ring` | 1 (`platform`) | `CapEvent`、`CapEventKind`、`CAP_AUDIT_RING_CAPACITY`、`record_*` 輔助函式、環形緩衝區提交／查詢／切換函式 |
| `core.async.diagnostics` | 3 (`runtime`) | `TaskInfo`、`TaskLifecycleState` |

請從 `core.diagnostics` 掛載（mount），而非直接深入各層級的局部模組，如此應用程式與 panic-hook 程式碼便能隔離內部配置變更的影響。

## 設計保證 {#design-guarantees}

- **唯讀快照。** 每個診斷型別皆為傳值（by-value）的中繼資料快照。不會公開任何可變執行期狀態、原始任務接續（continuations）、future，或可能繞過 CBGR（基於權能與世代的參考）與非同步取消機制的 `&unsafe T` 承載指標。
- **跨執行緒安全。** 快照值不包含任何指向發生 panic 之堆疊或運作中執行器框架的借用參考，因此報告可以安全地跨越執行緒邊界並序列化至記錄檔中。
- **選擇性啟用的執行期成本。** 未參考時重新匯出不產生任何成本；權能稽核環形緩衝區預設在原子閘門（`enable_cap_audit` / `disable_cap_audit`）後方處於停用狀態，使 CBGR 熱路徑得以維持低於 15 ns 的驗證預算。

## 選擇診斷原語 {#choosing-a-diagnostic-primitive}

| 需求 | 原語 | 備註 |
| --- | --- | --- |
| 組裝結合執行緒、任務與 CBGR 上下文的 panic 現場傾印 | `PanicReport`（`PanicReport.from_info`、`format_panic_context`） | 精簡的單行 `Display` 適用於 OOM 路徑；多區段傾印適用於當機日誌 |
| 檢查 CBGR 配置標頭或運作中配置計數 | `MemHeaderView`、`header_view_of`、`live_allocations`、`live_allocation_count` | 唯讀的傳值快照，不公開 `&unsafe` 承載指標 |
| 依需求稽核 CBGR 權能檢查 | `CapEvent`、`CapEventKind`、`enable_cap_audit` / `disable_cap_audit` | 預設在原子閘門後方處於停用狀態，使低於 15 ns 的熱路徑不受影響 |
| 擷取由最內層向外的呼叫框架 | `CallFrame`、`current_call_stack(skip)` | 傳入 `1` 以略過 panic-hook 框架，或傳入 `0` 從擷取點開始 |
| 擷取非同步執行器任務中繼資料快照 | `TaskInfo`、`TaskLifecycleState` | 跨執行緒安全的中繼資料快照，不借用運作中的接續（continuations） |
| 持續性的正式環境計數器、直方圖或分散式 span | [`core.metrics`](/zh-tw/docs/stdlib/metrics) / [`core.tracing`](/zh-tw/docs/stdlib/tracing) | 應使用維運遙測套件，而非當機時的診斷快照 |

## 快速開始 {#quick-start}

從 `PanicInfo` 建構 `PanicReport`，依序疊加可用的執行緒、任務、CBGR 或呼叫堆疊上下文，並將其格式化為精簡的單行日誌項目（`Display`）或多區段傾印輸出（`format_panic_context`）：

```verum
mount core.diagnostics.{PanicReport, PanicInfo, Location};

fn main() {
    let info = PanicInfo {
        message: "index out of bounds".clone(),
        location: Maybe.Some(Location.new("src/buffer.vr".clone(), 42, 13)),
    };

    let report = PanicReport.from_info(info)
        .with_thread_name("worker-3".clone());

    // 透過 Display 輸出單行摘要：
    // [FATAL] panic[msg=index out of bounds,thread=worker-3]
    print(f"[FATAL] {report}");

    // 多區段縮排傾印：
    print(report.format_panic_context());
}
```

## `PanicReport` {#panicreport}

`PanicReport` 是此總覽模組用於 panic 現場傾印的組合記錄型別。僅 `info` 為必填；其餘各欄位皆反映 panic 現場可能存在或不存在的上下文（同步程式碼 vs. 執行器任務 vs. CBGR 指標違規）。

```verum
public type PanicReport is {
    public info: PanicInfo,
    public task: Maybe<TaskInfo>,
    public header: Maybe<MemHeaderView>,
    public call_stack: List<CallFrame>,
    public thread_name: Text,
};
```

| 欄位 | 意義 |
| --- | --- |
| `info` | 永遠存在。Panic 訊息與選用的原始碼 `Location`。 |
| `task` | 當 panic 發生在支援任務診斷的執行器驅動任務內部時，所擷取的非同步任務快照。 |
| `header` | 當指標操作（釋放後使用 use-after-free、權能違規）觸發 panic 且能存取 `AllocationHeader` 時，所擷取的 CBGR 配置快照。 |
| `call_stack` | 由最內層向外的呼叫框架（與 `current_call_stack` 一致）。若框架走訪不可用或被略過則為空。 |
| `thread_name` | 設定後的作業系統執行緒標籤。空的 `Text` 視為未命名。 |

### 建構子、建構器與述詞 {#constructors-builders-and-predicates}

```verum
implement PanicReport {
    public fn from_info(info: PanicInfo) -> PanicReport;

    public fn with_task(mut self, task: TaskInfo) -> PanicReport;
    public fn with_header(mut self, header: MemHeaderView) -> PanicReport;
    public fn with_call_stack(mut self, frames: List<CallFrame>) -> PanicReport;
    public fn with_thread_name(mut self, name: Text) -> PanicReport;

    public fn has_task(&self) -> Bool;
    public fn has_header(&self) -> Bool;
    public fn has_thread_name(&self) -> Bool;
    public fn has_call_stack(&self) -> Bool;

    public fn format_panic_context(&self) -> Text;
}
```

- `from_info(info)` 會建立最小報告，其中 `task` 與 `header` 為 `Maybe.None`，`call_stack` 為空，且 `thread_name` 為空（`has_*()` 全數回傳 `false`）。
- `with_thread_name("")` 會使 `has_thread_name()` 維持回傳 `false`。
- `with_call_stack(current_call_stack(1))` 會略過 panic-hook 框架本身；傳入 `0` 則從擷取呼叫處開始。

### 格式化協定 {#formatting-protocols}

- **`format_panic_context(&self) -> Text`** 會產生以 `PanicReport at panic site:` 開頭的多區段傾印，並依序包含兩個空白縮排的區段：`panic`、`at`（當 `info.location()` 為 `Some` 時）、`thread`、`task`（透過 `TaskInfo.format_panic_context`）、`header`（透過 `MemHeaderView.format_panic_context`）以及 `call stack`（`#0`、`#1`、…）。由於它會建構具備所有權的 `Text`，記憶體不足（OOM）路徑的 panic 處理常式應優先使用 `Display` 或個別元件的格式化器。
- **`Display`** 會輸出對日誌友善的單行格式：`panic[msg=<msg>,thread=<name>,task=<id>,alloc_gen=<gen>]`，並省略任何不存在的選用區段。
- **`Debug`** 會輸出多行結構化傾印，委派給每個存在元件的 `Debug` 實作。

## Panic 身分資訊（`PanicInfo` 與 `Location`） {#panic-identity-panicinfo-and-location}

重新匯出自 `core.base.panic`：

```verum
public type Location is {
    public file: Text,
    public line: Int,
    public column: Int,
};

public type PanicInfo is {
    public message: Text,
    public location: Maybe<Location>,
};
```

| 型別／方法 | 簽章／行為 |
| --- | --- |
| `Location.new` | `fn new(file: Text, line: Int, column: Int) -> Location` |
| `Location`（`Display`、`Debug`） | 格式化為 `file:line:column`。 |
| `PanicInfo.new` | `fn new(message: Text, location: Maybe<Location>) -> PanicInfo` |
| `PanicInfo.message` | `fn message(&self) -> &Text` |
| `PanicInfo.location` | `fn location(&self) -> Maybe<&Location>` |
| `PanicInfo`（`Debug`） | 格式化為 `PanicInfo { message: ..., at file:line:column }`（當 `location` 為 `Maybe.None` 時省略 `at`）。 |

## CBGR 配置內省（`MemHeaderView`） {#cbgr-allocation-introspection-memheaderview}

重新匯出自 `core.mem.diagnostics`，`MemHeaderView` 會以 Acquire 記憶體序擷取 32 位元組 CBGR `AllocationHeader` 的一致性快照，且不公開任何指向使用者資料的原始指標。

```verum
public type MemHeaderView is {
    public generation: UInt32,
    public epoch: UInt16,
    public capabilities: UInt16,
    public size: UInt32,
    public alignment: UInt32,
    public type_id: UInt32,
    public flags: UInt32,
    public ref_count: UInt32,
};
```

| 項目 | 簽章／行為 |
| --- | --- |
| `MemHeaderView.from_header` | `fn from_header(header: &AllocationHeader) -> MemHeaderView` — 透過 Acquire 快速路徑載入 `generation`/`epoch`，並擷取權能、配置欄位、旗標與參考計數的快照。 |
| `MemHeaderView.from_user_ptr` | `unsafe fn from_user_ptr(ptr: &unsafe Byte) -> MemHeaderView` — 從受 CBGR 管理的使用者指標往回退 `HEADER_SIZE`（32 位元組）。 |
| `header_view_of` | `unsafe fn header_view_of(ptr: &unsafe Byte) -> Maybe<MemHeaderView>` — 對空指標回傳 `Maybe.None`；否則對支援 `ptr` 的標頭拍攝快照。建議作為 panic hook 的進入點。 |
| `generation(&self)` / `flags(&self)` | 回傳 `UInt32` 的存取子。 |
| `can_read(&self)` / `can_write(&self)` / `can_mutate(&self)` / `can_revoke(&self)` | 權能位元述詞（`CAP_READ`、`CAP_WRITE`、`CAP_MUTABLE`、`CAP_REVOKE`）。 |
| `total_bytes(&self)` | `HEADER_SIZE + self.size as Int`（標頭加上承載位元組數）。 |
| `format_panic_context(&self)` | 用於 panic 傾印的雙空白縮排 CBGR 標頭區塊。 |
| `Display` / `Debug` | 單行 `alloc[gen=...,epoch=...,size=...,cap=0x...,refs=...]`（`Display`）與多行欄位明細（`Debug`）。 |
| `live_allocations()` | `fn live_allocations() -> List<MemHeaderView>` — 格式穩定的列舉邊界。 |
| `live_allocation_count()` | `fn live_allocation_count() -> Int` — 格式穩定的存活配置計數器邊界。 |

## 呼叫堆疊（`CallFrame` 與 `current_call_stack`） {#call-stacks-callframe-and-currentcallstack}

重新匯出自 `core.mem.diagnostics`，`CallFrame` 代表由最內層向外排列的呼叫堆疊中的單一傳值框架：

```verum
public type CallFrame is {
    public function: Text,
    public file: Text,
    public line: Int,
    public column: Int,
    public instruction_pointer: UInt64,
};
```

| 項目 | 簽章／行為 |
| --- | --- |
| `CallFrame.from_ip` | `fn from_ip(ip: UInt64) -> CallFrame` — 從原始回傳位址或 VBC（Verum 位元組碼）指令偏移量建構未符號化的框架（`0` 保留作為無框架標記值）。 |
| `CallFrame.new` | `fn new(function: Text, file: Text, line: Int, column: Int, instruction_pointer: UInt64) -> CallFrame` — 建構已符號化的框架。 |
| `is_symbolicated(&self)` | 當 `function` 非空時回傳 `true`。 |
| `Display` / `Debug` | `Display` 在已符號化時格式化為 `function (file:line:column)`，否則為 `<unsymbolicated 0xIP>`。 |
| `current_call_stack(skip)` | `fn current_call_stack(skip: Int) -> List<CallFrame>` — 依由最內層向外順序擷取框架，並略過最頂端的 `skip` 個框架。 |

:::note{title="等待執行期生產端接入的邊界函式"}
`live_allocations()`、`live_allocation_count()` 與 `current_call_stack(skip)` 為格式穩定的 API 邊界，其生產端的執行期掛鉤尚未接線完成。在全域配置索引旁路結構（sidecar）與 Tier 0 VBC / Tier 1 DWARF 框架走訪器實作完成之前，`live_allocations()` 與 `current_call_stack(_)` 會回傳空的 `List`，而 `live_allocation_count()` 會回傳 `0`。因此，空結果代表生產端尚未啟用，而非代表零筆配置或零個框架。
:::

## CBGR 權能稽核環形緩衝區（`CapEvent` 與 `CapEventKind`） {#cbgr-capability-audit-ring-capevent-and-capeventkind}

`MemHeaderView` 用於擷取配置目前狀態的快照，而權能稽核環形緩衝區則記錄一段有界的已提交 CBGR 狀態轉換歷史，用於對釋放後使用（use-after-free）、重複撤銷（double-revoke）、權能限縮（capability narrowing）與參考計數錯誤進行鑑識除錯。

### `CapEventKind` {#capeventkind}

```verum
public type CapEventKind is
    | Revoke
    | Attenuate
    | RefIncr
    | RefDecr
    | GenBump
    | EpochAdvance;
```

實作了 `Display`（蛇形命名：`revoke`、`attenuate`、`ref_incr`、`ref_decr`、`gen_bump`、`epoch_advance`）、`Debug`、`PartialEq` 與 `Eq`。

| 變體 | 記錄的轉換 |
| --- | --- |
| `Revoke` | 成功的 `try_revoke` CAS（世代已遞增；失敗的競爭不會發出事件）。 |
| `Attenuate` | 透過 `attenuate_capabilities` 進行的單調權能限縮。 |
| `RefIncr` | 慢速路徑的參考計數遞增（`&checked` 借用不會修改 `ref_count`）。 |
| `RefDecr` | 參考計數遞減。 |
| `GenBump` | 在區段重用時明確呼叫的 `increment_generation`。 |
| `EpochAdvance` | 世代發生迴繞時的全域紀元推進（`ptr_id == 0`；紀元差值承載於 `capabilities_before` / `capabilities_after` 欄位中）。 |

### `CapEvent` {#capevent}

```verum
public type CapEvent is {
    public kind: CapEventKind,
    public seq: UInt64,
    public ptr_id: UInt64,
    public generation_before: UInt32,
    public generation_after: UInt32,
    public capabilities_before: UInt16,
    public capabilities_after: UInt16,
    public timestamp_ns: UInt64,
};
```

| 方法 | 簽章／行為 |
| --- | --- |
| `CapEvent.new` | `fn new(kind, ptr_id, generation_before, generation_after, capabilities_before, capabilities_after, timestamp_ns) -> CapEvent` — 建構尚未提交的事件（`seq == 0`）。 |
| `sequence(&self)` | 回傳由環形緩衝區指派的單調序號（提交前為 `0`）。 |
| `is_committed(&self)` | 回傳 `self.seq != 0`。 |
| `bumped_generation(&self)` | 對於 `CapEventKind.Revoke` 與 `CapEventKind.GenBump` 回傳 `true`。 |
| `modified_capabilities(&self)` | 對於 `CapEventKind.Revoke` 與 `CapEventKind.Attenuate` 回傳 `true`。 |
| `cleared_capabilities(&self)` | 回傳 `self.capabilities_before & !self.capabilities_after`。 |
| `format_panic_context(&self)` | 用於 panic 傾印的雙空白縮排稽核事件區塊。 |
| `Display` / `Debug` | 單行 `cap_event[seq=...,kind=...,ptr=0x...,gen=...->...,cap=0x...->0x...]`（`Display`）與多行傾印（`Debug`）。 |

### 環形緩衝區控制、記錄器與讀取器 {#ring-buffer-controls-recorders-and-readers}

以穩定名稱重新匯出自 `core.mem.cap_audit_ring`：

| 項目 | 簽章 | 角色 |
| --- | --- | --- |
| `CAP_AUDIT_RING_CAPACITY` | `const CAP_AUDIT_RING_CAPACITY: Int = 256` | 全域稽核環形緩衝區的固定 2 的冪次槽位容量。 |
| `enable_cap_audit` | `fn enable_cap_audit()` | 以 Release 序將執行期記錄旗標設為啟用（具冪等性）。 |
| `disable_cap_audit` | `fn disable_cap_audit()` | 停用新的提交；已提交的事件仍可讀取。 |
| `cap_audit_is_enabled` | `fn cap_audit_is_enabled() -> Bool` | 以 Relaxed 序進行的熱路徑檢查，確認記錄是否處於啟用狀態。 |
| `commit_cap_event` | `fn commit_cap_event(event: CapEvent) -> UInt64` | 停用時回傳 `0`；否則保留一個單調序號、發布至無鎖（lock-free）槽位環中並回傳指派的序號。 |
| `recent_cap_events` | `fn recent_cap_events(n: Int) -> List<CapEvent>` | 依 `seq` 升冪拍攝最多 `n` 筆（受限於 `CAP_AUDIT_RING_CAPACITY`）最近已提交事件的快照，跳過目前忙碌或已被覆寫的槽位。 |
| `cap_event_count` | `fn cap_event_count() -> UInt64` | 回傳自行程啟動以來已保留的最大序號。 |
| `record_revoke` | `fn record_revoke(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | 記錄 `CapEventKind.Revoke` 轉換。 |
| `record_attenuate` | `fn record_attenuate(ptr_id: UInt64, generation: UInt32, capabilities_before: UInt16, capabilities_after: UInt16, timestamp_ns: UInt64) -> UInt64` | 記錄 `CapEventKind.Attenuate` 轉換。 |
| `record_ref_incr` | `fn record_ref_incr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | 記錄 `CapEventKind.RefIncr` 轉換。 |
| `record_ref_decr` | `fn record_ref_decr(ptr_id: UInt64, generation: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | 記錄 `CapEventKind.RefDecr` 轉換。 |
| `record_gen_bump` | `fn record_gen_bump(ptr_id: UInt64, generation_before: UInt32, generation_after: UInt32, capabilities: UInt16, timestamp_ns: UInt64) -> UInt64` | 記錄 `CapEventKind.GenBump` 轉換。 |
| `record_epoch_advance` | `fn record_epoch_advance(epoch_before: UInt16, epoch_after: UInt16, timestamp_ns: UInt64) -> UInt64` | 記錄全域 `CapEventKind.EpochAdvance` 轉換。 |

```verum
mount core.diagnostics.{
    enable_cap_audit, disable_cap_audit,
    record_attenuate, recent_cap_events,
};
mount core.mem.capability.{CAP_READ, CAP_WRITE};

fn inspect_recent_capability_events() {
    enable_cap_audit();

    let _seq = record_attenuate(
        0x1000,
        1,
        CAP_READ | CAP_WRITE,
        CAP_READ,
        0,
    );

    let events = recent_cap_events(16);
    for event in events {
        print(f"{event}");
    }

    disable_cap_audit();
}
```

## 非同步任務內省（`TaskInfo` 與 `TaskLifecycleState`） {#async-task-introspection-taskinfo-and-tasklifecyclestate}

重新匯出自 `core.async.diagnostics`，這些型別提供執行器任務狀態的型別抹除投影（type-erased projection），適用於異質任務表格與 panic 報告。

### `TaskLifecycleState` {#tasklifecyclestate}

```verum
public type TaskLifecycleState is
    | Pending
    | Running
    | Parked
    | Completed
    | Cancelled
    | Failed;
```

實作了 `Display`（小寫：`pending`、`running`、`parked`、`completed`、`cancelled`、`failed`）、`Debug`、`PartialEq` 與 `Eq`。`Completed`、`Cancelled` 與 `Failed` 為終止狀態。

### `TaskInfo` {#taskinfo}

`TaskInfo` 的五個欄位皆為私有；請透過 `TaskInfo.new` 建構值，並透過下方的公開讀取器（getter）存取欄位：

```verum
public type TaskInfo is {
    id: TaskId,
    state: TaskLifecycleState,
    name: Text,
    poll_count: Int,
    last_error: Text,
};
```

| 方法 | 簽章／行為 |
| --- | --- |
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` |
| `id(&self)` | 回傳 `&TaskId`（呼叫 `.as_int()` 可取得數值任務識別碼）。 |
| `state(&self)` | 回傳 `&TaskLifecycleState` — 任務目前的生命週期狀態。 |
| `name(&self)` | 回傳 `&Text` — 任務的診斷名稱（未命名時為空）。 |
| `poll_count(&self)` | 回傳 `Int` — 任務迄今已完成的總輪詢次數。 |
| `last_error(&self)` | 回傳 `&Text` — 最近記錄的失敗描述（無錯誤時為空）。 |
| `is_terminal(&self)` | 若為 `Completed`、`Cancelled` 或 `Failed` 則回傳 `true`；若為 `Pending`、`Running` 或 `Parked` 則回傳 `false`。 |
| `format_panic_context(&self)` | 雙空白縮排的非同步任務區塊（當 `last_error` 非空時予以包含）。 |
| `Display` / `Debug` | 單行 `task[id=...,state=...,polls=...,name=...]`（`Display`）與多行結構化傾印（`Debug`）。 |

## 一致性狀態 {#conformance-status}

| 模組 | 狀態 | 一致性測試套件 |
| --- | --- | --- |
| `core/diagnostics.vr` | **partial** | [core-tests/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/diagnostics) — 涵蓋直譯器上的 `PanicReport.from_info`、`with_thread_name`、`has_*` 述詞、`format_panic_context`、`Display`/`Debug` 與 `Location` 組合。`with_task`、`with_header`、即時 `with_call_stack` 整合路徑、權能稽核總覽測試以及原生 AOT 對等性尚待完成。 |

關於標籤定義，請參閱[狀態慣例](/zh-tw/docs/stdlib/status-convention)。

## 相關文件 {#related-documentation}

- [`core.mem`](/zh-tw/docs/stdlib/mem) — CBGR 配置器、`AllocationHeader` 與權能遮罩。
- [`core.async`](/zh-tw/docs/stdlib/async) — 任務、執行器、nursery 與取消機制。
- [`core.tracing`](/zh-tw/docs/stdlib/tracing) — 與 OpenTelemetry 相容的分散式追蹤。
- [`core.metrics`](/zh-tw/docs/stdlib/metrics) — 與 Prometheus 相容的計數器、量表與直方圖。
- [當機診斷](/zh-tw/docs/tooling/diagnostics) — 工具鏈層級的當機報告與 `verum diagnose`。
