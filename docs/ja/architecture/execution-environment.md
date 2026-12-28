---
sidebar_position: 15
title: "実行環境 (θ+)"
description: "メモリ、ケイパビリティ、エラー回復、並行性が 1 つのランタイム構造にどう統合されるか — 実装に照らし合わせて文書化した Verum ランタイムの内部構造。"
locale: "ja"
canonicalId: "architecture/execution-environment"
canonicalSha256: "11a398be6479468f"
slug: "/ja/docs/architecture/execution-environment"
---

# 統合実行環境 (θ+) {#unified-execution-environment-θ}

`core.runtime.env.ExecutionEnv` は、明示的に生成された実行環境のメモリ設定、ケイパビリティバインディング、回復状態、およびタスク ID を保持します。`ExecutionEnv.new()` はスタンドアロンのルートを生成します。`core.runtime.run` は新しいルートを `&mut ExecutionEnv` として同期コールバックへ渡します。この借用はコールバック内に留めてください。`fork()` は独自の ID と親 ID へのリンクを持つ子環境を生成します。

## クイックスタート {#quick-start}

明示的なコンテキスト値を提供し、呼び出し境界を越えて読み取ることで、Verum の実行環境依存モデルが実際に動作する様子を確認します。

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

## 環境のフィールド {#environment-fields}

| セクション | 内容 |
| --- | --- |
| ヘッダー | 環境 ID、作成時刻、親 ID、フラグ |
| `MemoryContext` | CBGR ティア、アロケータ、世代トラッカー、送信境界状態 |
| `CapabilityContext` | コンテキストスロットおよび動的バインディング |
| `RecoveryContext` | スーパーバイザ、サーキットブレーカ、リトライポリシー、遅延ハンドラ |
| `ConcurrencyContext` | スケジューラ、I/O ドライバ、分離レベル、並列度、およびタスク ID |

## 柱 1 — `MemoryContext` {#pillar-1-memorycontext}

```verum
public type MemoryContext is {
    cbgr_tier: ExecutionTier,
    allocator: Maybe<&dyn Alloc>,
    gen_tracker: GenTracker,
    send_boundary: Bool,
    send_boundary_count: Int,
};
```

スタンドアロンのルートにはアロケータが接続されません。構成済みの環境は、所有しているプロファイルからアロケータを借用します。

### ランタイム安全性ティア（CBGR） {#runtime-safety-tiers-cbgr}

`core/runtime/env.vr` の `detect_optimal_tier()` は、現在のビルドに対する環境設定を選択します（`@cfg(debug_assertions)` 下では `Tier0_Full`、`@cfg(runtime = "embedded")` 下では `Tier3_Unchecked`、それ以外では `Tier1_Epoch`）。

コンパイラが参照ごとに実際に割り当てるティアは、`crates/verum_cbgr` にある 3 バリアントの `CbgrTier` です。両者が一致しない理由については [ランタイムティア](/ja/docs/architecture/runtime-tiers) を参照してください。以下の 4 つのバリアントは、このフィールド独自の列挙型です。

| バリアント        | 参照外しごとの設計予算  | 保証内容                                             |
|-------------------|-------------------------|------------------------------------------------------|
| `Tier0_Full`      | < 15 ns 目標            | 完全な CBGR（ケイパビリティ付き世代参照）：世代 + エポック + 境界 |
| `Tier1_Epoch`     | ~8 ns 予算              | 世代 + エポックのみ                                  |
| `Tier2_Gen`       | ~3 ns 予算              | 世代のみ                                             |
| `Tier3_Unchecked` | 0 ns                    | 実行時チェックなし（`unsafe` が必要）                |

個々の参照に対しては、コンパイラは健全性を証明できる最小の `CbgrTier` を選択します。この選択を駆動するエスケープ解析については、[CBGR 内部構造](/ja/docs/architecture/cbgr-internals) を参照してください。

### Fork セマンティクス（子タスク） {#fork-semantics-child-tasks}

```verum
@inline
public fn fork(&self) -> MemoryContext {
    Self {
        cbgr_tier:           self.cbgr_tier,
        allocator:           self.allocator,
        gen_tracker:         GenTracker.new(),   // 新しい世代
        send_boundary:       true,                // タスク間境界をマーク
        send_boundary_count: 0,
    }
}
```

子はアロケータを継承し、独自の世代トラッカーで開始します。フォーク時には `send_boundary` フラグが設定されます。

各 `Shared<T>` アロケーションは、独自の強参照カウントと弱参照カウントを保持します。新しい所有者は強参照カウント 1 で開始します。所有者を複製するとカウントが 2 に増えます。複製された所有者がブロックを抜けると、カウントは 1 に戻ります。

## 柱 2 — `CapabilityContext` {#pillar-2-capabilitycontext}

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### 値の提供と取得 {#providing-and-retrieving-a-value}

既存の値から `CapabilityLoan<T>` を作成し、そのホルダーへの参照を `provide` に渡します。バインディングはホルダーを借用した状態に保ちます。ホルダーとその値の双方が、その環境の最後の使用まで生存していなければなりません。`get<T>()` は `Maybe<&T>` を返し、要求された型をホルダーによって登録された型と照合します。同一のフィールドを持つ別のレコードであっても、型としては別の型になります。このチェック付きルックアップのネイティブコンパイルは、実行時型テストの段階で停止します。インタープリタはソースコンパイル済みおよび保存済みのバイトコードの両方でこれをサポートしています。

### 番号付きスロット {#numbered-slots}

`set_slot` は明示的なインデックスに型付きホルダーを配置します。`get_slot<T>` はスロット境界と記録された型をチェックします。番号付きエントリと動的エントリは別々のマップを持ちます。ルックアップは値にアクセスせずに `Maybe.None` を返すことがあります。

### バインディングのフォーク {#forking-bindings}

`fork()` は両方のバインディングテーブルをコピーします。親と子は同じ提供された値を読み取ることができます。子のバインディングを置き換えても、親のテーブルはそのまま残ります。どちらかのテーブルが参照している間、元のホルダーは生存し続けなければなりません。

## 柱 3 — `RecoveryContext` {#pillar-3-recoverycontext}

スーパービジョンツリーと統合されたフォールトトレランス機構です。重要な点は、一般的なケースがヒープではなく**インライン**で格納されることで、ホットパスではアロケーションが一切発生しません。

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

### `EnvInlineCircuitBreaker` — 64 バイト {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type EnvInlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // 最大 24 UTF-8 バイトのインライン名
    state: UInt8,                          // 0=Closed, 1=Open, 2=HalfOpen
    failure_count:       UInt16,
    success_count:       UInt16,           // half-open 試行用
    failure_threshold:   UInt16,
    required_successes:  UInt16,
    timeout_ms:          UInt32,
    last_transition_ms:  UInt32,
    _padding:            [Byte; 18],
};
```

各環境は 8 つのコンパクトな `EnvInlineCircuitBreaker` スロットとオーバーフローテーブル（`EnvCircuitBreakers.overflow: Maybe<Map<Text, CircuitBreaker>>`）を所有します。コンパクトスロットは最大 24 UTF-8 バイトのサービス名、16 ビットの失敗回数（`<= 65535`）および試行回数（`<= 65535`）、ミリ秒単位の 32 ビットクールダウン時間（`<= 4294967295`）を保持します。より広いポリシー、より長い名前、および 9 件目以降のエントリはオーバーフローマップへ退避し、コンパクト範囲を超えるパラメータで既存のインラインサービスを再登録すると、インラインスロットから削除されて `overflow` へ移行します。サービスは `register_circuit_breaker` で登録し、`get_circuit_breaker` で照会します（未登録の名前は `Maybe.None` を返します）。

### `EnvInlineRetryPolicy` / `InlineRetryPolicy` — 32 バイト {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type EnvInlineRetryPolicy is {
    type_id_hash:       UInt64,   // エラー型ごとのルックアップに使用
    max_attempts:       UInt16,
    current_attempt:    UInt16,
    backoff_strategy:   UInt8,    // 0=Fixed, 1=Linear, 2=Exponential
    backoff_base_ms:    UInt16,
    backoff_max_ms:     UInt16,
    jitter_factor:      UInt8,    // 0-255 = 0%-100%
    _padding:           [Byte; 12],
};
```

4 つのスロットがインラインのリトライポリシー（`core/runtime/env.vr` の `RecoveryContext` 内にある `EnvInlineRetryPolicy`。上記の `backoff_strategy`、`jitter_factor`、および `_padding: [Byte; 12]` のレイアウトを使用します。一方 `core/runtime/recovery.vr` は `backoff_type`、`jitter_type`、`jitter_value`、および `_padding: [Byte; 11]` を持つ別個の 32 バイト型 `InlineRetryPolicy` を定義します）を保持します。オプションの `retry_policies_overflow` マップはこの環境に属します。

### 継承ルール {#inheritance-rules}

子はスーパーバイザおよびリトライ設定を継承します。ブレーカテーブルと遅延スタックは空の状態で開始します。親は自身のテーブルを保持します。

### 遅延ハンドラ {#deferred-handlers}

`push_defer` はこの環境に `fn()` を登録します。`run_defers()` は登録とは逆順でハンドラを取り出し、それぞれを 1 回ずつ呼び出します。この明示的なスタックは、言語のレキシカルな `defer` とは独立して利用できます。

## 柱 4 — `ConcurrencyContext` {#pillar-4-concurrencycontext}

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

新しく生成された環境は独自のタスク ID を持ちます。フォークは親の ID を記録し、構成済みのサービスを継承して、独自のタスクローカルストレージで開始します。スタンドアロンのルートでは、エグゼキュータと I/O ドライバは空のままになります。

## 分離モデル {#isolation-models}

`Shared`、`SendOnly`、`Full` は環境設定です。`SupervisorSpawnConfig` で分離レベルや優先度の上書きを設定すると、スコープ付きの子タスクを記述できます。デタッチ済み投入（detached submission）API は、スケジューラが適用できない設定についてそのフューチャを呼び出し元へ返します。

## ランタイムプロファイル {#runtime-profiles}

標準ライブラリは、`core/runtime/` および `core/sys/` 全体で `@cfg(runtime = "...")` タグを付けた **6 つのランタイムプロファイル**を中心に構成されています。この分類は **[ランタイムティアとプロファイル](/ja/docs/architecture/runtime-tiers#axis-3-runtime-profiles)** と一致します。

:::caution{title="ランタイムプロファイルの選択"}
これら 6 つのプロファイルは標準ライブラリの意図された分類を定義しており、各モジュールにはそれに応じた `@cfg(runtime = "...")` 属性が付与されています。プロファイルを選択する CLI フラグや `[build] runtime` マニフェストキーはなく、非対応機能のビルド時拒否（たとえば `no_heap` 下での `Heap<T>` リンク拒否など）も未実装です。標準ライブラリプリコンパイラは `verum_compiler::module_utils` の `DEFAULT_EXCLUDED_RUNTIMES = ["embedded", "none"]` によって `embedded` と `none` プロファイルを除外し、残りの 4 つをコンパイル対象に含めます。
:::

| プロファイル | エグゼキュータ | ヒープ | スレッド | I/O ドライバ | 用途 |
|---|---|---|---|---|---|
| `full` | ワークスティーリング | システムアロケータ | OS スレッド | `io_uring` / `kqueue` / IOCP | サーバ、CLI、デスクトップアプリ |
| `single_thread` | 協調的 | システムアロケータ | 現在のスレッドのみ | シングルスレッドリアクタ | WASM、ブラウザ、シングルコア組み込み |
| `no_async` | — | システムアロケータ | OS スレッド | ブロッキング POSIX / Windows | バッチツール、フューチャなしの CLI |
| `no_heap` | 協調的 | スタックのみ | 現在のスレッドのみ | ポーリングのみ | リアルタイム、安全性重視システム |
| `embedded` | — | スタックのみ | 現在のスレッドのみ | MMIO / レジスタのみ | マイクロコントローラ、フリースタンディング |
| `no_runtime`（`@cfg(runtime = "none")`） | — | スタックのみ | 現在のスレッドのみ | なし | ランタイム完全非搭載 — `core/sys/no_runtime.vr` |

`core/runtime/config.vr` では、`FullRuntime`、`SingleThreadRuntime`、および `SyncRuntime` が `PlatformIOEngine` を介して `RuntimeIoDriver` を実装し（`submit` 中に有界なブロッキング転送を実行し、所有済み・1 回限り配信の完了結果をキューイングします）、`@cfg(any(runtime = "no_heap", runtime = "embedded"))` は `no_heap` と `embedded` の双方を `EmbeddedRuntime`（`StackAllocator<4096>`、`NoopExecutor`、`NoopDriver`）に対応付けます。

## スコープとタスクのライフサイクル {#scope-and-task-lifecycle}

`core.runtime.is_initialized()` は `ctx_has(RUNTIME_SCOPE_SLOT)`（スロット `12_u8`）を検査し、呼び出し元スレッドがアクティブなランタイムスコープ内にあるかどうかを報告します。`run`、`run_operation`（`RuntimeOperation` 経由）、および `with_runtime<R, F>` はアフィンな `RuntimeFrame` に入ってスレッドローカルコンテキストフレームをプッシュし、そのトークンを `RUNTIME_SCOPE_SLOT` に設定して `Result<(), RuntimeScopeError>`（`Initialization(RuntimeInitError) | Context(SysContextError)`）を返します。`with_runtime` は初期化したプロファイルをアフィンな `RuntimeOwner<R>` でラップし、コールバックと環境の終了後に `Drop` で `profile.shutdown()` を実行します。ネストされたスコープは独立したフレームに入り、個別の環境を受け取ります。リターン時またはアンワインド時に、インタープリタは直前のスレッドローカルコンテキストスロットを復元します。ネイティブアンワインドはコールバックに到達する前に失敗する場合があります。

環境は暗黙のグローバル参照や個別の入退室関数として公開されるのではなく、`&mut ExecutionEnv` としてスコープ付きコールバックに直接渡されます。`ExecutionEnv` は `id()`、`parent_id()`、`age_nanos()`、`memory()` / `memory_mut()`、`capabilities()` / `capabilities_mut()`、`error_recovery()` / `error_recovery_mut()`、`concurrency()` / `concurrency_mut()`、および `cleanup()`（`Drop` によっても自動実行されます）を公開しています。

`SupervisorSpawnConfig.apply_to_env(parent.fork())` は、型付きバインディングとサポートされている環境設定をスコープ付きの子環境へ適用します。返される環境はプロバイダの借用を保持し、そのスコープ内に留まります。デタッチ済み投入はアクティブな `AsyncRuntime` と型付き `JoinHandle` を使用します。拒否された投入は `ConfiguredSpawnError` を通じて元のフューチャを返します。[標準ライブラリ ランタイムリファレンス](/ja/docs/stdlib/runtime#execution-environment-runtime-env) を参照してください。

言語レベルの依存性注入（DI）と非同期ポーリングには独自の API があります。アプリケーションは `provide` や `using` とは独立して、明示的なケイパビリティバインディングを使用できます。

## バイトコードと OS 境界 {#zero-ffi-execution-path}

ランタイムは、`crates/verum_vbc/src/instruction.rs` で定義された **VBC（Verum バイトコード）組み込み命令およびシステムオペコード** を通じて OS 操作をモデル化します。以下の表はバイトコード境界を説明するものであり、インタープリタハンドラやネイティブローワリングがどのように OS に到達するかを単独で規定するものではありません。

### 直接システムオペコード（`0xE0–0xEA`） {#direct-system-opcodes-0xe0-0xea}

| オペコード | 名前 | 役割 |
|---:|---|---|
| `0xE0` | `SyscallLinux` | 生の Linux システムコール: `dst = syscall(num, a1..a6)` |
| `0xE1` | `Mmap` | メモリ領域のマッピング（`sys.mmap`） |
| `0xE2` | `Munmap` | メモリ領域のマッピング解除（`sys.munmap`） |
| `0xE3` | `AtomicLoad` | アトミックロード（`sys.atomic_load`） |
| `0xE4` | `AtomicStore` | アトミックストア（`sys.atomic_store`） |
| `0xE5` | `AtomicCas` | アトミックコンペア・アンド・スワップ（`sys.atomic_cas`） |
| `0xE6` | `AtomicFence` | メモリフェンス（`sys.atomic_fence`） |
| `0xE7` | `IoSubmit` | アクティブな I/O エンジン（`io_uring`、`kqueue`、IOCP）への I/O 操作投入 |
| `0xE8` | `IoPoll` | アクティブな I/O エンジンからの完了ポーリング |
| `0xE9` | `TlsGet` | スレッドローカルストレージスロットの読み取り |
| `0xEA` | `TlsSet` | スレッドローカルストレージスロットの書き込み |

### 拡張システムファミリゲートウェイ（`0xF0–0xF3`） {#extended-system-family-gateways-0xf0-0xf3}

拡張システムファミリはエンベロープ符号化
`[opcode][sub_op:u8][len:varint][operands...]` を使用します。

| オペコード | ゲートウェイ | サブオペコード列挙型 | 対象操作 |
|---:|---|---|---|
| `0xF0` | `TimeExtended` | `TimeSubOpcode` | モノトニック／リアルタイム／CPU クロック（`clock_gettime`）、`nanosleep`、ミリ秒スリープ、x86_64 `rdtscp` |
| `0xF1` | `SysExtended` | `SysSubOpcode` | `getpid` / `gettid`、`mmap` / `munmap` / `madvise`、`getentropy`、環境変数／argv、コンテキストスロット操作、I/O レディネス待機、ティアイントロスペクション、バックトレース |
| `0xF2` | `MachExtended` | `MachSubOpcode` | Apple/Mach 操作: `vm_allocate` / `vm_deallocate` / `vm_protect`、Mach セマフォ、`mach_wait_until` |
| `0xF3` | `SyncExtended` | `SyncSubOpcode` | クロスプラットフォーム `futex` / `__ulock_wait`、スピンロック、スレッドの park/unpark、ウェイトグループ、アトミック RMW、スレッド／コンパイラフェンス、TLS スロット操作 |

cog のバイトコードと宣言されたケイパビリティはオフラインで検証できます。その検証は、インタープリタや生成された実行可能ファイルの依存関係を証明するものではありません。ホストインタープリタのハンドラはベースラインの OS ライブラリを使用できますが、生成される AOT コードは厳格なターゲットの libc 非依存（no-libc）境界を満たす必要があり、どのティアも Verum 操作のためにプロジェクト独自の C/C++ 中間レイヤーを使用してはなりません。両ティアは宣言された同じ操作セマンティクスを実装する必要があります。[ホスト契約と AOT 成果物チェックの分離](/ja/docs/architecture/no-libc-architecture) を参照してください。

## 関連項目 {#see-also}

- **[ランタイムティア](/ja/docs/architecture/runtime-tiers)** — インタープリタ／AOT の選択と、θ+ がそれぞれとどう相互作用するか。
- **[非同期処理と並行性](/ja/docs/language/async-concurrency)** — 言語レベルのスケジューリングと合流（join）。
- **[CBGR 内部構造](/ja/docs/architecture/cbgr-internals)** — `MemoryContext` のセマンティクス。
- **[コンテキストシステム](/ja/docs/language/context-system)** — `CapabilityContext` のセマンティクス。
- **[エラー処理](/ja/docs/language/error-handling)** — `RecoveryContext` のセマンティクスとスーパービジョンツリー。
- **[標準ライブラリ → runtime](/ja/docs/stdlib/runtime)** — ユーザー向け API（`run`、`with_runtime`、`ExecutionEnv`、`Supervisor`、`Runtime`）。
