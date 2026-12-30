---
sidebar_position: 1
title: async
description: Future、タスク、チャネル、ストリーム、タイマー、nursery、select、並列ヘルパー。
status: partial
status_detail: "適合性カバレッジは API およびバックエンドによって異なります。一部の非同期プログラムはネイティブでコンパイル・実行できますが、すべてのエグゼキュータ、デッドライン、キャンセル、またはクリーンアップ経路の同等性を保証するものではありません。本ページで示している LocalExecutor の手順は、駆動すべきタスクが存在すると即座にパニックし、block_on も失敗します。spawn とそのハンドルの await は動作します — LocalExecutor セクションを参照してください。"
locale: "ja"
canonicalId: "stdlib/async"
canonicalSha256: "1702f2246259f528"
slug: "/ja/docs/stdlib/async"
---

# `core.async` — 非同期実行 {#core-async-asynchronous-execution}

**バックエンド検証状況:** インタープリタの HTTP チェックでは、バイナリレスポンス、ヘッダーデッドライン、読み取り前のキャンセル、および低速で到着するヘッダー全体に対する総合デッドラインをカバーしています。同一の完全な HTTP 経路にはネイティブ AOT 検証がありません。ネイティブチェックでは、先行（eager）ハンドラの成功、型付きエラー、および捕捉されたパニックをカバーしていますが、一般的なキャンセルやリソースクリーンアップの正当性を確立するものではありません。[先行（eager）非同期評価](/ja/docs/language/async-concurrency#async-functions)および[ガードのライフタイム](/ja/docs/language/async-concurrency#mutex-rwlock)を参照してください。

**Ring 3 (`runtime`)** に位置する完全な非同期ツールキットです。`Future` プロトコル、エグゼキュータ、チャネル、非同期ストリーム、タイマーとインターバル、構造化並行性（`nursery`）、レース（`select`）、非同期 I/O プロトコル、パニック境界、診断機能、サーキットブレーカー、リトライポリシー、および並列ヘルパーを含みます。

## 非同期プリミティブの選択 {#choosing-an-async-primitive}

協調パターンに合う高レベルプリミティブから始め、独自の Future やストリームを実装する場合にのみ下記の `Poll<T>` および `Waker` へ降りてください。

| 用途 | 使用する機能 | モジュール |
|---|---|---|
| 単一の非同期操作 | `async fn` + `.await` | 言語組み込み + `core.async.future` |
| スコープに束縛された並行子タスク | `nursery { ... }` / `NurseryErrorBehavior` | `core.async.nursery` |
| デタッチされたバックグラウンドタスク | `spawn` + `JoinHandle<T>` | `core.async.task`, `core.async.spawn_with` |
| 1 対 1 のメッセージパッシング（MPSC / 有界） | `channel` / `Sender` / `Receiver` | `core.async.channel` |
| 1 対多のファンアウトイベント | `BroadcastChannel` / `LagPolicy` | `core.async.broadcast` |
| 複数の非同期分岐のレース | `select { ... }` / `Either<A, B>` | `core.async.select` |
| 非同期の値シーケンス | `Stream` / `AsyncIterator` | `core.async.stream`, `core.async.async_iterator` |
| 同時実行数の制限 | `Semaphore` / `SemaphorePermit` | `core.async.semaphore` |
| スリープ、タイムアウト、または定期ティック | `sleep`, `timeout`, `Interval`, `Backoff` | `core.async.timer`, `core.async.interval`, `core.async.backoff` |
| 明示的な Future 内でのパニック分離 | `panic_safe(future)` | `core.async.panic_fence` |

## クイックスタート {#quick-start}

`async fn` と `.await` を直接記述するか、独自の Future を実装する際は型付きの `Poll<T>` ステートマシンを組み合わせます。

```verum
mount core.async.poll.Poll;

async fn compute(x: Int) -> Int {
    x * 2
}

async fn main() {
    let doubled = compute(21).await;
    assert_eq(doubled, 42);

    let ready: Poll<Int> = Poll.Ready(doubled);
    assert(ready.is_ready());
}
```

## モジュールステータス {#module-status}

各 `core.async.*` モジュールには明示的な適合性ステータスが付与されており、各 API サーフェスの実測カバレッジとバックエンド範囲を示しています。ステータスは、`verum test --interp`（Tier 0 VBC（Verum バイトコード）インタープリタ）および `verum test --aot`（Tier 1 LLVM AOT、`--test-threads 1`）の両方で `core-tests/async/<module>/` が検証する、モジュールの API サーフェスに対する真理値表です。

| ステータス | 意味 |
|---|---|
| **complete** | **stable** が要求するすべての条件に加え、適合性インベントリが最高評価として定めるカバレッジ基準を満たしています。具体的には、プロパティテストによる代数的法則の固定、標準ライブラリ間の統合検証、およびモジュール監査の指摘事項の解決または対処方針の決定が含まれます。完了にはインタープリタとネイティブ AOT バックエンドの双方でのエンドツーエンドの検証も必要であり、**stable** のみではこれを意味しません。 |
| **stable** | 対象スイートがインタープリタでパスしています。ネイティブカバレッジは別途明記する必要があり、このステータスはバックエンド間の同等性を保証するものではありません。[共通ステータス規約](./status-convention.md#status-keywords)を参照してください。 |
| **partial** | API の一部のみが実測カバレッジを持っています。使用する前にバックエンド固有の制限事項を確認してください。テストがパスしていることや ignore されていないことだけでは、本番環境での安全性保証にはなりません。 |
| **regression-only** | 上流の標準ライブラリまたは言語レベルの欠陥によってモジュールがブロックされています。公開 API テストはパスしておらず、既知の失敗形状を固定するための `@ignore` 付きリグレッションテストのみが存在します。本番環境での使用は避けてください。 |
| **undocumented** | 本リファレンス内のドキュメントは規範的ですが、モジュールは `core-tests/` 適合性スイートに組み込まれていません。実行時の詳細についてはソース宣言を参照してください。 |
| **unverified** | このモジュールに対して適合性スイートが実行されていないため、この行には実測値が含まれていません。**undocumented** とは異なり、モジュール自体は `core-tests/` に組み込まれていますが、適合性インベントリに結果が記録されていません。 |

| モジュール | ステータス | 適合性スイート |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — ユニット、プロパティ、統合、およびガードレールとしてのリグレッションテストスイートが、2 状態の代数をカバーしています。 |
| `waker.vr` | **partial** | [core-tests/async/waker](https://github.com/verum-lang/verum/tree/main/core-tests/async/waker) — `Waker.will_wake` はデータアドレスと 2 つの wake コールバックを比較します。クローンは元の値と等値になります。独立して構築された 2 つの `noop_waker()` 値は、インタープリタ上で非等値と判定されることがあります。 |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — 構築、`SelectResult` バリアント、および `Maybe` との相互運用。自己駆動型（self-driving）Future は所有値または呼び出し元向けに保持された参照を返すことができます。ジェネリックな join および select には追加の所有権制約があります。 |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — `BackoffStrategy` バリアント、マッチカバレッジ、および `random_u64` に裏付けられた `Backoff` ジッター遅延ジェネレータ（`exponential_no_jitter`、`exponential_full_jitter`、`exponential_decorrelated`、`fibonacci_full_jitter`）が `--interp` 下でパスします。 |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — タスク ID および join エラー代数は重点的なカバレッジを持っています。完全なスケジューラ実行はランタイム統合により引き続き制限されています。 |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — `TaskLifecycleState` ライフサイクルバリアント、分割、終端状態の分類、および `List` ヒストグラム。純粋なデータ型モジュールであり、ランタイム依存はありません。 |
| `cancellation.vr` | **partial** | [core-tests/async/cancellation](https://github.com/verum-lang/verum/tree/main/core-tests/async/cancellation) — 待機中のオブザーバーは waker を置き換えたり、ドロップ時に登録解除したりできます。キャンセルを実行すると、コールバックを呼び出す前に登録済みオブザーバーを起床させ、理由を公開します。 |
| `channel.vr`       | **partial**  | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — `TrySendError` および `TryRecvError` のバリアント代数、ペイロード回収、およびリトライシグナル分類。 |
| `broadcast.vr`     | **partial**  | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — `BroadcastRecvError`、`TryRecvResult<T>`、`LagPolicy`、および `Maybe` との相互運用。 |
| `select.vr`        | **partial**  | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — `Either<A,B>`、`SelectError`、およびレース結果の管理。 |
| `nursery.vr`       | **partial**  | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — `NurseryErrorBehavior` ポリシーおよび優先度・重要度の順序付け。 |
| `spawn_config.vr`  | **partial**  | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — `RestartPolicy`、`IsolationLevel`、`Priority` の順序付け、および再起動の分類。 |
| `spawn_with.vr`    | **partial**  | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — `CircuitState` ブレーカーのライフサイクル（`Closed` → `Open` → `HalfOpen` → `Closed`）および試行の分類。 |
| `executor.vr`      | **partial**（設定サーフェス） | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — 設定サーフェスが `--interp` 下でパスします（`RuntimeBuilder` の構築、セッターおよび完全なビルダーチェーン、`AsyncRuntimeConfig` プリセット（`default` / `cpu_bound` / `io_bound`）とセッターサーフェス、ビルダーのバルクコンテナ、およびプリセットが満たす代数的法則）。ライブの `block_on(future)` ラウンドトリップにはネイティブランタイムのパリティが欠けています。 |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — ユニット、プロパティ、統合、および回帰スイートが `--interp` 下でパスし、`empty` / `once` / `repeat` 境界の `size_hint` 法則、ポーリングループでの枯渇の持続性、`stream_from_fn` によるジェネレータ駆動の終了、手動ポーリングドライバーによる `List` のドレイン、およびジェネリック要素のクローンをカバーします。連鎖アダプタ（互いに重ねた `map` / `filter` / `take`）のカバレッジは制約付き `implement` ディスパッチにおいて引き続き部分的です。 |
| `generator.vr`     | **unverified** | [core-tests/async/generator](https://github.com/verum-lang/verum/tree/main/core-tests/async/generator) — ランタイム依存。エグゼキュータのテストベッドによるカバレッジが必要 |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — `Sleep`、`SleepUntil`、`Delay` の構築サーフェス、`TimerInterval` の即時対初回ティックの分割、デバウンスおよびスロットルのステートマシンラウンドトリップ、非単調インスタンスの拒否、代表的な間隔にわたるリセット後の再取得、および `TimeoutError` の等値性。 |
| `interval.vr`      | **stable**   | [core-tests/time/interval](https://github.com/verum-lang/verum/tree/main/core-tests/time/interval) · [core-tests/async/interval](https://github.com/verum-lang/verum/tree/main/core-tests/async/interval) — ブロッキング `Interval.tick()` のドリフト補正、`AsyncInterval` コンストラクタ、`reset()`、および負の周期のクランプ。ライブな `AsyncInterval` ストリームのポーリングにはアクティブなエグゼキュータが必要です。 |
| `io_protocols.vr`  | **partial**  | [core-tests/io/async_protocols](https://github.com/verum-lang/verum/tree/main/core-tests/io/async_protocols) — pending、部分的な進捗、`WriteZero`、および I/O エラーにわたる `AsyncRead`、`AsyncWrite`、`AsyncBufRead`、および所有権付き `WriteFuture<W>` のポーリング。 |
| `parallel.vr` | **partial**（インタープリタ） | コレクションヘルパーは要素を順に処理します。インタープリタは所有権付きのキャプチャをサポートし、ビジター内での可変スタックキャプチャを拒否します。[コレクションテスト](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial**（インタープリタ） | [core-tests/async/panic_fence](https://github.com/verum-lang/verum/tree/main/core-tests/async/panic_fence) — 明示的な Future を `panic_safe(future)` でラップします。pending のポーリングは再試行できます。ready のポーリングは `Result.Ok(value)` を返し、内部ポーリング中のパニックはメッセージとオプションの位置情報を含む `Result.Err(info)` を返します。どちらの結果でもフェンスは完了します。再度ポーリングするとパニックします。フェンスはドロップされるまで内部の Future を保持するため、ready 値はその Future を借用できます。 |
| `semaphore.vr` | **partial** | [core-tests/async/semaphore](https://github.com/verum-lang/verum/tree/main/core-tests/async/semaphore) — キュー待ちの取得、キャンセル、パーミット返却、およびクローズ。 |
| `async_iterator.vr`| **complete**（プロトコルサーフェス） | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — ユニット、プロパティ、統合、およびリグレッションスイートがインタープリタでパスしています。`AsyncIterator` と `IntoAsyncIterator` の実装、プロトコル境界付きジェネリクス（`A: AsyncIterator`、`B: IntoAsyncIterator + Clone`）、`IntoAsyncIterator` の自己変換ブランケット実装、関数境界における関連型射影 `B.IntoAsyncIter`、および `List<A: AsyncIterator>` のラウンドトリップシグネチャをカバーしています。`Stream`→`AsyncIterator` のブランケット実装は提供されておらず、各 `Stream` 形状の型は所属モジュール内で独自の直接 `AsyncIterator` 実装を保持しています。 |
| `intrinsics.vr`    | **partial**  | [ポーリングテスト](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics) は ready ペイロード、pending の Future、および呼び出し元が提供する wake 通知をカバーしています。spawn および sleep 操作には構成済みのエグゼキュータが必要です。 |

### バックエンドカバレッジ {#backend-coverage}

基本的な先行（eager）非同期プログラムは、ネイティブ実行可能ファイルにコンパイルされます。

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

`verum build` はネイティブバイナリを生成し、記録された出力は `async=42` となります。この検証は基本的な先行（eager）非同期実行を確認するものであり、完全なエグゼキュータやリソースクリーンアップの正当性を保証するものではありません。

取得されたセマフォパーミットは 1 スロットを消費します。明示的な解放およびスコープ終了のどちらも、そのスロットを 1 回だけ返却します。待機中のタスクはキュー順で取得します。通知を受けた待機者がパーミットを受け取る前にドロップされた場合、次の生存している待機者が起床されます。セマフォをクローズすると、待機中の取得者を `SemaphoreError.Closed` で起床させます。

## `Poll<T>` — 2 状態の代数 {#poll-the-two-state-algebra}

> **ステータス: partial。**
> インタープリタ（`--interp`）および AOT（`--aot --test-threads 1`）の双方で、ユニット、プロパティ、統合、およびガードレールとしてのリグレッションスイートによってカバーされています。
> `Functor` 形状の法則（恒等性、合成、吸収元としての `Pending`）、`Maybe` 同型ラウンドトリップ、および代表的な `Int` ペイロードドメインにおける `Eq` / `Clone` / `Default` プロトコルをカバーしています。
> 適合性スイート:
> [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll)。

基盤となるポーリング状態の代数です。標準ライブラリのすべての非同期サーフェス（`Future.poll`、`Stream.poll_next`、`AsyncIterator.poll_next`、キャンセルチェックなど）は、ホットパスの完了シグナルとして `Poll<T>` を返します。

```verum
public type Poll<T> is
    | Ready(T)      // 値とともに計算が完了
    | Pending;      // 未完了 — 呼び出し元は再ポーリングが必要
```

### 述語 {#predicates}

```verum
p.is_ready() -> Bool         // O(1)、インライン化
p.is_pending() -> Bool       // O(1)、インライン化；is_ready ⊕ is_pending = true ∀ p
```

### 関手的マップ {#functorial-map}

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending` は吸収元です。任意の `f` に対して `Pending.map(f) == Pending` となり、クロージャは呼び出されません。`Ready(t).map(f)` は `Ready(f(t))` を実体化します。

```verum
let p: Poll<Int>  = Poll.Ready(3);
let q: Poll<Int>  = p.map(|x| x * 2);              // Poll.Ready(6)
let r: Poll<Text> = p.map(|x| f"{x}");             // Poll.Ready("3")
```

### 値の取り出し {#extraction}

```verum
p.unwrap(self)            -> T                  // Pending の場合はパニック
p.unwrap_or(self, default: T) -> T              // Pending → default
p.ready(self)             -> Maybe<T>           // Pending → None
```

`p.ready()` は `Maybe<T>` への標準的な橋渡しです。`Ready(t) ↔ Some(t)` および `Pending ↔ None` に対応します。逆方向は下記の `From<Maybe<T>>` 実装であり、この 2 つが合わさることで、観測可能なサーフェス上における `Poll<T>` と `Maybe<T>` の構造的同型を形成します。

### 変換 {#conversions}

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **`Poll.Ready` の構築。** `Maybe<U>` からの変換が汎用的な `From<T>` ブランケット実装と重複しないよう、`From<Maybe<T>> for Poll<T>` のみが提供されています。具体的な値をラップする場合は `Poll.Ready(value)` を直接記述してください。明示的で曖昧さがなく、バリアントコンストラクタへ直接降下します。

### `Poll<Result<T, E>>` — 非同期結果の合成 {#poll-async-result-composition}

`map_ok` / `map_err` は `Poll<Result<T, E>>` 形状に対して定義されており、`Output` が `Result<T, E>` である非同期関数を中間分解なしに合成できます。

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // Ready(Ok(t)) の省略形
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // Ready(Err(e)) の省略形

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

両方のアームにおいて `Pending` は引き続き吸収元となります。`Pending.map_ok(f) == Pending` および `Pending.map_err(f) == Pending` です。`Ready(Err(e)).map_ok(f) == Ready(Err(e))`（再ラップなし）となり、`map_err` も対称に動作します。

```verum
let p: Poll<Result<Int, Text>> = Poll.ready_ok(10);
let mid: Poll<Result<Int, Text>> = p.map_ok(|x| x + 1);
let after: Poll<Result<Int, Text>> = mid.map_ok(|x| x * 2);  // Ready(Ok(22))
```

### プロトコル実装 {#protocol-implementations}

```verum
implement<T: Eq>      Eq      for Poll<T>;     // Ready/Pending に基づく構造的比較
implement<T: Clone>   Clone   for Poll<T>;
implement<T>          Default for Poll<T>;     // = Pending
implement<T: Debug>   Debug   for Poll<T>;     // "Ready(<t>)" | "Pending"
```

### 代数的法則 {#algebraic-laws}

すべて `core-tests/async/poll/property_test.vr` によって固定されています。

| 法則 | 式 |
|---|---|
| **Functor 恒等律** | `p.map(\|x\| x) == p` |
| **Functor 合成律** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending は map を吸収** | `Pending.map(f) == Pending` |
| **Maybe ラウンドトリップ** | `Poll.from(p.ready()) == p` |
| **Result アーム保存** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))`; `map_err` も対称 |
| **Eq 反射律 / 対称律 / 推移律** | 2 バリアント担体上の標準的な等値法則 |
| **Default 不変性** | すべてのペイロード型で `Poll.default() = Pending` |

### パターンマッチング {#pattern-matching}

`Poll<T>` は 2 つのアームで網羅的です。一般的な複合パターンには `Maybe` や `Result` とネストさせて使用します。

```verum
fn classify(p: Poll<Result<Int, Text>>) -> Text {
    match p {
        Poll.Ready(Ok(_))  => "ready-ok",
        Poll.Ready(Err(_)) => "ready-err",
        Poll.Pending       => "pending",
    }
}
```

---

## `Future` プロトコル {#future-protocol}

```verum
type Future is protocol {
    type Output;
    fn poll(&mut self, cx: &mut Context) -> Poll<Self.Output>;
};

type IntoFuture is protocol {
    type Output;
    type Future: Future<Output = Self.Output>;
    fn into_future(self) -> Self.Future;
};

type FutureExt is protocol extends Future {
    fn map<T, F: fn(Self.Output) -> T>(self, f: F) -> MapFuture<Self, F>;
    fn and_then<Fut2: Future, F: fn(Self.Output) -> Fut2>(self, f: F) -> AndThenFuture<Self, F, Fut2>;
    fn block(mut self) -> Self.Output;
};
```

`FutureExt.map` は、入力の Future が `Ready` を返した時点でコールバックを 1 回だけ呼び出します。たとえば、`reading` が `Pending` を 2 回返した後に `Ready(41)` を返すとします。`adjust` が整数に `32` を加算する場合、`reading.map(adjust).await` は `73` を返します。

`FutureExt.block()` は Future を消費し、no-op の waker でポーリングします。`Pending` の後は現在のスレッドをイールドして再度ポーリングします。連続したポーリングで前進する Future に使用してください。I/O イベント、タイマー、またはチャネルによる起床が必要な Future には非同期ランタイムを使用してください。

Future は呼び出し元から渡された参照を返すことができます。たとえば、`source: &Int` を保持する Future は、`Bool` フィールドを更新する間に `Pending` を返し、その後 `Poll.Ready(self.source)` を返すことができます。呼び出し元は結果を使用している間、元の整数を生かし続ける必要があります。消費された Future 自身のフィールドや一時的なポーリングコンテキストへの参照を `block()` の外へ逃がすことはできません。

具象 Future が呼び出し元から渡された参照を返す場合、`.await` は `Pending` と `Ready` を通じてその参照のライフタイムを保持します。`poll` が `&self.value` を返す場合は、その Future をローカル束縛に保持してください。Future を再度ポーリングしたり変更したりする前に、その参照を使用してください。

インタープリタでは、一時的な Future を await すると、ポーリングが `Ready` を返した時点またはスローした時点で 1 回ドロップされます。呼び出し元はスローされた元の値を受け取ります。名前付き Future を await すると、その所有者がドロップするまで生存し続けます。

型 `F: Future` のパラメータを await すると、選択されたその `poll` メソッドが呼び出されます。ジェネリックな非同期関数はその Future を転送して `F.Output` を返すことができます。呼び出し元の値を借用する結果については、結果の最後の使用までその値を生かし続けてください。ネイティブコードでは、`select` アームによってキャプチャされた参照を逆参照すると、そのアドレスが返される場合があります。

ジェネリック関数は、どの Future を await するかを公開できます。たとえば、`async fn finish<F: Future>(job: F) -> F.Output { job.await }` をインポートし、呼び出し元が提供した参照を返す Future とともに呼び出すことができます。呼び出し元には、選択された `poll` がその参照を返すという証拠が必要です。消費された Future や一時的なポーリングコンテキストの内部を指す結果は `E312` を受け取ります。別のフォールバック値のみを返す関数は、ポーリングせずに同じ Future を受け取ることができます。

アーカイブが `poll` の宣言のみを提供するインポートされた実装では、`Poll.Ready(self.source)` によって返されるものを含め、参照結果に対して `E312` が生成されることがあります。チェッカーはその参照の出所を必要とします。

### ファクトリ {#factories}

```verum
ready(value) -> ReadyFuture<T>             // 即座に完了
pending<T>() -> PendingFuture<T>         // 決して完了しない
lazy(|| compute()) -> Lazy<F, T>           // 遅延クロージャ
```

### コンビネータ（`FutureExt` でも利用可能） {#combinators-also-available-on-futureext}

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // Result<T, E> を返す子タスク向け
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // Err 時にフェイルファスト
select(fut1, fut2)             -> Select2                 // 最初に完了したものが勝者
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // 勝者の結果；敗者はキャンセル
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(duration, future)      -> Timeout<F>             // Output = Result<F.Output, TimeoutError>
timeout_ms(ms, future)         -> Timeout<F>
```

`core.async.select.select_all` は、いずれか 1 つが ready になるまで入力順に Future をポーリングします。その `value` と 0 始まりの `index` によって勝者が識別されます。`remaining` リストは、残りの Future を元の順序で呼び出し元へ引き渡します。空の入力は `SelectError.EmptyInput` を返します。

`core.async.select.try_first` は、いずれか 1 つが成功するまで入力順に各 Future を await します。成功した値を返し、ポーリングされていない Future を解放します。すべての Future が失敗した場合は、最後のエラーを伴う `TryFirstError.LastError` を返します。空の入力は `TryFirstError.EmptyInput` を返します。

`try_join_all(futures).await` は子 Future を入力順にポーリングします。いずれかの子がエラーを返すと、呼び出しは直ちにそのエラーを返し、他の子を解放します。成功時には、後の子が先に完了した場合でも値は入力順に並びます。空の入力は空のリストで成功します。

`join(left, right).await` は 2 つの入力の順序を保持します。それぞれの子が呼び出し元から渡された参照を返す場合、ペアはその 2 つの参照を保持します。どちらの参照も元の整数を指し続けます。たとえば、`41` と `32` を指す入力に対する結果を逆参照すると、合計 `73` が得られます。

ポーリングが pending の間は両方の子の生存が維持されます。次のポーリングで両方が完了すると、`join` はそれぞれの出力を返し、各子を 1 回ずつ解放します。`select` の場合、左の子が pending で右の子が `73` を返すと、結果は `SelectResult.Right(73)` になります。このポーリングが戻る時点で、両方の子の解放は完了しています。

`core.async.future.select(left, right).await` は最初に左の子をポーリングします。両方が ready の場合は `SelectResult.Left` を返し、右の子をドロップします。勝利した子は呼び出し元所有の値への参照を返すことができます。各子は、自身のフィールドおよびポーリングコンテキストへの参照をその `poll` の範囲内に留める必要があります。チェッカーがそのライフタイムを確立できない場合、呼び出しは `E312` を受け取ります。

---

## タスク {#tasks}

タスク API は [`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr) で宣言されています。`TaskId` は `Task.id()`、`JoinHandle.id()`、または `TaskId.new()` から取得し（`public id: Int` フィールドは直接または `as_int()` で読み取り可能）、`PartialEq`、`Eq`、`Hash`、および `Debug` を介して識別子を比較またはハッシュ化します。`JoinError` は `PartialEq`、`Eq`、`Debug`、および `Display` を実装しており、バリアントは `Cancelled` と `Panicked` です。

| 操作 | 結果 / 振る舞い |
| --- | --- |
| `spawn(future)` | 指定された Future に対する `JoinHandle<F.Output>` |
| `spawn_blocking(f)` | `T` を返すブロッキング関数に対する `JoinHandle<T>` |
| `spawn_detached(future)` | Join ハンドルなしでタスクを開始 |
| `yield_now()` | 協調的スケジューリング用の Future である `YieldNow` |
| `h.cancel()` | `JoinHandle` のキャンセルを要求 |
| `h.detach()` | ハンドルを切り離し、タスクを独立して実行させ続ける |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | ハンドルの `Future` 実装を介した `Result<T, JoinError>` |

ブロッキングコールバックは所有値をワーカーへ転送できます。名前付きの同期関数を渡すか、`move` クロージャを直接 `spawn_blocking` に渡してください。キャプチャされる値および結果は `Send` を実装している必要があります。たとえば、`input` が `n` が `74` に等しい `Send` レコードを所有している場合、`spawn_blocking(move || { input.n + 3 })` は `Result.Ok(77)` で完了するハンドルを生成します。呼び出し元のローカル変数への参照をキャプチャすると転送チェックに失敗します。

その `Future` 実装は join 結果を追加します。`T` が `Result<Value, WorkError>` であるタスクでは、その `Output` は `Result<Result<Value, WorkError>, JoinError>` になります。アプリケーションエラーと join エラーは異なるレイヤーに位置し、`Cancelled` と `Panicked` にはペイロードがありません。

**既知の制限事項:** `spawn` キーワードにはタスク本体の結果を直接返すコンパイラのタスクハンドル経路も存在します。あらゆるキーワードハンドルに対してライブラリレコードのメソッドや `Future.Output` を前提としたり、アノテーションを追加して取得したりすることはできません。ハンドルをコレクションやジェネリックラッパーに格納する前に、[タスク完了コントラクト](/ja/docs/cookbook/async-basics#task-results-and-join-errors)を参照してください。

### `JoinSet<T>` — 動的タスクコレクション {#joinset-dynamic-task-collection}

`JoinSet` は `core.async.task` から明示的にマウントしてください（`core.async` ルートはこれを再エクスポートしません）：

```verum
mount core.async.task.JoinSet;

let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// `JoinSet<T>` 自体が Future — `implement<T> Future for JoinSet<T>` であり、
// `Output = Result<T, JoinError>` となる。await すると最初に完了したタスクを
// 返し、そのタスクをセットから削除するため、ループ条件は空判定となる。
// `join_next` は存在しない。
// `len()`、`cancel_all()`、および `detach_all()` も公開されている。
while !set.is_empty() {
    let res = set.await;
    match res {
        Result.Ok(value) => ...,
        Result.Err(JoinError.Cancelled) => ...,
        Result.Err(JoinError.Panicked)  => ...,   // ペイロードなし
    }
}
```

---

## チャネル {#channels}

### MPSC — `Sender<T>` / `Receiver<T>` {#mpsc-sender-receiver}

各エンドポイントはアフィン（affine）です。送信側をレコードへムーブすると、その送信側の所有権がレコードへ移ります。2 つの所有者が送信する必要がある場合は `tx.clone()` を呼び出してください。1 つの送信側をドロップしても、他のピアは接続されたままです。最後の送信側がドロップされた後、受信側はキュー内のメッセージをドレインでき、その後 `try_recv()` は `TryRecvError.Disconnected` を報告します。受信側をドロップすると、`try_send(value)` は未送信の値を `TrySendError.Disconnected(value)` に格納して返します。

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // 無制限（unbounded）（`core.async`）
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)        // （`core.async.channel`）
unbounded_channel<T>()                                  // `core.async.channel` 内のエイリアス
bounded_channel<T>(cap)                                 // `core.async.channel` 内のエイリアス

// 同期 API
tx.send(value)  -> Result<(), SendError<T>>               // 有界チャネルが満杯ならブロック（futex）
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // デッドライン付き

// 非同期 API — waker ベースのバックプレッシャーで await 可能
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token).await                  // Result<(), CancellableSendError<T>>
tx.closed() -> ChannelClosed<T>                           // Future<()>；クローズ時に完了

// 状態確認
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// 受信側（Future<Output = Maybe<T>> と AsyncIterator<Item = T> も実装）
rx.recv() -> Maybe<T>                                     // 同期ブロッキング
rx.recv_fut() -> RecvFut<T>                               // 明示的な非同期 Future
rx.recv_cancellable(&token).await                         // Result<Maybe<T>, CancellationError>
rx.recv_many(&mut buf, max) -> Int                        // 1 回のロックで buf へバッチドレイン
rx.recv_batch(max) -> List<T>                             // List<T> を返すバッチドレイン
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected
rx.close() / rx.len() / rx.is_empty() / rx.is_closed()

// Receiver は Stream<Item = T> を実装 — `for await msg in rx { ... }` や
// すべての StreamExt コンビネータ（map、filter、take など）と組み合わせて動作。
```

### 非同期バックプレッシャー {#async-backpressure}

送信側エンドポイントはクローン可能です。受信側エンドポイントは 1 つの所有者が持ち、ムーブ可能です。有界チャネルは空きがあるとき、`send_async(value)` を直ちに受け入れます。即座に完了する送信は waker をクローンせずに完了します。キューが満杯のとき、ポーリングは送信側の waker を登録します。登録中に空きができた場合、または受信側がクローズした場合は、送信側は再ポーリングをスケジュールします。メッセージが取り出されると、待機中の送信側が起床されて再試行します。pending の送信をドロップすると、その登録が削除されます。

`rx.recv_fut()` を呼び出すたびに、独自の wake 登録を持つ Future が作成されます。同じエンドポイント上で複数の受信 Future が待機できます。そのうちの 1 つをドロップすると、その待機だけがキャンセルされ、他のリーダーは登録されたまま残ります。pending の受信を再度ポーリングすると、waker が置き換えられます。バッファリングされたメッセージは 1 回だけ配信され、クローズされてドレイン済みのチャネルは `Maybe.None` を返します。どちらの ready 経路でも waker のクローンはスキップされます。

受信側をクローズすると、待機中の送信が起床されます。次のポーリングでは元の未送信の値を含む `Result.Err(SendError(value))` が返されます。メッセージに格納された参照は、参照先のライフタイムを保持します。すでにキューに入っているメッセージは受信側で引き続き利用可能です。同期的な `send(value)` は、OS の wait word を使用して同じ容量条件で待機します。

### キャンセル統合 {#cancellation-integration}

どちらの非同期バリアントも `*_cancellable` を介して `&CancellationToken` パラメータを受け取ります。トークンが発火すると、Future は直ちに `Err(CancellationError)` または `Err(CancellableSendError.Cancelled(..))` で解決し、waker の登録を解除して制御を返します。パターンは次のとおりです。

```verum
select {
    msg = rx.recv_cancellable(&shutdown).await => match msg {
        Ok(Some(v)) => handle(v),
        Ok(None)    => return,   // チャネルがクローズされた
        Err(_)      => return,   // shutdown が発火した
    },
    _ = idle_timeout.await => return,
}
```

### ワンショット — `oneshot<T>()` {#one-shot-oneshot}

```verum
mount core.async.channel.{oneshot, RecvError};

async fn one_reply() -> Result<Int, RecvError> {
    let (sender, receiver) = oneshot<Int>();
    let _ = sender.send(73);
    receiver.await
}
```

各エンドポイントには 1 つの所有者が存在します。`oneshot<T>()` は、値の公開（`OneshotSender.send`）、送信側ドロップによるクローズ（`Drop for OneshotSender<T>`）、受信側のポーリング（`Future for OneshotReceiver<T>`）、および受信側ドロップ（`Drop for OneshotReceiver<T>`）を単一の状態ロックの下で同期するため、送信側が公開している最中に並行呼び出し元が偽の `RecvError` を観測することはなく、送信された値は最大 1 回だけ消費されます。未送信の送信側をドロップすると待機中の受信側が `Err(RecvError)` で起床されます。受信側がすでにドロップされている場合、`send(value)` は未送信の値を `Err(value)` として返します。`OneshotReceiver` をドロップすると保留中のウェイカーと未消費の送信値の両方が即座に解放され、すべてのウェイカーコールバックおよびペイロードやウェイカーのドロップはミューテックスガードの外側で実行されます。

### ブロードキャスト（MPMC） — `broadcast_channel` {#broadcast-mpmc-broadcastchannel}

```verum
broadcast_channel<T>(capacity) -> (BroadcastSender<T>, BroadcastReceiver<T>)
broadcast_channel_with<T>(capacity, policy) -> (BroadcastSender<T>, BroadcastReceiver<T>)

// 送信側
tx.send(value) -> Result<Int, BroadcastSendError<T>>      // リスナー数を返す
tx.clone() -> BroadcastSender<T>                           // マルチプロデューサー
tx.subscribe() -> BroadcastReceiver<T>                     // 現時点から開始する新しい受信側
tx.receiver_count() -> Int
tx.sender_count() -> Int
tx.is_closed() -> Bool
tx.close()

// 受信側 — Future と Stream の両方を実装
rx.recv() -> BroadcastRecv<T>                              // await 可能な Future
rx.recv_cancellable(&token) -> Result<Result<T, BroadcastRecvError>, CancellationError>
rx.try_recv() -> TryRecvResult<T>                          // Value/Empty/Closed/Lagged
rx.len() -> Int
rx.is_empty() -> Bool
```

### ラグポリシー — `LagPolicy` {#lag-policies-lagpolicy}

リングバッファが未読メッセージを上書きした後、受信側が次にポーリングまたは `try_recv()` を呼び出すと、そのラグポリシーが適用されます。

| バリアント | セマンティクス |
|---|---|
| `LagTolerant`（デフォルト） | `BroadcastRecvError.Lagged(n)` を返し、利用可能な最古のメッセージへ進みます。 |
| `DropOldest` | 暗黙のうちに進み、`Lagged` を返しません。送信側がブロックされることはありません。 |
| `DropSlowReceiver` | その購読をクローズし、アクティブな受信側カウントを 1 回デクリメントします。以降の受信は `Closed` を返します。 |

各エンドポイントはアフィンです。新しい束縛に代入するとハンドルが転送されます。2 つ目のプロデューサーには `tx.clone()` を、独自のカーソルを持つ受信側には `tx.subscribe()` を呼び出してください。新しい受信側は現在の公開位置から開始します。

各受信は公開された値の型付きコピーを取得します。`Text` のリーダーは自身のテキストを所有し、`Shared<T>` のコピーは同じアロケーションを保持します。アフィンオブジェクトへのアクセスをファンアウトするには、それへの `Shared<T>` ハンドルを公開してください。ブロードキャストチャネルからラップされていないアフィン値を読み取ると、所有権チェックに失敗します。

`BroadcastReceiver<T>` は `Future<Output = Result<T, BroadcastRecvError>>`（直接 `.await`）と `Stream<Item = Result<T, BroadcastRecvError>>`（for-await ループおよびコンビネータ）の両方を実装します。最後の送信側をドロップするとチャネルがクローズされ、待機中の受信側が起床されます。各受信側は `Closed` を観測する前に残りの値をドレインできます。waker は、チャネルが公開ロックおよび登録ロックを解放した後に実行されます。

---

## ストリーム {#stream}

```verum
type Stream is protocol {
    type Item;
    fn poll_next(&mut self, cx: &mut Context) -> Poll<Maybe<Self.Item>>;
}
type IntoStream is protocol { ... };
type StreamExt is protocol extends Stream { ... };
```

`StreamNext.new(&mut stream)` は次の要素に対する Future を作成します。pending ポーリングの後にこの Future をドロップすると、ストリームへの借用が解放されます。新しい Future で同じストリームのポーリングを再開できます。

### ファクトリ {#factories-1}

```verum
iter(iterator) -> StreamIter<I>              // I: Iterator が必要
once(item) -> StreamOnce<T>
once_future(fut) -> OnceFuture<Fut>
empty<T>() -> StreamEmpty<T>
repeat(item) -> StreamRepeat<T>              // 無限 (T: Clone)
stream_repeat_n(item, n) -> StreamRepeatN<T>
from_fn(|| produce_next()) -> StreamFromFn<F>
poll_fn(|cx| ...) -> StreamPollFn<F>
stream_unfold(initial, step) -> StreamUnfold<St, F, Fut>
interval(period_ms: Int) -> StreamInterval   // 軽量なストリーム用プレースホルダー。時間指定のインターバルには core.async.interval.interval(Duration) を使用
```

`once_future(fut)` は `Pending` の後も同じ Future をポーリングし続けます。完了時に要素を 1 つ生成し、以降のポーリングではストリームの終端を返します。渡された Future はストリームがドロップされるまで生存します。

`stream_repeat_n(item, n)` は最初の `n - 1` 個の要素に対して `clone()` を呼び出し、最後のポーリングで格納された値をムーブアウトします。0 以下のカウントは正確なサイズヒントがゼロの空ストリームになります。

`stream_unfold(initial, step)` は現在の状態で `step` を呼び出し、返された Future をポーリングします。`Maybe.Some((item, next_state))` は要素を生成して次の状態を保存します。各カーソルは `Pending` を跨いで自身のステップを保持します。カーソルをドロップすると、pending のステップもドロップされます。ステップが `Maybe.None` を返すと、以降のポーリングではファクトリを再度呼び出すことなく枯渇を報告します。

### アダプタ（新しいストリームを返す） {#adapters-return-new-streams}

`first.chain(second)` は同じ要素型を持つ 2 つのストリーム型を受け付けます。最初のストリームが `Pending` を返している間、2 番目のストリームはアイドル状態に保たれます。その時点でアダプタをドロップすると両方のカーソルが解放されます。最初のストリームが枯渇を報告すると、アダプタはそれをドロップし、同じ呼び出し内で 2 番目のストリームをポーリングします。

peekable ストリームは、`poll_next` が呼び出し元へ転送するまで ready 要素を保持します。`peek` を繰り返し呼び出すと同じ要素を借用します。カーソルをドロップするとバッファリングされた要素が解放されます。カーソルはストリーム終端もキャッシュします。`Pending` の後、次の `peek` はソースを再度ポーリングします。

`then(make)` はマップされた Future を一度に 1 つずつポーリングします。その Future が `Pending` を返した場合、次のポーリングでは別のソース要素を要求する前にその Future を再開します。アダプタをドロップすると、pending の Future が解放されます。

pending のソースはスキップカウントを変更しません。入力 `3`、`5`、`7`、`9` に対して、`skip(2)` は `7` と `9` を生成します。要素が `6` 未満かをテストする `skip_while` 述語は `3`、`5`、`7` を検査し、`7` と `9` を生成して 3 回の述語呼び出しで終了します。

`intersperse(separator)` は隣接する要素の間にセパレータのクローンを挿入して生成します。`2` を生成し、一時停止した後に `3` と `5` を生成するソースに対して `0` をセパレータとして使うと、`2, 0, 3, 0, 5` が生成されます。セパレータを生成した後、アダプタは呼び出し元が再度ポーリングするかカーソルをドロップするまで次の要素を保持します。

`fuse()` は最初のストリーム終端でソースをドロップします。以降のポーリングでは即座に `Poll.Ready(Maybe.None)` を返します。ソースが pending の間にカーソルをドロップした場合も、ソースが解放されます。

`filter`、`take_while`、`find`、`any`、および `all` は、利用可能な各要素を共有参照として述語に渡します。pending のソースは述語を呼び出しません。`41`、`6`、`8` のストリームに対して偶数判定の述語を使うと、`filter` は順に `6` と `8` を生成します。同じ入力で、`find` は 2 つの要素を検査した後に `6` を返します。`take_while` は `41` で停止し、それ以降のポーリングでは述語は呼び出されません。

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(count, per: Duration)   s.debounce(duration)   s.chunks(n)
```

`flatten()` は外側の各要素に対して `into_stream()` を 1 回呼び出します。`Pending` を跨いで内側のカーソルを保持し、次の外側の要素へ進む前に内側のカーソルを完了までポーリングします。アダプタをドロップすると、アクティブな内側カーソルもドロップされます。`flat_map(f)` は外側の各要素に `f` を適用し、その結果をストリームに変換し、そのカーソルを `Pending` を跨いで保持します。

`inspect` は各 ready 要素を観測し、その後変更せずにそのまま生成します。入力 `2`、`3`、`5` に対して、`10` から開始して各要素を加算し `Maybe.Some(total)` を返す `scan` コールバックは、`12`、`15`、`20` を生成します。ソースのポーリングが pending の間は、どちらのコールバックも呼び出されません。

`buffered(capacity)` は最大 `capacity` 個の要素を先読みし、ソース順で生成します。容量は正の値でなければなりません。ソースが `Pending` を返した場合でも、アダプタはバッファリングされた要素を生成できます。ストリームの終端を報告する前にバッファをドレインします。

`StreamExt` には `buffer_unordered` や `timeout_each` メソッドはありません。要素ごとのデッドラインを設ける場合は、各 Future を `timeout` でラップしてください。

### コンシューマ（終端操作） {#consumers-terminal}

```verum
s.next(&mut self) -> StreamNext<Self>           // Future<Output = Maybe<Self.Item>>
s.for_each(|x| side_effect(x))
s.fold(init, |acc, x| ...) -> StreamFold<Self, B, F>
s.reduce(|a, b| ...) -> StreamReduce<Self, F>
s.collect<C>() -> StreamCollect<Self, C>
s.find(|x| pred) -> StreamFind<Self, P>
s.find_map(|x| ...) -> StreamFindMap<Self, F, B>
s.any(|x| pred) / s.all(|x| pred)
s.count() / s.first() / s.last() / s.nth(n)
s.min() / s.max() / s.sum() / s.product()
```

`StreamExt.next(&mut self)` は `Output` が `Maybe<Self.Item>` である `StreamNext<Self>` Future を返します（`StreamExt` には `try_next` メソッドは存在しません。失敗し得るストリームについては `Maybe.Some` 内に返される `Result<T, E>` をマッチしてください）。

`for_each_concurrent(limit, f)` は各要素に対して `f` を呼び出し、返された Future をポーリングする Future を返します。各 Future は `()` を返す必要があります。未完了の Future の数を制限するには正の `n` を指定した `Maybe.Some(n)` を使用します。`Maybe.None` はその数を無制限にします。

ソースが `Pending` を返した場合、実行中の子 Future がなくてもコンシューマは pending のまま留まります。ソースが終了し、すべての子タスクが完了した時点で完了します。一部のコールバックでは、コンパイラが `StreamForEachConcurrent.poll` への繰り返しの呼び出しを `E312` で拒否する場合があります。ポーリングロジックは `core/async/stream.vr` にあります。

### 例 {#example}

```verum
mount core.async.interval.interval;
mount core.async.stream.StreamExt;

async fn monitor(sensor: &Sensor) using [Logger] {
    let mut s = interval(1.secs())
        .map(|_| sensor.read())
        .filter(|r| r.is_ok())
        .map(|r| r.unwrap())
        .filter(|v| v.delta() > 0.01)
        .throttle(1, 5.secs());

    while let Maybe.Some(reading) = s.next().await {
        Logger.info(f"reading: {reading}");
    }
}
```

---

## ジェネレータ {#generators}

`core.async.generator` のコンストラクタはオンデマンドで要素を生成します。すべての同期ジェネレータ型（`Generator<T>`、`FnGenerator<T, F>`、`UnfoldGenerator<T, St, F>`、`RangeGenerator`、`RepeatGenerator<T>`、および `SuccessorGenerator<T, F>`）は `Iterator` と `IntoIterator` の両方を実装しているため、`for` ループで直接駆動できます。`Generator.from_fn` または `generator_from_fn` に渡された同期コールバックは、それぞれの `Maybe.Some(item)` を生成します。最初の `Maybe.None` でコールバックとそのキャプチャが解放されます。`AsyncGenerator.from_fn` は `fn(&mut Context) -> Poll<Maybe<T>>` シグネチャを持つポーリングコールバックを受け取ります。このコールバックは各ポーリング時に呼び出し元のコンテキストを受け取ります。`Pending` はコールバックを生かし続け、`Ready(None)` はストリームを終了します。`close()` はアクティブなコールバックを早期に解放します。以降のポーリングでは枯渇が報告されます。

| コンストラクタ | シーケンス |
| --- | --- |
| `generator_range(start, end)` | `start` から排他的上限 `end` 未満までの整数。空の範囲または降順の範囲は要素を生成しません。 |
| `generator_repeat(value)` | `close()` が解放するまでシード値のクローンを生成し続けます。 |
| `generator_successors(first, step)` | 最初にシード値、続いて `step` の連続した結果。要素は `Copy` を実装し、コールバックは値渡しで受け取ります。 |
| `generator_unfold(initial, step)` | 各呼び出しは状態の所有権を受け取り、`(item, next_state)` を返します。これはアフィンな状態を受け付けます。 |

```verum
mount core.async.generator.generator_successors;

fn double(n: Int) -> Int { n * 2 }

fn first_four_powers() -> Int {
    let mut total = 0;
    for n in generator_successors(1, double) {
        total = total + n;
        if n == 8 { break; }
    }
    total
}
```

`first_four_powers()` は 15 を返します。`for` ループはコールバックを保持するイテレータを複数の要素にわたって駆動できます。キャプチャを持たない名前付き関数であっても、同じコールバック保持ローカル変数に対する 2 つの独立した `next()` 式はライフタイムチェック中に拒否されることがあります。

範囲ジェネレータでは、`filter` と `map` の連鎖がメソッドルックアップ中に失敗する場合があります。`take` アダプタをリストへ収集する処理は、`FromIterator` の解決時にインタープリタで失敗する場合があります。

### ジェネレータ関数構文 {#generator-function-syntax}

`fn*` で宣言されたジェネレータ関数は中断可能な言語フレームを使用します。バイトコードインタープリタは、`fn* numbers(seed: Int) -> Int { yield seed; }` のような関数の最初の再開時に `incompatible owned parameter calling conventions` で拒否する場合があります。上記のコンストラクタ形式は通常のイテレータおよびストリームメソッドを通じて実行されます。[ジェネレータの構文と例](/ja/docs/cookbook/generators)を参照してください。

```verum
fn* fibonacci() -> Int {
    let (mut a, mut b) = (0, 1);
    loop {
        yield a;
        (a, b) = (b, a + b);
    }
}

for n in fibonacci().take(10) {
    print(f"{n}");
}
```

- `fn* name(...) -> T` — 同期ジェネレータ；`Iterator<Item=T>` を返します。
- `async fn* name(...) -> T` — 非同期ジェネレータ；`AsyncIterator<Item=T>`（`Stream<T>`）を返します。

ジェネレータ内部では次のように記述します。

```verum
yield value;                // 値を送出
// 値なしの `return` でジェネレータを終了
```

非同期ジェネレータは `.await` をサポートします。

```verum
// `Http.get_streaming` および `body.next_chunk()` は存在しない —
// `Response` はボディを `List<Byte>` フィールドとして保持しており、レスポンスを
// 手にした時点で完全に受信済みである。ジェネレータが使える `.await` は
// リクエスト自体である。
async fn* stream_events(url: &Text) -> Event using [Http] {
    let resp = Http.get(url).await?;
    for e in parse_events(resp.body_bytes()) {
        yield e;
    }
}

for await event in stream_events("wss://…") {
    handle(event);
}
```

---

## Nursery — 構造化並行性 {#nursery-structured-concurrency}

```verum
public type NurseryOptions is {
    timeout:   Maybe<Duration>,
    max_tasks: Maybe<Int>,
    on_error:  NurseryErrorBehavior,         // フィールド名は表層構文と一致
};

public type NurseryErrorBehavior is CancelAll | WaitAll | FailFast;

public type NurseryError is
    | Single(Heap<Error>)                    // 単一タスクの失敗
    | Multiple(List<Heap<Error>>)            // WaitAll が収集した複数の失敗
    | Timeout { pending_count: Int, completed_count: Int }
    | Closed
    | Cancelled
    | Panic(Text)
    | TaskLimitExceeded { limit: Int, attempted: Int };

// ビルダー
implement NurseryOptions {
    public fn new() -> Self;
    public fn default() -> Self;                                   // new のエイリアス
    public fn with_timeout(self, timeout: Duration) -> Self;
    public fn with_timeout_ms(self, ms: Int) -> Self;
    public fn with_max_tasks(self, max: Int) -> Self;
    public fn with_error_behavior(self, behavior: NurseryErrorBehavior) -> Self;
}

// スコープ付き標準ライブラリ関数:
public async fn with_nursery<T, F: fn(Shared<Nursery>) -> T>(
    options: NurseryOptions,
    f: F,
) -> Result<T, NurseryError>;

public async fn with_nursery_timeout<T, F: fn(Shared<Nursery>) -> T>(
    duration: Duration,
    f: F,
) -> Result<T, NurseryError>;
```

`with_nursery` はコールバックに `Shared<Nursery>` を渡します。アクティブなランタイムへ子タスクを送信するには `scope.get().try_spawn(future)` を呼び出します。Future とその出力は `Send` を満たす必要があります。呼び出しが成功すると、結果を await したり `abort()` でキャンセルを要求したりするための `TaskHandle<T>` が返されます。そのハンドルをドロップしても、nursery は引き続き子タスクの管理責任を負います。

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

ハンドルのすべてのコピーは同じ受け入れ状態を観測します。通常のスコープ完了後、`try_spawn` は `NurseryError.Closed` を返します。キャンセル時は `NurseryError.Cancelled` を返します。設定された並行数上限に達すると、`NurseryError.TaskLimitExceeded { limit, attempted }` を返します。簡易メソッドの `spawn` はこれらの失敗時にパニックします。

### レキシカル nursery に対するデッドライン {#a-deadline-on-a-lexical-nursery}

インタープリタでは、この関数は 504 を返します。スリープ中のタスクは次のサスペンドポイントで割り込まれ、nursery は戻る前にそのタスクの終了を待機します。バジェットは整数ミリ秒を使用します。ブロッキング操作によって待機時間が延びる場合があります。

```verum
mount core.async.nursery.NurseryError;
mount core.async.timer.sleep_ms;

async fn read_part() { sleep_ms(650).await; }

public async fn probe_batch_status() -> Int {
    nursery(timeout: 140) {
        spawn read_part();
        200
    } recover |fault| {
        match fault {
            NurseryError.Timeout { .. } => 504,
            _ => 500,
        }
    }
}
```

### 保証 {#guarantees}

- スコープ付き関数は、受け入れられたすべてのプロデューサーが終了、失敗、またはキャンセルを受け入れるまで待機します。直接所有している `Nursery` をドロップすると、残りの子タスクに対してキャンセルが要求されます。
- `spawned_count()` は受け入れ数をカウントします。`pending_count()` および `completed_count()` は、結果の消費とは独立してプロデューサーの終了状態を反映します。
- `CancelAll` は最初に観測された失敗で兄弟タスクのキャンセルを要求します。`WaitAll` はすべての失敗を収集します。`FailFast` は最初に観測された失敗を保持した上で、戻る前に残りの子タスクをキャンセルしてドレインします。
- タイムアウトは待機中および完了済みのカウントを記録してキャンセルを開始します。その後、スコープ付き関数は残りのプロデューサーが終了するまで待機します。
- スポーンされたタスクはコンテキストスタックを継承します。

---

## キャンセル {#cancellation}

協調的キャンセルは `core.async.cancellation` によって実装されています。キャンセルされたタスクは、*キャンセルポイント*（キャンセル対応 Future に対する `.await`、明示的な `throw_if_cancelled` チェック、または `CancelScope` の終了）に到達するまで実行を続けます。

### コア型 {#core-types}

```verum
// キャンセルフラグのソース
CancellationTokenSource.new()
CancellationTokenSource.linked_to(&parent)            // 静的コンストラクタ；親から伝播する子ソース
  .token()     -> CancellationToken                  // オブザーバーハンドル（クローンが低コスト）
  .cancel()                                          // デフォルトの CancelReason.Cancelled でキャンセル
  .cancel_with(reason)
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>

// 共有フラグを観測またはキャンセルするためのハンドル
token: CancellationToken
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .throw_if_cancelled() -> Result<(), CancellationError>
  .cancelled() -> CancelledFuture                    // Future<Output = CancelReason>
  .register(fn()) -> Registration                    // 同期コールバック；RAII で登録解除
  .child_source() -> CancellationTokenSource          // 伝播ツリー
  .combine(&[t1, t2, ...]) -> CancellationToken       // いずれかが発火する集約（静的関数）
  .with_timeout(Duration) -> CancellationToken        // 自動キャンセル（静的関数）
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // 番兵；決して発火しない
```

`CancellationTokenSource.token()` は所有権付きのオブザーバーを返します。ソースと一緒に返すことも、ソースがスコープを抜けた後に保持し続けることもできます。`core.net.shutdown.GracefulShutdown.token()`（`core.async.cancellation` ではなく [`core.net`](/ja/docs/stdlib/net) 内）が返すトークンも、コントローラを借用することなくフラグを共有します。

### 共有状態 — `CancellationFlag` {#shared-state-cancellationflag}

`CancellationFlag` は、1 つのキャンセルグループ内のすべての `CancellationToken`、`CancellationTokenSource`、および `CancelScope` の間で `Shared<CancellationFlag>` を介して共有される公開アトミック状態レコードです。

| メソッド | シグネチャ | 振る舞い |
|---|---|---|
| `CancellationFlag.new` | `fn new() -> CancellationFlag` | 空の待機者、コールバック、および弱参照子レジストリを持つアクティブ（未キャンセル）なフラグを作成します。 |
| `is_cancelled` | `fn is_cancelled(&self) -> Bool` | キャンセル状態ワードに対するロックフリーの `Acquire` チェックを実行します。 |
| `reason` | `fn reason(&self) -> Maybe<CancelReason>` | 最初に確定したキャンセル理由のクローンを返します。アクティブな間は `Maybe.None` を返します。 |
| `cancel_with` | `fn cancel_with(&self, r: CancelReason) -> Bool` | アクティブからキャンセル済みへ 1 回だけ遷移させ、待機者、同期コールバック、および弱参照子フラグをロック外でドレインし、最初に遷移させた呼び出し元に対してのみ `true` を返します。 |

`CancellationToken` は `Clone` を実装しています。元とコピーは、`Maybe<CancellationToken>` 内でコピーされた場合を含め、1 つのキャンセルフラグを共有します。これらのハンドルのいずれかで `cancel()` を呼び出すと、すべてのハンドルで `is_cancelled()` が true になります。別の `CancellationToken.new()` は独自のフラグを持ちます。

### 構造化された理由 {#structured-reasons}

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

`CancelReason` は `Clone`、`Display`、`Debug`、`PartialEq`、および `Eq` を実装しており、`message(&self) -> Maybe<&Text>` と `is_timeout(&self) -> Bool` を公開しています。
キャンセルされた親の子には、親自身の理由ではなく `ParentCancelled` が渡されます。これにより、構造化された追跡可能性が明示的になります。

### await 可能な統合 {#awaitable-integration}

`token.cancelled()` はトークンの `CancelReason` で完了する `CancelledFuture` を返します。`select` と組み合わせて使用します。

```verum
select {
    r   = work().await            => Result.Ok(r),
    res = token.cancelled().await => Result.Err(res),
}
```

同等の waker で pending のポーリングを繰り返した場合、登録は 1 つに維持されます。データアドレスまたは wake コールバックが変化すると、次のポーリングで以前の waker が置き換えられます。トークンをキャンセルすると、現在の waker が 1 回起床されます。pending の Future をドロップすると、その登録が削除されます。

### 同期コールバックブリッジ — `Registration` {#sync-callback-bridge-registration}

```verum
let reg = token.register(|| close_file_handle(fd));
// ... 作業を実行 ...
// `reg` のドロップはキャンセルが発火する「前」に登録解除する。すでにキャンセルが
// 発生していた場合、コールバックは `register()` 内で同期的に実行される。
```

### スコープ付きキャンセル — `CancelScope` {#scoped-cancellation-cancelscope}

```verum
let scope = CancelScope.new();
let token = scope.token();
spawn worker(token.clone());
// ... 作業 ...
// `scope` をドロップすると `token` がキャンセルされる（`scope.dismiss()` が呼ばれていない場合）。
```

スコープのバリアントは次のとおりです。

```verum
CancelScope.new()                              // ドロップ時に自動キャンセル
CancelScope.linked_to(&parent_token)           // 子ソースパターン
CancelScope.with_timeout(Duration)             // 自動キャンセル + タイムアウト
scope.dismiss()                                // ドロップ時のキャンセルをオプトアウト
scope.cancel()                                 // 明示的キャンセル
```

### 伝播ルール（規範） {#propagation-rules-normative}

1. **親 → 子**: `source.cancel()` は `child_source()` / `linked_to()` でリンクされたすべてのトークンに伝播します。子は `CancelReason.ParentCancelled` で発火します。
2. **結合**: `CancellationToken.combine(&inputs)` から作られたトークンは、いずれかの入力が発火したときに発火します。
3. **べき等性**: キャンセル後の後続の `cancel_with()` 呼び出しは何も行いません（no-op）。最初の呼び出しの理由が優先されます。
4. **登録されたコールバックと waker** はロック下でドレインされ、その後ロックを保持しない状態で呼び出されます（再入なし）。
5. **ドロップされた登録 / Future** は自動的に登録解除されます。

## 非同期シグナル購読 — `core.signal` {#async-signal-subscription-core-signal}

Linux および macOS では、`ctrl_c()`、`terminate()`、`hup()` はそれぞれ SIGINT、SIGTERM、SIGHUP を待機します。3 つすべてが `Result<(), SignalStreamError>` を返します。複数のシャットダウンシグナルを処理するサービスでは、返されたシグナルを使ってリロードするか終了するかを判断できます。

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

繰り返しの通知を受け取るには、`signal_stream(&signals)?` によって `Result<Signal, SignalStreamError>` の `AsyncIterator` を作成します。各サブスクライバーは配信を独立して観測でき、同じシグナルの連続到着は統合（coalesce）される場合があります。[シグナル購読リファレンス](./signal.md)を参照してください。

## タイマー {#timers}

単調増加の非同期タイマーは `core.async.timer` に、周期的なインターバル型は `core.async.interval` に配置されています（`core.async.timer` にも `TimerInterval` があります）。

### Sleep、delay、および timeout（`core.async.timer`） {#sleep-delay-and-timeout-core-async-timer}

**`delay` および `timeout` は、第 1 引数に `duration`、第 2 引数に `future` を取る**点に注意してください。

```verum
sleep(duration: Duration) -> Sleep                     // Future<Output = ()>
sleep_ms(ms: Int) -> Sleep
sleep_secs(secs: Int) -> Sleep
sleep_until(deadline: Instant) -> SleepUntil           // Future<Output = ()>
poll_deadline(deadline: Instant, waker: &Waker) -> Poll<()>

delay<F: Future>(duration: Duration, future: F) -> Delay<F>             // Output = F.Output
timeout<F: Future>(duration: Duration, future: F) -> Timeout<F>         // Output = Result<F.Output, TimeoutError>
timeout_ms<F: Future>(ms: Int, future: F) -> Timeout<F>
```

```verum
mount core.async.timer.{timeout, TimeoutError};
mount core.time.Duration;

async fn fetch_bounded() -> Result<Text, TimeoutError> {
    timeout(Duration.from_secs(5), fetch_data()).await
}
```

### `Debounce` および `Throttle` 状態構造体（`core.async.timer`） {#debounce-and-throttle-state-structs-core-async-timer}

`Debounce` と `Throttle` は、単一の Future をラップする自由関数ではなく、状態を持つレート制御用の構造体です。

| 型 | コンストラクタとメソッド | セマンティクス |
|---|---|---|
| `Debounce` | `Debounce.new(delay: Duration)`、`trigger(&mut self)`、`is_settled(&self) -> Bool`、`async fn settled(&self)`、`reset(&mut self)` | `trigger()` を呼び出すたびに期限が `delay` だけ先送りされます。新しいトリガーなしに `delay` が経過すると `settled().await` が完了します。 |
| `Throttle` | `Throttle.new(interval: Duration)`、`try_acquire(&mut self) -> Bool`、`async fn acquire(&mut self)`、`reset(&mut self)` | `interval` あたり最大 1 回の操作を許可します。最初の呼び出しは即座に成功し、後続の呼び出しは `last_allowed + interval` まで待機します。 |

```verum
mount core.async.timer.{Debounce, Throttle};

async fn debounced_search() {
    let mut debouncer = Debounce.new(250.millis());
    debouncer.trigger();
    debouncer.settled().await;
}

async fn rate_limited_poll() {
    let mut limiter = Throttle.new(100.millis());
    limiter.acquire().await;   // 最初の呼び出しでは即座に実行
    limiter.acquire().await;   // 前回の呼び出しから 100 ms 経過するまで待機
}
```

### インターバル型の比較 {#interval-types-comparison}

`core.async` には異なる実行モデルに対応した 4 種類のインターバル型が存在します。ブロッキングループ、非同期の `.tick().await`、または合成可能な `Stream` のいずれを望むかに応じて使い分けてください。

| 型 / ファクトリ | モジュール | API 形状 | 振る舞い |
|---|---|---|---|
| `Interval` | `core.async.interval` | ブロッキング `tick(&mut self) -> Int` | `Time.sleep` を介して**呼び出し元スレッド**をスリープさせます。経過した周期数（通常は `1`、ティックがスキップされた場合は `> 1`）を返し、ドリフトなしで追いつきます。 |
| `AsyncInterval`（`interval(period: Duration)`、`interval_ms(ms: Int)`） | `core.async.interval` | `Stream<Item = ()>` | `period` ごとに `()` を生成するノンブロッキングストリーム（負の周期は `0` にクランプ）。`StreamExt` コンビネータと合成可能です。 |
| `TimerInterval` | `core.async.timer` | 非同期 `tick(&mut self).await -> Instant` | `sleep_until` を使用して各ティックの予定された単調 `Instant` を返す非同期メソッドです。コンストラクタ: `TimerInterval.new(period)` および `TimerInterval.immediate(period)`。 |
| `StreamInterval`（`interval(period_ms: Int)`） | `core.async.stream` | `Stream<Item = ()>` | `poll_next` が現在即座に `Poll.Ready(Maybe.Some(()))` を返す軽量な整数ミリ秒ストリームのプレースホルダーです。実際の時間指定ペーシングには `core.async.interval.interval(Duration)` または `TimerInterval` を使用してください。 |

### 周期的インターバル（`core.async.interval`） {#periodic-intervals-core-async-interval}

```verum
mount core.async.interval.{Interval, AsyncInterval, interval, interval_ms};
mount core.async.timer.TimerInterval;

// 1. ブロッキングスレッドティッカー（経過したティック数を返す）
fn blocking_heartbeat() {
    let mut ticker = Interval.new(500.millis());
    let elapsed_ticks = ticker.tick();
    if elapsed_ticks > 1 {
        print(f"missed {elapsed_ticks - 1} tick(s)");
    }
}

// 2. 非同期メソッドティッカー（予定された Instant を返す）
async fn async_heartbeat() {
    let mut ticker = TimerInterval.new(500.millis());
    loop {
        let _tick_at = ticker.tick().await;
        update_ui();
    }
}

// 3. ストリームベースのティッカー（StreamExt と合成可能）
async fn five_ticks() {
    interval(100.millis())
        .take(5)
        .for_each(|_| { print("tick"); })
        .await;
}
```

| 型 | コンストラクタとメソッド |
|---|---|
| `Interval` | `Interval.new(period: Duration)`、`Interval.immediate(period: Duration)`、`tick(&mut self) -> Int`、`period(&self) -> Duration`、`reset(&mut self)` |
| `AsyncInterval` | `AsyncInterval.new(period: Duration)`、`interval(period: Duration) -> AsyncInterval`、`interval_ms(ms: Int) -> AsyncInterval`、`period(&self) -> Duration`、`reset(&mut self)`、`Stream<Item = ()>` |

---

## ランタイムとエグゼキュータ {#runtime-and-executor}

```verum
type AsyncRuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type ExecutorTimeoutError is ();           // `core.async.executor`（`core.async.select` では `SelectTimeoutError` も `TimeoutError` としてエイリアス）
// ExecutionEnv は `core.async.executor` ではなく `core.runtime.env`（`core.runtime`）に存在する。

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // デッドライン付きバリアントは存在しない
```

実行中の `AsyncRuntime` 内では、`Future` に対する `.await` がその Future に waker を渡します。その Future が pending の間、ランタイムはキューに積まれたタスクと期限に達したタイマーを処理します。タスクは兄弟タスクをスポーンした直後にその `JoinHandle` を await できます。登録されたランタイムの外部では、単独の Future を await すると、協調的イールドの後にそのポーリングが継続されます。

### グローバルヘルパー {#global-helpers}

```verum
block_on(future) -> Output                 // noop_context() を用いるスタンドアロンポーリングループ；AsyncRuntime には入らない
spawn(future) -> JoinHandle<T>
current_runtime() -> Maybe<&AsyncRuntime>
```

### `LocalExecutor` {#localexecutor}

`!Send` Future 向けのシングルスレッドエグゼキュータです。

```verum
let mut exec = LocalExecutor.new();
exec.spawn_local(future);
exec.spawn_local(main_future);
// `run_until_complete(&mut self) -> Int` は Future を受け取らず、駆動した
// タスク数を返す。すべて先に spawn してから駆動すること。
// `run_until` は存在しない。
let completed = exec.run_until_complete();
```

:::warning

**既知の制限事項:** 上記の手順は、駆動すべきタスクが存在すると即座にパニックします。

```text
Panic: GetFieldNamed: receiver is not a heap object (kind=nil)
```

各呼び出しを単独で実行した場合（`new()`、単独の `spawn_local`、空のエグゼキュータに対する `run_until_complete`）はいずれも問題なく戻ります。このパニックは実際に駆動されるスポーン済みタスクが存在する場合に発生するため、そこまで踏み込まない検証ではこの API が正常であると誤認されます。`block_on` も別のエラーで失敗します: `method 'poll' not found on receiver of runtime kind Int`。

**`spawn` と `.await` による Future の駆動:**

```verum
mount core.async.{spawn};

async fn work(n: Int) -> Int { return n * 2; }

fn main() {
    let handle = spawn(async {
        let v = work(3).await;
        print(f"spawned={v}");
    });
    handle.await;
    print("joined");
}
```

```text
spawned=6
joined
```

`spawn` はハンドルを返し、そのハンドルを await することでタスクが完了まで駆動されます — 同期的な `fn main` からでも await が動作します。これが非同期タスクを駆動するためのサポート対象エントリポイントです。

:::

---

## スポーン設定 {#spawn-configuration}

`core.async.spawn_config.spawn_with_config` はアクティブなランタイムへ Future を送信し、その出力に対する `JoinHandle` を返します。Future とその出力の両方が `Send` を実装している必要があります。スケジューリングはアクティブなランタイムのデフォルトを使用します。priority、isolation、recovery、restart、timeout、および name の各設定は、この関数を通じたスケジューリングには影響しません。

```verum
fn submit<F: Future + Send>(future: F) -> JoinHandle<F.Output>
where F.Output: Send
{
    spawn_with_config(SpawnConfig.new(), future)
}
```

---

## リトライとサーキットブレーカー {#retry-and-circuit-breaker}

`execute_with_retry(f, max_attempts, backoff_ms)` は `Result<T, Text>` を返す同期操作を呼び出します。各失敗の後、基本遅延に失敗回数を掛けた時間だけ待機します。最初の成功結果または最後のエラーを返します。試行回数の予算が空の場合は即座にエラーを返します。

`execute_with_retry_config(f, config)` は指数バックオフを適用します。`RetryConfig.new` は総試行回数、ミリ秒単位の初期遅延、ミリ秒単位の最大遅延、および整数の増加係数を受け取ります。最大値は初回を含むすべての遅延に適用されます。デフォルトでは最大 3 回の試行、初期遅延 100 ms、増加係数 2、上限 5 s が設定されています。

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### サーキットブレーカー {#circuit-breaker}

`CircuitBreakerConfig.new` は、回路を開く（Open にする）連続失敗回数、ミリ秒単位のクールダウン時間、および回復中の試行呼び出しの最大回数を受け取ります。3 つの値はすべて非負でなければなりません。失敗しきい値が 0 の場合、最初の失敗で回路が開きます。試行回数制限が 0 の場合、開いた回路が回復呼び出しを受け入れなくなります。

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

クールダウン後、`is_call_allowed()` のチェックが成功するたびに 1 回の試行枠が予約されます。試行回数制限に達すると、それ以降のチェックは `false` を返します。試行が成功すると回路は閉じます（Closed）。試行が失敗すると新たなクールダウンが開始されます。回路がすでに開いている間に報告された成功は、回路を開いたままにします。

---

## 並列ヘルパー {#parallel-helpers}

これらのヘルパーはリストを入力順に消費します。`parallel_map` は入力ごとに 1 つの値を返し、`parallel_filter_map` は各 `Some` ペイロードを保持し、`parallel_for_each` は要素ごとにビジターを 1 回呼び出します。マッパーは所有値または十分な期間生存する外部引数への参照を返すことができます。インタープリタは `Shared<AtomicInt>` を値でキャプチャするビジターをサポートしています。キャプチャしたスタック変数を変更するビジターは拒否されます。

`parallel_reduce` は左畳み込みを実行し、空リストに対しては `Maybe.None` を返します。これら 4 つのヘルパーは、ワーカー数（0 を含む）に関係なく入力を逐次処理します。

`parallel_scan_exclusive`（`core.async.parallel` からマウント）は結合法則を満たす演算と初期値を受け取ります。最初の出力は初期値であり、以降の各出力にはそれより前の入力が含まれます。空リストからは空リストが生成されます。空でない場合の長さは 2 のべき乗でなければなりません。それ以外の長さではパニックします。

```verum
let inputs: List<Int> = [3, 1, 4, 1];
let doubled = parallel_map(inputs, 0, |n: Int| n * 2);
let prefixes = parallel_scan_exclusive(doubled, 0, |a: Int, b: Int| a + b);
assert(prefixes[3] == 16);
```

---

## 低レベル組み込み関数（`intrinsics.vr`） {#low-level-intrinsics-intrinsics-vr}

```verum
type ExecutorHandle is { handle: Int };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>
yield_now() -> IntrinsicsYieldNow

async_sleep_ms(ms) / async_sleep_ns(ns)     // core.intrinsics.runtime.async_ops から再エクスポート
```

`ExecutorHandle.current()` は `core.sys.common.ctx_get(0_u8)` を通じてスレッドローカルコンテキストスロット `0`（`SLOT_RUNTIME = 0`）を読み取り、そのスレッド上で `AsyncRuntime` がアクティブであれば `Maybe.Some(ExecutorHandle { handle: ptr as Int })` を、そうでなければ `Maybe.None` を返します。`ExecutorHandle.in_async_context()` は `ExecutorHandle.current().is_some()` を返します。

`future_poll_sync` は `Future` を 1 回ポーリングします。完了時は `Maybe.Some(output)` を返し、pending の間は `Maybe.None` を返します。Future は呼び出し元の `Context` から waker を受け取ります。手動ポーリングループでは、waker を生かし続け、各ポーリングでその waker からコンテキストを作成してください。借用された出力はソースのライフタイムに従います。`yield_now()` は最初のポーリングで `cx.waker().wake_by_ref()` を呼び出して `Poll.Pending` を返し、次のポーリングで `Poll.Ready(())` を返す `IntrinsicsYieldNow` Future を返します。

---

## `Waker` と `Context` {#waker-and-context}

```verum
public type affine Waker is { raw: RawWaker };
public type Context is { waker: &Waker };
public type RawWaker is { data: &unsafe Byte, vtable: RawWakerVTable };
public type RawWakerVTable is {
    clone: fn(&unsafe Byte) -> RawWaker,
    wake: fn(&unsafe Byte),
    wake_by_ref: fn(&unsafe Byte),
    drop: fn(&unsafe Byte),
};
```

| 操作 | シグネチャ / 振る舞い |
|---|---|
| `noop_waker()` | `-> Waker` — 何もしない waker を作成する |
| `noop_context()` | `-> Context` — 何もしない waker に裏付けられたポーリングコンテキストを作成する |
| `Context.from_waker(waker: &Waker)` | `-> Context` — ポーリング用に借用した waker をラップする |
| `cx.waker()` | `-> &Waker` — `Context` から waker を借用する |
| `waker.wake()` | waker を消費し、タスクをエンキューする |
| `waker.wake_by_ref()` | waker を消費せずにタスクをエンキューする |
| `waker.will_wake(&other)` | `-> Bool` — 2 つの waker が同じタスクを対象としているかを報告する |
| `waker.clone()` | `-> Waker` — 通知ハンドルをクローンする |

クローンは自身の通知ハンドルを所有し、元の waker やポーリングコンテキストよりも長く生存できます。生コールバックを実装するアダプタは `unsafe { Waker.from_raw(raw) }` を使用して waker を構築します。呼び出し元は 1 つの生存中のハンドルを譲渡し、各クローンが有効なデータおよびコールバックを保持し続けることを保証します。`wake_by_ref` はハンドルを保持します。`wake` または `drop` のいずれかがハンドルを消費します。

---

## `.await` と `spawn` におけるコンテキスト継承 {#context-inheritance-across-await-and-spawn}

- `.await` は現在のコンテキストスタックをそのまま保持します。
- `spawn` はスポーン時点で親のコンテキストスタックのスナップショットを取得します。
- `nursery { spawn ... }` — タスクは nursery のコンテキストを継承します。
- チャネルはコンテキストを伝播**しません**（純粋なデータパイプです）。

ルールについては **[言語仕様 → コンテキストシステム](/ja/docs/language/context-system)** を参照してください。

---

## `semaphore` — 協調的タスクリミッター {#semaphore-cooperative-task-limiter}

```verum
mount core.async.semaphore.AsyncSemaphore;

async fn main() {
    let sem = AsyncSemaphore.new(1);
    {
        let permit = sem.acquire().await.unwrap();
        assert_eq(sem.available_permits(), 0);
    }
    assert_eq(sem.available_permits(), 1);
    sem.close();
    assert(sem.acquire().await.is_err());
}
```

待機せずに取得を試みるには `try_acquire()` を使用します。スロットを所有する操作へパーミットを譲渡するか、`permit.release()` を呼び出して早期に返却します。`add_permits(n)` は利用可能な容量を増やします。セマフォをクローズすると新しい取得要求を拒否し、待機中のタスクを起床させます。

典型的な用途は次のとおりです。

  - 制限付きアウトバウンドファンアウト（N 個の同時 HTTP フェッチ）
  - DB コネクションプールのチェックアウト
  - 非同期 CPU バウンドタスクのレート制限（N 個の並列推論）
  - チャネルを使わないプロデューサー／コンシューマー間のバックプレッシャー

## `backoff` — リトライ遅延ポリシー {#backoff-retry-delay-policies}

```verum
mount core.async.backoff.{Backoff, BackoffStrategy};
mount core.async.timer.sleep;
mount core.time.Duration;

let mut bo = Backoff.exponential_full_jitter(
    Duration.from_millis(100),
    Duration.from_secs(30),
).with_max_attempts(5);

loop {
    match try_operation() {
        Result.Ok(r)  => return Result.Ok(r),
        Result.Err(_) => match bo.next_delay() {
            Maybe.Some(d) => sleep(d).await,
            Maybe.None    => return Result.Err(MaxAttemptsReached),
        },
    }
}
```

業界標準の 4 つの戦略があります。

| 戦略 | 計算式 | 備考 |
| -------- | ------- | ----- |
| `ExponentialNoJitter` | `base × 2^n` | 決定的 |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | AWS デフォルト |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | AWS ホワイトペーパー；大規模フリートに最適 |
| `FibonacciFullJitter` | `base × F(n+1)` にジッター適用 | より緩やかな増加 |

マイクロ秒単位のオーバーフロー保護付き整数演算を行います。`base × 2^attempt` が UInt64 をオーバーフローする値に達すると、生の値は `cap_us` で飽和します。極端に大きな `max_attempts` 値でもラップアラウンドせず、設定された上限で頭打ちになります。

---

## 非同期 I/O プロトコル（`core.async.io_protocols`） {#async-i-o-protocols-core-async-ioprotocols}

ポーリングベースの非同期 I/O プロトコルおよび所有権付きワンショット Future アダプタです（`core.io.protocols` から `IoResult`、`IoErrorKind`、および `StreamError` を再エクスポートします）。

```verum
public type AsyncRead is protocol {
    fn poll_read(&mut self, cx: &mut Context, buf: &mut List<Byte>) -> Poll<IoResult<Int>>;
};

public type AsyncWrite is protocol {
    fn poll_write(&mut self, cx: &mut Context, buf: List<Byte>) -> Poll<IoResult<Int>>;
    fn poll_flush(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
    fn poll_shutdown(&mut self, cx: &mut Context) -> Poll<IoResult<()>>;
};

public type AsyncBufRead is protocol {
    fn poll_fill_buf(&mut self, cx: &mut Context) -> Poll<IoResult<List<Byte>>>;
    fn consume(&mut self, amt: Int);
};
```

| アダプタ / ファクトリ | シグネチャ | 振る舞い |
|---|---|---|
| `ReadFuture<R>` / `read_async` | `fn read_async<R: AsyncRead>(reader: R, buf: List<Byte>) -> ReadFuture<R>` | `Future<Output = IoResult<Int>>`。`reader.poll_read(cx, &mut self.buf)` をポーリングします。 |
| `WriteFuture<W>` / `write_async` | `fn write_async<W: AsyncWrite>(writer: W, buf: List<Byte>) -> WriteFuture<W>` | `Future<Output = IoResult<Int>>`。全バイトが書き込まれるまで部分書き込みを跨いでループし、空でない入力に対するゼロバイト書き込みでは `WriteZero` を、範囲外のバイト数では `InvalidData` を報告します。 |
| `FlushFuture<W>` / `flush_async` | `fn flush_async<W: AsyncWrite>(writer: W) -> FlushFuture<W>` | `Future<Output = IoResult<()>>`。`writer.poll_flush(cx)` をポーリングします。 |

同期版の `Read` / `Write` / `Seek` / `BufRead` プロトコルおよび具象ファイル／ストリームラッパーについては [`core.io`](/ja/docs/stdlib/io) を参照してください。

---

## 非同期パニック境界（`core.async.panic_fence`） {#async-panic-boundary-core-async-panicfence}

`PanicFence<F>` は明示的な `Future` をラップし、`F.poll` 中に発生したパニックを捕捉してエグゼキュータタスクを暗黙のうちに巻き戻す代わりに `Result.Err(IntrinsicPanicInfo)` に変換します。

```verum
mount core.async.panic_fence.{PanicFence, panic_safe};
mount core.intrinsics.control.IntrinsicPanicInfo;

public type PanicFence<F: Future> is {
    inner: F,
    complete: Bool,
};

public fn panic_safe<F: Future>(future: F) -> PanicFence<F>;
// implement<F: Future> Future for PanicFence<F> {
//     type Output = Result<F.Output, IntrinsicPanicInfo>;
// }
```

- **pending 中は再試行可能:** `Poll.Pending` は完了フラグをリセットするため、後続のポーリングは通常通り内部の Future を駆動します。
- **ワンショット完了:** `Poll.Ready(Result.Ok(value))` と捕捉されたパニック（`Poll.Ready(Result.Err(info))`）のいずれもフェンスを完了させます。完了後に再度ポーリングすると `"PanicFence polled after completion"` でパニックします。
- **インプレース所有権:** フェンス自身がドロップされるまで `inner` を生かし続けるため、ready 値は `inner` や呼び出し元のコンテキストから借用できます。
- **明示的な `Future` 境界:** 明示的な `Future` 値を渡してください。通常の先行（eager）`async fn` 呼び出しは呼び出し時点で実行されるため、呼び出し側の境界が必要です。`panic_safe` はエグゼキュータ基盤全体を一律にラップするのではなく、リクエスト単位またはコネクション単位のハンドラ境界に使用してください。

---

## ランタイム診断（`core.async.diagnostics`） {#runtime-diagnostics-core-async-diagnostics}

変更サーフェスや継続のエスケープを持たない、非同期タスク状態の読み取り専用イントロスペクションスナップショットです（`core.mem.diagnostics` および `core.diagnostics` と対をなします）。

### `TaskLifecycleState` {#tasklifecyclestate}

`Display`（小文字の `"pending"`..`"failed"`）、`Debug`、`PartialEq`、および `Eq` を実装します。

| バリアント | 終端状態か | 意味 |
|---|---|---|
| `Pending` | いいえ | スポーン済みだが未ポーリング。 |
| `Running` | いいえ | エグゼキュータ上で現在実行中。 |
| `Parked` | いいえ | `Poll.Pending` を返却し、`Waker` で待機中。 |
| `Completed` | はい | 値を返して正常に終了。 |
| `Cancelled` | はい | 値を生成する前に明示的にキャンセル済み。 |
| `Failed` | はい | 実行中にパニック（メッセージは `last_error` に格納）。 |

### `TaskInfo` {#taskinfo}

`Display`（1 行のログサマリー）および `Debug`（複数行の事後分析ダンプ）を実装します。

| メンバー | シグネチャ / 型 | 説明 |
|---|---|---|
| `TaskInfo.new` | `fn new(id: TaskId, state: TaskLifecycleState, name: Text, poll_count: Int, last_error: Text) -> TaskInfo` | タスクスナップショットを構築します。 |
| `id` | `fn id(&self) -> &TaskId` | 安定したタスク識別子。 |
| `is_terminal` | `fn is_terminal(&self) -> Bool` | `Completed`、`Cancelled`、または `Failed` のとき `true`。 |
| `format_panic_context` | `fn format_panic_context(&self) -> Text` | `id`、`state`、`name`、`poll_count`、および任意の `last_error` を含む 2 スペースインデントのパニックコンテキストブロックを返します。 |

---

## 関連項目 {#see-also}

- **[sync](/ja/docs/stdlib/sync)** — 非同期コードで使用されるアトミック操作、ミューテックス、条件変数。
- **[runtime](/ja/docs/stdlib/runtime)** — `ExecutionEnv`、スーパービジョン。
- **[time](/ja/docs/stdlib/time)** — `Duration`、`Instant`、時間組み込み関数。
- **[言語仕様 → 非同期と並行性](/ja/docs/language/async-concurrency)** — 表層構文（`async fn`、`.await`、`spawn`、`nursery`、`select`）。
- **[アーキテクチャ → ランタイムティア](/ja/docs/architecture/runtime-tiers)** — エグゼキュータの内部構造。
