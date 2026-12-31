---
sidebar_position: 3
title: "runtime（ランタイム）"
description: "core.runtime — Verum ランタイム（ExecutionEnv、エグゼキュータ、スーパービジョン、スレッドプール、リカバリ、タイマー、TLS）を core/runtime の実装に基づいて解説します。"
status: partial
status_detail: "インタプリタでのスーパーバイザアクセスは動作しますが、遅延初期化アクセサを通じた借用結果のネイティブ利用は失敗することがあります。ミューテックスガードのライフタイムや一般的なネイティブリソースのクリーンアップは依然として不完全です。以下の API およびサブモジュールの制限事項を確認してください。"
status_defects:
  - area: "インタプリタにおけるネイティブスレッド"
    summary: "pthread の生成、join、および detach は明示的に拒否されます。インタプリタはネイティブスレッドのコールバックの分離された並行実行を提供しません。"
  - area: "スレッドプール"
    summary: "タスクの投入および PoolTaskHandle.join による整数結果の取得はインタプリタ下で動作します。ジェネリック型付き戻り値については、引き続きチャネル経由で結果を受け渡してください。"
  - area: "コンテキストブリッジ"
    summary: "1 つのタスクからのコンテキストスロットの読み書きは正常に動作します。2 つのタスクが同じスロットへ並列に書き込む処理には整合性がありません。コンテキストはそれを提供したタスク内に限定してください。"
  - area: "スタックアロケーション"
    summary: "アロケータ自体は自己完結しており利用可能ですが、定数ジェネリックでパラメータ化された implement ブロック上のメソッドが解決されないため、エルゴノミクスな API の大部分が利用できません。自由関数を直接呼び出してください。"
  - area: "テキスト"
    summary: "Unicode の大文字・小文字カテゴリのペアが 1 組誤って分類されています。ランタイムのテキストサーフェスにおけるそれ以外のすべては正常です。"
  - area: "非同期操作"
    summary: "sleep を跨いだ経過時間の計測はインタプリタ下で信頼性がありません。代わりに両側で直接クロックを読み取ってください。"
locale: "ja"
canonicalId: "stdlib/runtime"
canonicalSha256: "899124d6f7685b80"
slug: "/ja/docs/stdlib/runtime"
---

# `core.runtime` {#core-runtime}

> **ステータスの凡例:** [標準ライブラリのステータスバッジ体系](/ja/docs/stdlib/overview#stdlib-status-badge-system)を参照してください。

runtime モジュールは、言語がオペレーティングシステムと接する唯一の場所です。背後に `sys.*` 呼び出しを伴うすべての機能 — スケジューリング、Future、スレッド、タイマー、メモリアリーナ、TLS、リトライループ — はここに集約されています。`core/runtime/` は 6 プロファイル体系の中で 5 つのランタイムプロファイル（`full`、`single_thread`、`no_async`、`no_heap`、`embedded`）を定義し、ランタイム非搭載の `none`（`core/sys/no_runtime.vr`）と並びます。各プロファイルは以下のインターフェースに対して互換性のある実装を差し替えます。どのプロファイルをいつ選ぶべきかについては、[ランタイムティア → プロファイル](/ja/docs/architecture/runtime-tiers#axis-3-runtime-profiles)を参照してください。

ここに記述されている内容はすべて `core/runtime/` 内の `.vr` ソースと一致しています。*(protocol)* と記された項目は複数のプロファイルが実装する型付きインターフェース（プロトコル）であり、*(record)* と記された項目は具象型（レコード）です。

## ランタイムサーフェスの選択 {#choosing-a-runtime-surface}

| 目的 | サブモジュール | 主な型とエントリポイント |
|---|---|---|
| タスクごとにメモリ、ケイパビリティ、リカバリ、並行性の各柱を保持する | `core.runtime.env` | `ExecutionEnv.new()`, `root.fork()`, `MemoryContext`, `CapabilityContext` |
| ターゲットランタイムプロファイル（`full`、`single_thread`、`no_async`、`embedded`）を選択する | `core.runtime.config` | `RuntimeConfig`, `RuntimeInitError`, `RuntimeIoDriver`, `IoOp` |
| 再起動可能な子タスクとツリーを監督する | `core.runtime.supervisor` | `Supervisor`, `SupervisorHandle`, `ChildSpec`, `RestartStrategy` |
| 一過性の失敗をリトライし、連鎖エラーを遮断する | `core.runtime.recovery` | `RecoveryRetryPolicy`, `RecoveryBackoffStrategy`, `RecoveryCircuitBreaker` |
| ブロッキング処理を有界ワーカスレッドへオフロードする | `core.runtime.pool`, `core.runtime.task_queue` | `ThreadPool`, `PoolTaskHandle`, `WorkDeque`, `BoundedQueue` |
| OS スレッドを直接生成または検査する | `core.runtime.thread` | `Thread`, `ThreadBuilder`, `ThreadId`, `StackTrace` |
| 固定バッファ／ヒープなしのアロケーションアリーナ | `core.runtime.stack_alloc` | `StackAllocator`, `ArenaAllocator`, `PoolAllocator` |

## クイックスタート {#quick-start}

`core.runtime.env` を通じて、CBGR の実行ティア契約とルートタスクの識別子を検査します。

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

## サブモジュールステータスの概要 {#submodule-status-overview}

以下の表は、`core-tests/runtime/` 全体における各サブモジュールの適合ステータスをまとめたものです（Ring 3。`runtime.thread` と `runtime.pool` が `core.async` の基盤となる OS スレッドおよびワーカプールプリミティブを提供します）。

| モジュール | ステータス | 適合性スイートと備考 |
|---|---|---|
| `runtime.env` | `partial` | [`core-tests/runtime/env`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/env) — `ExecutionEnv`, `CapabilityContext`, `RecoveryContext` |
| `runtime.cbgr` | `partial` | [`core-tests/runtime/cbgr`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/cbgr) — CBGR（ケイパビリティ付き世代参照）ランタイムサーフェスの正規再エクスポート |
| `runtime.sync` | `partial` | [`core-tests/runtime/sync`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/sync) — `spin_loop_hint` の薄い再エクスポート（`core.intrinsics.runtime.sync` より） |
| `runtime.syscall` | `partial` | [`core-tests/runtime/syscall`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/syscall) — 生のシステムコール組み込み関数の薄い正規再エクスポート |
| `runtime.time` | `partial` | [`core-tests/runtime/time`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/time) — `core.intrinsics.runtime.time` の薄い再エクスポート |
| `runtime.tls` | `partial` | [`core-tests/runtime/tls`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/tls) — スレッドローカルスロットの再エクスポート |
| `runtime.text` | `partial` | [`core-tests/runtime/text`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/text) — テキストパース、フォーマット、UTF-8 エンコーディング、および文字分類の組み込み関数 |
| `runtime.async_ops` | `partial` | [`core-tests/runtime/async_ops`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/async_ops) — sleep を跨いで計測した経過時間がインタプリタ下では信頼できない |
| `runtime.ctx_bridge` | `partial` | [`core-tests/runtime/ctx_bridge`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/ctx_bridge) — 有効なインタプリタおよびネイティブテストが通過。1 つのコンテキストスロットへの並列書き込みは引き続き追跡中 |
| `runtime.pool` | `partial` | [`core-tests/runtime/pool`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/pool) — submit と join は動作。`ThreadPool` は `fn(Int) -> Int` / `fn(Int)` コールバックを受け付ける |
| `runtime.thread` | `partial` | [`core-tests/runtime/thread`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/thread) — `@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))` に限定。macOS ネイティブスレッドは spawn/join/detach をサポートし、インタプリタはネイティブスレッドの生成を拒否する |
| `runtime.config` | `partial` | [`core-tests/runtime/config`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/config) — プロファイル設定（`RuntimeConfig`, `IoOp`）。2 つの表示パスが不完全 |
| `runtime.stack_alloc` | `unverified` | [`core-tests/runtime/stack_alloc`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/stack_alloc) — スタック、アリーナ、プールの各アロケータはソースコンパイルおよび保存済み VBC（Verum バイトコード）で動作。定数ジェネリックメソッドのアーカイブ検索には別途制限あり |
| `runtime.recovery` | `partial` | [`core-tests/runtime/recovery`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/recovery) — リトライポリシーとサーキットブレーカ。スコープガード上の外部 `Drop` 実装が実行されない |
| `runtime.spawn` | `partial` | [`core-tests/runtime/spawn`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/spawn) — 設定付きのデタッチ済みタスクでは、そのオプションに対するスケジューラのサポートが必要 |
| `runtime.task_queue` | `partial` | [`core-tests/runtime/task_queue`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/task_queue) — ジェネリックキューはリングごとにミューテックスを使用。ネイティブ並行性には別途検証が必要 |
| `runtime.supervisor` | `partial` | [`core-tests/runtime/supervisor`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/supervisor) — インタプリタのルートスーパーバイザへのアクセスは通過。ネイティブの借用済みルートスーパーバイザへのアクセスは失敗する場合がある |
| `runtime.mod` | `partial` | [`core-tests/runtime/mod`](https://github.com/verum-lang/verum/tree/main/core-tests/runtime/mod) — 同期スコープはインタプリタ内でスレッドローカル状態を復元する。ネイティブコールバックのエントリには所有権の制限がある |

バックエンドのカバレッジは個別に検証する必要があります。インタプリタでのチェックが成功しても、ネイティブにおける返却参照やリソースライフタイムの正当性は確立されません。

**既知の制限事項:** ルートスーパーバイザへの反復アクセスはインタプリタ下では動作します。ネイティブ実行では、遅延初期化によって期待どおりの値が一度生成されますが、`root_supervisor()` が使用するアクセサチェーンを通じてその借用結果を利用すると失敗する場合があります。初期化が成功しただけでは、返された参照への安全なアクセスは確立されません。

ミューテックスガードのライフタイムも不完全です。ガードがスコープ内にあるにもかかわらず、インタプリタのチェックがミューテックスをアンロック済みとして報告する場合があります。一般的なネイティブ所有リソースの破棄やロックガードのクリーンアップも不完全です。[ミューテックスの制限事項](./sync.md#mutex)および[リソースのライフタイム](/ja/docs/language/references#resource-lifetime)を参照してください。

## モジュールマップ {#module-map}

| サブモジュール | 内容 |
|---|---|
| `runtime.env` | **`ExecutionEnv` (θ+)** — メモリ / ケイパビリティ / リカバリ / 並行性。 |
| `runtime.config` | `RuntimeConfig` プロトコルおよびプロファイル固有の実装。 |
| `runtime.executor` | `RuntimeExecutor` プロトコルおよび `NoopExecutor`。 |
| `runtime.supervisor` | スーパービジョンツリー — `Supervisor`、`SupervisorHandle`、`ChildSpec`、再起動戦略。 |
| `runtime.recovery` | リトライポリシー、サーキットブレーカ、バックオフおよびジッタ。 |
| `runtime.pool` | ブロッキングジョブ、有界ワーカキュー、および結果ハンドル（`ThreadPool`、`PoolTaskHandle`）。 |
| `runtime.thread` | OS スレッド（`Thread`、`ThreadBuilder`、`ThreadJoinHandle<T>`、`StackTrace`）。 |
| `runtime.time` | `monotonic_nanos`、`realtime_secs`、`realtime_nanos`、`num_cpus`、`sleep_ms`、`sleep_ns` の再エクスポート。 |
| `runtime.tls` | スレッドローカルストレージプリミティブ。 |
| `runtime.stack_alloc` | 固定バッファアロケータ `StackAllocator`、`ArenaAllocator`、および `PoolAllocator`。 |
| `runtime.task_queue` | ワークスティーリングおよび有界キュー（`WorkDeque`、`Stealer`、`StealResult`、`WorkStealingPool`、`BoundedQueue`）。 |
| `runtime.syscall` | プラットフォーム固有の `sys.*` 組み込み（intrinsic）インポート。 |
| `runtime.sync` | `spin_loop_hint` のみの薄い再エクスポート（`core.intrinsics.runtime.sync` より）。 |
| `runtime.cbgr` | CBGR（ケイパビリティ付き世代参照）ランタイムグルー：世代 / エポックトラッカ。 |
| `runtime.ctx_bridge` | スロットベースのコンテキストアクセスと言語の `using [...]` 節との間のブリッジ。 |
| `runtime.text` | ランタイムテキスト組み込み関数の再エクスポート。 |
| `runtime.async_ops` | オペコードレベルでの `await` / `select` の実装。 |
| `runtime.spawn` | スコープ付き環境オプションとアクティブな非同期エグゼキュータへの型付き投入。 |

## 実行環境 — `runtime.env` {#execution-environment-runtime-env}

`ExecutionEnv.new()` はアロケータ・エグゼキュータ・I/O ドライバが接続されていない独立したルートを作成します。`root.fork()` はケイパビリティバインディング、リトライポリシー、および構成済みランタイムサービスを継承しつつ、新しい ID、世代トラッカ、サーキットブレーカテーブル、および遅延スタックを持つ子を作成します。その 4 つの柱は `MemoryContext`（`ExecutionTier` を保持）、`CapabilityContext`、`RecoveryContext`、および `ConcurrencyContext`（`EnvIsolationLevel` と `RuntimeRestartPolicy` を保持）です。`ExecutionEnv` は `id()`、`parent_id()`、`age_nanos()`、`memory()` / `memory_mut()`、`capabilities()` / `capabilities_mut()`、`error_recovery()` / `error_recovery_mut()`、`concurrency()` / `concurrency_mut()`、および `cleanup()`（`Drop` によって自動実行）を公開しています。

環境を同期操作にスコープするには `core.runtime.run(operation: fn(&mut ExecutionEnv)) -> Result<(), RuntimeScopeError>` を呼び出すか、`RuntimeOperation` プロトコル（`fn apply(self, env: &mut ExecutionEnv)`）を実装して値を `run_operation` に渡します。スコープ付きエントリはスレッドローカルコンテキストフレームをプッシュしてそのフレームトークンを `RUNTIME_SCOPE_SLOT`（スロット `12_u8`）に記録するため、`core.runtime.is_initialized()` は呼び出し元スレッドがアクティブなランタイムスコープ内にあるかを報告します。環境自体は暗黙のグローバルアクセサ経由ではなく、`&mut ExecutionEnv` として明示的にコールバックへ渡されます。ネストされた呼び出しは独立したフレームをプッシュし、個別の環境を受け取ります。内部のアフィンガード `RuntimeFrame` がドロップされると、インタプリタでは通常リターン時・アンワインド時の双方でフレームがポップされます。初期化やコンテキストフレームの失敗は `RuntimeScopeError`（`Initialization(RuntimeInitError) | Context(SysContextError)`）を返します。ネイティブコールバックのエントリは、所有値のコピー中に失敗する可能性があります。

`CapabilityLoan<T>`（`CapabilityLoan.new(&value)`）は型付き借用を保持し、`CapabilityBinding.from(&loan)` がそれを `CapabilityContext` の番号付き `slots` または動的 `dynamic_ctx` テーブルに格納します。これらを借用するすべての環境の間、元の値とローンホルダの双方を生かしたままにしてください。次の例では子環境でクォータを上書きし、両方のクォータを読み戻しています。チェック付きルックアップはインタプリタで実行され、ネイティブコンパイルは動的型テストの箇所で停止します。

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

`RecoveryContext` はホットパスでのヒープ確保を避けるため、タスクローカルの耐障害性状態をインラインに埋め込みます。

- **サーキットブレーカ（`EnvCircuitBreakers`）：** 8 つの 64 バイトインラインスロット `EnvInlineCircuitBreaker` に、最大 24 UTF-8 バイトの名前かつ `failures_to_open <= 65535`、`trial_limit <= 65535`、`cooldown_ms <= 4294967295` を満たすサービスを格納します。より広いポリシー、より長い名前、および 9 件目以降のエントリはヒープ上のオーバーフローマップ（`overflow: Maybe<Map<Text, CircuitBreaker>>`）へ退避します。コンパクト上限を超えるパラメータで既存のインラインサービスを再登録すると、インラインスロットから削除されて `overflow` へ移行します。登録と照会は `register_circuit_breaker(name, config)` と `get_circuit_breaker(&name)` で行います。
- **リトライポリシーと遅延処理：** 4 つの 32 バイトインラインスロット `EnvInlineRetryPolicy` とオプションの `retry_policies_overflow: Maybe<Map<TypeId, RecoveryRetryPolicy>>`、さらに `push_defer` / `run_defers` で駆動される LIFO の `defer_stack`（`Drop` 時に `ExecutionEnv.cleanup` が自動実行）を保持します。

`SupervisorSpawnConfig.with_context(&holder)`（タスクの `PriorityLevel` を指定して `SpawnConfigBuilder` 経由でも構築可能）は同じ種類のバインディングを `apply_to_env(parent.fork())` に供給します。デタッチされた `spawn_with` は `Send` な出力を持つ `Send` Future を受け取り、`Result` を返します。成功値はアクティブなエグゼキュータの型付きジョインハンドルです。各エラーは入力 Future を所有します。`NoActiveExecutor` はエグゼキュータの不在を、`ScopedEnvironment` は明示的にアクティブな借用済み環境を、`UnsupportedConfiguration` はエグゼキュータがポーリングを跨いで保持できないオーバーライドをそれぞれ報告します。[環境フィールドと fork セマンティクス](/ja/docs/architecture/execution-environment)を参照してください。

## ランタイム設定 {#runtime-configuration}

`with_runtime<R, F>(operation)` はプロファイル `R: RuntimeConfig` を初期化し、`RUNTIME_SCOPE_SLOT` フレームに入り、プロファイルのアロケータ（および `async` / `io` 機能が有効な場合はエグゼキュータと I/O ドライバ）への借用ハンドルで構成した `ExecutionEnv` を構築して、`(&R, &mut ExecutionEnv)` を同期コールバックに貸与します。内部のアフィンガード `RuntimeOwner<R>` により、インタプリタでは通常リターン時・アンワインド時の双方でコールバックと環境の終了後に `profile.shutdown()` が 1 回だけ実行されます。`run` と `run_operation` はカスタムプロファイルを初期化せずにスコープを作成します。

ホストプロファイル（`FullRuntime`、`SingleThreadRuntime`、`SyncRuntime`）は `RuntimeAllocator` の背後に `TieredAllocator` または `SimpleAllocator` を配置し（macOS ではスレッドごとの `ProfileTls` リース追跡と併用）、`EmbeddedRuntime` はインラインの `StackAllocator<4096>` と `NoopExecutor`、`NoopDriver` を使用します。

`core.runtime.config.RuntimeConfig` は各プロファイルをアロケータ、エグゼキュータ、および I/O ドライバと関連付けます。すべてのエグゼキュータにはライフサイクルがあります。`RuntimeExecutor` に対してジェネリックなコードは、タスク数を検査してシャットダウンできます。たとえば、同期プロファイルにはスケジュールされた非同期ワークが存在しません。

プロファイルは `allocator_ref()`、`executor_handle()`、および `io_driver_ref()` を通じて自身のサービスを貸与します。これらを呼び出すには `RuntimeConfig` をマウントしてください。これらのメソッドは、アプリケーションがパッケージ機能を一切有効にしていない場合でも、すべてのプロファイルにおけるプロトコルの一部です。カスタムプロファイルはこれら 3 つのアクセサをすべて実装します。同期プロファイルは `NoopExecutor` を、組み込みプロファイルは `NoopDriver` を返すことができます。どの操作が機能するかは具象サービスによって決まります。

リクエストを準備するには、`core.runtime.config` から `IoOp` をマウントします（ドライバは `RuntimeIoDriver` を実装し、`IoCompletion` を返し、`RuntimeIoError` で失敗を報告します）。各バリアントは構築に必要なフィールドを公開しています。`Read` と `Write` は記述子、借用バッファ、およびオフセットを受け取ります。`Connect` は記述子と借用ソケットアドレスを受け取ります。`Accept` と `Close` は記述子を受け取ります。リクエストを構築しただけでは I/O は実行されません。

`full` プロファイルのドライバは `submit` 中に操作を実行し、呼び出し元をブロックすることがあります。投入が成功すると不透明な `IoHandle` が返されます。同じドライバ上の `wait` にそれを渡して結果を一度だけ消費します。投入が成功しても操作自体が失敗する場合があります。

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

### ランタイムプロファイルの選択 {#choosing-a-runtime-profile}

x86-64 または ARM64 上の macOS と Linux、および x86-64 上の Windows のデフォルト設定では `runtime = "full"` が有効になります。明示的なランタイム設定はこのデフォルトを上書きします。ライブラリの準備に使用されたプロファイルによって、そのアーカイブに含まれる宣言が決まります。縮小されたアーカイブは、それを要求するアプリケーションに対して `FullRuntime` を供給することはできません。

`full` および `single_thread` プロファイルは `core.runtime.task_queue` を公開しています。`WorkDeque` の所有者は最新のタスクをポップします。スティーラ（stealer）は最古のタスクを取得します。ビジー状態のリングは `steal()` に対して `StealResult.Retry` を返します。リングミューテックスを待機する操作には `push`、`pop`、`try_pop`、および `steal_retry` があります。エグゼキュータはスケジュール済みタスク用に別のキューを使用します。

`full`、`single_thread`、および `no_async` におけるプラットフォーム I/O ドライバは、`submit` 中に操作を実行します。投入はブロックする可能性があります。ドライバは結果をキューに入れ、呼び出し元の借用済みバッファを返却前に解放します。読み取りおよび書き込みは部分的に完了することがあり、1 回の投入あたり最大 4096 バイトまで処理されます。各結果は `wait(handle)` または `poll` で一度だけ消費してください。ドライバが開いている間、存在しないハンドルは `WouldBlock` を返します。

`FullRuntime` と `SingleThreadRuntime` は `ProfileExecutor` を使用します。その `AsyncExecutor` 契約は 2 つの操作を追加します。`block_on(future)` は具象 Future の関連型 `Output` を返します。`spawn(future)` は `JoinHandle<F.Output>` を返し、Future とその出力の双方が `Send` を満たすことを要求します。どちらかの操作を必要とするコードは `AsyncExecutor` 境界を宣言できます。

## 非同期ワーカーの設定 {#configuring-asynchronous-workers}

`AsyncRuntimeConfig.worker_threads(count)` はプロファイルのワーカースレッド数を上書きします。0 は呼び出し元スレッド上でのポーリングを維持します。正の値は指定された数のワーカーを要求します。負の値はエラーを返します。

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

検証済みの設定を `AsyncRuntime.with_config` に渡します。`full` プロファイルはホストの論理 CPU 数を要求します。`single_thread` プロファイルは数を 0 に設定し、ワークスティーリングを無効にします。

## ランタイムメトリクスとベンチマーク — `runtime.mod` {#runtime-metrics-and-benchmarking-runtime-mod}

`core.runtime` は軽量な `Runtime` メトリクスファサードおよび `@bench` 関数向けの組み込みベンチマークハーネスも定義しています：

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

`Runtime` ファサードの各メソッドは、`0` を返す（`current_epoch`、`memory_usage`、`allocation_count`）か何もしない（`advance_epoch`、`validate_all`）プレースホルダアクセサです。

反復ベースの計測用に、`core.runtime` は `Bencher`（`new`、`iter`、`ns_per_iter`、`elapsed`、`with_iterations`）、ヘルパ `benchmark(name, f) -> BenchmarkResult`、`BenchmarkResult`（`name`、`ns_per_iter`、`iterations`、`total_ns`）、および `Benchmark` コンテキスト（`new`、`run`、`report`）を提供します。

`core.runtime` はまた、エグゼキュータおよびスーパーバイザの配線向けに `core.intrinsics` から低レベルランタイム組み込み関数を再エクスポートしています：`global_allocator`、`default_executor`、`default_io_driver`、`middleware_chain_empty`、`single_thread_block_on`、`exec_with_recovery`、`spawn_supervised`、`supervisor_log_escalation`、および `supervisor_set_parent`。

## スーパービジョン — `runtime.supervisor` {#supervision-runtime-supervisor}

非同期タスクに対する Erlang/OTP スタイルのスーパービジョンです。スーパーバイザは一連の子タスクを所有し、各子は失敗時にスーパーバイザがどう反応するかを宣言する `ChildSpec` を持ちます。

### 主要な型 {#key-types}

```verum
public type SupervisorId is (UInt64);
public type ChildId      is (UInt64);

public type SupervisionStrategy is
    | OneForOne          // 失敗した子のみを再起動
    | OneForAll          // いずれかの失敗時にすべての子を再起動
    | RestForOne;        // 失敗した子とその以降の子を再起動

// `RestartStrategy` ではない — その名前は `runtime.env` の別の型に属する。
// スーパーバイザ側の型にはプレフィックスが付く。
public type SupervisorRestartStrategy is
    | Permanent          // 常に再起動
    | Transient          // 異常終了時のみ再起動
    | Temporary;         // 再起動しない

public type FailureReason is
    | NormalExit
    | ErrorExit(Text)
    | Panic(Text)
    | Timeout
    | Cancelled
    | Manual             // オペレータ主導の再起動
    | SupervisorShutdown;

public type ChildStatus is
    | Running | Starting | Restarting | Terminated | Failed | Stopped;

// 設定値のペアではなくトラッカ：カウンタはアトミックであり型内に存在するため、
// スーパーバイザはロックなしでウィンドウを読み取れる。
public type RestartIntensity is {
    max_restarts:    UInt16,
    window_ms:       UInt64,
    restart_count:   AtomicU16,
    window_start_ms: AtomicU64,
    last_restart_ms: AtomicU64,
};

// `start` ファクトリも、`modules` リストも、`ty` も、`significant` もない —
// 子は名前付けされてスケジュールされ、作業は spec に格納するのではなく
// `SupervisorHandle.supervise` に渡される。
public type ChildSpec is {
    name:                Text,
    restart:             SupervisorRestartStrategy,
    shutdown_timeout_ms: UInt32,
    max_restarts:        UInt16,
    restart_window_secs: UInt32,
    priority:            UInt8,        // 高いほど先に起動し、後に停止する
};

public type ShutdownStrategy is
    | Graceful { public timeout_ms: UInt32 }   // キャンセルして待機後、強制終了
    | Brutal   { public timeout_ms: UInt32 }   // 最小タイムアウト後に強制終了
    | Infinite;                                // 無期限に待機
```

`ChildSpec.new(name)` は Transient / 5000 ms / 60 秒あたり 10 回再起動 / 優先度 100 を設定します。`ChildSpec.permanent(name)` は再起動戦略のみが異なります。`ShutdownStrategy.graceful()` は 5000 ms、`ShutdownStrategy.brutal()` は 100 ms です。

`ChildSpec` と `SupervisorRestartStrategy` は `Clone` を実装しています。子仕様をクローンすると、その名前、再起動ポリシー、上限、タイムアウト、および優先度が保持されます。設定は省略可能な子仕様を保持してクローンすることもできます。

### スーパーバイザの作成 {#creating-a-supervisor}

```verum
// ここではウィンドウは 2 つの単純な数値として保持される。`RestartIntensity` は
// スーパーバイザがそれらから構築する実行時トラッカである。
// `AutoShutdownStrategy` は存在せず、名前は `Maybe<Text>` ではなく `Text` である。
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
    public fn one_for_one(name: Text) -> Self;      // および他の 2 つ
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

各再起動時に新しい Future を生成できるよう、`supervise` にはファクトリを渡します。登録済みおよび実行中の子の数を検査するには `status()` を使用します。`shutdown()` 中、スーパーバイザは登録を閉じ、優先度順に子タスクを停止します。

`set_parent(&parent)` は弱リンクを保持します。親がエスカレーションを受信し続けるべき間は親へのハンドルを保持してください。スーパーバイザを自身またはその子孫のいずれかにリンクしようとすると `SupervisorError.InvalidSpec` を返し、既存の親を維持します。

### 組み込みショートカット {#built-in-shortcuts}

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

### エスカレーション {#escalation}

スーパーバイザが `RestartIntensity` を超過すると、`EscalationPolicy` に従って親スーパーバイザへエスカレーションします。

```verum
public type EscalationPolicy is
    | RestartSubtree         // このスーパーバイザのすべての子を再起動
    | EscalateToParent       // @default アーム
    | Terminate              // ツリー全体を停止
    | LogAndIgnore;          // 非クリティカルな子向け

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

`EscalateToParent` は、別のポリシーを持つスーパーバイザに到達するまで有効な親リンクを辿ります。チェーンの最後のスーパーバイザも `EscalateToParent` を使用している場合、失敗をログに記録してその子をシャットダウンします。エスカレーションメッセージには、発生元の失敗とそれを転送したスーパーバイザの ID が含まれます。

## リカバリ — `runtime.recovery` {#recovery-runtime-recovery}

リトライループ、サーキットブレーカ、バックオフおよびジッタを提供します。すべてのプロファイルで利用可能です（`no_async` を含む — 同期形式も同じ型を使用します）。

### リトライ {#retry}

このモジュール内のすべての名前には `Recovery` プレフィックスが付いています — プレフィックスなしの `BackoffStrategy` や `RetryPolicy` は宣言されていません。遅延は `Duration` ではなくミリ秒単位であり、フィボナッチバリアントはありません。

```verum
public type RecoveryBackoffStrategy is
    | Fixed       { public delay_ms: UInt64 }
    | Linear      { public base_ms: UInt64, public increment_ms: UInt64, public max_ms: UInt64 }
    | Exponential { public base_ms: UInt64, public max_ms: UInt64, public multiplier: Int }
    | None;                                       // 即時リトライ

implement RecoveryBackoffStrategy {
    public fn calculate_delay_ms(&self, attempt: Int) -> UInt64;
    public fn exponential(base_ms: UInt64, max_ms: UInt64) -> Self;   // 倍率 2
}

// 関数型ではなく直和型。
public type RetryPredicate is
    | AllErrors
    | TransientOnly                    // タイムアウト、接続リセット
    | Custom(fn(&Text) -> Bool);

public type JitterConfig is
    | None
    | Proportional(UInt8)              // 遅延に対する 0〜100 のパーセンテージ
    | Fixed(UInt64)                    // 指定ミリ秒のプラスマイナス揺らぎ
    | Full;                            // 0 .. delay

implement JitterConfig {
    public fn apply(&self, delay_ms: UInt64) -> UInt64;
}

// 設定とポリシーは 2 つの異なる型：ポリシーは実行中の状態を保持する。
public type RuntimeRetryConfig is {
    public max_attempts: Int,
    public backoff:      RecoveryBackoffStrategy,
    public jitter:       JitterConfig,
    public retry_on:     RetryPredicate,
};

public type RecoveryRetryPolicy is {
    public config:          RuntimeRetryConfig,
    public current_attempt: Int,               // 記録されたリトライ回数。0 から開始
    public total_retries:   Int,
    public last_error:      Maybe<Text>,
};
```

リトライポリシーは `record_retry(message)` に渡されたメッセージの所有権を取得します。最新のメッセージは `last_error` で参照できます。`reset()` を呼び出すとそれがクリアされ、`current_attempt` がリセットされます。通算カウンタ `total_retries` は保持されます。

### サーキットブレーカ {#circuit-breaker}

```verum
// 3 つの値なしバリアント — デッドラインと試行回数は状態上のペイロードではなく、
// ブレーカ側の状態として保持される。
public type RecoveryCircuitState is
    | Closed                 // 通常
    | Open                   // 拒否中
    | HalfOpen;              // 回復テスト中

public type RecoveryCircuitBreakerConfig is {
    public failure_threshold:  UInt16,
    public required_successes: UInt16,
    public timeout_ms:         UInt32,        // この経過後に Open -> HalfOpen
    public error_predicate:    ErrorPredicate,
};

public type RecoveryCircuitBreaker is { /* atomic state */ };
public type CircuitBreakerStats is { /* counters */ };
public type CircuitBreakerError<E> is
    | Open                     // ブレーカが呼び出しを拒否した。内部エラーなし
    | Failed(E);               // 呼び出しは実行され、E を伴って失敗した
```

`execute_with_retry` は可変ポリシーと引数なしの関数を受け取ります。各試行はその関数を呼び出して `Output = Result<T, E>` を持つ新しい Future を生成します。`execute_with_circuit_breaker` は共有ブレーカと同じ種類の関数を受け取ります。開状態（Open）のブレーカは関数を呼び出す前に `CircuitBreakerError.Open` を返します。失敗した呼び出しは、設定された述語がそのエラーを失敗カウンタから除外する場合でも、`CircuitBreakerError.Failed(error)` を返します。

どちらのヘルパーも、ファクトリがすでに保持している参照を返すことができます。参照先（referent）は返される結果より長く生存しなければなりません。Future は中断（suspend）した後にその参照を返すことができます。一時的な Future が所有するフィールドへの参照を返すと、呼び出し元にダングリング参照が残ることになるため、コンパイラはそのような実装を拒否します。

### インラインバリアント {#the-inline-variants}

`InlineCircuitBreaker` と `InlineRetryPolicy` はホットパスでのヒープ割り当てを避けるために値として格納されます。上記の `RecoveryCircuitBreaker` と `RecoveryRetryPolicy` はタスク間で共有される長寿命の状態向けです。`RuntimeRecoveryStrategy` によってこれらのどちらを使用するかを選択します。

## スレッド — `runtime.thread` {#threads-runtime-thread}

OS レベルのスレッドです。スレッド機能を持つプロファイル（`full`、`no_async`）でのみ利用可能です。`single_thread`、`no_heap`、`embedded` では停止されています。このモジュールはサポート対象プラットフォーム境界として `@cfg(any(target_os = "linux", target_os = "macos", target_os = "windows"))` を宣言しており、FreeBSD はホスト実装へフォールバックせずモジュール境界で除外されます。

macOS では、`ThreadId.current()` と `Thread.current_id()` が呼び出し元スレッドの Darwin カーネル識別子を返します。イールドしてもその同一性は保持されます。`Thread.available_parallelism()` はプロセスが利用可能なプロセッサ数を報告します。`Thread.sleep_ms(n)` と `Thread.sleep(duration)` は呼び出し元スレッドを停止させます。0 または負の期間は即座に戻ります。スケジューリングの影響により、正の期間のスリープは要求より長く続くことがあります。

ネイティブの macOS では、`Thread.builder().name("sum").spawn(calculate)` により join 可能なスレッドが開始されます。`calculate` が `19 * 4 - 3` を返す場合、ハンドルを join すると `Result.Ok(73)` が返ります。コールバックは同期的であり、かつ値をキャプチャしてはなりません。ローカル変数をキャプチャするクロージャや拒否されるスタックサイズを指定すると、コールバック実行前に `ThreadError.SpawnFailed` が返ります。起動失敗を処理するには `ThreadBuilder.spawn` を使用してください。簡易版の `Thread.spawn` は失敗時にパニックします。高レベルビルダーはネイティブの Linux および Windows では `SpawnFailed` を返します。

ハンドルは 1 回だけ join できます。その識別子はワーカーの起動時に利用可能になります。join はワーカーを待機し、その結果を呼び出し元へムーブします。コールバック内のパニックは `ThreadError.Panicked` を生成します。ネイティブの join の失敗は `ThreadError.JoinFailed` を生成します。未 join のハンドルをドロップするとワーカーはデタッチされます。その結果はワーカーの終了時に解放されます。

インタプリタは、明示的な外部リンク名を持つ宣言を含め、`pthread_create`、`pthread_join`、および `pthread_detach` に対して未サポート操作を報告します。また、生の Linux `clone` および `clone3` システムコールも拒否します。

```verum
public type ThreadId is { public id: UInt64 };  // PartialEq, Eq, Hash, Clone, Copy, Debug, Display
public type Thread   is ();

public type affine ThreadJoinHandle<T> is { /* 非公開フィールド */ };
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

`StackTrace.capture()` は呼び出し元スレッド上のアクティブなフレームを最も内側の呼び出しから最大 64 個記録します。インタプリタは関数名と利用可能なソース位置を供給します。そのフレームの命令ポインタは 0 になります。ネイティブ macOS のフレームにはリターンアドレスが含まれ、シンボルおよびソースフィールドは空になります。その他のネイティブターゲットは空のトレースを返すことがあります。

`trace.frames()` にインデックスアクセスする前に、`trace.len()` または `trace.is_empty()` を使用してください。たとえば、`trace.frames()[0].ip` はネイティブ macOS 上で最も内側のリターンアドレスを読み取ります。`StackTrace.empty()` はすべてのティアで空のトレースを構築します。

## ブロッキングワーカープール {#blocking-worker-pools}

整数引数を受け取るブロッキング作業には `ThreadPool` を使用します。自由関数または値をキャプチャしないクロージャを使用してください。投入処理は、呼び出し可能オブジェクトが別の関数を経由して渡された場合でも検査を行います。値または参照をキャプチャするコールバックは、ジョブがキューに入る前に拒否されます。

ローカルプールはワーカーを再利用します。プロセス全体のプールは最初の投入時に起動します。`pool.submit(func, arg)` はインスタンスメソッドである一方、`ThreadPool.global_submit(func, arg)` は `ThreadPool` 上の**静的**メソッドです。どちらも `fn(Int) -> Int` を受け取り、`PoolTaskHandle` を返すため、ジョブは任意の順序で回収できます。

| メソッド | 種別 | シグネチャ |
|---|---|---|
| `ThreadPool.new` | 静的 | `fn new(num_workers: Int) -> ThreadPool`（`<= 0` の場合は既定値 `4`） |
| `ThreadPool.submit` | インスタンス | `fn submit(&self, func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.global_submit` | 静的 | `fn global_submit(func: fn(Int) -> Int, arg: Int) -> PoolTaskHandle` |
| `ThreadPool.dispatch` | インスタンス | `fn dispatch(&self, func: fn(Int), arg: Int)` |
| `ThreadPool.global_dispatch` | 静的 | `fn global_dispatch(func: fn(Int), arg: Int)` |
| `PoolTaskHandle.join` | インスタンス | `fn join(&mut self) -> Int`（べき等。2 回目以降の呼び出しは `0` を返す） |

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

インタプリタは `submit` と `global_submit` で投入されたジョブを呼び出し元スレッド上で実行します。Darwin では、ネイティブワーカーが OS スレッド上でコールバックを実行します。その他のネイティブターゲットはこのプールを提供していません。正のワーカー数を渡すとローカルプールのサイズが選択されます。0 または負の数を渡すと 4 ワーカーが選択されます。

完了を自身で公開するジョブには、`pool.dispatch(callback, arg)` または `ThreadPool.global_dispatch(callback, arg)` を使用してください。どちらも `fn(Int)` を受け取り、`Unit` を返します。公開プールのコールバックは中断（suspend）せずに完了しなければなりません。Darwin では、キューがジョブを受け付けた時点で dispatch が戻ります。満杯のキューは空き容量を待機します。インタプリタは投入中にローカルコールバックを実行し、ネストされたグローバルコールバックは次のスケジューラターンへキューイングします。ローカルプールを閉じると、受付済みのジョブがドレインされます。

非同期データベースワーカーとファイルシステムウォッチャは別のスケジューラ操作を通じてエントリします。インタプリタは最初の命令を実行する前にワーカーをキューに入れ、イールドを跨いでローカル値を保持します。

ローカルプールをドロップするとそのワーカーが join されます。完了ハンドルはそのプールより長く生存できます。最初の `join()` はコールバックの結果を返し、それ以降の呼び出しは 0 を返します。未回収のハンドルをドロップすると完了まで待機し、結果を破棄します。

## 時刻 — `runtime.time` {#time-runtime-time}

`runtime.time` は、`core.intrinsics.runtime.time` にある正規の配線済み宣言の薄い再エクスポートであり、ランタイムツリーを重複させず両ティアに対して単一の正規定義を維持します。`Instant`、`Duration`、およびカレンダー型はここではなく [`core.time`](/ja/docs/stdlib/time) にあります。

```verum
public mount core.intrinsics.runtime.time.{
    monotonic_nanos,   // fn() -> UInt64 — 単調増加ナノ秒
    realtime_secs,     // fn() -> Int64  — Unix 秒
    realtime_nanos,    // fn() -> UInt64 — Unix ナノ秒
    num_cpus,          // fn() -> Int    — 論理 CPU 数
    sleep_ms,          // fn(ms: UInt64)
    sleep_ns,          // fn(ns: UInt64)
};
```

利用側のマウントは各再エクスポートの修飾ターゲットを保持します。`core-tests/runtime/time/` はこのシムを通じて `monotonic_nanos` と `num_cpus` をチェックし、意図されたランタイム実装に到達することを確認します。

## スレッドローカルストレージ — `runtime.tls` {#thread-local-storage-runtime-tls}

`runtime.tls` は `core.intrinsics.runtime.tls` の薄い再エクスポートです — 専用の `user_tls_slots` ストア上の生スロット API（VBC オペコード `TlsGet` `0xE9` / `TlsSet` `0xEA`、`SyncExtended` `0xF3` の `TlsSlot*` サブオペコード `0x50–0x54`、および `PushContext` / `PopContext` `0xB3` / `0xB4`。コンテキストシステムは別の高位スロットを使用するため衝突しません）。

```verum
public mount core.intrinsics.runtime.tls.{
    tls_get_base,      // fn() -> *mut Byte
    tls_slot_get,      // fn(UInt8) -> *const Byte
    tls_slot_set,      // fn(UInt8, *const Byte)
    tls_slot_clear,    // fn(UInt8)
    tls_slot_has,      // fn(UInt8) -> Bool
    tls_frame_push,    // fn() -> *const Byte   — 対になる操作:
    tls_frame_pop,     // fn()                  — 最上位フレームをポップ
    tls_read_ptr, tls_write_ptr,      // <T> 生オフセットアクセス
    tls_read_i32, tls_write_i32,
    tls_read_usize, tls_write_usize,
};
```

フレーム規律に注意してください：`tls_frame_pop()` は引数を**取りません** — トークン指定の復元ではなく、対称スタックからのポップ操作です。

## スタック / アリーナ / プールアロケータ — `runtime.stack_alloc` {#stack-arena-pool-allocators-runtime-stackalloc}

固定長の `[Byte; SIZE]` バッファ上での決定的レイテンシアロケータです。主な用途は `no_heap` / `embedded` プロファイル（EmbeddedRuntime のアロケータ）です。このモジュールは cfg ゲートされておらず、その自己完結した実装はフルランタイム上でも利用可能です（リクエストアリーナ、接続プール）。実際の API サーフェスは次のとおりです。

```verum
public type StackAllocator<const SIZE: Int> is { /* バッファ + バンプ先頭 + ウォーターマーク */ };
public type StackSavepoint is { public top: Int, public alloc_count: Int };
public type ArenaAllocator<const CHUNK_SIZE: Int, const MAX_CHUNKS: Int> is { /* チャンク分割 */ };
public type PoolAllocator<const BLOCK_SIZE: Int, const BLOCK_COUNT: Int> is { /* フリーリスト */ };
// プリセット: TinyStackAllocator (1 KiB) / Small (4) / Medium (16) / Large (64)

implement<const SIZE: Int> StackAllocator<SIZE> {
    public fn new() -> Self;
    public fn alloc(&mut self, layout: Layout) -> Result<*mut Byte, AllocError>;
    public fn dealloc(&mut self, ptr: *mut Byte, layout: Layout);   // LIFO のみ
    public fn save(&self) -> StackSavepoint;
    public fn restore(&mut self, savepoint: StackSavepoint);
    public fn capacity(&self) -> Int;
    public fn used(&self) -> Int;
    public fn remaining(&self) -> Int;
    public fn watermark(&self) -> Int;
    public fn alloc_count(&self) -> Int;
    public fn reset(&mut self);       // 通算ウォーターマークを保持
    public fn reset_all(&mut self);   // ウォーターマークもクリア
}
```

これら 3 つのアロケータは `core.mem.allocator.Alloc` を実装しています。スタックアロケーションはバッキングバッファ内で返却アドレスをアラインします。アリーナは、要求されたサイズとアラインメントが現在のチャンクに収まらない場合、後続のチャンクへ移動します。プールは、マシンワードより小さいブロックを含め、空きブロックをその内容とは別に追跡します。サイズ超過または枯渇したリクエストは生存中のアロケーションを保持します。再割り当ては、新しいサイズに収まる初期化済みプレフィックスを保持します。

このプールには 1 ブロック分の空きがあります。2 回目の割り当ては枯渇を報告し、最初のブロック内のバイトは解放されるまで読み取り可能なまま維持されます。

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

具象型および `Alloc` を通じた呼び出しは、ソースコンパイル済みおよび保存済み VBC（Verum バイトコード）で動作します。標準ライブラリアーカイブを通じて定数ジェネリックメソッドを読み込む処理には、別途メソッドルックアップの制限があります。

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

`ScopedStack<SIZE>` と `ScopedArena<CHUNK_SIZE, MAX_CHUNKS>` は `StackAllocator` または `ArenaAllocator` への可変借用をラップし、`Drop` 時にセーブポイントを自動復元します。利便性のためのエイリアスとして `SmallArena`（4 KiB × 16）、`MediumArena`（16 KiB × 32）、および `ConnectionPool`（`PoolAllocator<1024, 128>`）が用意されています。

`no_heap` 下での `Heap.new(v)` の拒否など、ビルド時のプロファイル強制は未実装です。[ランタイムティア → プロファイル](/ja/docs/architecture/runtime-tiers#axis-3-runtime-profiles)を参照してください。

## コンテキストブリッジ — `runtime.ctx_bridge` {#context-bridge-runtime-ctxbridge}

`core.runtime.ctx_bridge` は、AOT が出力した `CtxGet`、`CtxProvide`、`CtxEnd`、およびスポーントランポリンを `core.sys.common` の正規スロットストア（AOT ではプラットフォーム TLS スロット、Tier 0 ではインタプリタの `ContextStack`）に接続します。

| 関数 | シグネチャ | 挙動 |
|---|---|---|
| `env_ctx_get` | `fn env_ctx_get(slot_id: Int) -> Int` | `slot_id` の生スロットワードを読み取ります。未設定または範囲外の場合は `0` を返します。 |
| `env_ctx_set` | `fn env_ctx_set(slot_id: Int, value: Int)` | スロット `slot_id` に `value` を設定します。`slot_id` が `0..CONTEXT_SLOT_COUNT` の範囲外の場合はパニックします。 |
| `env_ctx_end` | `fn env_ctx_end(slot_id: Int)` | スコープ終了時にスロット `slot_id` をクリアします。`slot_id` が `0..CONTEXT_SLOT_COUNT` の範囲外の場合はパニックします。 |
| `env_active_slot_count` | `fn env_active_slot_count() -> Int` | `0..CONTEXT_SLOT_COUNT` のうち現在値が設定されているコンテキストスロット数を数えます。 |
| `env_install_parent_contexts` | `fn env_install_parent_contexts(slots_ptr: Int, count: Int)` | 親のスポーンバッファからパックされた 16 バイトの `(slot_id: Int64, value: Int64)` エントリを `count` 個、子スレッドの TLS スロットへコピーします（null、負のカウント、オーバーフローガード付き）。 |

## ワークスティーリングおよび有界キュー — `runtime.task_queue` {#work-stealing-and-bounded-queues-runtime-taskqueue}

`core.runtime.task_queue` は、ミューテックスで保護されたジェネリックなワークスティーリングデックと有界 MPMC FIFO キューを提供します（エグゼキュータ内部の固定サイズ `ChaseLevDeque` とは別個です）。所有者は最新のタスクをポップし（`pop_back`）、スティーラは最古のタスクを取得します（`pop_front`）。

| 型 | 主要メソッド | セマンティクス |
|---|---|---|
| `StealResult<T>` | `Success(T) \| Empty \| Retry`; `is_success()`, `is_empty()`, `into_option() -> Maybe<T>` | 非ブロッキングのスチール試行の結果（対象キューのロックが競合している場合は `Retry`）。 |
| `WorkDeque<T: Send>` | `new()`, `with_capacity(cap)`, `stealer() -> Stealer<T>`, `push(value)`, `pop() -> Maybe<T>`, `try_pop()`, `len()`, `is_empty()`, `capacity()` | 所有者側デック（`DEFAULT_CAPACITY = 256`、`MIN_CAPACITY = 16`、`MAX_CAPACITY = 1 << 24`）。`T: Send` のとき `Send` + `Sync` を実装。 |
| `Stealer<T: Send>` | `steal() -> StealResult<T>`, `steal_retry() -> Maybe<T>`, `steal_batch(&mut List<T>, max: Int) -> Int`, `len()`, `is_empty()`, `Clone` | クローン可能なスティーラハンドル。`steal()` はビジー状態のリングを `Retry` でスキップし、`steal_retry()` と `steal_batch()` はロックを待機します。 |
| `WorkStealingPool<T: Send>` | `new(worker_count)`, `deque(worker_id) -> &WorkDeque<T>`, `stealers_for(worker_id) -> &List<Stealer<T>>`, `try_steal(worker_id, start_index: &mut Int) -> Maybe<T>`, `total_tasks() -> Int` | 成功時に `start_index` を進めるラウンドロビン方式のピア間スティーリングを備えた、ワーカー単位デックの集合。 |
| `BoundedQueue<T: Send>` | `new(capacity)`, `try_push(value) -> Result<(), T>`, `try_pop() -> Maybe<T>`, `len()`, `is_empty()`, `is_full()`, `capacity()` | 有界 MPMC FIFO（容量は 2 のべき乗に切り上げ、最小値 2）。満杯のキューは要素をドロップせずに `Result.Err(value)` を返します。 |

## 型付き並行性 — `core.concurrency` {#typed-concurrency-core-concurrency}

`core.async` および `core.sync` を超える高水準の型付き並行性モデルについては、**[`core.concurrency`](/ja/docs/stdlib/concurrency)** を参照してください。

- `core.concurrency.process` — 型付きチャネル上で並行プロセスを合成する Hoare-CSP および π 計算プロセス代数。
- `core.concurrency.session` — プロトコル不一致やデッドロックを防ぐためコンパイル時に検査される Honda-Vasconcelos-Kubo セッション型チャネルプロトコル（`Send`, `Recv`, `End`）。

OS の子プロセス実行（`Command`、`Child`、`ExitStatus`、`Stdio`）については **[`core.io`](/ja/docs/stdlib/io)**（`core.io.process`）を、端末および TTY 制御については **[`core.term`](/ja/docs/stdlib/term)** を参照してください。

## 関連項目 {#see-also}

- **[architecture → execution environment](/ja/docs/architecture/execution-environment)**
  — θ+ の完全なレイアウトとライフサイクル。
- **[architecture → runtime tiers](/ja/docs/architecture/runtime-tiers)**
  — 実行モード、CBGR（ケイパビリティ付き世代参照）安全ティア、および 6 つのランタイムプロファイル。
- **[stdlib → async](/ja/docs/stdlib/async)** — `Future`、`Task`、
  `nursery`、`spawn_with`、チャネル、ストリーム。
- **[stdlib → concurrency](/ja/docs/stdlib/concurrency)** — π 計算プロセス代数およびセッション型プロトコル。
- **[stdlib → io](/ja/docs/stdlib/io)** — ファイル、ストリーム、および子プロセス（`core.io.process`）。
- **[stdlib → sync](/ja/docs/stdlib/sync)** — ミューテックス、rwlock、
  アトミック、バリア。
- **[stdlib → term](/ja/docs/stdlib/term)** — 端末のスタイリング、レイアウト、および TTY プリミティブ。
- **[language → async & concurrency](/ja/docs/language/async-concurrency)**
  — ユーザー向けの言語構文。
- **[language → error handling](/ja/docs/language/error-handling)** —
  `throws`、`try`、`recover`、`defer`、`errdefer`。
