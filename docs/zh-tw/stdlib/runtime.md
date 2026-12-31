---
sidebar_position: 3
title: "runtime（執行期）"
description: "core.runtime — Verum 執行期（ExecutionEnv、執行器、監督、執行緒池、復原、計時器、TLS），依 core/runtime 實作記錄。"
status: partial
status_detail: "直譯器監督器存取可正常運作；透過延遲初始化存取子（lazy-initialization accessor）在原生環境使用借用結果可能會失敗。互斥鎖守衛（mutex guard）生命週期與一般原生資源清理仍未完成。請參閱下方的 API 與子模組限制。"
status_defects:
  - area: "直譯器中的原生執行緒"
    summary: "pthread 建立、join 與 detach 會明確拒絕執行。直譯器不提供原生執行緒回呼的隔離並行執行。"
  - area: "執行緒池"
    summary: "在直譯器下可執行提交工作與透過 PoolTaskHandle.join 取得整數結果；泛型具型別回傳值仍須透過通道傳遞結果。"
  - area: "上下文橋接"
    summary: "從單一任務讀寫上下文插槽可正常運作。兩個任務同時寫入同一個插槽不具一致性；請將上下文限制於提供該上下文的任務中。"
  - area: "堆疊配置"
    summary: "配置器本身是獨立完整的且可使用，但以 const 泛型參數化的 implement 區塊上的方法無法解析，這涵蓋了大多數便利介面。請直接呼叫自由函式。"
  - area: "文字"
    summary: "有一組 Unicode 大小寫類別配對的分類有誤。執行期文字介面中的其餘部分皆正確。"
  - area: "非同步操作"
    summary: "在直譯器下跨 sleep 測量經過時間並不可靠。請改為在兩端直接讀取時鐘。"
locale: "zh-tw"
canonicalId: "stdlib/runtime"
canonicalSha256: "899124d6f7685b80"
slug: "/zh-tw/docs/stdlib/runtime"
---

# `core.runtime` {#core-runtime}

> **狀態圖例。** 請參閱[標準程式庫狀態徽章系統](/zh-tw/docs/stdlib/overview#stdlib-status-badge-system)。

執行期模組是語言與作業系統交會的唯一位置。所有底層帶有 `sys.*` 呼叫的功能——排程、future、執行緒、計時器、記憶體區域（arena）、TLS、重試迴圈——都位於此處。`core/runtime/` 在六種組態（profile）分類中定義了五種執行期組態（`full`、`single_thread`、`no_async`、`no_heap`、`embedded`），並搭配裸機的 `none` 組態（`core/sys/no_runtime.vr`）；每個組態都會抽換成下方介面的相容實作。關於何時選用哪種組態，請參閱[執行期分層 → 組態](/zh-tw/docs/architecture/runtime-tiers#axis-3-runtime-profiles)。

本文件記錄的所有內容皆符合 `core/runtime/` 中的 `.vr` 原始碼。標記為 *(protocol)* 的項目是多個組態皆會實作的具型別介面（協定）；標記為 *(record)* 的項目則是具體型別（記錄）。

## 選擇執行期介面 {#choosing-a-runtime-surface}

| 目標 | 子模組 | 關鍵型別與進入點 |
|---|---|---|
| 為每個任務攜帶記憶體、權能、復原與並行四大支柱 | `core.runtime.env` | `ExecutionEnv.new()`、`root.fork()`、`MemoryContext`、`CapabilityContext` |
| 選擇目標執行期組態（`full`、`single_thread`、`no_async`、`embedded`） | `core.runtime.config` | `RuntimeConfig`、`RuntimeInitError`、`RuntimeIoDriver`、`IoOp` |
| 監督可重新啟動的子任務與監督樹 | `core.runtime.supervisor` | `Supervisor`、`SupervisorHandle`、`ChildSpec`、`RestartStrategy` |
| 重試暫時性失敗或阻斷連鎖錯誤 | `core.runtime.recovery` | `RecoveryRetryPolicy`、`RecoveryBackoffStrategy`、`RecoveryCircuitBreaker` |
| 將阻塞式工作卸載至有界工作執行緒 | `core.runtime.pool`、`core.runtime.task_queue` | `ThreadPool`、`PoolTaskHandle`、`WorkDeque`、`BoundedQueue` |
| 直接產生或檢視作業系統執行緒 | `core.runtime.thread` | `Thread`、`ThreadBuilder`、`ThreadId`、`StackTrace` |
| 固定緩衝區／無堆積配置區域（arena） | `core.runtime.stack_alloc` | `StackAllocator`、`ArenaAllocator`、`PoolAllocator` |

## 快速入門 {#quick-start}

透過 `core.runtime.env` 檢視 CBGR 執行層級契約與根任務識別資訊：

```verum
mount core.runtime.env.{ExecutionTier, EnvTaskId};

fn main() {
    let full = ExecutionTier.Tier0_Full;
    let unchecked = ExecutionTier.Tier3_Unchecked;
    assert(full.requires_generation());
    assert(!unchecked.requires_generation());

    let root = EnvTaskId.main();
    assert(root.parent_id is Maybe.None);
}
```

## 子模組狀態概覽 {#submodule-status-overview}

下表彙整了 `core-tests/runtime/` 中各子模組的一致性狀態（Ring 3，其中 `runtime.thread` 與 `runtime.pool` 為 `core.async` 提供底層作業系統執行緒與工作執行緒池原語）：

| 模組 | 狀態 | 一致性測試套件與備註 |
|---|---|---|
| `runtime.env` | `partial` | [`core-tests/runtime/env`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/env) — `ExecutionEnv`、`CapabilityContext`、`RecoveryContext` |
| `runtime.cbgr` | `partial` | [`core-tests/runtime/cbgr`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/cbgr) — CBGR 執行期介面的標準重新匯出 |
| `runtime.sync` | `partial` | [`core-tests/runtime/sync`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/sync) — `spin_loop_hint` 的薄型重新匯出（來自 `core.intrinsics.runtime.sync`） |
| `runtime.syscall` | `partial` | [`core-tests/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/syscall) — 原始系統呼叫內建函式的薄型標準重新匯出 |
| `runtime.time` | `partial` | [`core-tests/runtime/time`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/time) — `core.intrinsics.runtime.time` 的薄型重新匯出 |
| `runtime.tls` | `partial` | [`core-tests/runtime/tls`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/tls) — 執行緒區域儲存插槽重新匯出 |
| `runtime.text` | `partial` | [`core-tests/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/text) — 文字剖析、格式化、UTF-8 編碼與字元分類內建函式 |
| `runtime.async_ops` | `partial` | [`core-tests/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/async_ops) — 在直譯器下跨 sleep 測量的經過時間並不可靠 |
| `runtime.ctx_bridge` | `partial` | [`core-tests/runtime/ctx_bridge`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/ctx_bridge) — 作用中的直譯器與原生測試皆已通過；對單一上下文插槽的並行寫入仍在追蹤中 |
| `runtime.pool` | `partial` | [`core-tests/runtime/pool`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/pool) — submit 與 join 可執行；`ThreadPool` 接受 `fn(Int) -> Int` / `fn(Int)` 回呼 |
| `runtime.thread` | `partial` | [`core-tests/runtime/thread`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/thread) — 限定於 `@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))`；macOS 原生執行緒支援 spawn/join/detach，而直譯器拒絕建立原生執行緒 |
| `runtime.config` | `partial` | [`core-tests/runtime/config`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/config) — 組態設定（`RuntimeConfig`、`IoOp`）；兩條顯示路徑仍未完成 |
| `runtime.stack_alloc` | `unverified` | [`core-tests/runtime/stack_alloc`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/stack_alloc) — 堆疊、arena 與 pool 配置器在原始碼編譯與已儲存的 VBC 中皆可執行；const 泛型方法的封存檔查詢另有單獨的限制 |
| `runtime.recovery` | `partial` | [`core-tests/runtime/recovery`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/recovery) — 重試策略與斷路器；作用域守衛上的外部 `Drop` 不會被執行 |
| `runtime.spawn` | `partial` | [`core-tests/runtime/spawn`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/spawn) — 已組態的分離任務需要排程器支援其選項 |
| `runtime.task_queue` | `partial` | [`core-tests/runtime/task_queue`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/task_queue) — 泛型佇列對每個環形緩衝區使用一個互斥鎖；原生並行需另外驗證 |
| `runtime.supervisor` | `partial` | [`core-tests/runtime/supervisor`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/supervisor) — 直譯器根監督器存取可通過；原生借用根監督器存取可能會失敗 |
| `runtime.mod` | `partial` | [`core-tests/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/mod) — 同步作用域會在直譯器中還原執行緒區域狀態；原生回呼進入點尚有所有權限制 |

後端涵蓋率必須分開驗證。在直譯器中通過檢查，並不代表原生回傳參考或資源生命週期的正確性。

**已知限制：** 重複存取根監督器在直譯器下可正常運作。在原生執行環境中，延遲初始化會產生一次預期的值，但透過 `root_supervisor()` 所使用的存取子鏈結使用借用結果時可能會失敗。單靠初始化成功並不足以保證能安全存取回傳的參考。

互斥鎖守衛生命週期也仍未完成：直譯器檢查可能會在守衛仍在作用域內時回報互斥鎖已解鎖。一般的原生擁有資源銷毀與鎖定守衛清理仍未完成。請參閱[互斥鎖限制](./sync.md#mutex)與[資源生命週期](/zh-tw/docs/language/references#resource-lifetime)。

## 模組對照表 {#module-map}

| 子模組 | 內容 |
|---|---|
| `runtime.env` | **`ExecutionEnv` (θ+)** — 記憶體／權能／復原／並行。 |
| `runtime.config` | `RuntimeConfig` 協定與各組態專屬的實作。 |
| `runtime.executor` | `RuntimeExecutor` 協定與 `NoopExecutor`。 |
| `runtime.supervisor` | 監督樹 — `Supervisor`、`SupervisorHandle`、`ChildSpec`、重新啟動策略。 |
| `runtime.recovery` | 重試策略、斷路器、退避（backoff）與抖動（jitter）。 |
| `runtime.pool` | 阻塞式工作、有界工作執行緒佇列與結果控制代碼（`ThreadPool`、`PoolTaskHandle`）。 |
| `runtime.thread` | 作業系統執行緒（`Thread`、`ThreadBuilder`、`ThreadJoinHandle<T>`、`StackTrace`）。 |
| `runtime.time` | 重新匯出 `monotonic_nanos`、`realtime_secs`、`realtime_nanos`、`num_cpus`、`sleep_ms`、`sleep_ns`。 |
| `runtime.tls` | 執行緒區域儲存區（TLS）原語。 |
| `runtime.stack_alloc` | 固定緩衝區 `StackAllocator`、`ArenaAllocator` 與 `PoolAllocator`。 |
| `runtime.task_queue` | 工作竊取與有界佇列（`WorkDeque`、`Stealer`、`StealResult`、`WorkStealingPool`、`BoundedQueue`）。 |
| `runtime.syscall` | 平台 `sys.*` 內建函式匯入。 |
| `runtime.sync` | 僅薄型重新匯出 `spin_loop_hint`（來自 `core.intrinsics.runtime.sync`）。 |
| `runtime.cbgr` | CBGR（基於權能與世代的參考）執行期黏合層：世代／時期追蹤器。 |
| `runtime.ctx_bridge` | 橋接基於插槽的上下文存取與語言的 `using [...]` 子句。 |
| `runtime.text` | 重新匯出執行期文字內建函式。 |
| `runtime.async_ops` | `await` / `select` 在操作碼層級的實作。 |
| `runtime.spawn` | 作用域環境選項與對使用中非同步執行器的具型別任務提交。 |

## 執行環境 — `runtime.env` {#execution-environment-runtime-env}

`ExecutionEnv.new()` 會建立一個獨立的根環境，未附加配置器、執行器或 I/O 驅動程式；`root.fork()` 會建立一個具有新 ID、世代追蹤器、斷路器表與延遲堆疊（defer stack）的子環境，同時繼承權能繫結、重試策略與已組態的執行期服務。其四大支柱為 `MemoryContext`（攜帶 `ExecutionTier`）、`CapabilityContext`、`RecoveryContext` 與 `ConcurrencyContext`（攜帶 `EnvIsolationLevel` 與 `RuntimeRestartPolicy`）。`ExecutionEnv` 提供 `id()`、`parent_id()`、`age_nanos()`、`memory()` / `memory_mut()`、`capabilities()` / `capabilities_mut()`、`error_recovery()` / `error_recovery_mut()`、`concurrency()` / `concurrency_mut()` 與 `cleanup()`（由 `Drop` 自動呼叫）。

若要將環境限定於單一同步操作的作用域，請呼叫 `core.runtime.run(operation: fn(&mut ExecutionEnv)) -> Result<(), RuntimeScopeError>`，或實作 `RuntimeOperation` 協定（`fn apply(self, env: &mut ExecutionEnv)`）並將值傳入 `run_operation`。進入作用域時會推入一個執行緒區域上下文框架，並將其框架權杖（frame token）記錄在 `RUNTIME_SCOPE_SLOT`（插槽 `12_u8`），因此 `core.runtime.is_initialized()` 可回報呼叫端執行緒是否正處於作用中的執行期作用域內；環境本身是以 `&mut ExecutionEnv` 明確傳遞給回呼，而非透過環境全域存取子取得。巢狀呼叫會推入各自獨立的框架並接收不同的環境；在直譯器中，無論是正常返回或展開（unwind），卸除（drop）內部的仿射（affine）`RuntimeFrame` 守衛都會彈出該框架。初始化與上下文框架失敗會回傳 `RuntimeScopeError`（`Initialization(RuntimeInitError) | Context(SysContextError)`）。原生回呼進入點在進行擁有值複製（owned-value copy）時可能會失敗。

`CapabilityLoan<T>`（`CapabilityLoan.new(&value)`）持有一個具型別的借用，`CapabilityBinding.from(&loan)` 會將其儲存在 `CapabilityContext` 的編號 `slots` 或動態 `dynamic_ctx` 表中。請務必讓值與借出持有者在所有借用它們的環境生命週期內保持存活。以下範例會在子環境中覆寫配額，並讀回父子雙方的配額。經過檢查的查詢可在直譯器中執行；原生編譯目前會停在動態型別測試階段。

```verum
mount core.runtime.env.{CapabilityContext, CapabilityLoan};
type Quota is { limit: Int };
type Audit is { limit: Int };
fn main() {
    let original = Quota { limit: 41 };
    let override_value = Quota { limit: 73 };
    let root_loan = CapabilityLoan.new(&original);
    let child_loan = CapabilityLoan.new(&override_value);
    let root = CapabilityContext.new().provide(&root_loan);
    let child = root.fork().provide(&child_loan);
    let parent_quota = root.get<Quota>().expect("parent quota");
    let child_quota = child.get<Quota>().expect("child quota");
    assert_eq(parent_quota.limit, 41);
    assert_eq(child_quota.limit, 73);
    assert(child.get<Audit>().is_none());
}
```

`RecoveryContext` 會將任務區域的容錯狀態內嵌（inline）儲存，以避免在熱路徑（hot path）上進行堆積配置：

- **斷路器（`EnvCircuitBreakers`）：** 八個內嵌的 64 位元組 `EnvInlineCircuitBreaker` 插槽，用於儲存名稱長度不超過 24 個 UTF-8 位元組且策略邊界符合 `failures_to_open <= 65535`、`trial_limit <= 65535` 及 `cooldown_ms <= 4294967295` 的服務。更寬鬆的策略、更長的名稱以及超過八筆的項目會溢位至擁有的堆積映射（`overflow: Maybe<Map<Text, CircuitBreaker>>`）；若以超出精簡限制的參數重新註冊內嵌服務，會移除其內嵌插槽並移至 `overflow`。請透過 `register_circuit_breaker(name, config)` 與 `get_circuit_breaker(&name)` 註冊並查詢服務。
- **重試策略與延遲操作（defer）：** 四個內嵌的 32 位元組 `EnvInlineRetryPolicy` 插槽，搭配選用的 `retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>`，以及一個由 `push_defer` / `run_defers` 驅動的後進先出（LIFO）`defer_stack`（在 `Drop` 時由 `ExecutionEnv.cleanup` 自動執行）。

`SupervisorSpawnConfig.with_context(&holder)`（亦可透過帶有任務 `PriorityLevel` 的 `SpawnConfigBuilder` 建構）會將同類型的繫結提供給 `apply_to_env(parent.fork())`。分離式（detached）`spawn_with` 接受具有 `Send` 輸出的 `Send` future，並回傳 `Result`。成功值為作用中執行器的具型別 join 控制代碼。每個錯誤皆擁有輸入 future 的所有權。`NoActiveExecutor` 回報缺少執行器，`ScopedEnvironment` 回報明確處於作用中的借用環境，而 `UnsupportedConfiguration` 則回報執行器無法跨輪詢（poll）保留的覆寫設定。請參閱[環境欄位與 fork 語意](/zh-tw/docs/architecture/execution-environment)。

## 執行期組態 {#runtime-configuration}

`with_runtime<R, F>(operation)` 會初始化組態 `R: RuntimeConfig`、進入 `RUNTIME_SCOPE_SLOT` 框架、建構已設定組態配置器借用控制代碼（在啟用 `async` / `io` 功能時還會包含執行器與 I/O 驅動程式）的 `ExecutionEnv`，並將 `(&R, &mut ExecutionEnv)` 借給同步回呼。內部的仿射 `RuntimeOwner<R>` 守衛可保證在直譯器中無論是正常返回或展開，一旦回呼與其環境結束，`profile.shutdown()` 都會恰好執行一次。`run` 與 `run_operation` 則會在不初始化自訂組態的情況下建立作用域。

主機組態（`FullRuntime`、`SingleThreadRuntime`、`SyncRuntime`）會以 `TieredAllocator` 或 `SimpleAllocator` 作為其 `RuntimeAllocator` 的底層（在 macOS 上會搭配 `ProfileTls` 執行緒區域租約追蹤）；`EmbeddedRuntime` 則使用內嵌的 `StackAllocator<4096>` 搭配 `NoopExecutor` 與 `NoopDriver`。

`core.runtime.config.RuntimeConfig` 會將每個組態與一個配置器、一個執行器及一個 I/O 驅動程式關聯起來。每個執行器都有其生命週期。對 `RuntimeExecutor` 泛型的程式碼可以檢查其任務數量並將其關閉。舉例來說，同步組態沒有已排程的非同步工作。

組態會透過 `allocator_ref()`、`executor_handle()` 與 `io_driver_ref()` 借出自身的服務。掛載（mount）`RuntimeConfig` 即可呼叫這些方法。即使應用程式未啟用任何套件功能，這些方法仍是每個組態中協定的一部分。自訂組態必須實作這三個存取子。同步組態可回傳 `NoopExecutor`，嵌入式組態則可回傳 `NoopDriver`。具體的服務決定了哪些操作能夠正常運作。

若要準備請求，請從 `core.runtime.config` 掛載 `IoOp`（驅動程式實作 `RuntimeIoDriver`、產生 `IoCompletion` 並透過 `RuntimeIoError` 回報失敗）。每個變體都揭露了建構所需的欄位。`Read` 與 `Write` 接受描述子（descriptor）、借用緩衝區與偏移量。`Connect` 接受描述子與借用通訊端位址（socket address）。`Accept` 與 `Close` 接受描述子。建構請求本身不會執行 I/O。

完整組態（full profile）的驅動程式會在 `submit` 期間執行操作，並可能阻塞呼叫端。成功提交會回傳一個不透明的 `IoHandle`。將其傳給同一個驅動程式的 `wait` 即可消耗一次結果。即使提交成功，該操作仍有可能失敗。

```verum
mount core.runtime.executor.{NoopExecutor, RuntimeExecutor};

fn active_after_shutdown<E: RuntimeExecutor>(executor: &E) -> Int {
    executor.shutdown();
    executor.active_tasks()
}

fn main() {
    let executor = NoopExecutor;
    assert_eq(active_after_shutdown(&executor), 0);
}
```

### 選擇執行期組態 {#choosing-a-runtime-profile}

在 x86-64 或 ARM64 的 macOS 與 Linux，以及 x86-64 的 Windows 上，預設組態會啟用 `runtime = "full"`。明確的執行期設定會取代該預設值。準備程式庫時所使用的組態決定了其封存檔包含哪些宣告。精簡後的封存檔無法提供 `FullRuntime` 給要求它的應用程式。

`full` 與 `single_thread` 組態會公開 `core.runtime.task_queue`。`WorkDeque` 擁有者會彈出最新的任務，而竊取者（stealer）則取走最舊的任務。忙碌的環形緩衝區會對 `steal()` 回傳 `StealResult.Retry`。需要等待環形緩衝區互斥鎖的操作包含 `push`、`pop`、`try_pop` 與 `steal_retry`。執行器會針對已排程的任務使用另一個獨立的佇列。

`full`、`single_thread` 與 `no_async` 中的平台 I/O 驅動程式會在 `submit` 期間執行操作。提交可能會阻塞。驅動程式會在返回前將結果排入佇列並釋放呼叫端的借用緩衝區。讀取與寫入可能會部分完成，每次提交最多處理 4096 位元組。請使用 `wait(handle)` 或 `poll` 消耗每個結果一次。當驅動程式開啟時，不存在的控制代碼會回傳 `WouldBlock`。

`FullRuntime` 與 `SingleThreadRuntime` 使用 `ProfileExecutor`。其 `AsyncExecutor` 契約新增了兩個操作：`block_on(future)` 回傳具體 future 的關聯型別 `Output`；`spawn(future)` 回傳 `JoinHandle<F.Output>`，並要求該 future 與其輸出皆滿足 `Send`。需要這兩種操作之一的程式碼可以宣告 `AsyncExecutor` 約束。

## 設定非同步工作執行緒 {#configuring-asynchronous-workers}

`AsyncRuntimeConfig.worker_threads(count)` 會覆寫組態的工作執行緒數量。設為零會維持在呼叫端執行緒上輪詢；正值則請求對應數量的工作執行緒；負值則回傳錯誤。

```verum
mount core.async.executor.AsyncRuntimeConfig;

fn main() {
    let local = AsyncRuntimeConfig.default().worker_threads(0).unwrap();
    assert_eq(local.configured_worker_threads(), 0);
    let parallel = local.worker_threads(3).unwrap();
    assert_eq(parallel.configured_worker_threads(), 3);
    assert(parallel.worker_threads(-1).is_err());
}
```

將通過驗證的組態傳給 `AsyncRuntime.with_config`。完整組態預設會請求主機的邏輯 CPU 數量；單執行緒組態則將數量設為零並停用工作竊取。

## 執行期指標與基準測試 — `runtime.mod` {#runtime-metrics-and-benchmarking-runtime-mod}

`core.runtime` 同時定義了輕量級的 `Runtime` 指標外觀（facade），以及供 `@bench` 函式使用的內建基準測試架構：

```verum
public type Runtime is ();

implement Runtime {
    public fn current_epoch() -> UInt32;
    public fn memory_usage() -> Int;
    public fn advance_epoch();
    public fn allocation_count() -> Int;
    public fn validate_all();
}
```

`Runtime` 外觀的方法目前是佔位存取子，會回報 `0`（`current_epoch`、`memory_usage`、`allocation_count`）或執行空操作（no-op）呼叫（`advance_epoch`、`validate_all`）。

對於基於疊代次數的計時，`core.runtime` 提供了 `Bencher`（`new`、`iter`、`ns_per_iter`、`elapsed`、`with_iterations`）、`benchmark(name, f) -> BenchmarkResult` 輔助函式、`BenchmarkResult`（`name`、`ns_per_iter`、`iterations`、`total_ns`）與 `Benchmark` 上下文（`new`、`run`、`report`）。

`core.runtime` 亦從 `core.intrinsics` 重新匯出用於執行器與監督器接線的低階執行期內建函式：`global_allocator`、`default_executor`、`default_io_driver`、`middleware_chain_empty`、`single_thread_block_on`、`exec_with_recovery`、`spawn_supervised`、`supervisor_log_escalation` 與 `supervisor_set_parent`。

## 監督 — `runtime.supervisor` {#supervision-runtime-supervisor}

針對非同步任務的 Erlang/OTP 風格監督機制。一個監督器擁有一組子任務；每個子任務都有一個 `ChildSpec`，用來宣告當子任務失敗時監督器應如何反應。

### 核心型別 {#key-types}

```verum
public type SupervisorId is (UInt64);
public type ChildId      is (UInt64);

public type SupervisionStrategy is
    | OneForOne          // 僅重新啟動失敗的子任務
    | OneForAll          // 發生任何失敗時重新啟動所有子任務
    | RestForOne;        // 重新啟動失敗的子任務及其後續任務

// 注意不是 `RestartStrategy`——該名稱屬於 `runtime.env` 中的另一個型別。
// 監督器所使用的型別帶有前綴。
public type SupervisorRestartStrategy is
    | Permanent          // 總是重新啟動
    | Transient          // 僅在異常結束時重新啟動
    | Temporary;         // 永不重新啟動

public type FailureReason is
    | NormalExit
    | ErrorExit(Text)
    | Panic(Text)
    | Timeout
    | Cancelled
    | Manual             // 操作人員手動發起的重新啟動
    | SupervisorShutdown;

public type ChildStatus is
    | Running | Starting | Restarting | Terminated | Failed | Stopped;

// 這是一個追蹤器，而非一對設定值：計數器為不可分割（atomic）操作並直接存在於型別中，
// 因此監督器可在不加鎖的情況下讀取時間窗。
public type RestartIntensity is {
    max_restarts:    UInt16,
    window_ms:       UInt64,
    restart_count:   AtomicU16,
    window_start_ms: AtomicU64,
    last_restart_ms: AtomicU64,
};

// 沒有 `start` 工廠、沒有 `modules` 清單、沒有 `ty`、也沒有 `significant`——
// 子任務會被命名並排程，而實際工作是交給 `SupervisorHandle.supervise`，
// 而非儲存在規格之中。
public type ChildSpec is {
    name:                Text,
    restart:             SupervisorRestartStrategy,
    shutdown_timeout_ms: UInt32,
    max_restarts:        UInt16,
    restart_window_secs: UInt32,
    priority:            UInt8,        // 數值越高越早啟動、越晚停止
};

public type ShutdownStrategy is
    | Graceful { public timeout_ms: UInt32 }   // 取消、等待，然後強制終止
    | Brutal   { public timeout_ms: UInt32 }   // 經過極短逾時後強制終止
    | Infinite;                                // 永久等待
```

`ChildSpec.new(name)` 會建立 Transient / 5000 ms / 每 60 秒最多 10 次重啟 / 優先權 100 的規格；`ChildSpec.permanent(name)` 僅在重新啟動策略上有所不同。`ShutdownStrategy.graceful()` 為 5000 ms，`ShutdownStrategy.brutal()` 則為 100 ms。

`ChildSpec` 與 `SupervisorRestartStrategy` 皆實作了 `Clone`。複製子任務規格會保留其名稱、重新啟動策略、限制、逾時時間與優先權。組態也可持有並複製選用的子任務規格。

### 建立監督器 {#creating-a-supervisor}

```verum
// 時間窗在此處以兩個純數字表示；`RestartIntensity` 是監督器根據它們建構出的
// 執行期追蹤器。這裡沒有 `AutoShutdownStrategy`，且名稱型別為 `Text` 而非 `Maybe<Text>`。
public type SupervisorConfig is {
    strategy:                  SupervisionStrategy,
    max_restarts:              UInt16,
    restart_window_secs:       UInt32,
    escalation:                EscalationPolicy,
    shutdown:                  ShutdownStrategy,
    enable_circuit_breaker:    Bool,
    circuit_breaker_threshold: UInt16,
    name:                      Text,
};

implement SupervisorConfig {
    public fn one_for_one(name: Text) -> Self;      // 以及另外兩種策略
}

implement SupervisorHandle {
    public fn new(config: SupervisorConfig) -> Self;
    public fn root(config: SupervisorConfig) -> Self;
    public fn id(&self) -> SupervisorId;
    public fn name(&self) -> Text;
    public fn status(&self) -> SupervisorStatus;
    public fn set_parent(&self, parent: &SupervisorHandle) -> Result<(), SupervisorError>;

    public async fn supervise<F, T>(...) -> Result<ChildId, SupervisorError>;
    public async fn restart(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn terminate(&self, child_id: ChildId)
        -> Result<(), SupervisorError>;
    public async fn shutdown(&self) -> Result<(), SupervisorError>;
}

public type SupervisorStatus is {
    id: SupervisorId, name: Text, strategy: SupervisionStrategy,
    child_count: Int, running_count: Int,
    total_restarts: UInt64, last_restart_ns: UInt64, is_running: Bool,
};

public type SupervisorError is
    | TooManyRestarts { public count: Int, public window_secs: UInt32 }
    | ChildNotFound(ChildId)
    | ShuttingDown
    | ShutdownTimedOut(ChildId)
    | SpawnFailed(Text)
    | ChannelClosed
    | InvalidSpec(Text)
    | NoParentSupervisor
    | Other(Text);
```

請將工廠函式傳給 `supervise`，使每次重新啟動都能建立一個全新的 future。使用 `status()` 可檢視已註冊與執行中的子任務數量。在 `shutdown()` 期間，監督器會關閉註冊並依優先權順序停止其子任務。

`set_parent(&parent)` 會保存一個弱連結。只要父監督器還需要接收上報（escalation），就請保留對該父監督器的控制代碼。嘗試將監督器連結到自身或其任何後代會回傳 `SupervisorError.InvalidSpec`，並保留原有的父監督器。

### 內建捷徑 {#built-in-shortcuts}

```verum
public fn root_supervisor() -> &SupervisorHandle;

public async fn spawn_supervised<F, T>(future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_permanent<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;

public async fn spawn_temporary<F, T>(name: Text, future_factory: fn() -> F)
    -> Result<ChildId, SupervisorError>
    where type F: Future<Output = T> + Send, T: Send;
```

### 上報 {#escalation}

當監督器超過 `RestartIntensity` 時，它會依據 `EscalationPolicy` 向上層父監督器上報：

```verum
public type EscalationPolicy is
    | RestartSubtree         // 重新啟動此監督器的所有子任務
    | EscalateToParent       // @default 分支
    | Terminate              // 停止整棵監督樹
    | LogAndIgnore;          // 用於非關鍵子任務

public type EscalationReason is
    | RestartLimitExceeded {
          child_id: ChildId, child_name: Text,
          max_restarts: UInt16, window_secs: UInt32,
          last_failure: FailureReason,
      }
    | SubSupervisorEscalation {
          supervisor_id: SupervisorId, reason: Heap<EscalationReason>,
      }
    | InternalFault { error: Text }
    | AllStrategiesExhausted;
```

`EscalateToParent` 會沿著存活的父連結向上傳遞，直到抵達採用其他策略的監督器為止。若鏈結中的最後一個監督器同樣採用 `EscalateToParent`，它會記錄失敗並關閉其子任務。上報訊息會包含原始失敗原因以及轉發該訊息的各監督器 ID。

## 復原 — `runtime.recovery` {#recovery-runtime-recovery}

重試迴圈、斷路器、退避（backoff）與抖動（jitter）。在所有組態上皆可使用（包含 `no_async`——同步形式使用相同的型別）。

### 重試 {#retry}

此模組中的每個名稱皆帶有 `Recovery` 前綴——未宣告無前綴的 `BackoffStrategy` 與 `RetryPolicy`。延遲單位為毫秒，而非 `Duration`，且沒有費氏數列（Fibonacci）分支。

```verum
public type RecoveryBackoffStrategy is
    | Fixed       { public delay_ms: UInt64 }
    | Linear      { public base_ms: UInt64, public increment_ms: UInt64, public max_ms: UInt64 }
    | Exponential { public base_ms: UInt64, public max_ms: UInt64, public multiplier: Int }
    | None;                                       // 立即重試

implement RecoveryBackoffStrategy {
    public fn calculate_delay_ms(&self, attempt: Int) -> UInt64;
    public fn exponential(base_ms: UInt64, max_ms: UInt64) -> Self;   // 倍數為 2
}

// 這是一個和型別，而非函式型別。
public type RetryPredicate is
    | AllErrors
    | TransientOnly                    // 逾時、連線重設
    | Custom(fn(&Text) -> Bool);

public type JitterConfig is
    | None
    | Proportional(UInt8)              // 延遲的百分比 0-100
    | Fixed(UInt64)                    // 正負此毫秒數
    | Full;                            // 0 .. delay

implement JitterConfig {
    public fn apply(&self, delay_ms: UInt64) -> UInt64;
}

// 組態與策略為兩個不同的型別：策略會保存執行期狀態。
public type RuntimeRetryConfig is {
    public max_attempts: Int,
    public backoff:      RecoveryBackoffStrategy,
    public jitter:       JitterConfig,
    public retry_on:     RetryPredicate,
};

public type RecoveryRetryPolicy is {
    public config:          RuntimeRetryConfig,
    public current_attempt: Int,               // 已記錄的重試次數；從零開始
    public total_retries:   Int,
    public last_error:      Maybe<Text>,
};
```

重試策略會取得傳入 `record_retry(message)` 之訊息的所有權。最新的訊息可透過 `last_error` 取得。呼叫 `reset()` 會清除該訊息並重設 `current_attempt`，而終生計數器 `total_retries` 則會保留。

### 斷路器 {#circuit-breaker}

```verum
// 三個裸變體——期限與試探次數是斷路器上的狀態，而非狀態變體上的酬載。
public type RecoveryCircuitState is
    | Closed                 // 正常
    | Open                   // 拒絕請求
    | HalfOpen;              // 測試復原中

public type RecoveryCircuitBreakerConfig is {
    public failure_threshold:  UInt16,
    public required_successes: UInt16,
    public timeout_ms:         UInt32,        // 經過此時間後從 Open -> HalfOpen
    public error_predicate:    ErrorPredicate,
};

public type RecoveryCircuitBreaker is { /* 不可分割狀態 */ };
public type CircuitBreakerStats is { /* 計數器 */ };
public type CircuitBreakerError<E> is
    | Open                     // 斷路器拒絕呼叫；無內部錯誤
    | Failed(E);               // 呼叫已執行並失敗，夾帶 E
```

`execute_with_retry` 接受一個可變策略與一個零參數函式。每次嘗試都會呼叫該函式以建立一個輸出為 `Result<T, E>` 的新 future。`execute_with_circuit_breaker` 接受一個共享斷路器與同類型的函式。處於開啟狀態的斷路器會在呼叫該函式前直接回傳 `CircuitBreakerError.Open`。失敗的呼叫會回傳 `CircuitBreakerError.Failed(error)`，即使組態的述詞將該錯誤排除在失敗計數器之外亦然。

這兩個輔助函式皆可回傳工廠函式已持有的參考。被參考對象（referent）的生命週期必須長於回傳的結果。Future 可以暫停執行並在之後回傳該參考。若回傳指向暫時 future 所擁有欄位的參考，將會使呼叫端留下懸置參考（dangling reference），因此編譯器會拒絕該實作。

### 內嵌變體 {#the-inline-variants}

`InlineCircuitBreaker` 與 `InlineRetryPolicy` 會以傳值方式儲存，以避免在熱路徑上進行堆積配置；上述的 `RecoveryCircuitBreaker` 與 `RecoveryRetryPolicy` 則用於跨任務共享的長生命週期狀態。`RuntimeRecoveryStrategy` 用於在兩者之間進行選擇。

## 執行緒 — `runtime.thread` {#threads-runtime-thread}

作業系統層級的執行緒。僅在具備多執行緒功能的組態（`full`、`no_async`）上可用；在 `single_thread`、`no_heap`、`embedded` 上則為停用狀態。此模組宣告 `@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))` 作為其支援的平台邊界；FreeBSD 是在模組邊界被排除，而非退回使用主機實作。

在 macOS 上，`ThreadId.current()` 與 `Thread.current_id()` 會回傳呼叫端執行緒的 Darwin 核心識別碼。讓渡執行權（yielding）會保留該身分識別碼。`Thread.available_parallelism()` 會回報程序可用的處理器數量。`Thread.sleep_ms(n)` 與 `Thread.sleep(duration)` 會暫停呼叫端執行緒。零或負值的持續時間會立即返回；排程器可能會使正數睡眠時間的實際持續時間長於要求。

在原生 macOS 上，`Thread.builder().name("sum").spawn(calculate)` 會啟動一個可會合（joinable）的執行緒。若 `calculate` 回傳 `19 * 4 - 3`，對控制代碼呼叫 join 會回傳 `Result.Ok(73)`。回呼必須是同步的且不可擷取任何值。帶有已擷取區域變數的閉包或被拒絕的堆疊大小會在回呼執行前產生 `ThreadError.SpawnFailed`。請使用 `ThreadBuilder.spawn` 來處理啟動失敗；便利函式 `Thread.spawn` 在失敗時會觸發 panic。高階建構器在原生 Linux 與 Windows 上會回傳 `SpawnFailed`。

一個控制代碼只能被 join 一次。當工作執行緒啟動時，其識別碼便會可用。Join 會等待工作執行緒完成並將其結果移動（move）給呼叫端。回呼中的 panic 會產生 `ThreadError.Panicked`。失敗的原生 join 會產生 `ThreadError.JoinFailed`。卸除尚未 join 的控制代碼會分離（detach）該工作執行緒，其結果會在工作執行緒結束後被釋放。

直譯器會對 `pthread_create`、`pthread_join` 與 `pthread_detach` 回報不支援的操作，包含帶有明確外部連結名稱的宣告；它同時也會拒絕原生的 Linux `clone` 與 `clone3` 系統呼叫。

```verum
public type ThreadId is { public id: UInt64 };  // PartialEq, Eq, Hash, Clone, Copy, Debug, Display
public type Thread   is ();

public type affine ThreadJoinHandle<T> is { /* 私有欄位 */ };
implement<T> ThreadJoinHandle<T> {
    public fn id(&self) -> ThreadId;
    public fn name(&self) -> Maybe<&Text>;
    public fn is_finished(&self) -> Bool;
    public fn join(mut self) -> Result<T, ThreadError>;
}

public type ThreadBuilder is {
    public name: Maybe<Text>,
    public stack_size: Maybe<Int>,
};

implement ThreadBuilder {
    public fn new() -> ThreadBuilder;
    public fn name(self, name: Text) -> ThreadBuilder;
    public fn stack_size(self, size: Int) -> ThreadBuilder;
    public fn spawn<T: Send>(self, f: fn() -> T)
        -> Result<ThreadJoinHandle<T>, ThreadError>;
}

implement Thread {
    public fn spawn<T: Send>(f: fn() -> T) -> ThreadJoinHandle<T>;
    public fn builder() -> ThreadBuilder;
    public fn current_id() -> ThreadId;
    public fn yield_now();
    public fn sleep(duration: Duration);
    public fn sleep_ms(ms: Int);
    public fn available_parallelism() -> Int;
    public fn park();
    public fn unpark(thread_id: ThreadId);
}

public type ThreadError is
    | SpawnFailed | JoinFailed | Panicked | InvalidName;

public type ThreadStackFrame is {
    public ip: UInt64,
    public symbol: Maybe<Text>,
    public file: Maybe<Text>,
    public line: Maybe<Int>,
    public column: Maybe<Int>,
};
```

`StackTrace.capture()` 會從最內層呼叫開始，在呼叫端執行緒上擷取最多 64 個作用中的堆疊框架。直譯器會提供函式名稱與可用的原始碼位置，其框架的指令指標（instruction pointer）為零。原生 macOS 框架包含返回位址，但其符號與原始碼欄位為空。其他原生目標可能會回傳空的追蹤記錄。

在對 `trace.frames()` 進行索引前，請先使用 `trace.len()` 或 `trace.is_empty()`。例如，`trace.frames()[0].ip` 在原生 macOS 上會讀取最內層的返回位址。`StackTrace.empty()` 在所有分層上都會建構空的追蹤記錄。

## 阻塞式工作執行緒池 {#blocking-worker-pools}

對於接受整數引數的阻塞式工作，請使用 `ThreadPool`。請使用自由函式或不擷取任何值的閉包。即使可呼叫物件是透過另一個函式傳入，提交時仍會對其進行檢查。擷取了值或參考的回呼會在工作進入佇列之前被拒絕。

區域執行緒池會重複使用其工作執行緒。整個行程共用的執行緒池會在首次提交時啟動。`pool.submit(func, arg)` 是執行個體方法，而 `ThreadPool.global_submit(func, arg)` 則是 `ThreadPool` 上的**靜態**方法；兩者皆接受 `fn(Int) -> Int` 並回傳 `PoolTaskHandle`，因此工作結果可以依任意順序收集。

| 方法 | 種類 | 簽章 |
|---|---|---|
| `ThreadPool.new` | 靜態 | `fn new(num_workers: Int) -> ThreadPool`（當 `<= 0` 時預設為 `4`） |
| `ThreadPool.submit` | 執行個體 | `fn submit(&self, func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.global_submit` | 靜態 | `fn global_submit(func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.dispatch` | 執行個體 | `fn dispatch(&self, func: fn(Int), arg: Int)` |
| `ThreadPool.global_dispatch` | 靜態 | `fn global_dispatch(func: fn(Int), arg: Int)` |
| `PoolTaskHandle.join` | 執行個體 | `fn join(&mut self) -> Int`（具冪等性；後續呼叫回傳 `0`） |

```verum
mount core.runtime.pool.ThreadPool;

fn triple(x: Int) -> Int { x * 3 }

fn main() {
    let pool = ThreadPool.new(2);
    let mut first = pool.submit(triple, 15);
    let mut second = ThreadPool.global_submit(triple, 9);
    assert_eq(second.join(), 27);
    assert_eq(first.join(), 45);
}
```

直譯器會在呼叫端執行緒上執行透過 `submit` 與 `global_submit` 提交的工作。在 Darwin 上，原生工作執行緒會在作業系統執行緒上執行回呼；其他原生目標不提供此執行緒池。正數的工作執行緒計數會指定區域執行緒池的大小；傳入零或負數則會選用四個工作執行緒。

對於自行發布完成狀態的工作，請使用 `pool.dispatch(callback, arg)` 或 `ThreadPool.global_dispatch(callback, arg)`。兩者皆接受 `fn(Int)` 並回傳 `Unit`。公開的執行緒池回呼必須在不暫停的情況下完成。在 Darwin 上，dispatch 會在佇列接受該工作時返回；若佇列已滿，則會等待容量空出。直譯器會在提交期間執行區域回呼，並將巢狀的全域回呼排入下一個排程器輪次。關閉區域執行緒池會排空（drain）其已接受的工作。

非同步資料庫工作執行緒與檔案系統監看器會透過另一個獨立的排程器操作進入。直譯器會在執行工作執行緒的第一道指令前將其排入佇列，並在讓渡執行權時保留其區域變數值。

卸除區域執行緒池會 join 其所有工作執行緒。完成控制代碼的生命週期可以比該執行緒池更長。第一次呼叫 `join()` 會回傳回呼結果，後續呼叫則回傳零。卸除尚未收集的控制代碼會等待完成並捨棄結果。

## 時間 — `runtime.time` {#time-runtime-time}

`runtime.time` 是對 `core.intrinsics.runtime.time` 中標準且已接線宣告的薄型重新匯出（thin re-export）——兩個分層共用單一真實來源，維持單一標準定義而非複製多份執行期樹。`Instant`、`Duration` 與行事曆型別位於 [`core.time`](/zh-tw/docs/stdlib/time)，而非此處。

```verum
public mount core.intrinsics.runtime.time.{
    monotonic_nanos,   // fn() -> UInt64 — 單調遞增奈秒數
    realtime_secs,     // fn() -> Int64  — Unix 秒數
    realtime_nanos,    // fn() -> UInt64 — Unix 奈秒數
    num_cpus,          // fn() -> Int    — 邏輯 CPU 數量
    sleep_ms,          // fn(ms: UInt64)
    sleep_ns,          // fn(ns: UInt64)
};
```

使用端進行掛載時會保留每個重新匯出的限定目標。`core-tests/runtime/time/` 會透過此墊片（shim）檢查 `monotonic_nanos` 與 `num_cpus`，以確保它們能導向預期的執行期實作。

## 執行緒區域儲存區 — `runtime.tls` {#thread-local-storage-runtime-tls}

`runtime.tls` 是 `core.intrinsics.runtime.tls` 的薄型重新匯出——這是建立於專用 `user_tls_slots` 儲存區上的原始插槽 API（VBC 操作碼 `TlsGet` `0xE9` / `TlsSet` `0xEA`、`SyncExtended` `0xF3` 的 `TlsSlot*` 子操作碼 `0x50–0x54`，以及 `PushContext` / `PopContext` `0xB3` / `0xB4`；上下文系統會填入獨立的高位插槽，因此不會發生衝突）。

```verum
public mount core.intrinsics.runtime.tls.{
    tls_get_base,      // fn() -> *mut Byte
    tls_slot_get,      // fn(UInt8) -> *const Byte
    tls_slot_set,      // fn(UInt8, *const Byte)
    tls_slot_clear,    // fn(UInt8)
    tls_slot_has,      // fn(UInt8) -> Bool
    tls_frame_push,    // fn() -> *const Byte   — 成對操作：
    tls_frame_pop,     // fn()                  — 彈出最頂層框架
    tls_read_ptr, tls_write_ptr,      // <T> 原始偏移量存取
    tls_read_i32, tls_write_i32,
    tls_read_usize, tls_write_usize,
};
```

請注意框架紀律：`tls_frame_pop()` 不接受任何引數——它是對稱堆疊（balanced-stack）的彈出操作，而非以權杖定址的還原操作。

## 堆疊／區域／池配置器 — `runtime.stack_alloc` {#stack-arena-pool-allocators-runtime-stackalloc}

建立在固定 `[Byte; SIZE]` 緩衝區上的決定性延遲（deterministic-latency）配置器。主要用途為 `no_heap` / `embedded` 組態（`EmbeddedRuntime` 的配置器）。此模組未受 cfg 條件閘控；其獨立完整的實作在完整執行期上亦可使用（如請求區域、連線池）。實際的 API 介面如下：

```verum
public type StackAllocator<const SIZE: Int> is { /* 緩衝區 + 遞增頂端 + 高水位線 */ };
public type StackSavepoint is { public top: Int, public alloc_count: Int };
public type ArenaAllocator<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> is { /* 分塊 */ };
public type PoolAllocator<const BLOCK_SIZE: Int, const BLOCK_COUNT: Int> is { /* 閒置串列 */ };
// 預設配置：TinyStackAllocator (1 KiB) / Small (4) / Medium (16) / Large (64)

implement<const SIZE: Int> StackAllocator<SIZE> {
    public fn new() -> Self;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn dealloc(&mut self, ptr: *mut Byte, layout: Layout);   // 僅限 LIFO
    public fn save(&self) -> StackSavepoint;
    public fn restore(&mut self, savepoint: StackSavepoint);
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining(&self) -> Int;
    public fn watermark(&self) -> Int;
    public fn alloc_count(&self) -> Int;
    public fn reset(&mut self);       // 保留終生高水位線
    public fn reset_all(&mut self);   // 同時清除高水位線
}
```

這三種配置器皆實作了 `core.mem.allocator.Alloc`。堆疊配置會在底層緩衝區內對齊回傳的位址。當請求的大小與對齊方式無法容納於目前區塊時，區域配置器（arena）會移至下一個區塊。池配置器（pool）會將其閒置區塊與區塊內容分開追蹤，包含小於一個機器字組（machine word）的區塊。過大或耗盡資源的請求會保留既有的存活配置。重新配置（reallocation）會保留符合新大小的已初始化前綴資料。

這個池具備一個區塊的空間。第二次配置會回報空間耗盡，而第一個區塊中的位元組在釋放前仍維持可讀取狀態。

```verum
mount core.runtime.stack_alloc.PoolAllocator;
mount core.mem.allocator.{Alloc, AllocError, Layout};

fn reserve_byte<A: Alloc>(store: &mut A) -> Result<*mut Byte, AllocError> {
    store.alloc(Layout.from_size_align(1, 1))
}

fn pooled_byte() -> Bool {
    let mut pool = PoolAllocator<4, 1>.new();
    let byte = match reserve_byte(&mut pool) {
        Result.Ok(ptr) => ptr,
        Result.Err(_) => return false,
    };
    unsafe { *byte = 37; }
    let full = pool.alloc_block() is Result.Err;
    let retained = unsafe { *byte } == 37;
    pool.free_block(byte);
    full && retained && pool.available() == 1
}
```

具體型別與透過 `Alloc` 進行的呼叫在原始碼編譯與已儲存的 VBC 中皆可正常運作。透過標準程式庫封存檔載入 const 泛型方法則另有單獨的方法查詢限制。

```verum
public type ArenaSavepoint is { chunk: Int, pos: Int, total: Int };

implement<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> ArenaAllocator<CHUNK_SIZE, MAX_CHUNKS> {
    public fn new() -> Self;
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining_in_chunk(&self) -> Int;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn reset(&mut self);
    public fn save(&self) -> ArenaSavepoint;
    public fn restore(&mut self, savepoint: ArenaSavepoint);
}
```

`ScopedStack<SIZE>` 與 `ScopedArena<CHUNK_SIZE, MAX_CHUNKS>` 會包裹對 `StackAllocator` 或 `ArenaAllocator` 的可變借用，並在 `Drop` 時自動還原其儲存點。便利別名包含 `SmallArena`（4 KiB × 16）、`MediumArena`（16 KiB × 32）與 `ConnectionPool`（`PoolAllocator<1024, 128>`）。

建置時期的組態強制執行——例如在 `no_heap` 下拒絕 `Heap.new(v)`——尚未實作；請參閱[執行期分層 → 組態](/zh-tw/docs/architecture/runtime-tiers#axis-3-runtime-profiles)。

## 上下文橋接 — `runtime.ctx_bridge` {#context-bridge-runtime-ctxbridge}

`core.runtime.ctx_bridge` 將 AOT 發出的 `CtxGet`、`CtxProvide`、`CtxEnd` 與 spawn 跳板（trampoline）橋接至 `core.sys.common` 中的標準插槽儲存區（在 AOT 下為平台 TLS 插槽；在 Tier 0 下為直譯器的 `ContextStack`）。

| 函式 | 簽章 | 行為 |
|---|---|---|
| `env_ctx_get` | `fn env_ctx_get(slot_id: Int) -> Int` | 讀取 `slot_id` 對應的原始插槽字組，若未設定或超出範圍則回傳 `0`。 |
| `env_ctx_set` | `fn env_ctx_set(slot_id: Int, value: Int)` | 將 `value` 安裝至插槽 `slot_id`；若 `slot_id` 超出 `0..CONTEXT_SLOT_COUNT` 則觸發 panic。 |
| `env_ctx_end` | `fn env_ctx_end(slot_id: Int)` | 在作用域結束時清除插槽 `slot_id`；若 `slot_id` 超出 `0..CONTEXT_SLOT_COUNT` 則觸發 panic。 |
| `env_active_slot_count` | `fn env_active_slot_count() -> Int` | 計算 `0..CONTEXT_SLOT_COUNT` 中目前已填入的上下文插槽數量。 |
| `env_install_parent_contexts` | `fn env_install_parent_contexts(slots_ptr: Int, count: Int)` | 從父層 spawn 緩衝區將 `count` 筆緊湊 16 位元組的 `(slot_id: Int64, value: Int64)` 項目複製至子執行緒的 TLS 插槽，並具備空指標、負數計數與溢位防護。 |

## 工作竊取與有界佇列 — `runtime.task_queue` {#work-stealing-and-bounded-queues-runtime-taskqueue}

`core.runtime.task_queue` 提供受互斥鎖保護的泛型工作竊取雙端佇列（deque）與有界 MPMC FIFO 佇列（與執行器內部固定大小的 `ChaseLevDeque` 不同）。擁有者彈出最新的任務（`pop_back`），而竊取者則取走最舊的任務（`pop_front`）。

| 型別 | 主要方法 | 語意 |
|---|---|---|
| `StealResult<T>` | `Success(T) \| Empty \| Retry`；`is_success()`、`is_empty()`、`into_option() -> Maybe<T>` | 非阻塞式竊取嘗試的結果（當目標佇列的鎖被爭用時回傳 `Retry`）。 |
| `WorkDeque<T: Send>` | `new()`、`with_capacity(cap)`、`stealer() -> Stealer<T>`、`push(value)`、`pop() -> Maybe<T>`、`try_pop()`、`len()`、`is_empty()`、`capacity()` | 擁有者端的雙端佇列（`DEFAULT_CAPACITY = 256`、`MIN_CAPACITY = 16`、`MAX_CAPACITY = 1 << 24`）。當 `T: Send` 時實作 `Send` + `Sync`。 |
| `Stealer<T: Send>` | `steal() -> StealResult<T>`、`steal_retry() -> Maybe<T>`、`steal_batch(&mut List<T>, max: Int) -> Int`、`len()`、`is_empty()`、`Clone` | 可複製的竊取者控制代碼。`steal()` 遇到忙碌的環形緩衝區會以 `Retry` 略過；`steal_retry()` 與 `steal_batch()` 則會等待鎖。 |
| `WorkStealingPool<T: Send>` | `new(worker_count)`、`deque(worker_id) -> &WorkDeque<T>`、`stealers_for(worker_id) -> &List<Stealer<T>>`、`try_steal(worker_id, start_index: &mut Int) -> Maybe<T>`、`total_tasks() -> Int` | 每工作執行緒雙端佇列的集合，採用輪詢（round-robin）同儕竊取，並在成功時推進 `start_index`。 |
| `BoundedQueue<T: Send>` | `new(capacity)`、`try_push(value) -> Result<(), T>`、`try_pop() -> Maybe<T>`、`len()`、`is_empty()`、`is_full()`、`capacity()` | 有界 MPMC FIFO（容量向上取整至 2 的冪次，最小為 2）。佇列已滿時回傳 `Result.Err(value)` 而不會捨棄該項目。 |

## 型別化並行 — `core.concurrency` {#typed-concurrency-core-concurrency}

除了 `core.async` 與 `core.sync` 之外的高階型別化並行模型，請參閱 **[`core.concurrency`](/zh-tw/docs/stdlib/concurrency)**：

- `core.concurrency.process` — Hoare-CSP 與 π-calculus 程序代數，讓並行程序透過具型別通道進行組合。
- `core.concurrency.session` — Honda-Vasconcelos-Kubo 工作階段型別（session-typed）通道協定（`Send`、`Recv`、`End`），於編譯時期檢查以防止協定不符與死結。

關於作業系統子行程執行（`Command`、`Child`、`ExitStatus`、`Stdio`），請參閱 **[`core.io`](/zh-tw/docs/stdlib/io)**（`core.io.process`）。
關於終端機與 TTY 控制，請參閱 **[`core.term`](/zh-tw/docs/stdlib/term)**。

## 延伸閱讀 {#see-also}

- **[架構 → 執行環境](/zh-tw/docs/architecture/execution-environment)** — 完整的 θ+ 配置與生命週期。
- **[架構 → 執行期分層](/zh-tw/docs/architecture/runtime-tiers)** — 執行模式、CBGR 安全分層與六種執行期組態。
- **[標準程式庫 → 非同步](/zh-tw/docs/stdlib/async)** — `Future`、`Task`、`nursery`、`spawn_with`、通道、串流。
- **[標準程式庫 → 並行](/zh-tw/docs/stdlib/concurrency)** — π-calculus 程序代數與工作階段型別協定。
- **[標準程式庫 → io](/zh-tw/docs/stdlib/io)** — 檔案、串流與子行程（`core.io.process`）。
- **[標準程式庫 → 同步](/zh-tw/docs/stdlib/sync)** — 互斥鎖、讀寫鎖、不可分割操作、屏障。
- **[標準程式庫 → term](/zh-tw/docs/stdlib/term)** — 終端機樣式、版面配置與 TTY 原語。
- **[語言 → 非同步與並行](/zh-tw/docs/language/async-concurrency)** — 面向使用者的語言建構。
- **[語言 → 錯誤處理](/zh-tw/docs/language/error-handling)** — `throws`、`try`、`recover`、`defer`、`errdefer`。
