---
sidebar_position: 15
title: "執行環境 (θ+)"
description: "記憶體、權能、錯誤復原與並行如何在單一執行期結構中統一——依據實作記錄 Verum 執行期的內部架構。"
locale: "zh-tw"
canonicalId: "architecture/execution-environment"
canonicalSha256: "11a398be6479468f"
slug: "/zh-tw/docs/architecture/execution-environment"
---

# 統一執行環境 (θ+) {#unified-execution-environment-θ}

`core.runtime.env.ExecutionEnv` 保存了一個明確建立之執行環境的記憶體設定、權能繫結、復原狀態與任務識別。`ExecutionEnv.new()` 會建立獨立的根環境。`core.runtime.run` 會以 `&mut ExecutionEnv` 將全新的根環境提供給同步回呼函式。請將借用保留在回呼函式內部。`fork()` 會建立擁有自身識別並連結至父環境 ID 的子環境。

## 快速開始 {#quick-start}

提供一個明確的上下文值並跨越呼叫邊界讀取它，以實際檢視 Verum 的執行環境相依模型：

```verum
/// Explicit context provisioning mirroring the execution environment pillars.
context EnvConfig {
    fn max_retries(&self) -> Int;
}

type DefaultEnv is { retries: Int };

implement DefaultEnv {
    fn max_retries(&self) -> Int { self.retries }
}

fn retry_budget() -> Int using [EnvConfig] {
    EnvConfig.max_retries()
}

fn main() {
    provide EnvConfig = DefaultEnv { retries: 3 };
    let budget = retry_budget();
    assert_eq(budget, 3);
    print(f"execution-environment retry_budget = {budget}");
}
```

## 環境欄位 {#environment-fields}

| 區段 | 內容 |
| --- | --- |
| Header | 環境 ID、建立時間、父環境 ID、旗標 |
| `MemoryContext` | CBGR 層級、配置器、世代追蹤器、跨傳邊界（send-boundary）狀態 |
| `CapabilityContext` | 上下文插槽與動態繫結 |
| `RecoveryContext` | 監督者（supervisor）、斷路器、重試策略、延遲處理常式 |
| `ConcurrencyContext` | 排程器、I/O 驅動程式、隔離性、並行度與任務識別 |

## 支柱 1 —— `MemoryContext` {#pillar-1-memorycontext}

```verum
public type MemoryContext is {
    cbgr_tier: ExecutionTier,
    allocator: Maybe<&dyn Alloc>,
    gen_tracker: GenTracker,
    send_boundary: Bool,
    send_boundary_count: Int,
};
```

獨立的根環境沒有附加任何配置器。經過組態的環境則會從其所屬的設定檔借用配置器。

### 執行期安全層級 (CBGR) {#runtime-safety-tiers-cbgr}

`core/runtime/env.vr` 中的 `detect_optimal_tier()` 會為目前的建置選取環境設定：在 `@cfg(debug_assertions)` 下為 `Tier0_Full`，在 `@cfg(runtime = "embedded")` 下為 `Tier3_Unchecked`，其餘情況則為 `Tier1_Epoch`。

編譯器為個別參考實際指派的層級是 `crates/verum_cbgr` 中的三變體 `CbgrTier`；兩者為何沒有一對一對應，請參閱[執行期層級](/zh-tw/docs/architecture/runtime-tiers)。下表四個變體是此欄位自身的列舉型別：

| 變體              | 每次解參考的設計預算    | 保證                                         |
|-------------------|-------------------------|----------------------------------------------|
| `Tier0_Full`      | < 15 ns 目標            | 完整 CBGR：世代 + 紀元 + 邊界                |
| `Tier1_Epoch`     | ~8 ns 預算              | 僅世代 + 紀元                                |
| `Tier2_Gen`       | ~3 ns 預算              | 僅世代                                       |
| `Tier3_Unchecked` | 0 ns                    | 無執行期檢查（需要 `unsafe`）                |

對於個別參考，編譯器會選取其所能證明健全的最低 `CbgrTier`。驅動該選取的逃逸分析細節請參閱 [CBGR 內部原理](/zh-tw/docs/architecture/cbgr-internals)。

### 分支語意（子任務） {#fork-semantics-child-tasks}

```verum
@inline
public fn fork(&self) -> MemoryContext {
    Self {
        cbgr_tier:           self.cbgr_tier,
        allocator:           self.allocator,
        gen_tracker:         GenTracker.new(),   // fresh generation
        send_boundary:       true,                // marks cross-task
        send_boundary_count: 0,
    }
}
```

子環境會繼承配置器，並以全新的世代追蹤器啟動。此分支操作會設定其 `send_boundary` 旗標。

每個 `Shared<T>` 配置都各自帶有強參考計數與弱參考計數。新的擁有者起始時強參考計數為一。複製擁有者會將該計數提高為二。當複製出的擁有者離開其區塊時，計數會降回為一。

## 支柱 2 —— `CapabilityContext` {#pillar-2-capabilitycontext}

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### 提供與擷取值 {#providing-and-retrieving-a-value}

從現有值建立一個 `CapabilityLoan<T>`，並將該持有者的參考傳給 `provide`。繫結會讓該持有者保持在借用狀態。持有者與其值都必須存活至環境的最後一次使用之後。`get<T>()` 會回傳 `Maybe<&T>`，並將所請求的型別與持有者註冊的型別進行比對檢查。即使欄位完全相同，不同的記錄型別仍是不同的型別。原生編譯下此經檢查的查找會止步於執行期型別測試。直譯器則在原始碼編譯與已儲存的位元組碼中皆支援此操作。

### 編號插槽 {#numbered-slots}

`set_slot` 會在明確指定的索引位置安裝一個具型別的持有者。`get_slot<T>` 會檢查插槽邊界與記錄的型別。編號項目與動態項目使用各自獨立的映射表。查找可以在不存取任何值的情況下回傳 `Maybe.None`。

### 分支繫結 {#forking-bindings}

`fork()` 會複製兩份繫結表。父環境與子環境可以讀取同一個已提供的值。替換子環境的繫結不會影響父環境的表格。只要任一表格仍參照著原本的持有者，該持有者就必須保持存活。

## 支柱 3 —— `RecoveryContext` {#pillar-3-recoverycontext}

與監督樹整合的容錯機制。關鍵細節在於常見情況皆採用**內聯（inline）**儲存，而非配置於堆積上：熱路徑（hot path）付出零配置成本。

```verum
public type RecoveryContext is {
    supervision: Maybe<&SupervisorHandle>,
    strategy: Maybe<RuntimeRecoveryStrategy>,
    circuit_breakers: EnvCircuitBreakers,
    retry_policies_inline: [EnvInlineRetryPolicy; 4],
    retry_policy_count: UInt8,
    retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>,
    defer_stack: List<DeferHandler>,
};
```

### `EnvInlineCircuitBreaker` —— 64 位元組 {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type EnvInlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // up to 24 UTF-8 bytes inline
    state: UInt8,                          // 0=Closed, 1=Open, 2=HalfOpen
    failure_count:       UInt16,
    success_count:       UInt16,           // for half-open trial
    failure_threshold:   UInt16,
    required_successes:  UInt16,
    timeout_ms:          UInt32,
    last_transition_ms:  UInt32,
    _padding:            [Byte; 18],
};
```

每個環境擁有八個精簡 `EnvInlineCircuitBreaker` 插槽以及一個溢位表（`EnvCircuitBreakers.overflow: Maybe<Map<Text, CircuitBreaker>>`）。精簡插槽可容納最多 24 個 UTF-8 位元組的服務名稱、16 位元的失敗計數（`<= 65535`）與試探計數（`<= 65535`），以及 32 位元的毫秒冷卻時間（`<= 4294967295`）。更寬鬆的策略、更長的名稱以及額外的項目會溢出至溢位映射表；若以超出精簡邊界的參數重新註冊某個內聯服務，將會移除其內聯插槽並遷移至 `overflow`。服務透過 `register_circuit_breaker` 註冊，並透過 `get_circuit_breaker` 查詢（未註冊的名稱會回傳 `Maybe.None`）。

### `EnvInlineRetryPolicy` / `InlineRetryPolicy` —— 32 位元組 {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type EnvInlineRetryPolicy is {
    type_id_hash:       UInt64,   // used for per-error-type lookup
    max_attempts:       UInt16,
    current_attempt:    UInt16,
    backoff_strategy:   UInt8,    // 0=Fixed, 1=Linear, 2=Exponential
    backoff_base_ms:    UInt16,
    backoff_max_ms:     UInt16,
    jitter_factor:      UInt8,    // 0-255 = 0%-100%
    _padding:           [Byte; 12],
};
```

四個插槽用於存放內聯重試策略（`core/runtime/env.vr` 中 `RecoveryContext` 內的 `EnvInlineRetryPolicy` 採用上述包含 `backoff_strategy`、`jitter_factor` 與 `_padding: [Byte; 12]` 的配置；`core/runtime/recovery.vr` 則另行定義了一個 32 位元組的 `InlineRetryPolicy`，包含 `backoff_type`、`jitter_type`、`jitter_value` 與 `_padding: [Byte; 11]`）。選用的 `retry_policies_overflow` 映射表歸屬於該環境。

### 繼承規則 {#inheritance-rules}

子環境會繼承監督者與重試設定。它會以空的斷路器表與空的延遲堆疊啟動。父環境則保留自身的表格。

### 延遲處理常式 {#deferred-handlers}

`push_defer` 會在這個環境上註冊一個 `fn()`。`run_defers()` 會依註冊的相反順序移除處理常式並各自呼叫一次。這套明確的堆疊可獨立於語言層級的詞法 `defer` 進行操作。

## 支柱 4 —— `ConcurrencyContext` {#pillar-4-concurrencycontext}

```verum
public type ConcurrencyContext is {
    executor: Maybe<&dyn RuntimeExecutor>,
    io_driver: Maybe<&dyn RuntimeIoDriver>,
    isolation: EnvIsolationLevel,
    parallelism: ParallelismConfig,
    task_id: EnvTaskId,
    restart_policy: Maybe<RuntimeRestartPolicy>,
    task_locals: TaskLocalStorage,
};
```

新建的環境擁有自己的任務 ID。分支操作會記錄父環境識別、繼承已組態的服務，並以自己的任務區域儲存（task-local storage）啟動。獨立的根環境會將執行器與 I/O 驅動程式保留為空。

## 隔離模型 {#isolation-models}

`Shared`、`SendOnly` 與 `Full` 屬於環境設定。在 `SupervisorSpawnConfig` 中設定隔離性或優先權覆寫，可用於描述具範疇的子任務。對於其排程器無法套用的設定，分離式提交 API 會將該 future 回傳給呼叫者。

## 執行期設定檔 {#runtime-profiles}

標準程式庫在 `core/runtime/` 與 `core/sys/` 中圍繞著**六種執行期設定檔**組織，並以 `@cfg(runtime = "...")` 標記。此分類法對應至**[執行期層級與設定檔](/zh-tw/docs/architecture/runtime-tiers#axis-3-runtime-profiles)**：

:::caution{title="執行期設定檔選取"}
這六種設定檔定義了標準程式庫的預期分類法，各模組亦依此標註了 `@cfg(runtime = "...")` 屬性。目前沒有任何 CLI 旗標或 `[build] runtime` 資訊清單鍵值可供選取設定檔，且在建置期拒絕不支援功能（例如在 `no_heap` 下拒絕連結 `Heap<T>`）的機制尚未實作。標準程式庫預編譯器透過 `verum_compiler::module_utils` 中的 `DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` 排除了 `embedded` 與 `none` 設定檔，其餘四種則維持編譯納入。
:::

| 設定檔 | 執行器 | 堆積 | 執行緒 | I/O 驅動程式 | 使用情境 |
|---|---|---|---|---|---|
| `full` | 工作竊取（Work-stealing） | 系統配置器 | OS 執行緒 | `io_uring` / `kqueue` / IOCP | 伺服器、CLI、桌面應用程式 |
| `single_thread` | 協作式 | 系統配置器 | 僅限目前執行緒 | 單執行緒反應器（reactor） | WASM、瀏覽器、單核嵌入式 |
| `no_async` | — | 系統配置器 | OS 執行緒 | 阻塞式 POSIX / Windows | 批次工具、無 future 的 CLI |
| `no_heap` | 協作式 | 僅限堆疊 | 僅限目前執行緒 | 僅輪詢 | 即時系統、安全關鍵系統 |
| `embedded` | — | 僅限堆疊 | 僅限目前執行緒 | 僅限 MMIO / 暫存器 | 微控制器、獨立裸機環境 |
| `no_runtime` (`@cfg(runtime = "none")`) | — | 僅限堆疊 | 僅限目前執行緒 | 無 | 完全無執行期 —— `core/sys/no_runtime.vr` |

在 `core/runtime/config.vr` 中，`FullRuntime`、`SingleThreadRuntime` 與 `SyncRuntime` 會透過 `PlatformIOEngine` 實作 `RuntimeIoDriver`（在 `submit` 期間進行有界阻塞傳輸，並搭配自有、單次遞送的佇列完成通知），而 `@cfg(any(runtime = "no_heap", runtime = "embedded"))` 則會將 `no_heap` 與 `embedded` 兩者同時對應至 `EmbeddedRuntime`（`StackAllocator<4096>`、`NoopExecutor`、`NoopDriver`）。

## 範疇與任務生命週期 {#scope-and-task-lifecycle}

`core.runtime.is_initialized()` 會測試 `ctx_has(RUNTIME_SCOPE_SLOT)`（插槽 `12_u8`），以回報呼叫執行緒是否正處於作用中的執行期範疇內。`run`、`run_operation`（基於 `RuntimeOperation`）與 `with_runtime<R, F>` 會進入一個仿射（affine）`RuntimeFrame`，推入執行緒區域上下文框架並將其權杖安裝至 `RUNTIME_SCOPE_SLOT`，回傳 `Result<(), RuntimeScopeError>`（`Initialization(RuntimeInitError) | Context(SysContextError)`）。`with_runtime` 還會將已初始化的設定檔包裝在仿射的 `RuntimeOwner<R>` 中，其 `Drop` 會在回呼函式與環境退出後執行 `profile.shutdown()`。巢狀範疇會推入各自獨立的框架並接收各自不同的環境；在返回或堆疊展開（unwind）時，直譯器會還原先前的執行緒區域上下文插槽。原生堆疊展開有可能在抵達回呼函式之前就失敗。

環境會直接以 `&mut ExecutionEnv` 傳遞給範疇內的回呼函式，而不是透過周遭全域查找或獨立的進入／離開函式來暴露。`ExecutionEnv` 公開了 `id()`、`parent_id()`、`age_nanos()`、`memory()` / `memory_mut()`、`capabilities()` / `capabilities_mut()`、`error_recovery()` / `error_recovery_mut()`、`concurrency()` / `concurrency_mut()` 與 `cleanup()`（亦會由 `Drop` 自動呼叫）。

`SupervisorSpawnConfig.apply_to_env(parent.fork())` 會將具型別繫結與受支援的環境設定套用至範疇化子環境。回傳的環境會保留其提供者的借用並維持在其範疇內。分離式提交會使用作用中的 `AsyncRuntime` 與具型別的 `JoinHandle`。遭拒絕的提交會透過 `ConfiguredSpawnError` 歸還其原始 future。請參閱[標準程式庫執行期參考](/zh-tw/docs/stdlib/runtime#execution-environment-runtime-env)。

語言層級的相依注入與非同步輪詢擁有各自獨立的 API。應用程式可以獨立於 `provide` 與 `using` 之外使用明確的權能繫結。

## 位元組碼與作業系統邊界 {#zero-ffi-execution-path}

執行期透過定義於 `crates/verum_vbc/src/instruction.rs` 中的 **VBC 內建函式與系統操作碼**來模型化作業系統操作。下表描述的是位元組碼邊界；它們本身並不規定直譯器處理常式或原生降階如何接觸作業系統。

### 直接系統操作碼（`0xE0–0xEA`） {#direct-system-opcodes-0xe0-0xea}

| 操作碼 | 名稱 | 職責 |
|---:|---|---|
| `0xE0` | `SyscallLinux` | 原始 Linux 系統呼叫：`dst = syscall(num, a1..a6)` |
| `0xE1` | `Mmap` | 映射記憶體區域（`sys.mmap`） |
| `0xE2` | `Munmap` | 解除映射記憶體區域（`sys.munmap`） |
| `0xE3` | `AtomicLoad` | 原子載入（`sys.atomic_load`） |
| `0xE4` | `AtomicStore` | 原子儲存（`sys.atomic_store`） |
| `0xE5` | `AtomicCas` | 原子比較並交換（`sys.atomic_cas`） |
| `0xE6` | `AtomicFence` | 記憶體柵欄（`sys.atomic_fence`） |
| `0xE7` | `IoSubmit` | 將 I/O 操作提交至作用中的 I/O 引擎（`io_uring`、`kqueue`、IOCP） |
| `0xE8` | `IoPoll` | 向作用中的 I/O 引擎輪詢完成通知 |
| `0xE9` | `TlsGet` | 讀取執行緒區域儲存插槽 |
| `0xEA` | `TlsSet` | 寫入執行緒區域儲存插槽 |

### 擴充系統家族閘道（`0xF0–0xF3`） {#extended-system-family-gateways-0xf0-0xf3}

擴充系統家族使用封包編碼 `[opcode][sub_op:u8][len:varint][operands...]`：

| 操作碼 | 閘道 | 子操作碼列舉 | 涵蓋操作 |
|---:|---|---|---|
| `0xF0` | `TimeExtended` | `TimeSubOpcode` | 單調／即時／CPU 時鐘（`clock_gettime`）、`nanosleep`、毫秒休眠、x86_64 `rdtscp` |
| `0xF1` | `SysExtended` | `SysSubOpcode` | `getpid` / `gettid`、`mmap` / `munmap` / `madvise`、`getentropy`、環境變數／argv、上下文插槽操作、I/O 就緒等待、層級內省、回溯追蹤 |
| `0xF2` | `MachExtended` | `MachSubOpcode` | Apple/Mach 操作：`vm_allocate` / `vm_deallocate` / `vm_protect`、Mach 號誌、`mach_wait_until` |
| `0xF3` | `SyncExtended` | `SyncSubOpcode` | 跨平台 `futex` / `__ulock_wait`、自旋鎖、執行緒停駐／喚醒、等待群組、原子 RMW、執行緒／編譯器柵欄、TLS 插槽操作 |

cog 的位元組碼與所宣告的權能可進行離線驗證。該驗證並不能證明直譯器或所產生可執行檔的相依性。宿主直譯器處理常式可使用基準作業系統程式庫；所產生的 AOT 程式碼則必須滿足嚴格的目標無 libc 邊界，且任何層級皆不得使用專案自編的 C/C++ 中介層來實作 Verum 操作。兩個層級都必須實作完全相同的已宣告操作語意。請參閱[獨立的宿主與 AOT 產物檢查](/zh-tw/docs/architecture/no-libc-architecture)。

## 另請參閱 {#see-also}

- **[執行期層級](/zh-tw/docs/architecture/runtime-tiers)** —— 直譯器／AOT 的選擇以及 θ+ 如何與兩者互動。
- **[非同步與並行](/zh-tw/docs/language/async-concurrency)** —— 語言層級的排程與會合（joining）。
- **[CBGR 內部原理](/zh-tw/docs/architecture/cbgr-internals)** —— `MemoryContext` 語意。
- **[上下文系統](/zh-tw/docs/language/context-system)** —— `CapabilityContext` 語意。
- **[錯誤處理](/zh-tw/docs/language/error-handling)** —— `RecoveryContext` 語意與監督樹。
- **[標準程式庫 → 執行期](/zh-tw/docs/stdlib/runtime)** —— 面向使用者的 API（`run`、`with_runtime`、`ExecutionEnv`、`Supervisor`、`Runtime`）。
