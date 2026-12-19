---
sidebar_position: 1
title: "async（非同期実行）"
description: "Future、タスク、チャネル、ストリーム、タイマー、nursery、select、並列ヘルパー。"
status: partial
status_detail: "適合性カバレッジは API およびバックエンドによって異なります。一部の非同期プログラムはネイティブでコンパイル・実行できますが、これはすべてのエグゼキュータ、デッドライン、キャンセル、またはクリーンアップパスのパリティを確立するものではありません。このページで記載されている LocalExecutor の手順は、駆動すべきタスクが存在すると即座にパニックし、block_on も失敗します。spawn とそのハンドルの await は動作します — LocalExecutor セクションを参照してください。"
locale: "ja"
canonicalId: "stdlib/async"
canonicalSha256: "46951bc403ce7c5f"
slug: "/ja/docs/stdlib/async"
---

# `core.async` — 非同期実行 {#core-async-asynchronous-execution}

**バックエンド検証:** インタプリタの HTTP チェックでは、バイナリレスポンス、ヘッダデッドライン、読み取り前のキャンセル、および低速に到着するヘッダ全体にわたる総デッドラインを網羅しています。同じ完全な HTTP パスはまだネイティブでは検証されていません。ネイティブチェックでは、先行評価ハンドラの成功、型付きエラー、および捕捉されたパニックを網羅していますが、一般的なキャンセルやリソースクリーンアップの正確性を確立するものではありません。[先行（eager）非同期評価](/ja/docs/language/async-concurrency#async-functions)および[ガードのライフタイム](/ja/docs/language/async-concurrency#mutex-rwlock)を参照してください。

完全な非同期ツールキット：`Future` プロトコル、エグゼキュータ、チャネル、非同期ストリーム、タイマー、構造化並行性（`nursery`）、レーシング（`select`）、サーキットブレーカ、リトライポリシー、並列ヘルパーを提供します。

## モジュールステータス {#module-status}

各 `core.async.*` モジュールには明示的な適合性ステータスが付与されており、現時点で信頼して利用できる機能と開発中の機能を区別できます。ステータスは、`verum test --interp`（Tier 0 VBC（Verum バイトコード）インタプリタ）および `verum test --aot`（Tier 1 LLVM AOT、`--test-threads 1`）の両方で `core-tests/async/<module>/` によってテストされたモジュールの API サーフェスに対する真理値表です。

| ステータス | 意味 |
|---|---|
| **complete** | **stable** が要求するすべての条件に加え、適合性インベントリが最高評価のために定めるカバレッジ基準（プロパティテストによる代数法則の固定、標準ライブラリ横断統合の検証、および該当モジュールの監査指摘事項の解消または割り当て）を満たしています。完了にはインタプリタとネイティブ AOT バックエンドの双方でのエンドツーエンド検証も必要であり、**stable** のみではこれを意味しません。 |
| **stable** | 対象スイートがインタプリタで合格しています。ネイティブカバレッジは別途明記する必要があり、このステータスはバックエンド間のパリティを確立するものではありません。[共通ステータス規約](./status-convention.md#status-keywords)を参照してください。 |
| **partial** | API の一部のみが実測カバレッジを持っています。使用する前にバックエンド固有の制限事項を確認してください。合格しているテストや ignore されていないテストがあるだけでは、本番環境での安全性保証にはなりません。 |
| **regression-only** | 上流の標準ライブラリまたは言語レベルの欠陥によりブロックされています。公開 API テストはまだ合格しておらず、バグの形状を固定するための `@ignore` 付きリグレッションテストのみが存在します。昇格するまで本番環境での使用は避けてください。 |
| **undocumented** | このリファレンスのドキュメントは規範的ですが、モジュールはまだ `core-tests/` 適合性スイートに接続されていません。現在のページはソースに基づくベストエフォートのスナップショットであり、実行時の振る舞いと乖離する可能性があります。 |
| **unverified** | このモジュールに対して適合性スイートがまだ実行されていないため、この行に実測値は含まれません。**undocumented** とは異なり、モジュールは `core-tests/` に接続済みですが、結果を要求する生存確認チェックの導入以降、結果が記録されていません。 |

| モジュール | ステータス | 適合性スイート |
|---|---|---|
| `poll.vr`          | **partial** | [core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll) — ユニット 42 件 + プロパティ 21 件 + 統合 14 件 + ガードレール用リグレッション 7 件（動作中 79 件、固定 0 件） |
| `waker.vr` | **partial** | `Waker.will_wake` はデータアドレスと 2 つの wake コールバックを比較します。クローンは元の waker と等価と判定されます。独立して構築された 2 つの `noop_waker()` 値は、インタプリタ内で非等価と判定される場合があります。[Waker 同一性テスト](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/async/cancellation/address_backed_waker.vr) |
| `future.vr`        | **partial**  | [core-tests/async/future](https://github.com/verum-lang/verum/tree/main/core-tests/async/future) — 構築、`SelectResult` バリアント、および `Maybe` 相互運用。自己駆動型の future は所有値または呼び出し元向けに保持された参照を返すことができます。ジェネリックな join および select には追加の所有権制限があります。 |
| `backoff.vr`       | **partial**  | [core-tests/async/backoff](https://github.com/verum-lang/verum/tree/main/core-tests/async/backoff) — 動作中 14 件（`BackoffStrategy` バリアント + match カバレッジ）+ 固定リグレッション 7 件（`Backoff.<ctor>` は reservoir と共有する上流の CSPRNG 組込み関数ギャップによりブロック中） |
| `task.vr`          | **partial**  | [core-tests/async/task](https://github.com/verum-lang/verum/tree/main/core-tests/async/task) — タスク ID と join エラー代数に絞ったカバレッジがあります。完全なスケジューラ実行はランタイム統合により引き続き制限されています。 |
| `diagnostics.vr`   | **partial**  | [core-tests/async/diagnostics](https://github.com/verum-lang/verum/tree/main/core-tests/async/diagnostics) — 動作中 15 件（`TaskLifecycleState` 6 バリアントライフサイクル + 分割 + 終端状態分類 + `List` ヒストグラム）。純粋なデータ型モジュールであり、ランタイム依存はありません。 |
| `cancellation.vr` | **partial** | 待機中のオブザーバは、waker を置き換えるか、ドロップ時に登録解除できます。キャンセルすると登録済みオブザーバが起床され、コールバックを呼び出す前に理由が公開されます。[キャンセルオブザーバテスト](https://github.com/verum-lang/verum/blob/main/vcs/specs/L2-standard/async/cancellation/observer_lifecycle.vr) |
| `channel.vr`       | **partial**  | [core-tests/async/channel](https://github.com/verum-lang/verum/tree/main/core-tests/async/channel) — 動作中 12 件（`TrySendError` + `TryRecvError` バリアント代数 + ペイロード回収 + リトライシグナル分類）。 |
| `broadcast.vr`     | **partial**  | [core-tests/async/broadcast](https://github.com/verum-lang/verum/tree/main/core-tests/async/broadcast) — 動作中 18 件（`BroadcastRecvError` + `TryRecvResult<T>` 4 バリアント + `LagPolicy` 3 バリアント + `Maybe` 相互運用）。 |
| `select.vr`        | **partial**  | [core-tests/async/select](https://github.com/verum-lang/verum/tree/main/core-tests/async/select) — 動作中 12 件（`Either<A,B>` + `SelectError` + レース結果の記録）。 |
| `nursery.vr`       | **partial**  | [core-tests/async/nursery](https://github.com/verum-lang/verum/tree/main/core-tests/async/nursery) — 動作中 8 件（`NurseryErrorBehavior` 3 ポリシー + 優先度/重要度の順序付け）。 |
| `spawn_config.vr`  | **partial**  | [core-tests/async/spawn_config](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_config) — 動作中 21 件（`RestartPolicy` + `IsolationLevel` + `Priority` 4 段階順序付け + 再起動可否分類）。 |
| `spawn_with.vr`    | **partial**  | [core-tests/async/spawn_with](https://github.com/verum-lang/verum/tree/main/core-tests/async/spawn_with) — 動作中 10 件（`CircuitState` 3 バリアントブレーカライフサイクル `Closed → Open → HalfOpen → Closed` + 試行可否分類）。 |
| `executor.vr`      | **partial**（設定サーフェス） | [core-tests/async/executor](https://github.com/verum-lang/verum/tree/main/core-tests/async/executor) — 設定サーフェス全体がテストされ、インタプリタでグリーンです：`RuntimeBuilder` 構築、セッターおよび完全なビルダーチェーン、`AsyncRuntimeConfig` プリセット（`default` / `cpu_bound` / `io_bound`）とセッターサーフェス、ビルダーのバルクコンテナ、およびプリセットが従う代数法則。ライブの `block_on(future)` ラウンドトリップは事前コンパイル（AOT）待ちです。 |
| `stream.vr`        | **partial**  | [core-tests/async/stream](https://github.com/verum-lang/verum/tree/main/core-tests/async/stream) — ユニット、プロパティ、統合、およびリグレッションスイートがすべてインタプリタでグリーンです。固定された振る舞いには、空 / 1 回 / 繰り返しの境界における `size_hint` 法則、ポーリングループの枯渇固着性、`stream_from_fn` によるジェネレータ駆動の終了、手動ポーリングドライバによる `List` のドレイン、ジェネリック要素型のクローンが含まれます。連鎖アダプタ（互いの上に重ねた `map` / `filter` / `take`）のカバレッジは、制約付き `implement` ブロックを介したディスパッチの後ろに延期されています。 |
| `generator.vr`     | unverified   | — ランタイム依存。エグゼキュータのテストベッド待ちで延期されています |
| `timer.vr`         | **partial**  | [core-tests/async/timer](https://github.com/verum-lang/verum/tree/main/core-tests/async/timer) — `Sleep`、`SleepUntil`、および `Delay` の構築サーフェス、`TimerInterval` の即時対初回ティックの分割、デバウンスおよびスロットル状態機械のラウンドトリップ、非単調な瞬間の拒否、代表的な間隔でのリセット後取得、および `TimeoutError` の等価性。リグレッション固定は、「既知の制限」で説明されている `Duration.from_millis` の誤ルーティングをカバーしています。 |
| `parallel.vr` | **partial**（インタプリタ） | コレクションヘルパーは要素を順番に処理します。インタプリタは所有されたキャプチャをサポートし、ビジター内の可変スタックキャプチャを拒否します。[コレクションテスト](https://github.com/verum-lang/verum/tree/main/core-tests/async/parallel) |
| `panic_fence.vr` | **partial**（インタプリタ） | 明示的な future を `panic_safe(future)` でラップします。保留中のポーリングは再試行できます。準備完了のポーリングは `Result.Ok(value)` を返し、内部ポーリング中のパニックはメッセージと任意のロケーションを含む `Result.Err(info)` を返します。どちらの結果もフェンスを完了させます。再度ポーリングするとパニックします。フェンスがドロップされるまで内部 future を保持するため、準備完了した値はそれを借用できます。[パニックフェンスライフサイクルテスト](https://github.com/verum-lang/verum/blob/main/vcs/specs/core/async/panic_fence_lifecycle.vr) |
| `semaphore.vr` | **permit lifecycle**（インタプリタ） | キューイングされた取得、キャンセル、パーミット返却、およびクローズが標準ライブラリに対してテストされています。[セマフォライフサイクルテスト](https://github.com/verum-lang/verum/blob/main/crates/verum_vbc/tests/semaphore_waiters.rs) |
| `async_iterator.vr`| **complete**（プロトコルサーフェス） | [core-tests/async/async_iterator](https://github.com/verum-lang/verum/tree/main/core-tests/async/async_iterator) — インタプリタでユニット 4 件 + プロパティ 3 件 + 統合 2 件 + リグレッション 1 件が GREEN。固定内容：両方のプロトコル（`AsyncIterator`、`IntoAsyncIterator`）がアーカイブロードパニックなしでクリーンにマウントされる；プロトコル境界ジェネリック関数がコンパイルされる（`A: AsyncIterator`、`B: IntoAsyncIterator + Clone`）；`IntoAsyncIterator` 自己変換ブランケットが `@inline-identity` 本体経由でコンパイルされる；関連型射影 `B.IntoAsyncIter` が関数境界で解決される；`List<A: AsyncIterator>` ラウンドトリップシグネチャがコンパイルされる。`Stream→AsyncIterator` ブランケット実装は上流のプロトコルリゾルバの射影簡約作業の後ろに延期されています（リゾルバが着地するまで、各 `Stream` 形状の型は所有モジュール内に独自の直接 `AsyncIterator` 実装を持ちます）。 |
| `intrinsics.vr`    | **partial**  | [ポーリングテスト](https://github.com/verum-lang/verum/tree/main/core-tests/async/intrinsics)は、準備完了ペイロード、保留中の future、および呼び出し元が提供する wake 通知をカバーしています。spawn および sleep 操作には構成済みのエグゼキュータが必要です。 |

### バックエンドカバレッジ {#backend-coverage}

基本的な先行評価（eager）非同期プログラムはネイティブ実行可能ファイルにコンパイルされます：

```verum
async fn work() -> Int { 21 }

async fn main() {
    let v = work().await;
    print(f"async={v + v}");
}
```

`verum build` はネイティブバイナリを生成し、その記録された出力は `async=42` となります。このコントロールは基本的な先行評価非同期実行を確立するものであり、完全なエグゼキュータやリソースクリーンアップの正確性を確立するものではありません。

取得されたセマフォパーミットは 1 スロットを消費します。明示的な解放とスコープ終了はいずれもそのスロットを 1 回だけ返却します。待機者はキュー順に取得します。通知された待機者がパーミットを受け取る前にドロップされた場合、次の生存している待機者が起床されます。セマフォを閉じると、待機中の取得者は `SemaphoreError.Closed` で起床されます。

## `Poll<T>` — 2 状態の代数 {#poll-the-two-state-algebra}

> **ステータス: complete**
> Tier 0（インタプリタ）および Tier 2（LLVM AOT、`--test-threads 1`）における完全な公開 API 適合性。ユニット 42 件 + プロパティ 21 件 + 統合 14 件 + ガードレール用リグレッション 7 件のテスト。`Functor` 形状上のすべての代数法則（恒等性、合成、吸収元としての `Pending`）、`Maybe` 同型ラウンドトリップ、および `Eq` / `Clone` / `Default` プロトコルが代表的な `Int` ペイロードドメイン上で網羅的に固定されています。適合性スイート：[core-tests/async/poll](https://github.com/verum-lang/verum/tree/main/core-tests/async/poll)。

標準ライブラリにおける基盤となるポーリング状態の代数です。標準ライブラリ内のすべての非同期サーフェス（`Future.poll`、`Stream.poll_next`、`AsyncIterator.poll_next`、キャンセルチェックなど）は、ホットパスの完了シグナルとして `Poll<T>` を返します。

```verum
public type Poll<T> is
    | Ready(T)      // 値とともに計算が完了した
    | Pending;      // 未完了 — 呼び出し元は再ポーリングする必要がある
```

### 述語 {#predicates}

```verum
p.is_ready() -> Bool         // O(1), インライン化
p.is_pending() -> Bool       // O(1), インライン化; is_ready ⊕ is_pending = true ∀ p
```

### 関手マップ {#functorial-map}

```verum
p.map<U, F: fn(T) -> U>(self, f: F) -> Poll<U>
```

`Pending` は吸収元です：任意の `f` に対して `Pending.map(f) == Pending` となり、クロージャは一切呼び出されません。`Ready(t).map(f)` は `Ready(f(t))` を実体化します。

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

`p.ready()` は `Maybe<T>` への規範的なブリッジです：`Ready(t) ↔ Some(t)` および `Pending ↔ None` に対応します。逆方向は下記の `From<Maybe<T>>` 実装であり、この 2 つを合わせることで観測可能なサーフェス上での `Poll<T>` と `Maybe<T>` の構造的同型を形成します。

### 変換 {#conversions}

```verum
From<Maybe<T>> for Poll<T>           // Some(t) -> Ready(t), None -> Pending
```

> **削除されたブランケット実装。** 以前の `From<T> for Poll<T>` ブランケット実装は削除されました。任意の代入 `T = Maybe<U>` の下で `From<Maybe<T>>` と重複し、実装コヒーレンスセレクタが `Poll.from(non_maybe_value)` をサイレントに `Maybe` アームへルーティングしてしまい、入力にかかわらず結果を `Poll.Pending` に潰してしまっていたためです。直接 `Poll.Ready(value)` と記述してください。これが明示的で曖昧さのない形式であり、バイト単位で同一のコードを生成します。

### `Poll<Result<T, E>>` — 非同期結果の合成 {#poll-async-result-composition}

`map_ok` / `map_err` は `Poll<Result<T, E>>` 形状上に定義されており、`Output` が `Result<T, E>` である非同期関数を中間の分解なしに合成できます。

```verum
Poll.ready_ok(t: T)   -> Poll<Result<T, E>>     // Ready(Ok(t)) の省略記法
Poll.ready_err(e: E)  -> Poll<Result<T, E>>     // Ready(Err(e)) の省略記法

p.map_ok<U, F>(self, f: F) -> Poll<Result<U, E>>      // F: fn(T) -> U
p.map_err<U, F>(self, f: F) -> Poll<Result<T, U>>     // F: fn(E) -> U
```

`Pending` は両方のアームにおいて吸収元のままです：`Pending.map_ok(f) == Pending` および `Pending.map_err(f) == Pending` となります。`Ready(Err(e)).map_ok(f) == Ready(Err(e))`（再ラップなし）であり、`map_err` についても対称です。

```verum
let p: Poll<Result<Int, Text>> = Poll.ready_ok(10);
let mid: Poll<Result<Int, Text>> = p.map_ok(|x| x + 1);
let after: Poll<Result<Int, Text>> = mid.map_ok(|x| x * 2);  // Ready(Ok(22))
```

### プロトコル実装 {#protocol-implementations}

```verum
implement<T: Eq>      Eq      for Poll<T>;     // Ready/Pending 上の構造的比較
implement<T: Clone>   Clone   for Poll<T>;
implement<T>          Default for Poll<T>;     // = Pending
implement<T: Debug>   Debug   for Poll<T>;     // "Ready(<t>)" | "Pending"
```

### 代数法則 {#algebraic-laws}

すべて `core-tests/async/poll/property_test.vr` によって固定されています：

| 法則 | 命題 |
|---|---|
| **Functor 恒等律** | `p.map(\|x\| x) == p` |
| **Functor 合成律** | `p.map(g).map(f) == p.map(\|x\| f(g(x)))` |
| **Pending は map を吸収** | `Pending.map(f) == Pending` |
| **Maybe ラウンドトリップ** | `Poll.from(p.ready()) == p` |
| **Result アーム保存** | `Ready(Err(e)).map_ok(f) == Ready(Err(e))`；`map_err` についても対称 |
| **Eq の反射律・対称律・推移律** | 2 バリアントのキャリア上の標準的な等価法則 |
| **Default 不変性** | すべてのペイロード型で `Poll.default() = Pending` |

### パターンマッチ {#pattern-matching}

`Poll<T>` は 2 つのアームで網羅的になります。一般的な複合パターンでは `Maybe` や `Result` とネストしてください：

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

`FutureExt.map` は、入力 future が `Ready` を返したときにコールバックを 1 回だけ呼び出します。たとえば、`reading` が 2 回 `Pending` を返した後に `Ready(41)` を返すとし、`adjust` が整数に `32` を加算する場合、`reading.map(adjust).await` は `73` を返します。

`FutureExt.block()` は future を消費し、ノーオペレーション（no-op）waker でポーリングします。`Pending` の後、現在のスレッドをイールド（yield）してから再度ポーリングします。連続するポーリングで進行する future に対して使用してください。起床のために I/O イベント、タイマー、またはチャネルを必要とする future には、非同期ランタイムを使用してください。

future は呼び出し元から提供された参照を返すことができます。たとえば、`source: &Int` を保持する future は、`Bool` フィールドを更新している間 `Pending` を返し、その後 `Poll.Ready(self.source)` を返すことができます。呼び出し元は、結果を使用している間、元の整数を生かし続ける必要があります。消費された future 自身のフィールドや一時的なポーリングコンテキストへの参照は、`block()` の外へ脱出できません。

具象 future が呼び出し元から提供された参照を返す場合、`.await` は `Pending` および `Ready` を通じてその参照のライフタイムを保持します。`poll` が `&self.value` を返す場合は、future をローカル束縛に保持してください。future を再度ポーリングまたは変更する前に、その参照を使用してください。

インタプリタでは、一時的な future を await すると、ポーリングが `Ready` を返すかスローしたときに 1 回ドロップされます。呼び出し元は元のスローされた値を受け取ります。名前付き future を await すると、その所有者がドロップするまで生存し続けます。

`F: Future` 型のパラメータを await すると、選択されたその `poll` メソッドが呼び出されます。ジェネリックな非同期関数は future を転送し、`F.Output` を返すことができます。呼び出し元の値を借用する結果については、結果の最後の使用までその値を生かし続けてください。ネイティブコードでは、`select` アームによってキャプチャされた参照をデリファレンスすると、現在そのアドレスが返される場合があります。

ジェネリック関数は、どの future を await するかを公開できます。たとえば、`async fn finish<F: Future>(job: F) -> F.Output { job.await }` をインポートし、呼び出し元が提供する参照を返す future で呼び出すことができます。呼び出し元は、選択された `poll` がその参照を返すという証拠を必要とします。消費された future やその一時的なポーリングコンテキストの内部を指す結果は `E312` を受け取ります。別のフォールバック値のみを返す関数は、それをポーリングせずに同じ future を受け入れることができます。

アーカイブが `poll` の宣言のみを提供するインポートされた実装は、`Poll.Ready(self.source)` によって返されたものを含め、参照結果に対して `E312` を生成する可能性があります。チェッカーはその参照の出所を必要とします。

### ファクトリ {#factories}

```verum
ready(value) -> ReadyFuture<T>             // 即座に完了する
pending<T>() -> PendingFuture<T>         // 決して完了しない
lazy(|| compute()) -> Lazy<F, T>           // 遅延クロージャ
```

### コンビネータ（`FutureExt` でも利用可能） {#combinators-also-available-on-futureext}

```verum
join(fut1, fut2)               -> Join2<Fut1, Fut2>      // (O1, O2)
join3(fut1, fut2, fut3)        -> Join3                   // (O1, O2, O3)
join_all(futures).await        -> List<Output>
try_join_all(futures).await    -> Result<List<T>, E>      // Result<T, E> を返す子タスク用
try_join(fut1, fut2)           -> Result<(O1, O2), E>     // Err 時にフェイルファスト
select(fut1, fut2)             -> Select2                 // 最初に完了したものが勝者
select_either(fut1, fut2)      -> Either<A, B>
race(fut1, fut2)               -> T                       // 勝者; 敗者はキャンセルされる
select_all(futures).await      -> Result<SelectAllResult<T, F>, SelectError>
try_first(futures).await       -> Result<T, TryFirstError<E>>
timeout(fut, duration)         -> Result<T, TimeoutError>
```

`core.async.select.select_all` は、いずれかが準備完了になるまで入力順に future をポーリングします。その `value` と 0 始まりの `index` が勝者を識別します。`remaining` リストは、他の future を元の順序で呼び出し元に転送します。空の入力は `SelectError.EmptyInput` を返します。

`core.async.select.try_first` は、1 つが成功するまで入力順に各 future を await します。その値を返し、ポーリングされていない future を解放します。すべての future が失敗した場合、最後のエラーとともに `TryFirstError.LastError` を返します。空の入力は `TryFirstError.EmptyInput` を返します。

`try_join_all(futures).await` は入力順に子 future をポーリングします。いずれかの子がエラーを返すと、呼び出しは即座にそのエラーを返し、他の子を解放します。成功時には、後の子が先に完了した場合でも値は入力順に並びます。空の入力は空のリストで成功します。

`join(left, right).await` は 2 つの入力の順序を保持します。各子が呼び出し元から提供された参照を返す場合、ペアはその 2 つの参照を保持します。両方の参照は依然として元の整数を指します。たとえば、`41` と `32` を参照する入力に対する結果をデリファレンスすると、合計 `73` が得られます。

保留中のポーリングは両方の子を生かし続けます。次のポーリングで両方が完了すると、`join` はそれぞれの出力を返し、各子を 1 回ずつ解放します。`select` の場合、左の子が保留中で右の子が `73` を返すと、結果は `SelectResult.Right(73)` となります。このポーリングが戻るとき、両方の子はすでに解放されています。

`core.async.future.select(left, right).await` は最初に左の子をポーリングします。両方が準備完了の場合、`SelectResult.Left` を返し、右の子をドロップします。勝者の子は呼び出し元が所有する値への参照を返すことができます。各子は、自身のフィールドおよびポーリングコンテキストへの参照をそのポーリングの内部に留める必要があります。チェッカーがそのライフタイムを確立できない場合、呼び出しは `E312` を受け取ります。

---

## タスク {#tasks}

タスク API は [`core.async.task`](https://github.com/verum-lang/verum/blob/main/core/async/task.vr) で宣言されています。`TaskId` は不透明型（opaque）です：`Task.id()` または `JoinHandle.id()` から取得し、`PartialEq` / `Eq` で識別子を比較し、`as_int()` を使用して数値 ID を読み取ります。そのフィールドおよびコンストラクタは非公開です。`JoinError` も `PartialEq` および `Eq` をサポートし、そのケースは `Cancelled` と `Panicked` です。

| 操作 | 結果 / 振る舞い |
| --- | --- |
| `spawn(future)` | 指定された future に対する `JoinHandle<F.Output>` |
| `spawn_blocking(f)` | `T` を返すブロッキング関数に対する `JoinHandle<T>` |
| `spawn_detached(future)` | join ハンドルなしでタスクを開始する |
| `yield_now()` | `YieldNow`、協調スケジューリング future |
| `h.cancel()` | `JoinHandle` のキャンセルを要求する |
| `h.is_finished()` | `Bool` |
| `h.id()` | `TaskId` |
| `h.await` | ハンドルの `Future` 実装を通じた `Result<T, JoinError>` |

ブロッキングコールバックは、所有値をワーカーに転送できます。名前付きの同期関数を渡すか、`move` クロージャを直接 `spawn_blocking` に渡します。キャプチャされた値と結果は `Send` を実装している必要があります。たとえば、`input` が `n` が `74` に等しい `Send` レコードを所有している場合、`spawn_blocking(move || { input.n + 3 })` は `Result.Ok(77)` で完了するハンドルを生成します。呼び出し元のローカル変数への参照をキャプチャすると、転送チェックに失敗します。

その `Future` 実装は join 結果を追加します：`T` が `Result<Value, WorkError>` であるタスクの場合、その `Output` は `Result<Result<Value, WorkError>, JoinError>` となります。アプリケーションエラーと join エラーは異なるレイヤーに属し、`Cancelled` と `Panicked` にはペイロードがありません。

**既知の制限:** `spawn` キーワードには、タスク本体の結果を直接生成するコンパイラのタスクハンドルパスも存在します。ライブラリレコードのメソッドや `Future.Output` をすべてのキーワードハンドルに対して仮定したり、アノテーションを追加して取得したりしてはなりません。ハンドルをコレクションやジェネリックラッパーに格納する前に、[タスク完了コントラクト](/ja/docs/cookbook/async-basics#task-results-and-join-errors)を参照してください。

### `JoinSet<T>` — 動的タスクコレクション {#joinset-dynamic-task-collection}

```verum
let mut set: JoinSet<Int> = JoinSet.new();
set.spawn(task_a());
set.spawn(task_b());

// `JoinSet<T>` 自体が future です — `implement<T> Future for JoinSet<T>`
// であり、`Output = Result<T, JoinError>` を持ちます。await すると最初に完了したタスクを返し、
// そのタスクをセットから削除するため、ループ条件は空かどうかになります。
// `join_next` はありません。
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

各エンドポイントはアフィンです。送信側をレコードへムーブすると、その送信側はレコードに転送されます。2 つの所有者が送信する必要がある場合は `tx.clone()` を呼び出してください。1 つの送信側をドロップしても、ピアは接続されたまま残ります。最後の送信側がドロップされた後、受信側はキュー内のメッセージをドレインでき、その後 `try_recv()` は `TryRecvError.Disconnected` を報告します。受信側をドロップすると、`try_send(value)` は未送信の値を `TrySendError.Disconnected(value)` に格納して返します。

```verum
channel<T>() -> (Sender<T>, Receiver<T>)                // 無制限（unbounded）
bounded<T>(capacity) -> (Sender<T>, Receiver<T>)
unbounded_channel<T>()                                  // channel() のエイリアス
bounded_channel<T>(cap)                                 // bounded() のエイリアス

// 同期 API
tx.send(value)  -> Result<(), SendError<T>>               // 有界で満杯の場合はブロック（futex）
tx.try_send(value) -> Result<(), TrySendError<T>>         // Full | Disconnected
tx.send_timeout(value, d) -> Result<(), SendError<T>>     // デッドライン付き

// 非同期 API — waker ベースのバックプレッシャ付きで await 可能
tx.send_async(value) -> SendFut<T>                        // Future<Result<(), SendError<T>>>
tx.send_cancellable(value, &token)                        // Future; トークン発火時は Err(Cancelled)
tx.closed() -> ChannelClosed<T>                           // Future<()>; クローズ時に完了

// 状態確認
tx.is_closed() -> Bool                                    // == is_disconnected
tx.is_disconnected() -> Bool
tx.capacity() -> Maybe<Int>
tx.len() -> Int

// 受信側
rx.recv() -> Maybe<T>                                     // 同期ブロッキング
rx.recv_fut() -> RecvFut<T>                               // 明示的な非同期 Future
rx.recv_cancellable(&token)                               // Future; トークン発火時は Err(Cancelled)
rx.recv_many(&mut buf, max) -> Int                        // 1 回のロックでバッチドレイン
rx.try_recv() -> Result<T, TryRecvError>                  // Empty | Disconnected

// Receiver は Stream<Item = T> を実装 — `for await msg in rx { ... }`
// およびすべての StreamExt コンビネータ（map, filter, take など）で動作します。
```

### 非同期バックプレッシャ {#async-backpressure}

送信側エンドポイントはクローン可能です。受信側エンドポイントは 1 つの所有者をもち、ムーブできます。有界チャネルは空き容量がある場合、`send_async(value)` を即座に受け入れます。準備完了の送信は waker をクローンせずに完了します。キューが満杯の場合、ポーリング時に送信側の waker が登録されます。登録中に空きができた場合や受信側が閉じた場合、送信側は再ポーリングをスケジュールします。メッセージが取り出されると、待機中の送信側が起床されてリトライします。保留中の送信をドロップすると、その登録が削除されます。

`rx.recv_fut()` を呼び出すたびに、独自の wake 登録を持つ future が生成されます。同じエンドポイント上で複数の受信 future が待機できます。そのうちの 1 つをドロップするとその待機のみがキャンセルされ、他のリーダーは登録されたまま残ります。保留中の受信を再度ポーリングすると、その waker が置き換えられます。バッファされたメッセージは 1 回配信され、閉じてドレインされたチャネルは `Maybe.None` を返します。どちらの準備完了パスも waker のクローンを省略します。

受信側を閉じると、待機中の送信が起床されます。次のポーリングでは元の未送信値を含む `Result.Err(SendError(value))` が返されます。メッセージに格納された参照は、その参照先のライフタイムを保持します。すでにキューに入っているメッセージは受信側が引き続き利用できます。同期版の `send(value)` は、OS 待機ワード（wait word）を使用して同じ容量条件で待機します。

### キャンセル統合 {#cancellation-integration}

どちらの非同期バリアントも `*_cancellable` 経由で `&CancellationToken` パラメータを受け取ります — トークンが発火すると future は直ちに `Err(CancellationError)` または `Err(CancellableSendError.Cancelled(..))` で解決し、waker の登録を解除して制御を返します。パターン：

```verum
select {
    msg = rx.recv_cancellable(&shutdown).await => match msg {
        Ok(Some(v)) => handle(v),
        Ok(None)    => return,   // チャネルが閉じられた
        Err(_)      => return,   // シャットダウンが発火した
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

各エンドポイントは 1 つの所有者を持ちます。送信前に送信側をドロップすると待機中の受信側が起床され、`Err(RecvError)` を返します。受信側がすでにドロップされている場合、`send(value)` は未送信の値を `Err(value)` に格納して返します。

### ブロードキャスト（MPMC）— `broadcast_channel` {#broadcast-mpmc-broadcastchannel}

```verum
broadcast_channel<T>(capacity) -> (BroadcastSender<T>, BroadcastReceiver<T>)
broadcast_channel_with<T>(capacity, policy) -> (BroadcastSender<T>, BroadcastReceiver<T>)

// 送信側
tx.send(value) -> Result<Int, BroadcastSendError<T>>      // リスナー数を返す
tx.clone() -> BroadcastSender<T>                           // マルチプロデューサ
tx.subscribe() -> BroadcastReceiver<T>                     // 現時点から開始する新しい受信側
tx.receiver_count() -> Int
tx.sender_count() -> Int
tx.is_closed() -> Bool
tx.close()

// 受信側 — Future と Stream の両方を実装
rx.recv() -> BroadcastRecv<T>                              // await 可能な future
rx.recv_cancellable(&token) -> Result<Result<T, BroadcastRecvError>, CancellationError>
rx.try_recv() -> TryRecvResult<T>                          // Value/Empty/Closed/Lagged
rx.len() -> Int
rx.is_empty() -> Bool
```

### ラグポリシー — `LagPolicy` {#lag-policies-lagpolicy}

リングバッファが未読メッセージを上書きした後に受信側が次にポーリングまたは `try_recv()` を呼び出すと、その受信側のラグポリシーが適用されます。

| バリアント | セマンティクス |
|---|---|
| `LagTolerant`（デフォルト） | `BroadcastRecvError.Lagged(n)` を返し、利用可能な最も古いメッセージまで進みます。 |
| `DropOldest` | 静かに前に進み、`Lagged` を返しません。送信側がブロックされることはありません。 |
| `DropSlowReceiver` | その購読を閉じ、アクティブな受信側カウントを 1 回デクリメントします。以降の受信は `Closed` を返します。 |

各エンドポイントはアフィンです。新しい束縛に代入するとハンドルが転送されます。2 つ目のプロデューサには `tx.clone()` を、独自のカーソルを持つ受信側には `tx.subscribe()` を呼び出してください。新しい受信側は現在の発行位置から開始します。

各受信は公開された値の型付きコピーを取得します。`Text` の読み取り側は独自のテキストを所有し、`Shared<T>` のコピーは同じアロケーションを保持します。アフィンオブジェクトへのアクセスをファンアウトするには、それへの `Shared<T>` ハンドルを発行してください。ラップされていないアフィン値をブロードキャストチャネルから読み取ると、所有権チェックに失敗します。

`BroadcastReceiver<T>` は `Future<Output = Result<T, BroadcastRecvError>>`（直接の `.await`）と `Stream<Item = Result<T, BroadcastRecvError>>`（for-await ループおよびコンビネータ）の両方を実装しています。最後の送信側をドロップするとチャネルが閉じられ、待機中の受信側が起床されます。各受信側は `Closed` を観測する前に残りの値をドレインできます。waker はチャネルが発行ロックおよび登録ロックを解放した後に実行されます。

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

`StreamNext.new(&mut stream)` は次の要素に対する future を作成します。保留中のポーリングの後、その future をドロップするとストリームへの借用が解放されます。新しい future で同じストリームのポーリングを再開できます。

### ファクトリ {#factories-1}

```verum
iter(iterable) -> Iter<I>                    // 任意の IntoIterator
once(item) -> StreamOnce<T>
once_future(fut) -> OnceFuture<Fut>
empty<T>() -> StreamEmpty
repeat(item) -> StreamRepeat<T>              // 無限 (T: Clone)
stream_repeat_n(item, n) -> StreamRepeatN<T>
from_fn(|| produce_next()) -> StreamFromFn
poll_fn(|cx| ...) -> StreamFromFn
stream_unfold(initial, step) -> StreamUnfold
interval(duration) -> Interval
```

`once_future(fut)` は `Pending` の後も同じ future のポーリングを継続します。完了時に 1 つの要素を生成し、以降のポーリングはストリームの終端を返します。指定された future はストリームがドロップされるまで生存し続けます。

`stream_repeat_n(item, n)` は最初の `n - 1` 個の要素に対して `clone()` を呼び出し、最後のポーリングで格納された値をムーブアウトします。非正のカウントでは、正確なサイズヒント 0 の空ストリームになります。

`stream_unfold(initial, step)` は現在の状態で `step` を呼び出し、返された future をポーリングします。`Maybe.Some((item, next_state))` は要素を生成し、次の状態を保存します。各カーソルは `Pending` をまたいで独自のステップを保持します。カーソルをドロップすると保留中のステップもドロップされます。ステップが `Maybe.None` を返すと、以降のポーリングはファクトリを再呼び出しせずに枯渇を報告します。

### アダプタ（新しいストリームを返す） {#adapters-return-new-streams}

`first.chain(second)` は同じ要素型を持つ 2 つのストリーム型を受け入れます。最初のストリームが `Pending` を返した場合、2 番目のストリームはアイドルのまま留まります。その時点でアダプタをドロップすると両方のカーソルが解放されます。最初のストリームが枯渇を報告すると、アダプタはそれをドロップし、同じ呼び出し内で 2 番目のストリームをポーリングします。

peekable ストリームは、`poll_next` が呼び出し元へ要素を転送するまで準備完了の要素を保持します。`peek` を繰り返し呼び出すと同じ要素を借用します。カーソルをドロップするとバッファされた要素が解放されます。カーソルはストリーム終端もキャッシュします。`Pending` の後、次の peek は再びソースをポーリングします。

`then(make)` は一度に 1 つのマップされた future をポーリングします。その future が `Pending` を返した場合、次のポーリングでは別のソース要素を要求する前にその future を再開します。アダプタをドロップすると保留中の future が解放されます。

保留中のソースはスキップカウントを変更しません。入力 `3`, `5`, `7`, `9` に対して `skip(2)` は `7` と `9` を生成します。要素が `6` 未満かをテストする `skip_while` 述語は `3`, `5`, `7` を検査し、`7` と `9` を生成して 3 回の述語呼び出しの後に完了します。

`intersperse(separator)` は隣接する要素の間にセパレータのクローンを挿入して生成します。`2` を生成して一時停止し、次に `3` と `5` を生成するソースに対してセパレータに `0` を使用すると、`2, 0, 3, 0, 5` が生成されます。セパレータを生成した後、アダプタは呼び出し元が再度ポーリングするかカーソルをドロップするまで次の要素を保持します。

`fuse()` は最初のストリーム終端でソースをドロップします。以降のポーリングは直ちに `Poll.Ready(Maybe.None)` を返します。ソースが保留中にカーソルをドロップするとソースも解放されます。

`filter`、`take_while`、`find`、`any`、および `all` は利用可能な各要素を共有参照で述語に渡します。保留中のソースは述語に触れません。`41`, `6`, `8` のストリームに対して偶数判定述語を用いると、`filter` は順番に `6` と `8` を生成します。同じ入力に対して、`find` は 2 つの要素を検査した後に `6` を返します。`take_while` は `41` で停止し、後続のポーリングは述語に触れません。

```verum
s.map(|x| f(x))            s.filter(|x| pred(x))     s.filter_map(|x| ...)
s.take(n)                  s.skip(n)
s.take_while(|x| pred)     s.skip_while(|x| pred)
s.chain(other)             s.zip(other)              s.enumerate()
s.peekable()               s.flatten()               s.fuse()
s.throttle(rate)           s.debounce(duration)      s.chunks(n)
```

`flatten()` は外側の各要素に対して `into_stream()` を 1 回呼び出します。`Pending` をまたいで内側のカーソルを保持し、外側のストリームを進める前に完了までポーリングします。アダプタをドロップするとアクティブな内側カーソルもドロップされます。`flat_map(f)` は外側の各要素に `f` を適用し、その結果をストリームに変換して `Pending` をまたいでそのカーソルを保持します。

`inspect` は準備完了の各要素を観測してからそのまま生成します。入力 `2`, `3`, `5` に対して、`10` から開始して各要素を加算し `Maybe.Some(total)` を返す `scan` コールバックは `12`, `15`, `20` を生成します。保留中のソースポーリングは両方のコールバックをアイドルのままにします。

`buffered(capacity)` は最大 `capacity` 個の要素を先読みし、ソース順に生成します。capacity は正である必要があります。ソースが `Pending` を返した場合でも、アダプタはバッファされた要素を生成できます。ストリームの終端を報告する前にバッファをドレインします。

`StreamExt` には `buffer_unordered` メソッドも `timeout_each` メソッドもありません。要素ごとのデッドラインを設定するには、各 future を timeout でラップしてください。

### コンシューマ（終端操作） {#consumers-terminal}

```verum
s.next() -> Poll<Maybe<Item>>
s.try_next() -> Poll<Maybe<Result<T, E>>>
s.for_each(|x| side_effect(x))
s.fold(init, |acc, x| ...) -> B
s.reduce(|a, b| ...) -> Maybe<Item>
s.collect<C>() -> C
s.find(|x| pred) -> Maybe<Item>
s.any(|x| pred) / s.all(|x| pred)
s.count() / s.last() / s.nth(n)
s.position(|x| pred) -> Maybe<Int>
```

`for_each_concurrent(limit, f)` は各要素に対して `f` を呼び出し、結果の future をポーリングする future を返します。各 future は `()` を返す必要があります。未完了の future 数を制限するには正の `n` で `Maybe.Some(n)` を使用してください。`Maybe.None` はその数を無制限にします。

ソースが `Pending` を返した場合、実行中の子 future がなくてもコンシューマは保留状態のままになります。ソースが終了し、すべての子が完了した時点でコンシューマも完了します。一部のコールバックでは、コンパイラが `StreamForEachConcurrent.poll` への繰り返し呼び出しを `E312` で拒否する場合があります。ポーリングロジックは `core/async/stream.vr` にあります。

### 例 {#example}

```verum
async fn monitor(sensor: &Sensor) using [Logger] {
    let mut s = interval(1.secs())
        .map(|_| sensor.read())
        .filter(|r| r.is_ok())
        .map(|r| r.unwrap())
        .throttle_filter(|v| v.delta() > 0.01);

    while let Maybe.Some(reading) = s.next().await {
        Logger.info(&f"reading: {reading}");
    }
}
```

---

## ジェネレータ {#generators}

`core.async.generator` のコンストラクタは要求に応じて要素を生成します。`Generator.from_fn` または `generator_from_fn` に渡された同期コールバックは各 `Maybe.Some(item)` を生成します。最初の `Maybe.None` でコールバックとそのキャプチャが解放されます。`AsyncGenerator.from_fn` は `fn(&mut Context) -> Poll<Maybe<T>>` シグネチャのポーリングコールバックを受け取ります。各ポーリング時に呼び出し元のコンテキストを受け取ります。`Pending` はコールバックを生かし続け、`Ready(None)` はストリームを終了します。`close()` はアクティブなコールバックを早期に解放します。以降のポーリングは枯渇を報告します。

| コンストラクタ | 列 |
| --- | --- |
| `generator_range(start, end)` | `start` から排他的終端 `end` までの整数。空または降順の範囲は要素を生成しません。 |
| `generator_repeat(value)` | `close()` が解放するまでシード値のクローンを生成します。 |
| `generator_successors(first, step)` | 最初にシード値、続いて `step` の連続した結果。要素は `Copy` を実装し、コールバックは値渡しで受け取ります。 |
| `generator_unfold(initial, step)` | 各呼び出しは状態の所有権を受け取り、`(item, next_state)` を返します。これはアフィン状態を受け入れます。 |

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

`first_four_powers()` は 15 を返します。`for` ループはコールバックを保持するイテレータを複数の要素にわたって駆動できます。キャプチャを持たない名前付き関数であっても、同じコールバック保持ローカル変数上の 2 つの別々の `next()` 式は、ライフタイム検査中に拒否される場合があります。

範囲ジェネレータでは、`filter` と `map` を連鎖させるとメソッド探索中に失敗する場合があります。`take` アダプタをリストに収集すると、`FromIterator` の解決時にインタプリタで失敗する場合があります。

### ジェネレータ関数構文 {#generator-function-syntax}

`fn*` で宣言されたジェネレータ関数は中断可能な言語フレームを使用します。バイトコードインタプリタは、`fn* numbers(seed: Int) -> Int { yield seed; }` のような関数の最初の再開を `incompatible owned parameter calling conventions` で拒否する場合があります。上記のコールバックコンストラクタは通常のイテレータおよびストリームメソッドを通じて動作します。[ジェネレータの構文と例](/ja/docs/cookbook/generators)。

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

ジェネレータ内部：

```verum
yield value;                // 値を生成
// `return`（値なし）でジェネレータを終了
```

非同期ジェネレータは `.await` をサポートします：

```verum
// `Http.get_streaming` と `body.next_chunk()` は存在しません —
// `Response` は本体を `List<Byte>` フィールドとして保持し、レスポンスを
// 手にした時点で完全に受信済みです。ジェネレータが使用できる `.await` は
// リクエスト自体です。
async fn* stream_events(url: &Text) -> Event using [Http] {
    let resp = Http.get(url).await?;
    for e in parse_events(resp.body_bytes()) {
        yield e;
    }
}

for await event in stream_events("wss://…") using [Http] {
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
    | Multiple(List<Heap<Error>>)            // WaitAll が複数の失敗を収集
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

`with_nursery` はコールバックに `Shared<Nursery>` を渡します。アクティブなランタイムへ子タスクを投入するには `scope.get().try_spawn(future)` を呼び出してください。future とその出力は `Send` を満たす必要があります。呼び出しに成功すると、結果を await したり `abort()` でキャンセルを要求したりするための `TaskHandle<T>` が返されます。そのハンドルをドロップしても、nursery は引き続き子タスクの責任を負います。

```verum
mount core.async.nursery.{Nursery, NurseryOptions, NurseryError, with_nursery};

async fn closed_scope() -> Result<Shared<Nursery>, NurseryError> {
    with_nursery(NurseryOptions.new(), |scope| scope).await
}
```

ハンドルのすべてのコピーは同じ受け入れ状態を観測します。通常のスコープ完了後、`try_spawn` は `NurseryError.Closed` を返します。キャンセル時は `NurseryError.Cancelled` を返します。構成された同時実行数制限に達すると `NurseryError.TaskLimitExceeded { limit, attempted }` を返します。コンビニエンスメソッド `spawn` はこれらの失敗時にパニックします。

### レキシカル nursery におけるデッドライン {#a-deadline-on-a-lexical-nursery}

インタプリタでは、この関数は 504 を返します。スリープ中のタスクは次のサスペンションポイントで割り込まれ、nursery は戻る前にそれを待機します。バジェットには整数のミリ秒が使用されます。ブロッキング操作は待機時間を延長する場合があります。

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

- スコープ付き関数は、受け入れられたすべてのプロデューサが完了、失敗、またはキャンセルに応答するまで待機します。直接所有された `Nursery` をドロップすると、残りの子タスクに対してキャンセルが要求されます。
- `spawned_count()` は受け入れ数をカウントします。`pending_count()` と `completed_count()` は、結果の消費とは独立してプロデューサの終了を反映します。
- `CancelAll` は最初に観測された失敗時に兄弟タスクのキャンセルを要求します。`WaitAll` はすべての失敗を収集します。`FailFast` は最初に観測された失敗を保持し、残りの子タスクをキャンセルしてドレインしてから戻ります。
- タイムアウトは待機中および完了済みのカウントを記録し、キャンセルを開始します。その後、スコープ付き関数は残りのプロデューサが終了するまで待機します。
- スポーンされたタスクはコンテキストスタックを継承します。

---


## キャンセル {#cancellation}

協調的キャンセルは `core.async.cancellation` によって実装されています。キャンセルされたタスクは、*キャンセルポイント*（キャンセル対応 future 上の `.await`、明示的な `throw_if_cancelled` チェック、または `CancelScope` の終了）に到達するまで実行を継続します。

### コア型 {#core-types}

```verum
// キャンセルフラグのソース
CancellationTokenSource.new()
  .token()     -> CancellationToken                  // オブザーバハンドル（クローンコスト小）
  .cancel()                                          // デフォルトの CancelReason.Cancelled を使用
  .cancel_with(reason)
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .linked_to(&parent)                                 // 子ソース; 親から伝播

// 共有フラグを観測またはキャンセルするためのハンドル
token: CancellationToken
  .is_cancelled() -> Bool
  .reason() -> Maybe<CancelReason>
  .throw_if_cancelled() -> Result<(), CancellationError>
  .cancelled() -> CancelledFuture                    // Future<Output = CancelReason>
  .register(fn()) -> Registration                    // 同期コールバック; RAII で登録解除
  .child_source() -> CancellationTokenSource          // 伝播ツリー
  .combine(&[t1, t2, ...]) -> CancellationToken       // いずれか（any-of）の集約（静的関数）
  .with_timeout(Duration) -> CancellationToken        // 自動キャンセル（静的関数）
  .with_deadline(Instant) -> CancellationToken
  .never() -> CancellationToken                       // センチネル; 決して発火しない
```

`CancellationTokenSource.token()` は所有されたオブザーバを返します。ソースと一緒に返したり、ソースがスコープを抜けた後も保持したりできます。`GracefulShutdown.token()` が返すトークンも、コントローラを借用せずにフラグを共有します。

`CancellationToken` は `Clone` を実装しています。元のトークンとそのコピーは、`Maybe<CancellationToken>` 内でコピーされた場合を含め、1 つのキャンセルフラグを共有します。これらのハンドルのいずれかで `cancel()` を呼び出すと、すべてにおいて `is_cancelled()` が true になります。別の `CancellationToken.new()` は独自のフラグを持ちます。

### 構造化された理由 {#structured-reasons}

```verum
type CancelReason is
    | Cancelled
    | Timeout { deadline: Instant }
    | ParentCancelled
    | Aborted(Text);
```

キャンセルされた親の子は、親自身の理由ではなく `ParentCancelled` を観測します。これにより、構造化された追跡可能性が明示的になります。

### await 可能な統合 {#awaitable-integration}

`token.cancelled()` は、トークンの `CancelReason` で完了する `CancelledFuture` を返します。`select` と合成してください：

```verum
select {
    r   = work().await           => Ok(r),
    res = token.cancelled().await => Err(res),
}
```

同等の waker で保留中のポーリングを繰り返しても、登録は 1 つに保たれます。データアドレスまたは wake コールバックが変更されると、次のポーリングで前の waker が置き換えられます。トークンをキャンセルすると、現在の waker が 1 回起床されます。保留中の future をドロップすると、その登録が削除されます。

### 同期コールバックブリッジ — `Registration` {#sync-callback-bridge-registration}

```verum
let reg = token.register(|| close_file_handle(fd));
// ... 作業を行う ...
// `reg` のドロップはキャンセルが発火する「前」に登録解除します。すでにキャンセルが
// 発生していた場合、コールバックは `register()` 内で同期的に発火済みです。
```

### スコープ付きキャンセル — `CancelScope` {#scoped-cancellation-cancelscope}

```verum
let scope = CancelScope.new();
let token = scope.token();
spawn worker(token.clone());
// ... 作業 ...
// `scope` をドロップすると `token` がキャンセルされます（`scope.dismiss()` が呼ばれていない限り）。
```

スコープのバリアント：

```verum
CancelScope.new()                              // ドロップ時に自動キャンセル
CancelScope.linked_to(&parent_token)           // 子ソースパターン
CancelScope.with_timeout(Duration)             // 自動キャンセル + タイムアウト
scope.dismiss()                                // ドロップ時キャンセルをオプトアウト
scope.cancel()                                 // 明示的キャンセル
```

### 伝播ルール（規範） {#propagation-rules-normative}

1. **親 → 子**: `source.cancel()` は `child_source()` / `linked_to()` 経由でリンクされたすべてのトークンに伝播します。子は `CancelReason.ParentCancelled` で発火します。
2. **結合**: `CancellationToken.combine(&inputs)` から作成されたトークンは、いずれかの入力が発火したときに発火します。
3. **べき等性**: キャンセル後の `cancel_with()` の後続呼び出しはノーオペレーション（no-op）となり、最初の呼び出しの理由が優先されます。
4. **登録されたコールバックと waker** はロック下でドレインされ、その後ロックを保持せずに呼び出されます（再入なし）。
5. **ドロップされた登録 / future** は自動的に登録解除されます。

## 非同期シグナル購読 — `core.signal` {#async-signal-subscription-core-signal}

Linux および macOS では、`ctrl_c()`、`terminate()`、および `hup()` はそれぞれ SIGINT、SIGTERM、および SIGHUP を待機します。3 つとも `Result<(), SignalStreamError>` を返します。複数のシャットダウンシグナルを処理するサービスは、返されたシグナルを使用してリロードするか終了するかを判断できます。

```verum
mount core.signal.{shutdown_signals, SignalStreamError};
mount core.sys.signal.Signal;

async fn next_shutdown_signal() -> Result<Signal, SignalStreamError> {
    shutdown_signals().await
}
```

繰り返しの通知を受け取るには、`signal_stream(&signals)?` が `Result<Signal, SignalStreamError>` の `AsyncIterator` を作成します。各購読者は独立して配信を観測でき、同じシグナルの到着は合体（coalesce）される場合があります。[シグナル購読リファレンス](./signal.md)を参照してください。

## タイマー {#timers}

```verum
sleep(duration) -> Sleep                   // await してサスペンド
sleep_ms(ms)                               sleep_secs(secs)
sleep_until(deadline: Instant) -> SleepUntil

delay(future) -> Delay<F>                  // future を指定期間だけ遅延
timeout(future, duration) -> Timeout<F>    // -> Result<T, TimeoutError>
debounce(future) -> Debounce<F>            // 連続した迅速な呼び出しを抑制
throttle(future) -> Throttle<F>            // レート制限

interval(duration) -> Interval              // スケジュール通りに発火するストリーム
```

```verum
let mut ticker = Interval.new(500.millis());
loop {
    ticker.tick().await;
    update_ui();
}
```

---

## ランタイムとエグゼキュータ {#runtime-and-executor}

```verum
type RuntimeConfig is { ... };
type AsyncRuntime is { ... };              // `core.async.executor`
type LocalExecutor is { ... };
type TimeoutError is ();
type ExecutionEnv is { ... };               // θ+ コンテキスト

RuntimeBuilder.new() -> RuntimeBuilder
builder.stack_size(bytes).max_tasks(n)
       .enable_work_stealing().enable_io().enable_time()
       .build() -> AsyncRuntime

rt.block_on(future) -> Output              // rt: AsyncRuntime
rt.spawn(future) -> JoinHandle<T>
rt.shutdown()                              // デッドライン版バリアントは存在しない
```

実行中の `AsyncRuntime` 内では、`Future` 上の `.await` がそれに waker を与えます。その future が保留中である間、ランタイムはキューに入れられたタスクや期限に達したタイマーを処理します。タスクは兄弟タスクをスポーンした直後にその `JoinHandle` を await できます。登録されたランタイムの外部では、スタンドアロン future を await すると協調的イールドの後にポーリングが継続されます。

### グローバルヘルパー {#global-helpers}

```verum
block_on(future) -> Output                 // デフォルトランタイムを使用
spawn(future) -> JoinHandle<T>
current_runtime() -> Maybe<&AsyncRuntime>
```

### `LocalExecutor` {#localexecutor}

`!Send` な future 向けのシングルスレッドエグゼキュータ：

```verum
let exec = LocalExecutor.new();
exec.spawn_local(future);
exec.spawn_local(main_future);
// `run_until_complete(&mut self) -> Int` は future を受け取らず、
// 駆動したタスク数を返します。先にすべてをスポーンしてから駆動してください。
// `run_until` は存在しません。
let completed = exec.run_until_complete();
```

:::warning

**既知の制限:** 上記の手順は、駆動すべきタスクが存在すると即座にパニックします。

```text
Panic: GetFieldNamed: receiver is not a heap object (kind=nil)
```

各呼び出し単体は問題ありません — `new()`、単独の `spawn_local`、および空のエグゼキュータに対する `run_until_complete` はいずれも正常に戻ります。パニックはスポーンされたタスクが実際に駆動されるときに発生するため、そこまで到達しないプローブはこの API が健全であると報告してしまいます。`block_on` も異なる形で失敗します：`method 'poll' not found on receiver of runtime kind Int`。

**現在 future を駆動する方法**（ここで推奨する前に実行確認済み）：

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

`spawn` はハンドルを返し、そのハンドルを await することでタスクが完了まで駆動されます — 同期的な `fn main` からの await が動作します。これが同梱の非同期サンプルで使用されている形式であり、この注記が取り除かれるまで採用すべき方法です。

:::

---

## スポーン設定 {#spawn-configuration}

`core.async.spawn_config.spawn_with_config` はアクティブなランタイムへ future を投入し、その出力に対する `JoinHandle` を返します。future とその出力の両方が `Send` を実装している必要があります。スケジューリングにはアクティブなランタイムのデフォルトが使用されます。優先度、分離レベル、リカバリ、再起動、タイムアウト、および名前の設定は、現在この関数を通じたスケジューリングには影響しません。

```verum
fn submit<F: Future + Send>(future: F) -> JoinHandle<F.Output>
where F.Output: Send
{
    spawn_with_config(SpawnConfig.new(), future)
}
```

---

## リトライとサーキットブレーカ {#retry-and-circuit-breaker}

`execute_with_retry(f, max_attempts, backoff_ms)` は `Result<T, Text>` を返す同期操作を呼び出します。各失敗の後、基本遅延に失敗回数を乗じた時間だけ待機します。最初に成功した結果または最後のエラーを返します。試行回数のバジェットが空の場合は直ちにエラーを返します。

`execute_with_retry_config(f, config)` は指数バックオフを適用します。`RetryConfig.new` は総試行回数、初期遅延（ミリ秒）、最大遅延（ミリ秒）、および整数の増加係数を取ります。最大値は初回を含むすべての遅延に適用されます。デフォルトでは 3 回の試行、100 ms の初期遅延、係数 2、上限 5 s が許可されます。

```verum
let retry = RetryConfig.new(4, 25, 200, 2);
```

### サーキットブレーカ {#circuit-breaker}

`CircuitBreakerConfig.new` は回路を開く連続失敗回数、クールダウン時間（ミリ秒）、およびリカバリ中の最大試行呼び出し回数を受け取ります。3 つの値すべてが非負である必要があります。失敗しきい値が 0 の場合、最初の失敗で回路が開きます。試行制限が 0 の場合、開いた回路がリカバリ呼び出しを受け入れるのを防ぎます。

```verum
let mut breaker = CircuitBreaker.new(CircuitBreakerConfig.new(2, 30_000, 1));
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(breaker.is_call_allowed());
breaker.record_failure();
assert(!breaker.is_call_allowed());
```

クールダウン後、成功した `is_call_allowed()` チェックごとに 1 回の試行が予約されます。試行制限に達すると、それ以降のチェックは `false` を返します。試行が成功すると回路が閉じます。試行が失敗すると別のクールダウンが開始されます。回路がすでに開いている間に成功が報告されても、回路は開いたままになります。

---

## 並列ヘルパー {#parallel-helpers}

これらのヘルパーはリストを入力順に消費します。`parallel_map` は入力ごとに 1 つの値を返し、`parallel_filter_map` は各 `Some` ペイロードを保持し、`parallel_for_each` は要素ごとに 1 回ビジターを呼び出します。マッパーは所有値または十分な期間生存する外部引数への参照を返すことができます。インタプリタは `Shared<AtomicInt>` を値渡しでキャプチャするビジターをサポートします。キャプチャされたスタック変数を変更するビジターは拒否されます。

`parallel_reduce` は左畳み込みを実行し、空のリストに対しては `Maybe.None` を返します。これら 4 つのヘルパーは、0 を含むすべてのワーカー数に対して入力を順次処理します。

`parallel_scan_exclusive` は結合法則を満たす演算と初期値を受け取ります。最初の出力は初期値であり、以降の各出力には先行する入力が含まれます。空のリストは空のリストを生成します。非空の長さは 2 のべき乗でなければなりません。それ以外の長さではパニックします。

```verum
let inputs: List<Int> = [3, 1, 4, 1];
let doubled = parallel_map(inputs, 0, |n: Int| n * 2);
let prefixes = parallel_scan_exclusive(doubled, 0, |a: Int, b: Int| a + b);
assert(prefixes[3] == 16);
```

---

## 低レベル組込み関数（`intrinsics.vr`） {#low-level-intrinsics-intrinsics-vr}

```verum
type ExecutorHandle is { ... };

ExecutorHandle.current() -> Maybe<ExecutorHandle>
ExecutorHandle.in_async_context() -> Bool

spawn_with_env(future) -> JoinHandle<T>
executor_spawn(&exec, future) -> JoinHandle<T>
executor_block_on(future) -> Output
future_poll_sync(&mut future, &mut cx) -> Maybe<Output>

async_sleep_ms(ms) / async_sleep_ns(ns)
```

`future_poll_sync` は `Future` を 1 回ポーリングします。完了時には `Maybe.Some(output)` を、保留中には `Maybe.None` を返します。future は呼び出し元の `Context` から waker を受け取ります。手動のポーリングループでは、waker を生かし続け、各ポーリングごとにそこからコンテキストを作成してください。借用された出力は、そのソースのライフタイムに従います。

---

## `Waker` と `Context` {#waker-and-context}

```verum
type Waker is { ... };
type Context<'a> is { waker: &'a Waker };
type RawWaker     is { ... };
type RawWakerVTable is { ... };

noop_waker() -> Waker
Context.from_waker(&waker) -> Context<'a>

waker.wake()         // 消費してタスクをキューに入れる
waker.wake_by_ref()  // 消費せずにキューに入れる
waker.clone()
```

クローンは独自の通知ハンドルを所有し、元の waker やポーリングコンテキストより長く生存できます。生のコールバックを実装するアダプタは `unsafe { Waker.from_raw(raw) }` で waker を構築します。呼び出し元は 1 つの生存ハンドルを転送し、各クローンが有効なデータおよびコールバックを保持することを保証します。`wake_by_ref` はハンドルを保持します。`wake` または `drop` のいずれかがそれを消費します。

---

## `.await` と `spawn` を越えるコンテキスト継承 {#context-inheritance-across-await-and-spawn}

- `.await` は現在のコンテキストスタックをそのまま保持します。
- `spawn` はスポーン時点で親のコンテキストスタックをスナップショットします。
- `nursery { spawn ... }` — タスクは nursery のコンテキストを継承します。
- チャネルはコンテキストを伝播**しません**（純粋なデータパイプです）。

ルールについては **[言語仕様 → コンテキストシステム](/ja/docs/language/context-system)** を参照してください。

---

## `semaphore` — 協調タスク制限 {#semaphore-cooperative-task-limiter}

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

待機せずに取得を試みるには `try_acquire()` を使用してください。スロットを所有する操作へパーミットを転送するか、`permit.release()` を呼び出して早期に返却してください。`add_permits(n)` は利用可能な容量を増やします。セマフォを閉じると新しい取得が拒否され、待機中のウェータが起床されます。

典型的なデプロイ用途：

  - 上限付きアウトバウンドファンアウト（N 個の同時 HTTP フェッチ）
  - DB コネクションプールのチェックアウト
  - 非同期 CPU バウンドタスクのレート制限（N 個の並列推論）
  - チャネルを使わないプロデューサ / コンシューマ間のバックプレッシャ

## `backoff` — リトライ遅延ポリシー {#backoff-retry-delay-policies}

```verum
mount core.async.backoff.{Backoff, BackoffStrategy};

let mut bo = Backoff.exponential_full_jitter(
    Duration.from_millis(100),
    Duration.from_secs(30),
).with_max_attempts(5);

loop {
    match try_operation() {
        Ok(r)    => return r,
        Err(_)   => match bo.next_delay() {
            Some(d) => async_sleep(d).await,
            None    => return Err(MaxAttemptsReached),
        },
    }
}
```

業界標準の 4 つの戦略：

| 戦略 | 数式 | 備考 |
| -------- | ------- | ----- |
| `ExponentialNoJitter` | `base × 2^n` | 決定的 |
| `ExponentialFullJitter` | `rand(0, base × 2^n)` | AWS デフォルト |
| `ExponentialDecorrelated` | `rand(base, prev × 3)` | AWS ホワイトペーパー；大規模フリートに最適 |
| `FibonacciFullJitter` | `base × F(n+1)` ジッター付き | 緩やかな増加 |

マイクロ秒単位でのオーバーフロー保護付き整数演算です。`base × 2^attempt` が `UInt64` をオーバーフローする値に達すると、生の値は `cap_us` で飽和します — 極端な `max_attempts` 値でもラップアラウンドせず、設定された上限で頭打ちになります。

---

## 関連項目 {#see-also}

- **[sync](/ja/docs/stdlib/sync)** — 非同期コードで使用されるアトミック、ミューテックス、条件変数。
- **[runtime](/ja/docs/stdlib/runtime)** — `ExecutionEnv`、スーパービジョン。
- **[time](/ja/docs/stdlib/time)** — `Duration`、`Instant`、時刻組込み関数。
- **[言語仕様 → 非同期と並行性](/ja/docs/language/async-concurrency)** — 表層構文（`async fn`、`.await`、`spawn`、`nursery`、`select`）。
- **[アーキテクチャ → ランタイムティア](/ja/docs/architecture/runtime-tiers)** — エグゼキュータ内部構造。
