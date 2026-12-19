---
sidebar_position: 9
title: "実行環境 (θ+)"
description: "メモリ、ケイパビリティ、エラーリカバリ、並行性がどのように 1つのランタイム構造体に統合されるか — Verum ランタイムの内部実装を実装に基づいて解説します。"
locale: "ja"
canonicalId: "architecture/execution-environment"
canonicalSha256: "ea6c06aade91374f"
slug: "/ja/docs/architecture/execution-environment"
---

# 統合実行環境 (θ+) {#unified-execution-environment-θ}

`core.runtime.env.ExecutionEnv` は、明示的に作成された実行環境のメモリ設定、ケイパビリティ束縛、リカバリ状態、およびタスク識別子を保持します。`ExecutionEnv.new()` はスタンドアロンのルートを作成します。`core.runtime.run` は同期コールバックに新しいルートを `&mut ExecutionEnv` として供給します。借用はコールバック内に留めてください。`fork()` は独自の識別子と親 ID へのリンクを持つ子環境を作成します。

## 環境フィールド {#environment-fields}

| セクション | 内容 |
| --- | --- |
| ヘッダ | 環境 ID、作成時刻、親 ID、フラグ |
| `MemoryContext` | CBGR（ケイパビリティ付き世代参照）ティア、アロケータ、世代トラッカ、送信境界状態 |
| `CapabilityContext` | コンテキストスロットと動的束縛 |
| `RecoveryContext` | スーパーバイザ、サーキットブレーカ、リトライポリシー、遅延ハンドラ |
| `ConcurrencyContext` | スケジューラ、I/O ドライバ、分離レベル、並列度、およびタスク識別子 |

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

スタンドアロンルートにはアロケータが接続されません。構成済み環境は所有元のプロファイルからアロケータを借用します。

### ランタイム安全ティア (CBGR) {#runtime-safety-tiers-cbgr}

`detect_optimal_tier()` は現在のビルドに対する環境設定を選択します。

コンパイラが参照ごとに実際に割り当てるティアは、`crates/verum_cbgr` にある 3バリアントの `CbgrTier` です。両者が一致しない理由については、[ランタイムティア](/ja/docs/architecture/runtime-tiers) を参照してください。以下の 4つのバリアントは、このフィールド独自の列挙型です。

| バリアント | 参照外しあたりのオーバーヘッド | 保証内容 |
|------------|--------------------------------|---------|
| `Tier0_Full` | ≤ 15 ns 目標（gen+epoch で 1.2–1.7 ns） | 完全な CBGR: 世代 + エポック + 境界 |
| `Tier1_Epoch` | 1.2–1.7 ns | 世代 + エポックのみ |
| `Tier2_Gen` | < Tier1_Epoch | 世代のみ |
| `Tier3_Unchecked` | 0 ns | ランタイム検査なし（`unsafe` が必要） |

コンパイラは、参照ごとに正当性を証明できる最小のティアを選択します。この選択を駆動するエスケープ解析については、[CBGR 内部構造](/ja/docs/architecture/cbgr-internals) を参照してください。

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

子はアロケータを継承し、独自の世代トラッカで開始します。fork は `send_boundary` フラグを設定します。

各 `Shared<T>` アロケーションは独自の強参照カウントと弱参照カウントを保持します。新しい所有者は強参照カウント 1 で開始します。所有者を複製するとカウントは 2 に増えます。複製された所有者がブロックを抜けると、カウントは 1 に戻ります。

## 柱 2 — `CapabilityContext` {#pillar-2-capabilitycontext}

```verum
public type CapabilityContext is {
    slots: Map<Int, CapabilityBinding>,
    dynamic_ctx: Map<TypeId, CapabilityBinding>,
};
```

### 値の提供と取得 {#providing-and-retrieving-a-value}

既存の値から `CapabilityLoan<T>` を作成し、そのホルダへの参照を `provide` に渡します。束縛はホルダを借用したまま保持します。ホルダとその値の両方が、その環境の最後の使用まで生存していなければなりません。`get<T>()` は `Maybe<&T>` を返し、要求された型をホルダに登録された型と照合します。同じフィールドを持つ別のレコード型であっても、異なる型として扱われます。この検査付きルックアップのネイティブコンパイルは、現在ランタイム型テストの段階で停止します。インタプリタはソースコンパイル済みおよび保存済みバイトコードの両方でこれをサポートしています。

### 番号付きスロット {#numbered-slots}

`set_slot` は明示的なインデックスに型付きホルダを登録します。`get_slot<T>` はスロット境界と記録された型を検査します。番号付きエントリと動的エントリは別々のマップを持ちます。ルックアップは値にアクセスすることなく `Maybe.None` を返すことがあります。

### 束縛のフォーク {#forking-bindings}

`fork()` は両方の束縛テーブルをコピーします。親と子は同じ提供された値を読み取ることができます。子の束縛を置き換えても親のテーブルは影響を受けません。どちらかのテーブルが元のホルダを参照している間、元のホルダは生存し続けなければなりません。

## 柱 3 — `RecoveryContext` {#pillar-3-recoverycontext}

スーパーバイザツリーと統合された耐障害性機能です。重要な点は、一般的なケースがヒープではなく**インライン**で格納されることで、ホットパスでのアロケーションがゼロになる点です。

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

### `InlineCircuitBreaker` — 64 バイト {#inlinecircuitbreaker-64-bytes}

```verum
@repr(C) @size(64)
public type InlineCircuitBreaker is {
    name: [Byte; 24], name_len: UInt8,     // 最大 24 文字のインライン名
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

各環境は 8つのコンパクトブレーカスロットと 1つのオーバーフローテーブルを所有します。コンパクトスロットは最大 24 UTF-8 バイトの名前、16ビットの失敗回数・試行回数カウント、およびミリ秒単位の 32ビットクールダウン時間を保持できます。より大きなポリシー、より長い名前、および追加エントリはテーブルを使用します。未登録の名前をルックアップすると `Maybe.None` が返されます。

### `InlineRetryPolicy` — 32 バイト {#inlineretrypolicy-32-bytes}

```verum
@repr(C) @size(32)
public type InlineRetryPolicy is {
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

4つのスロットがインラインのリトライポリシーを保持します。オプションのオーバーフローマップは環境に属します。

### 継承ルール {#inheritance-rules}

子はスーパーバイザとリトライ設定を継承します。ブレーカテーブルと遅延スタックは空の状態で開始します。親は自身のテーブルを保持します。

### 遅延ハンドラ {#deferred-handlers}

`push_defer` はこの環境に `fn()` を登録します。`run_defers()` は登録と逆順でハンドラを取り出し、それぞれを 1回ずつ呼び出します。この明示的なスタックは、言語のレキシカルな `defer` とは独立して使用できます。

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

新しく作成された環境は独自のタスク ID を持ちます。fork は親の識別子を記録し、構成済みサービスを継承して、独自のタスクローカルストレージで開始します。スタンドアロンルートでは、エグゼキュータと I/O ドライバは空のままになります。

## 分離モデル {#isolation-models}

`Shared`、`SendOnly`、`Full` は環境設定です。`SupervisorSpawnConfig` で分離または優先度のオーバーライドを設定すると、スコープ付きの子タスクを記述できます。現在、デタッチ送信（detached submission）API は、そのスケジューラが適用できない設定については Future を呼び出し元に返します。

## ランタイムプロファイル {#runtime-profiles}

`core/runtime/mod.vr` は `@cfg(runtime = "…")` で選択される **5つのランタイムプロファイル**を公開しています。各プロファイルは異なるエグゼキュータ実装に差し替わりますが、どのプロファイルも内部的には θ+ です。

| プロファイル | 用途 | 制約 |
|--------------|------|------|
| `full` | サーバ、マルチコアアプリケーション | ワークスティーリングエグゼキュータ、スレッド、ヒープ |
| `single_thread` | WASM、ブラウザ、シングルスレッド配備 | シングルスレッドエグゼキュータ、ヒープ |
| `no_async` | バッチツール、CLI | ブロッキング I/O のみ、Future なし |
| `no_heap` | リアルタイム、安全性重視 | スタック割り当てのみ、ヒープなし |
| `embedded` | マイクロコントローラ、フリースタンディング | 最小限の組み込み命令、`core` 以外の標準ライブラリなし |

選択したプロファイルがサポートする以上の機能をプログラムが要求した場合、ランタイムエラーではなく**コンパイルエラー**になります。推移的依存関係が `Heap<T>` を使用している場合、`verum build` は `runtime = "no_heap"` に対するリンクを拒否します。

## スコープとタスクのライフサイクル {#scope-and-task-lifecycle}

`core.runtime.is_initialized()` は、呼び出し元スレッドが明示的な環境スコープに入っているかどうかを報告します。`run` と `run_operation` は同期コールバックが完了するまでフレームトークンを保持します。ネストされたスコープは独自のフレームに入ります。リターン時またはアンワインド時、インタプリタは直前のスレッドローカルコンテキストスロットを復元します。ネイティブのアンワインドは、コールバックに到達する前に失敗する場合があります。

`SupervisorSpawnConfig.apply_to_env(parent.fork())` は、型付き束縛とサポートされる環境設定をスコープ付きの子環境に適用します。返された環境はプロバイダの借用を保持し、それらのスコープ内に留まります。デタッチ送信はアクティブな `AsyncRuntime` と型付きの `JoinHandle` を使用します。拒否された送信は `ConfiguredSpawnError` を通じて元の Future を返します。[標準ライブラリ ランタイムリファレンス](/ja/docs/stdlib/runtime#execution-environment-runtime-env) を参照してください。

言語レベルの依存性注入と非同期ポーリングにはそれぞれ独自の API があります。アプリケーションは `provide` や `using` とは独立して明示的なケイパビリティ束縛を使用できます。

## バイトコードと OS 境界 {#zero-ffi-execution-path}

ランタイムは **VBC（Verum バイトコード）組み込み命令 / オペコード**を通じて OS 操作をモデル化します。次の表はバイトコード境界を示すものであり、インタプリタハンドラやネイティブローワリングがどのように OS に到達するかを定めるものではありません。

| サブシステム | 組み込み命令 | VBC オペコード |
|--------------|--------------|---------------:|
| メモリ | `sys.mmap`, `sys.munmap` | `0xF1` |
| 同期 | `sys.futex`, `sys.atomic_*` | `0xF2` |
| I/O | `sys.io_uring_enter`, `sys.kqueue`, IOCP | `0xF4` |
| 時刻 | `sys.clock_gettime` | `0xF5` |

cog のバイトコードおよび宣言されたケイパビリティはオフラインで検証できます。その検証は、インタプリタや生成された実行ファイルの依存関係を証明するものではありません。ホストインタプリタハンドラは libc を使用する場合がありますが、生成された AOT コードは厳格なターゲット境界を満たす必要があります。どちらも同じ宣言された操作セマンティクスを実装しなければなりません。[ホストと AOT アーティファクトの分離検査](/ja/docs/architecture/no-libc-architecture) を参照してください。

## 関連項目 {#see-also}

- **[ランタイムティア](/ja/docs/architecture/runtime-tiers)** — インタプリタ／AOT の選択と、それぞれに対する θ+ の相互作用。
- **[非同期と並行性](/ja/docs/language/async-concurrency)** — 言語レベルのスケジューリングと合流（joining）。
- **[CBGR 内部構造](/ja/docs/architecture/cbgr-internals)** — `MemoryContext` のセマンティクス。
- **[コンテキストシステム](/ja/docs/language/context-system)** — `CapabilityContext` のセマンティクス。
- **[エラーハンドリング](/ja/docs/language/error-handling)** — `RecoveryContext` のセマンティクスとスーパービジョンツリー。
- **[stdlib → runtime](/ja/docs/stdlib/runtime)** — ユーザー向け API（`Runtime`、`Supervisor`、`block_on`）。
